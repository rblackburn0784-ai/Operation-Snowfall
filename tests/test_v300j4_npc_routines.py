from datetime import datetime, timedelta, timezone
from dataclasses import replace

from snowfall.db.store import Season
from snowfall.platform.adventure_npc_schedule import event_period, schedule_clock, can_offer
from snowfall.platform.adventure_npcs import npc_view, normalize_npc

START = datetime(2026, 12, 25, tzinfo=timezone.utc)
DAY3 = START + timedelta(days=2)
SEASON = Season("snowfall-2026", START, START, None, 0, None)


def test_old_routine_remains_through_day_two():
    for d in range(2):
        for h in range(24):
            now = START + timedelta(days=d, hours=h)
            day = SEASON.day(now)
            assert event_period(SEASON, now, day) == ("morning", "afternoon", "evening")[h // 8]
            clock = schedule_clock(SEASON, now, day)
            assert clock["rotation_hours"] == 8
            assert len(clock["windows"]) == 3
            assert clock["day3_change"]
    assert event_period(SEASON, DAY3 - timedelta(seconds=1), 2) == "evening"


def test_all_six_windows_from_day_three_through_seven():
    for d in range(2, 7):
        for h in range(24):
            now = START + timedelta(days=d, hours=h, minutes=59)
            day = SEASON.day(now)
            clock = schedule_clock(SEASON, now, day)
            assert event_period(SEASON, now, day) == ("morning", "afternoon", "evening")[(h // 4) % 3]
            assert clock["rotation_hours"] == 4
            assert len(clock["windows"]) == 6
            assert clock["current_slot"] == h // 4
            assert clock["next_rotation_at"] == (START + timedelta(days=d, hours=(h // 4 + 1) * 4)).isoformat()
            assert not clock["day3_change"]
    c = schedule_clock(SEASON, DAY3, 3)
    assert [(w["start"], w["end"]) for w in c["windows"]] == [
        ("00:00", "04:00"), ("04:00", "08:00"), ("08:00", "12:00"),
        ("12:00", "16:00"), ("16:00", "20:00"), ("20:00", "00:00")]


def test_qa_and_pause_keep_existing_clock_semantics():
    qa = replace(SEASON, season_key="web-qa-2026")
    assert event_period(qa, DAY3 + timedelta(hours=4), 3) == "morning"
    assert schedule_clock(qa, DAY3, 3)["rotation_hours"] == 8
    paused = replace(SEASON, paused_at=DAY3 + timedelta(hours=5))
    clock = schedule_clock(paused, DAY3 + timedelta(hours=10), 3)
    assert clock["paused"] and clock["next_rotation_at"] is None
    assert event_period(paused, DAY3 + timedelta(hours=10), 3) == "afternoon"


def test_midday_home_favour_and_saved_relationships():
    # Street vendor is away during afternoon/evening, and home in morning.
    # Existing quest/relationship state is untouched by routine normalisation.
    state = {"scene": "station", "flags": [], "discoveries": [], "npc_history": {"2": {"street_vendor": ["local", "day"]}},
             "npc_active": {"day": 3, "key": "street_vendor", "period": "morning", "text": "Hello"}}
    from copy import deepcopy
    history = deepcopy(state["npc_history"])
    assert can_offer("street_vendor", state, 3, event_period(SEASON, DAY3 + timedelta(hours=12), 3))
    normalize_npc(state, 3, "afternoon")
    assert state["npc_active"] is None
    assert state["npc_history"] == history
