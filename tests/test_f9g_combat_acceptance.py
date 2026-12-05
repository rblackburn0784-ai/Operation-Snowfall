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
    finally:
        with psycopg.connect(admin_dsn, autocommit=True) as admin:
            admin.execute("DROP DATABASE snowfall_f9g_combat_test WITH (FORCE)")
