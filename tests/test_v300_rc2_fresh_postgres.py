"""RC2 official registration starts empty; runs only against disposable localhost CI."""
from datetime import datetime, timedelta, timezone
import os
from urllib.parse import urlsplit, urlunsplit

import pytest
from fastapi.testclient import TestClient

from snowfall.platform.fresh_release import (
    CONFIRM, OFFICIAL_DB, OFFICIAL_SEASON, ReleaseError, prepare_official,
    require_official, verify_official,
)
from snowfall.platform.identity import IdentityRepository
from snowfall.platform.registration_web import create_registration_app


def official_env(dsn):
    env = {
        "SNOWFALL_DATABASE_URL":dsn,"RAILWAY_ENVIRONMENT_NAME":"production",
        "SNOWFALL_RELEASE_CONFIRM":CONFIRM,"SNOWFALL_API_ENABLED":"1",
        "SNOWFALL_DB_BACKEND":"postgres","SNOWFALL_REGISTRATION_GATES":"1",
        "SNOWFALL_API_SEASON_KEY":OFFICIAL_SEASON,
        "SNOWFALL_WEB_STAFF_DISCORD_IDS":"111111111111111111,222222222222222222",
        "SNOWFALL_WEB_HOST_DISCORD_IDS":"111111111111111111",
        "SNOWFALL_WEB_PUBLIC_BASE_URL":"https://registration.example",
        "SNOWFALL_DISCORD_OAUTH_CLIENT_ID":"test-oauth-id",
        "SNOWFALL_DISCORD_OAUTH_CLIENT_SECRET":"test-oauth-secret",
        "SNOWFALL_DISCORD_OAUTH_REDIRECT_URI":"https://registration.example/v1/auth/discord/callback",
        "SNOWFALL_RELEASE_PLANNED_START_UTC":(datetime.now(timezone.utc)+timedelta(days=1)).isoformat(),
        "SNOWFALL_RELEASE_BACKUP_REFERENCE":"ci-synthetic-only",
    }
    for suffix,number in (("PROJECT_ID",1),("ENVIRONMENT_ID",2),("SERVICE_ID",3)):
        value = f"00000000-0000-4000-8000-{number:012d}"
        env["RAILWAY_"+suffix] = env["SNOWFALL_RELEASE_"+suffix] = value
    return env


def test_rc2_official_boundaries_are_fail_closed():
    env = official_env("postgresql://test@localhost/"+OFFICIAL_DB)
    require_official(env,serving=True)
    for patch in ({"SNOWFALL_DATABASE_URL":"postgresql://test@localhost/snowfall_web_qa"},
                  {"RAILWAY_ENVIRONMENT_NAME":"staging"},
                  {"SNOWFALL_RELEASE_SERVICE_ID":"wrong"},
                  {"SNOWFALL_WEB_STAFF_DISCORD_IDS":"111111111111111111"},
                  {"SNOWFALL_CLOSED_ALPHA":"1"},
                  {"SNOWFALL_RELEASE_BACKUP_REFERENCE":""}):
        with pytest.raises(ReleaseError):
            require_official({**env,**patch},serving=True)
    old = "43bd3f71-137a-4302-a456-e4c2d637e7a0"
    with pytest.raises(ReleaseError):
        require_official({**env,"RAILWAY_PROJECT_ID":old,"SNOWFALL_RELEASE_PROJECT_ID":old})


@pytest.mark.skipif(not os.getenv("SNOWFALL_PG_TEST_DSN") or
                    os.getenv("SNOWFALL_PG_TEST_CONFIRM") != "EMPTY_TEST_DATABASE",
                    reason="Disposable localhost PostgreSQL required")
def test_rc2_fresh_official_registration_isolated_and_never_started():
    import psycopg
    from psycopg import sql
    admin = os.environ["SNOWFALL_PG_TEST_DSN"]
    parsed = urlsplit(admin)
    if parsed.hostname not in ("localhost","127.0.0.1") or parsed.path != "/snowfall_test":
        pytest.fail("Refusing non-CI database")
    dsn = urlunsplit(parsed._replace(path="/"+OFFICIAL_DB))
    with psycopg.connect(admin,autocommit=True) as root:
        root.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(OFFICIAL_DB)))
    try:
        env = official_env(dsn)
        report = prepare_official(env,confirmation=CONFIRM)
        assert report["players"] == report["accounts"] == 0
        assert report["staff_allowlist_count"] == 2 and not report["started"]
        with pytest.raises(ReleaseError,match="not empty"):
            prepare_official(env,confirmation=CONFIRM)
        app = create_registration_app(env)
        ids = IdentityRepository(dsn)
        staff = ids.resolve_discord("111111111111111111")
        token,csrf = ids.new_session(staff)
        with TestClient(app,base_url="https://registration.example") as player, TestClient(
                app,base_url="https://registration.example") as host:
            assert player.get("/v1/ready").status_code == 200
            assert "Official registration" in player.get("/").text
            assert player.get("/v1/web/config").json()["registration_only"] is True
            assert not player.get("/v1/web/config").json()["closed_alpha"]
            assert player.post("/v1/auth/demo",json={}).status_code == 403
            host.cookies.set("snowfall_session",token)
            headers={"X-Snowfall-CSRF":csrf}
            assert host.get("/v1/auth/session").json()["staff_access"] is True
            assert host.get("/v1/staff/registration-status").json()["players"] == 0
            assert player.get("/v1/prizes").json()["published"] is False
            assert player.get("/v1/staff/prizes").status_code == 401
            draft = host.get("/v1/staff/prizes").json()
            assert len(draft["awards"]) == 16 and draft["credits"] == 75
            publish = {"action":"publish","revision":draft["revision"],"reason":"Confirm test prize fund"}
            assert host.post("/v1/staff/prizes",json=publish).status_code == 403
            assert host.post("/v1/staff/prizes",headers=headers,json=publish).status_code == 200
            public = player.get("/v1/prizes").json()
            assert public["published"] and len(public["awards"]) == 16 and "audit" not in public
            premature = {"action":"lock","revision":1,"award_id":"day-1","reason":"Attempt premature lock"}
            assert host.post("/v1/staff/prizes",headers=headers,json=premature).status_code == 409
            assert host.post("/v1/staff/lifecycle",json={},headers=headers).status_code == 403
            invitation=host.post("/v1/staff/invitations",headers=headers)
            assert invitation.status_code == 200
            body={"invite":invitation.json()["url"].split("#invite=")[1],
                  "username":"NewPlayer","password":"Long-new-password-1"}
            assert player.post("/v1/auth/player/register",json=body).status_code == 200
            current=player.get("/v1/auth/session").json()
            player_headers={"X-Snowfall-CSRF":current["csrf"]}
            assert player.post("/v1/game/register",headers=player_headers,
                               json={"mr_username":"WinterTester","city":"Chicago"}).status_code == 200
            assert player.get("/v1/game/me").json()["phase"] == "registration"
            assert player.get("/v1/game/me").json()["score"] == 0
            assert player.post("/v1/game/throw",json={},headers=player_headers).status_code == 403
            assert player.post("/v1/game/wardrobe/purchase",json={},headers=player_headers).status_code == 403
            assert player.get("/v1/staff/registration-status").status_code == 403
            assert player.get("/v1/staff/prizes").status_code == 403
            assert player.post("/v1/staff/prizes",headers=player_headers,json=publish).status_code == 403
            assert host.get("/v1/staff/registration-status").json()["players"] == 1
            assert host.get("/v1/staff/registration-status").json()["accounts"] == 1
        verify_official(env)
        with psycopg.connect(dsn) as con:
            assert con.execute("SELECT COUNT(*) FROM score_ledger").fetchone()[0] == 0
            assert con.execute("SELECT COUNT(*) FROM snowfall_web_credentials").fetchone()[0] == 0
            assert con.execute("SELECT started_at_utc FROM season_state").fetchone()[0] is None
    finally:
        with psycopg.connect(admin,autocommit=True) as root:
            root.execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=%s AND pid<>pg_backend_pid()",(OFFICIAL_DB,))
            root.execute(sql.SQL("DROP DATABASE IF EXISTS {}").format(sql.Identifier(OFFICIAL_DB)))
