"""Snowfall official database snapshots with private, local restore rehearsal."""
import datetime as dt
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import tempfile
import threading
import time
from urllib.parse import unquote, urlsplit

ROOT = Path("/backups")
DB = "snowfall_official_2026"
SEASON = "snowfall-2026"
MARKER = ("SELECT project_id,environment_id,service_id,season_key "
          "FROM public.snowfall_official_marker WHERE singleton=1")
INTERVAL = 21600
last_success = 0.0


def source_environment(env):
    uri = urlsplit(env.get("SNOWFALL_BACKUP_DSN", ""))
    if (env.get("SNOWFALL_BACKUP_CONFIRM") != "BACKUP_OFFICIAL_ONLY"
            or env.get("RAILWAY_ENVIRONMENT_NAME") != "production"
            or uri.scheme not in ("postgresql", "postgres")
            or uri.path != "/" + DB
            or not uri.hostname or not uri.hostname.endswith(".railway.internal")
            or not uri.username or not uri.password or uri.query or uri.fragment):
        raise ValueError("Official private database required")
    project = env["RAILWAY_PROJECT_ID"]
    environment = env["RAILWAY_ENVIRONMENT_ID"]
    if project != env["SNOWFALL_BACKUP_PROJECT_ID"] or environment != env["SNOWFALL_BACKUP_ENVIRONMENT_ID"]:
        raise ValueError("Official project ownership mismatch")
    if project in ("43bd3f71-137a-4302-a456-e4c2d637e7a0",
                   "5e5d0e4e-730c-486c-b260-e266adf5bcbf"):
        raise ValueError("Legacy project refused")
    marker = "|".join((project, environment, env["SNOWFALL_BACKUP_WEB_SERVICE_ID"], SEASON))
    return {"PATH": env["PATH"], "PGDATABASE": DB, "PGHOST": uri.hostname,
            "PGPORT": str(uri.port or 5432), "PGUSER": unquote(uri.username),
            "PGPASSWORD": unquote(uri.password), "PGCONNECT_TIMEOUT": "10"}, marker


def command(args, env):
    try:
        return subprocess.run(args, env=env, check=True, timeout=300,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                              text=True).stdout.strip()
    except subprocess.CalledProcessError as exc:
        print("OFFICIAL_BACKUP_STEP_FAILED " + Path(args[0]).name +
              " exit=" + str(exc.returncode), flush=True)
        raise


def query(sql, env):
    return command(["psql", "-X", "-Atw", "-v", "ON_ERROR_STOP=1", "-c", sql], env)


def verify(env, marker):
    if query(MARKER, env) != marker:
        raise ValueError("Official database marker mismatch")
    if query("SELECT season_key FROM public.season_state", env) != SEASON:
        raise ValueError("Unexpected season")
    if query("SELECT version FROM public.snowfall_pg_meta WHERE singleton=1", env) != "11":
        raise ValueError("Unexpected schema")
    if query("SELECT to_regclass('public.snowfall_web_qa_marker') IS NULL", env) != "t":
        raise ValueError("QA database refused")


def restore_check(archive, marker):
    # The service runs as the image's postgres user. The temporary cluster
    # accepts only peer-authenticated local socket connections, no TCP.
    env = {"PATH": os.environ["PATH"], "HOME": "/var/lib/postgresql", "LC_ALL": "C"}
    with tempfile.TemporaryDirectory(prefix="snowfall-restore-") as directory:
        root = Path(directory)
        data = root / "data"
        socket = root / "socket"
        socket.mkdir(mode=0o700)
        command(["initdb", "-D", str(data), "--auth-local=peer", "--auth-host=reject",
                 "--no-locale"], env)
        ctl = ["pg_ctl", "-D", str(data)]
        local = {**env, "PGHOST": str(socket), "PGPORT": "55432",
                 "PGUSER": "postgres", "PGDATABASE": "postgres"}
        try:
            command(ctl + ["-l", str(root / "server.log"), "-o",
                           f"-h '' -k {socket} -p 55432", "-w", "start"], env)
            command(["createdb", "-w", "snowfall_restore_check"], local)
            local["PGDATABASE"] = "snowfall_restore_check"
            command(["pg_restore", "--exit-on-error", "--single-transaction",
                     "--no-owner", "--no-acl", "-w", "-d", "snowfall_restore_check",
                     str(archive)], local)
            verify(local, marker)
            return {key: int(query("SELECT count(*) FROM public." + table, local))
                    for key, table in (("players", "players"),
                                       ("accounts", "snowfall_password_accounts"),
                                       ("score_rows", "score_ledger"))}
        finally:
            if (data / "postmaster.pid").exists():
                command(ctl + ["-m", "fast", "-w", "stop"], env)


def snapshot():
    source, marker = source_environment(os.environ)
    if os.environ.get("RAILWAY_VOLUME_MOUNT_PATH") != str(ROOT) or not ROOT.is_mount():
        raise ValueError("Persistent backup mount required")
    verify(source, marker)
    ref = dt.datetime.now(dt.timezone.utc).strftime("official-%Y%m%dT%H%M%S%fZ")
    archive = ROOT / (ref + ".dump")
    manifest = ROOT / (ref + ".json")
    with tempfile.TemporaryDirectory(prefix=".backup-", dir=ROOT) as directory:
        tmp = Path(directory) / "snapshot.dump"
        command(["pg_dump", "--format=custom", "--no-owner", "--no-acl",
                 "--no-password", "--file", str(tmp)], source)
        if not tmp.stat().st_size:
            raise ValueError("Empty backup")
        counts = restore_check(tmp, marker)
        with tmp.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
            os.fsync(stream.fileno())
        os.link(tmp, archive)
        report = {"backup_reference": ref, "sha256": digest,
                  "bytes": archive.stat().st_size, "restore_verified": True, **counts}
        with manifest.open("x", encoding="utf-8") as stream:
            json.dump(report, stream, sort_keys=True)
            stream.flush()
            os.fsync(stream.fileno())
        fd = os.open(ROOT, os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    print("OFFICIAL_BACKUP_VERIFIED " + json.dumps(report), flush=True)
    return report


def loop():
    global last_success
    while True:
        try:
            snapshot()
            last_success = time.time()
            time.sleep(INTERVAL)
        except Exception as exc:
            print("OFFICIAL_BACKUP_FAILED " + type(exc).__name__, flush=True)
            time.sleep(60)


class Health(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != "/health":
            self.send_error(404)
            return
        good = last_success > 0 and time.time() - last_success < INTERVAL * 2
        self.send_response(200 if good else 503)
        self.end_headers()
        self.wfile.write(b"verified" if good else b"not verified")

    def log_message(self, *_):
        return


def main():
    os.umask(0o077)
    source_environment(os.environ)
    threading.Thread(target=loop, daemon=True).start()
    ThreadingHTTPServer(("0.0.0.0", int(os.getenv("PORT", "8080"))), Health).serve_forever()


if __name__ == "__main__":
    main()
