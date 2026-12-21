"""RC2 acceptance: disposable CI database, real credentials and HTTP gates."""
from datetime import datetime, timedelta, timezone
from dataclasses import replace
import os
from urllib.parse import urlsplit, urlunsplit

import pytest
from fastapi.testclient import TestClient

from snowfall.platform.api import APISettings, create_app
from snowfall.platform.identity import IdentityError, IdentityRepository
from snowfall.platform.player_accounts import PlayerAccounts
from snowfall.platform.staging_web import attach_web_ui
from snowfall.platform.web_access import WebAccessRepository
from test_v293a_web import DummyGame, staging_env


@pytest.mark.skipif(not os.getenv("SNOWFALL_PG_TEST_DSN") or
                    os.getenv("SNOWFALL_PG_TEST_CONFIRM") != "EMPTY_TEST_DATABASE",
                    reason="Disposable localhost PostgreSQL CI required")
def test_rc2_registration_recovery_acceptance(tmp_path):
    import psycopg
    from psycopg import sql
    admin = os.environ["SNOWFALL_PG_TEST_DSN"]
    parsed = urlsplit(admin)
    if parsed.hostname not in ("localhost","127.0.0.1") or parsed.path != "/snowfall_test":
        pytest.fail("Refusing non-CI database")
    db = "snowfall_rc2_accounts_test"
    dsn = urlunsplit(parsed._replace(path="/"+db))
    with psycopg.connect(admin,autocommit=True) as root:
        root.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(db)))
    try:
        from snowfall.db.store import Store
        from snowfall.db.migrate_postgres import migrate, verify
        seed = tmp_path / "empty-registration.sqlite3"
        source = Store(seed)
        source.initialize()
        source.ensure_season("web-qa-2026",datetime.now(timezone.utc)+timedelta(days=1))
        migrate(seed,dsn,confirmation="OFFLINE_MIGRATE")
        assert verify(seed,dsn)["matching"]
        identity = IdentityRepository(dsn)
        identity.provision(confirm="INSTALL_IDENTITY_SCHEMA")
        season = "web-qa-2026"
        invites = WebAccessRepository(identity,season)
        invites.provision()
        accounts = PlayerAccounts(identity,season)
        accounts.provision()
        staff_ids = frozenset({"111111111111111111","222222222222222222"})
        staff = identity.resolve_discord("111111111111111111")
        outsider = identity.resolve_discord("333333333333333333")
        env = {**staging_env(),"SNOWFALL_WEB_STAFF_DISCORD_IDS":",".join(sorted(staff_ids)),
               "SNOWFALL_WEB_HOST_DISCORD_IDS":"111111111111111111"}
        cfg = replace(APISettings(dsn,season,"https://qa.example"),
                      standalone_login=True,registration_gates=True,staff_discord_ids=staff_ids)
        game = DummyGame()
        app = attach_web_ui(create_app(cfg,identity=identity,game=game),
                            identity,cfg,env=env,game=game)
        with TestClient(app,base_url="https://qa.example") as player, TestClient(
                app,base_url="https://qa.example") as admin_client:
            token,csrf = identity.new_session(staff)
            admin_client.cookies.set("snowfall_session",token)
            headers = {"X-Snowfall-CSRF":csrf}
            assert player.get("/v1/web/config").json()["registration_gates"]
            assert player.get("/v1/game/me").status_code == 401
            assert player.post("/v1/auth/demo",json={"slot":1,"code":"demo"}).status_code == 403
            assert player.post("/v1/auth/private/login",json={"key":"sf-key-"+"a"*64}).status_code == 403
            assert admin_client.post("/v1/staff/invitations").status_code == 403
            issued = admin_client.post("/v1/staff/invitations",headers=headers)
            assert issued.status_code == 200
            invitation = issued.json()["url"].split("#invite=")[1]
            body = {"invite":invitation,"username":"TestPlayer","password":"Long-test-password-1"}
            assert player.post("/v1/auth/player/register",json=body).status_code == 200
            session = player.get("/v1/auth/session").json()
            principal = int(session["player_id"])
            assert session["web_access"] is True
            assert session["staff_access"] is False
            old_token = player.cookies.get("snowfall_session")
            assert player.get("/v1/game/me").status_code == 200
            assert player.get("/v1/staff/password-requests").status_code == 403
            assert player.post("/v1/auth/logout",headers={"X-Snowfall-CSRF":session["csrf"]}).status_code == 200
            assert player.post("/v1/auth/player/register",json=body).status_code == 401
            another,_ = invites.issue("111111111111111111")
            assert player.post("/v1/auth/player/register",json={
                **body,"invite":another,"username":"TESTPLAYER"}).status_code == 401
            with pytest.raises(IdentityError):
                accounts.register("sf-invite-"+"a"*64,"OtherPlayer","Long-test-password-2")
            assert player.post("/v1/auth/player/login",json={
                "username":"TESTPLAYER","password":body["password"]}).status_code == 200
            active_token = player.cookies.get("snowfall_session")
            recovery = player.post("/v1/auth/logout",headers={
                "X-Snowfall-CSRF":player.get("/v1/auth/session").json()["csrf"]})
            assert recovery.status_code == 200
            # A second still-active session is revoked by the reset.
            extra_token,_ = identity.new_session(principal)
            unknown = player.post("/v1/auth/player/forgot",json={"username":"UnknownPlayer"})
            known = player.post("/v1/auth/player/forgot",json={"username":"TestPlayer"})
            assert unknown.json() == known.json()
            assert len(admin_client.get("/v1/staff/password-requests").json()["requests"]) == 1
            payload = {"username":"TestPlayer","confirmed":True}
            assert admin_client.post("/v1/staff/password-reset",json=payload).status_code == 403
            reset = admin_client.post("/v1/staff/password-reset",json=payload,headers=headers)
            assert reset.status_code == 200
            temporary = reset.json()["temporary_password"]
            assert temporary != body["password"]
            assert identity.session(extra_token) is None
            assert identity.session(active_token) is None
            assert identity.session(old_token) is None
            assert not accounts.has_account(principal)
            assert player.post("/v1/auth/player/login",json={
                "username":"TestPlayer","password":body["password"]}).status_code == 401
            forced = player.post("/v1/auth/player/login",json={
                "username":"TestPlayer","password":temporary})
            assert forced.json() == {"password_change_required":True}
            assert player.get("/v1/game/me").status_code == 401
            assert player.post("/v1/auth/player/change-temporary",json={
                "username":"TestPlayer","password":temporary,"replacement":"New-long-password-3"}).status_code == 200
            assert int(player.get("/v1/auth/session").json()["player_id"]) == principal
            assert accounts.has_account(principal)
            assert admin_client.get("/v1/staff/password-requests").json()["requests"] == []
            player.cookies.clear()
            assert player.post("/v1/auth/player/login",json={
                "username":"TestPlayer","password":temporary}).status_code == 401
            outside,_ = identity.new_session(outsider)
            player.cookies.set("snowfall_session",outside)
            assert player.get("/v1/game/me").status_code == 403
            assert player.get("/v1/auth/session").status_code == 401
            # No raw password, invitation or temporary credential in storage.
            with psycopg.connect(dsn) as conn:
                row = conn.execute("SELECT salt,password_hash,must_change FROM snowfall_password_accounts WHERE player_id=%s",(principal,)).fetchone()
                assert len(row[0]) == 32 and len(row[1]) == 64 and not row[2]
                assert row[1] not in (body["password"],temporary,"New-long-password-3")
            # Expiration test does not modify the real event.
            expired,_ = invites.issue("111111111111111111")
            from snowfall.platform.identity import digest
            with psycopg.connect(dsn) as conn:
                conn.execute("UPDATE snowfall_web_invites SET expires_at=%s WHERE token_hash=%s",
                             (datetime.now(timezone.utc)-timedelta(seconds=1),digest(expired)))
            with pytest.raises(IdentityError):
                accounts.register(expired,"ExpiredPlayer","Long-test-password-4")
    finally:
        with psycopg.connect(admin,autocommit=True) as root:
            root.execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=%s AND pid<>pg_backend_pid()",(db,))
            root.execute(sql.SQL("DROP DATABASE IF EXISTS {}").format(sql.Identifier(db)))
