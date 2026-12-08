"""Create a private, checksummed logical backup of the verified QA database only.

Run on a trusted machine with PostgreSQL client tools and a protected output
directory, not in GitHub Actions. Credentials are read from the environment.
This does not restore a database or automatically unlock the alpha.
"""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlsplit

from snowfall.platform.staging import QA_DB
from snowfall.platform.unified_discord import verify_qa_database


def validate_dsn(dsn):
    parts = urlsplit(dsn)
    if parts.scheme not in ("postgresql", "postgres") or parts.path != "/" + QA_DB:
        raise ValueError("Only the isolated QA logical database may be backed up")
    if not parts.hostname or not parts.username:
        raise ValueError("Invalid QA connection configuration")


def create_backup(dsn, directory):
    validate_dsn(dsn)
    verify_qa_database(dsn)
    directory = Path(directory).resolve()
    if not directory.is_dir():
        raise ValueError("Create a protected backup directory first")
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    target = directory / ("snowfall-alpha-" + stamp + ".dump")
    manifest = target.with_suffix(".json")
    # The pg_dump URI goes through environment, not the command line or logs.
    env = {k: v for k, v in os.environ.items()
           if k.upper() in {"PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "HOME", "USERPROFILE"}}
    env["PGDATABASE"] = dsn
    fd, name = tempfile.mkstemp(prefix=".snowfall-alpha-", suffix=".dump", dir=directory)
    os.close(fd)
    temp = Path(name)
    try:
        subprocess.run(["pg_dump", "--format=custom", "--no-password", "--file", str(temp)],
                       env=env, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.run(["pg_restore", "--list", str(temp)], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if not temp.stat().st_size:
            raise ValueError("Empty backup")
        h = sha256()
        with temp.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                h.update(chunk)
        data = {"database": QA_DB, "created_at_utc": stamp,
                "bytes": temp.stat().st_size, "sha256": h.hexdigest(),
                "backup_reference": target.stem,
                "restore_rehearsal_required": True}
        # Exclusive file creation prevents overwriting an existing backup.
        os.link(temp, target)
        fd = os.open(manifest, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(data, stream, indent=2)
        return data
    finally:
        temp.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description="Create an isolated Snowfall QA logical backup")
    parser.add_argument("--out", required=True)
    parser.add_argument("--confirm", required=True)
    args = parser.parse_args()
    if args.confirm != "BACKUP_ISOLATED_QA":
        parser.error("Explicit QA backup confirmation required")
    try:
        result = create_backup(os.environ.get("SNOWFALL_ALPHA_QA_DSN", ""), args.out)
    except Exception:
        # Database exceptions may contain sensitive connection information.
        print("QA backup failed; no credentials logged.")
        return 2
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
