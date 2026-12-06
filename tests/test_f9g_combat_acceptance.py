"""Real production schema and optional disposable PostgreSQL acceptance."""
from datetime import datetime, timezone
import os
from urllib.parse import urlsplit, urlunsplit

import pytest

from snowfall.db.store import Store
from snowfall.platform.combat_report import combat_report


NOW = datetime(2026, 12, 5, 12, tzinfo=timezone.utc)
SEASON = "combat-acceptance"
PLAYER = 6000000000000000123


def seed(path):
    store = Store(path)
    store.initialize()
    store.ensure_season(SEASON, NOW)
    store.register(SEASON, PLAYER, "TestPlayer", "Chicago", NOW)
    store.register(SEASON, 123, "Rival", "Los Angeles", NOW)
    at = NOW.isoformat()
    with store.connect() as con:
        con.execute("UPDATE season_state SET started_at_utc=? WHERE season_key=?", (at, SEASON))
        con.execute("""INSERT INTO combat_events
            (interaction_id,season_key,day,attacker_id,target_id,target_city,style,
             happened_at_utc,effective_at_utc,hit,critical,hit_roll,crit_roll,
             armour_damage,warmth_damage,knocked_out,points_awarded,bonus_city,
             bonus_ko,defense_points)
             VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            ("discord-acceptance", SEASON, 1, PLAYER, 123, "Los Angeles",
             "golden", at, at, 1, 1, .2, .1, 3, 8, 0, 10, 0, 0, 0))
        con.execute("""INSERT INTO pve_events
            (interaction_id,season_key,day,kind,attacker_id,city,happened_at_utc,
             effective_at_utc,hit_roll,damage_roll,hit,damage,echo,final_blow,
             points_awarded,theme_points,hp_after,max_hp)
             VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            ("web-acceptance", SEASON, 1, "boss", PLAYER, "Chicago", at, at,
             .2, .3, 1, 15, 0, 0, 5, 0, 135, 150))
    return store


def assert_report(store):
    report = combat_report(store, SEASON, PLAYER, now=NOW)
    assert report["player_id"] == str(PLAYER)
    assert report["registered"]
    assert report["day"] == 1
    assert report["daily"]["attempts"] == 2
    assert report["daily"]["boss_damage"] == 15
    assert report["daily"]["accuracy"] == 100
    assert report["daily"]["points"] == 15
    assert len(report["recent"]) == 2
    assert {r["kind"] for r in report["recent"]} == {"throw", "boss"}
    assert sum(r["points"] for r in report["recent"]) == 15
    assert sum(r["golden_spent"] for r in report["recent"]) == 1
    assert sum(r["snowballs_spent"] for r in report["recent"]) == 1
    assert combat_report(store, SEASON, 123, now=NOW)["recent"] == []
    return report


def test_real_sqlite_combat_schema(tmp_path):
    assert_report(seed(tmp_path / "real.sqlite3"))


@pytest.mark.skipif(not os.getenv("SNOWFALL_PG_TEST_DSN") or
                    os.getenv("SNOWFALL_PG_TEST_CONFIRM") != "EMPTY_TEST_DATABASE",
                    reason="Disposable PostgreSQL CI database explicitly required")
def test_real_postgres_combat_report_matches_sqlite(tmp_path):
    import psycopg
    from snowfall.db.postgres import PostgresStore
    from snowfall.db.migrate_postgres import migrate
    admin_dsn = os.environ["SNOWFALL_PG_TEST_DSN"]
    url = urlsplit(admin_dsn)
    if url.hostname not in ("localhost", "127.0.0.1") or url.path != "/snowfall_test":
        pytest.fail("Refusing non-CI PostgreSQL database")
    test_dsn = urlunsplit(url._replace(path="/snowfall_f9g_combat_test"))
    path = tmp_path / "source.sqlite3"
    expected = assert_report(seed(path))
    with psycopg.connect(admin_dsn, autocommit=True) as admin:
        admin.execute("CREATE DATABASE snowfall_f9g_combat_test")
    try:
        migrate(path, test_dsn, confirmation="OFFLINE_MIGRATE")
        assert assert_report(PostgresStore(test_dsn, practice_root=tmp_path)) == expected
        from snowfall.platform.identity import IdentityRepository, IdentityError, digest
        from snowfall.platform.web_access import WebAccessRepository, allows_gameplay
        identities = IdentityRepository(test_dsn)
        identities.provision(confirm="INSTALL_IDENTITY_SCHEMA")
        access = WebAccessRepository(identities, SEASON)
        access.provision()
        access.provision()
        invite, _ = access.issue("123")
        key = "sf-key-" + "a" * 64
        player = access.redeem(invite, key)
        assert player >= 6000000000000000000
        assert access.authenticate(key) == player
        assert access.has_account(player)
        assert identities.links(player) == []
        assert allows_gameplay([], access.has_account(player), standalone=True)
        assert allows_gameplay([{"provider": "discord"}], standalone=True)
        assert not allows_gameplay([], False, standalone=True)
        with pytest.raises(IdentityError):
            access.redeem(invite, "sf-key-" + "b" * 64)
        with pytest.raises(IdentityError):
            access.authenticate("sf-key-" + "b" * 64)
        with identities._connect() as con:
            assert con.execute("SELECT key_hash FROM snowfall_web_credentials WHERE player_id=%s",
                               (player,)).fetchone()[0] == digest(key)
            assert con.execute("SELECT token_hash FROM snowfall_web_invites WHERE player_id=%s",
                               (player,)).fetchone()[0] == digest(invite)
        assert not WebAccessRepository(identities, "different-season").has_account(player)
        from fastapi.testclient import TestClient
        from types import SimpleNamespace
        from snowfall.platform.api import APISettings, create_app
        from snowfall.platform.staging import STAGING_PROJECT, STAGING_ENVIRONMENT, QA_CONFIRM
        from snowfall.platform.staging_web import attach_web_ui
        host_id = "123456789012345678"
        ordinary_id = "123456789012345679"
        host = identities.resolve_discord(host_id)
        ordinary = identities.resolve_discord(ordinary_id)
        cfg = APISettings(test_dsn, "web-qa-2026", "http://testserver",
                          cookie_secure=False, standalone_login=True)
        game = SimpleNamespace(register=lambda principal, name, city: {"player_id": str(principal)})
        env = {"RAILWAY_PROJECT_ID": STAGING_PROJECT, "RAILWAY_ENVIRONMENT_ID": STAGING_ENVIRONMENT,
               "RAILWAY_ENVIRONMENT_NAME": "staging", "SNOWFALL_WEB_QA_CONFIRM": QA_CONFIRM,
               "SNOWFALL_API_ENABLED": "1", "SNOWFALL_DB_BACKEND": "postgres",
               "SNOWFALL_WEB_DEMO_ACCESS_CODE": "x" * 32,
               "SNOWFALL_WEB_STAFF_DISCORD_IDS": host_id, "SNOWFALL_WEB_HOST_DISCORD_IDS": host_id}
        app = attach_web_ui(create_app(cfg, identity=identities, game=game),
                            identities, cfg, env=env, game=game)
        guest = TestClient(app)
        from test_v2911a1_radio_csp import assert_radio_policy
        page = guest.get("/")
        assert page.status_code == 200
        assert_radio_policy(page.headers["content-security-policy"])
        assert guest.get("/v1/game/leaderboard").status_code == 401
        assert guest.get("/v1/web/boss").status_code == 401
        assert guest.get("/v1/web/config").json()["standalone_login"] is True
        assert guest.post("/v1/staff/invitations").status_code == 401
        normal = TestClient(app)
        token, csrf = identities.new_session(ordinary)
        normal.cookies.set("snowfall_session", token)
        headers = {"X-Snowfall-CSRF": csrf}
        assert normal.post("/v1/staff/invitations", headers=headers).status_code == 403
        assert normal.post("/v1/game/register", headers=headers,
                           json={"mr_username": "Test", "city": "Chicago"}).json()["player_id"] == str(ordinary)
        staff = TestClient(app)
        token, csrf = identities.new_session(host)
        staff.cookies.set("snowfall_session", token)
        assert staff.post("/v1/staff/invitations").status_code == 403
        issued = staff.post("/v1/staff/invitations", headers={"X-Snowfall-CSRF": csrf})
        assert issued.status_code == 200
        token = issued.json()["url"].split("#invite=")[1]
        key = "sf-key-" + "c" * 64
        signed = guest.post("/v1/auth/private/activate", json={"invite": token, "key": key})
        assert signed.status_code == 200
        session = guest.get("/v1/auth/session").json()
        assert session["web_access"] and session["links"] == []
        headers = {"X-Snowfall-CSRF": session["csrf"]}
        assert guest.get("/v1/staff/access").json() == {"allowed": False}
        assert guest.post("/v1/staff/invitations", headers=headers).status_code == 403
        assert guest.post("/v1/game/register", headers=headers,
                          json={"mr_username": "Private", "city": "Chicago"}).json()["player_id"] == session["player_id"]
        assert guest.post("/v1/auth/logout", headers=headers).status_code == 200
        assert guest.get("/v1/game/leaderboard").status_code == 401
        assert guest.post("/v1/auth/private/activate", json={"invite": token, "key": "sf-key-" + "d" * 64}).status_code == 401
        assert guest.post("/v1/auth/private/login", json={"key": key}).json()["player_id"] == session["player_id"]
    finally:
        with psycopg.connect(admin_dsn, autocommit=True) as admin:
            admin.execute("DROP DATABASE snowfall_f9g_combat_test WITH (FORCE)")
