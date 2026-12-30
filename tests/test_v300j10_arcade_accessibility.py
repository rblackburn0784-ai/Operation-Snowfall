from datetime import datetime, timedelta, timezone
import json
import random

import pytest

from snowfall.db.store import Store
from snowfall.platform.gallery_arcade import (
    GalleryEngine, schedule_targets, target_position, find_target, install_gallery_schema,
)
from snowfall.platform.catch_arcade import (
    SnowflakeCatchEngine, generate_schedule, _resolve, install_catch_schema,
)
from snowfall.platform.official_arcade import install, attempts, TABLES
from snowfall.platform.safecracker_arcade import install_safe_schema
from snowfall.platform.snowman_arcade import install_snowman_schema
from snowfall.platform.trivia_arcade import install_trivia_schema

SEASON = "snowfall-2026"
START = datetime(2026, 12, 25, tzinfo=timezone.utc)


def test_gallery_finale_schedule():
    old = schedule_targets(random.Random(31))
    new = schedule_targets(random.Random(31), finale=True)
    assert len(old) == len(new) == 43
    assert all("profile" not in t for t in old)
    for t in new:
        assert t["profile"] == "finale-j10"
        assert t["life"] == (3000, 2700, 2400)[t["wave"] - 1]
        assert t["radius"] == {"normal": 40, "gold": 35, "decoy": 30}[t["kind"]]
        assert t["start"] + t["life"] <= 45000
    for a, b in zip(old, new):
        if a["wave"] == b["wave"]:
            assert b["rate"] == pytest.approx(a["rate"] * .65, abs=.00002)


def test_gallery_latency_window_is_persisted():
    t = dict(id=1, kind="normal", start=100, life=1000, x0=320,
             y=180, amp=0, rate=1, phase=0, radius=40)
    x, y = target_position(t, 1099)
    assert find_target([t], set(), 1300, round(x), round(y)) is None
    finale = dict(t, profile="finale-j10")
    assert find_target([finale], set(), 1300, round(x), round(y)) == finale
    assert find_target([finale], {1}, 1300, round(x), round(y)) is None
    assert find_target([finale], set(), 1350, round(x), round(y)) is None


def test_catch_finale_schedule():
    old = generate_schedule(random.Random(31))
    new = generate_schedule(random.Random(31), finale=True)
    assert len(old) == len(new) == 45
    assert all("profile" not in t for t in old)
    for a, b in zip(old, new):
        assert b["profile"] == "finale-j10"
        assert b["flight"] == (5200, 4400, 3400)[b["wave"] - 1]
        assert b["impact"] <= 60000
        assert b["wind"] == round(a["wind"] * .6)
        assert b["sway"] == round(a["sway"] * .6)


def test_catch_tolerance_hazards_and_score_cap():
    item = dict(id=1, kind="gold", wave=2, start=0, flight=1000,
                impact=1000, x0=385, wind=0, sway=0, phase=0)
    row = dict(settled_json="[]", last_position_elapsed=0, basket_x=320,
               caught=0, missed=0, hazards=0, bonus=0, combo=0,
               best_combo=0, score=98, schedule_json=json.dumps([item]))
    assert _resolve(row, 1000, 320)["caught"] == 0
    item["profile"] = "finale-j10"
    row["schedule_json"] = json.dumps([item])
    result = _resolve(row, 1000, 320)
    assert result["caught"] == 1 and result["score"] == 100
    item["kind"] = "hazard"
    row["schedule_json"] = json.dumps([item])
    result = _resolve(row, 1000, 320)
    assert result["hazards"] == 1 and result["score"] == 86


@pytest.fixture
def store(tmp_path):
    s = Store(tmp_path / "j10.sqlite")
    s.initialize()
    s.ensure_season(SEASON, START)
    s.register(SEASON, 1, "Player1", "Chicago", START-timedelta(days=1))
    s.transition(SEASON, 99, "start", START, "test")
    with s.connect() as con:
        for fn in (install_gallery_schema, install_catch_schema, install_safe_schema,
                   install_snowman_schema, install_trivia_schema):
            fn(con)
        install(con, SEASON, START)
    return s


@pytest.mark.parametrize("mode,engine", [("gallery", GalleryEngine), ("catch", SnowflakeCatchEngine)])
def test_finale_only_new_sessions_and_no_attempt_reset(store, mode, engine):
    game = engine(store, SEASON)
    d5 = START + timedelta(days=4)
    d6 = START + timedelta(days=5)
    d7 = START + timedelta(days=6)
    old = game.start(1, now=d5, competitive=True)
    assert "profile" not in old["schedule"][0]
    for day, now in ((6, d6), (7, d7)):
        new = game.start(1, now=now, competitive=True)
        assert new["day"] == day
        assert new["schedule"][0]["profile"] == "finale-j10"
        resumed = game.start(1, now=now+timedelta(seconds=1), competitive=True)
        assert resumed["session_id"] == new["session_id"]
        assert resumed["schedule"] == new["schedule"]
        with store.connect() as con:
            assert attempts(con, TABLES[mode], SEASON, 1, day) == 1
    with store.connect() as con:
        saved = json.loads(con.execute("SELECT schedule_json FROM "+TABLES[mode]+" WHERE session_id=?",
                                       (old["session_id"],)).fetchone()[0])
        assert saved == old["schedule"]
        assert attempts(con, TABLES[mode], SEASON, 1, 5) == 1
