"""Explicit empty official database provisioning; never copies or deletes QA records."""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import tempfile
from urllib.parse import urlsplit
from uuid import UUID

from snowfall.db.migrate_postgres import migrate, verify
from snowfall.db.store import Store, DB_VERSION
from snowfall.platform.identity import IdentityRepository
from snowfall.platform.player_accounts import PlayerAccounts
from snowfall.platform.web_access import WebAccessRepository

OFFICIAL_DB = "snowfall_official_2026"
OFFICIAL_SEASON = "snowfall-2026"
CONFIRM = "CONFIRM_NEW_OFFICIAL_GAME"
EXCLUDED_PROJECTS = frozenset({
    "43bd3f71-137a-4302-a456-e4c2d637e7a0",
    "5e5d0e4e-730c-486c-b260-e266adf5bcbf",
})
EMPTY_TABLES = ("players","score_ledger","player_resources","player_inventory",
                "cosmetic_unlocks","cosmetic_purchases","prize_awards",
                "snowfall_identity_principals","snowfall_identity_links",
                "snowfall_identity_sessions","snowfall_web_invites",
                "snowfall_web_credentials","snowfall_password_accounts",
                "snowfall_password_requests")


class ReleaseError(ValueError):
    pass


def require_official(env, *, serving=False):
    """Require independently named environment/service and fresh DB credentials."""
    if (env.get("SNOWFALL_RELEASE_CONFIRM") != CONFIRM or
            env.get("RAILWAY_ENVIRONMENT_NAME") != "production" or
            env.get("SNOWFALL_API_ENABLED") != "1" or
            env.get("SNOWFALL_DB_BACKEND") != "postgres" or
            env.get("SNOWFALL_REGISTRATION_GATES") != "1" or
            env.get("SNOWFALL_CLOSED_ALPHA") == "1" or
            env.get("SNOWFALL_API_SEASON_KEY") != OFFICIAL_SEASON):
        raise ReleaseError("Official registration configuration refused")
    actual = []
    for suffix in ("PROJECT_ID","ENVIRONMENT_ID","SERVICE_ID"):
        value = env.get("RAILWAY_"+suffix,"")
        try:
            canonical = str(UUID(value))
        except ValueError:
            raise ReleaseError("Explicit official Railway identity required") from None
        if value != canonical or env.get("SNOWFALL_RELEASE_"+suffix) != value:
            raise ReleaseError("Official Railway identity mismatch")
        actual.append(value)
    if actual[0] in EXCLUDED_PROJECTS:
        raise ReleaseError("Official database must not share the old Snowfall projects")
    dsn = env.get("SNOWFALL_DATABASE_URL","")
    parsed = urlsplit(dsn)
    if (parsed.scheme not in ("postgresql","postgres") or not parsed.hostname or
            not parsed.username or parsed.path != "/"+OFFICIAL_DB or
            parsed.fragment or parsed.query):
        raise ReleaseError("Use separately provisioned official database credentials")
    ids = frozenset(x.strip() for x in env.get(
        "SNOWFALL_WEB_STAFF_DISCORD_IDS","").split(",") if x.strip())
    if len(ids) != 2 or any(not re.fullmatch(r"[0-9]{15,25}",x) for x in ids):
        raise ReleaseError("Exactly two confirmed staff Discord IDs required")
    hosts = frozenset(x.strip() for x in env.get(
        "SNOWFALL_WEB_HOST_DISCORD_IDS","").split(",") if x.strip())
    if not hosts.issubset(ids):
        raise ReleaseError("Host IDs must belong to the two staff members")
    if serving and not re.fullmatch(r"[A-Za-z0-9_.:-]{8,128}",
                                    env.get("SNOWFALL_RELEASE_BACKUP_REFERENCE","")):
        raise ReleaseError("Recorded durable backup and restore verification required")
    return dsn, tuple(actual), ids


def _staff_digest(ids):
    return sha256(",".join(sorted(ids)).encode("ascii")).hexdigest()


def planned_start(env, now):
    try:
        start = datetime.fromisoformat(env.get("SNOWFALL_RELEASE_PLANNED_START_UTC",""))
        if start.tzinfo is None:
            raise ValueError()
        start = start.astimezone(timezone.utc)
    except ValueError:
        raise ReleaseError("Choose an explicit UTC event start time") from None
    if not now < start <= now+timedelta(days=7):
        raise ReleaseError("Choose a start within seven days so registration is open")
    return start


def prepare_official(env, *, confirmation):
    """Only an empty, separately provisioned target is accepted. No reset path."""
    if confirmation != CONFIRM:
        raise ReleaseError("Explicit fresh game confirmation required")
    dsn, actual, ids = require_official(env)
    start = planned_start(env,datetime.now(timezone.utc))
    import psycopg
    with psycopg.connect(dsn,connect_timeout=10) as con:
        tables = con.execute("SELECT tablename FROM pg_tables WHERE schemaname='public'").fetchall()
        if tables:
            raise ReleaseError("Official target is not empty; refusing overwrite")
    with tempfile.TemporaryDirectory(prefix="snowfall-official-empty-") as directory:
        seed = Path(directory)/"empty.sqlite3"
        source = Store(seed)
        source.initialize()
        source.ensure_season(OFFICIAL_SEASON,start)
        report = migrate(seed,dsn,confirmation="OFFLINE_MIGRATE")
        if not verify(seed,dsn)["matching"]:
            raise ReleaseError("Empty game migration verification failed")
    identities = IdentityRepository(dsn)
    identities.provision(confirm="INSTALL_IDENTITY_SCHEMA")
    WebAccessRepository(identities,OFFICIAL_SEASON).provision()
    PlayerAccounts(identities,OFFICIAL_SEASON).provision()
    with psycopg.connect(dsn,connect_timeout=10) as con:
        for table in EMPTY_TABLES:
            # Fixed identifiers defined above; never supplied by a user.
            if con.execute("SELECT COUNT(*) FROM "+table).fetchone()[0]:
                raise ReleaseError("Fresh official database contains unexpected records")
        con.execute("""CREATE TABLE snowfall_official_marker (
            singleton INTEGER PRIMARY KEY CHECK(singleton=1),
            project_id TEXT NOT NULL,environment_id TEXT NOT NULL,service_id TEXT NOT NULL,
            season_key TEXT NOT NULL,staff_digest TEXT NOT NULL,seed_sha256 TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
        con.execute("INSERT INTO snowfall_official_marker VALUES(1,%s,%s,%s,%s,%s,%s,now())",
                    (*actual,OFFICIAL_SEASON,_staff_digest(ids),report["source_sha256"]))
    verify_official(env,serving=False)
    return {"scope":"OFFICIAL_EMPTY_GAME","season":OFFICIAL_SEASON,
            "players":0,"accounts":0,"staff_allowlist_count":len(ids),
            "planned_start":start.isoformat(),"started":False,
            "source_sha256":report["source_sha256"]}


def verify_official(env, *, serving=True, allow_started=False):
    dsn,actual,ids = require_official(env,serving=serving)
    import psycopg
    with psycopg.connect(dsn,connect_timeout=10) as con:
        if con.execute("SELECT to_regclass('public.snowfall_web_qa_marker')").fetchone()[0]:
            raise ReleaseError("QA database cannot serve official registration")
        row = con.execute("""SELECT project_id,environment_id,service_id,season_key,staff_digest
            FROM snowfall_official_marker WHERE singleton=1""").fetchone()
        if row != (*actual,OFFICIAL_SEASON,_staff_digest(ids)):
            raise ReleaseError("Official database ownership marker mismatch")
        if con.execute("SELECT version FROM snowfall_pg_meta WHERE singleton=1").fetchone() != (DB_VERSION,):
            raise ReleaseError("Official schema mismatch")
        seasons = con.execute("SELECT season_key,started_at_utc,finalized_at_utc FROM season_state").fetchall()
        if allow_started:
            from snowfall.platform.official_event import verify_schedule
            if len(seasons) != 1 or seasons[0][0] != OFFICIAL_SEASON:
                raise ReleaseError("Foreign official season")
            state = con.execute("""SELECT planned_start_utc,started_at_utc,paused_at_utc,
                paused_seconds,finalized_at_utc,COALESCE((to_jsonb(season_state)->>'qa_extension_seconds')::int,0) FROM season_state
                WHERE season_key=%s""",(OFFICIAL_SEASON,)).fetchone()
            verify_schedule(state)
        elif seasons != [(OFFICIAL_SEASON,None,None)]:
            raise ReleaseError("Registration-only service refuses started or foreign seasons")
        forbidden = ("prize_awards","snowfall_web_credentials") if allow_started else (
            "prize_awards","score_ledger","snowfall_web_credentials")
        if any(con.execute("SELECT COUNT(*) FROM "+table).fetchone()[0] for table in forbidden):
            raise ReleaseError("Unexpected official registration history")
        links = con.execute("SELECT provider,subject FROM snowfall_identity_links").fetchall()
        if any(provider != "discord" or subject not in ids for provider,subject in links):
            raise ReleaseError("Unexpected linked identity in official registration")
    return dsn,ids


def main():
    parser = argparse.ArgumentParser(description="Provision an empty official Snowfall database")
    parser.add_argument("--confirm",required=True)
    args = parser.parse_args()
    try:
        report = prepare_official(os.environ,confirmation=args.confirm)
    except Exception:
        # Never log database credentials or underlying driver exceptions.
        print(json.dumps({"status":"blocked","message":"Fresh official provisioning refused"}))
        return 2
    print(json.dumps(report,sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
