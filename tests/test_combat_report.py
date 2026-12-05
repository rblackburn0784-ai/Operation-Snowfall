"""Combat report privacy, read-only behavior, ammo accounting and history."""
from contextlib import contextmanager
import sqlite3
from types import SimpleNamespace

from snowfall.platform.combat_report import combat_report


class FakeStore:
    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
          CREATE TABLE players(season_key TEXT, discord_user_id INTEGER, mr_username TEXT);
          CREATE TABLE combat_events(season_key TEXT, attacker_id INTEGER, target_id INTEGER,
           day INTEGER, happened_at_utc TEXT, target_city TEXT, style TEXT, hit INTEGER,
           critical INTEGER, knocked_out INTEGER, armour_damage INTEGER, warmth_damage INTEGER,
           points_awarded INTEGER, interaction_id TEXT);
          CREATE TABLE pve_events(season_key TEXT, attacker_id INTEGER, kind TEXT, day INTEGER,
           happened_at_utc TEXT, city TEXT, hit INTEGER, damage INTEGER, points_awarded INTEGER,
           echo INTEGER, final_blow INTEGER, interaction_id TEXT);
          INSERT INTO players VALUES('qa',1,'One'),('qa',2,'Two'),('other',2,'Secret');
          INSERT INTO combat_events VALUES
           ('qa',1,2,3,'2026-12-03T10:00:00Z','Chicago','golden',1,1,0,3,8,10,'a'),
           ('qa',1,2,3,'2026-12-03T10:01:00Z','Chicago','standard',0,0,0,0,0,0,'b'),
           ('qa',2,1,3,'2026-12-03T10:02:00Z','Chicago','standard',1,0,0,0,99,99,'c'),
           ('other',1,2,3,'2026-12-03T10:03:00Z','Chicago','standard',1,0,0,0,99,99,'d'),
           ('qa',1,2,2,'2026-12-02T10:00:00Z','Chicago','standard',1,0,0,0,99,99,'e');
          INSERT INTO pve_events VALUES
           ('qa',1,'boss',3,'2026-12-03T11:00:00Z','Chicago',1,12,8,0,1,'f'),
           ('qa',1,'boss',3,'2026-12-03T11:01:00Z','Chicago',1,5,2,1,0,'g'),
           ('qa',1,'siege',3,'2026-12-03T11:02:00Z','Chicago',1,7,4,0,0,'h');
        """)
    def season(self, key):
        return SimpleNamespace(day=lambda now: 3)
    def get_player(self, season, player_id):
        return self.db.execute("SELECT * FROM players WHERE season_key=? AND discord_user_id=?",
                               (season, player_id)).fetchone()
    @contextmanager
    def connect(self):
        with self.db:
            yield self.db


def test_combat_report_is_private_and_read_only():
    store = FakeStore()
    before = store.db.total_changes
    r = combat_report(store, "qa", 1)
    assert store.db.total_changes == before
    assert r["player_id"] == "1"
    assert len(r["recent"]) == 6
    assert r["recent"][0]["kind"] == "siege"
    assert all("internal_order" not in x and "interaction_id" not in x for x in r["recent"])
    assert all(x["opponent"] != "Secret" for x in r["recent"])
    d = r["daily"]
    assert d["pvp_attempts"] == 2 and d["accuracy"] == 50
    assert d["critical_hits"] == 1 and d["warmth_damage"] == 8 and d["armour_damage"] == 3
    assert d["snowballs_spent"] == 4 and d["golden_spent"] == 1
    assert d["boss_damage"] == 12 and d["boss_echo_damage"] == 5
    assert d["siege_damage"] == 7 and d["points"] == 24
    assert combat_report(store, "qa", 999)["recent"] == []


def test_recent_history_bounded_without_truncating_daily_totals():
    store = FakeStore()
    store.db.executemany("INSERT INTO combat_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [("qa",1,2,3,"2026-12-03T12:00:00Z","Chicago","standard",0,0,0,0,0,0,str(i))
         for i in range(35)])
    store.db.commit()
    r = combat_report(store, "qa", 1)
    assert len(r["recent"]) == 30
    assert r["daily"]["pvp_attempts"] == 37

def test_history_and_daily_share_one_encounter_query():
    store = FakeStore()
    queries = []
    store.db.set_trace_callback(queries.append)
    result = combat_report(store, "qa", 1)
    assert result["daily"]["attempts"] == 5
    assert sum("combat_events e" in q for q in queries) == 1
    assert all("history_rank" not in row for row in result["recent"])
