from datetime import datetime, timedelta, timezone

import pytest

from snowfall.db.store import Store
from snowfall.services.combat import CombatEngine, CombatError, pair_hit_limit
from snowfall.services.world import WorldEngine, WorldError, npc_limits
from snowfall.ops import reconcile

SEASON = "snowfall-2026"
START = datetime(2026, 12, 25, tzinfo=timezone.utc)
D5 = START + timedelta(days=4)
D6 = START + timedelta(days=5)
D7 = START + timedelta(days=6)


class Fixed:
    def __init__(self, value):
        self.value = value

    def random(self):
        return self.value


@pytest.fixture
def store(tmp_path):
    s = Store(tmp_path / "finale.sqlite")
    s.initialize()
    s.ensure_season(SEASON, START)
    for user in range(1, 13):
        s.register(SEASON, user, f"Player{user}", "Chicago" if user in (1, 2) else "New York", START)
    s.transition(SEASON, 99, "start", START, "Finale test start")
    return s


def test_policy_is_official_days_six_and_seven_only():
    for day in (6, 7):
        assert [pair_hit_limit(SEASON, day, n) for n in (0, 1, 4, 5, 6, 7, 8, 16)] == [4, 4, 4, 4, 3, 3, 2, 2]
        assert npc_limits(SEASON, day) == (8, 6)
    for day in (None, 1, 2, 3, 4, 5):
        assert pair_hit_limit(SEASON, day, 1) == 2
        assert npc_limits(SEASON, day) == (6, 4)
    assert pair_hit_limit("web-qa-2026", 6, 1) == 2
    assert npc_limits("web-qa-2026", 7) == (6, 4)


def test_population_counts_active_rivals_not_registrations_or_protections(store):
    engine = CombatEngine(store)
    # Two same-city participants and ten registered opponents; only five rivals active.
    for uid in (1, 2, 3, 4, 5, 6, 7):
        engine.ready(SEASON, uid, D6)
    engine.ready(SEASON, 8, D6 - timedelta(hours=37))
    with store.connect() as con:
        con.execute("UPDATE player_resources SET shield_until=? WHERE season_key=? AND discord_user_id=3",
                    ((D6 + timedelta(minutes=10)).isoformat(), SEASON))
    status = engine.rival_availability(SEASON, 1, D6)
    assert status["active_rivals"] == 5
    assert status["pair_limit"] == 4
    assert status["shielded"] == 1
    assert status["available"] == 4
    assert status["next_protection_end"] is not None
    assert {t.discord_user_id for t in engine.targets(SEASON, 1, D6)} == {4, 5, 6, 7}
    engine.ready(SEASON, 9, D6)
    assert engine.rival_availability(SEASON, 1, D6)["pair_limit"] == 3
    for uid in (10, 11):
        engine.ready(SEASON, uid, D6)
    assert engine.rival_availability(SEASON, 1, D6)["pair_limit"] == 2


def test_pair_limit_enforced_in_list_and_throw(store):
    engine = CombatEngine(store, Fixed(.2))
    engine.ready(SEASON, 3, D5)
    for i in range(2):
        engine.throw(SEASON, 1, 3, "quick", f"day5-{i}", D5+timedelta(minutes=31*i))
    assert engine.targets(SEASON, 1, D5+timedelta(hours=2)) == []
    with pytest.raises(CombatError, match="Two scoring hits"):
        engine.throw(SEASON, 1, 3, "quick", "day5-rejected", D5+timedelta(hours=2))
    engine.ready(SEASON, 3, D6)
    for i in range(4):
        now = D6 + timedelta(minutes=31*i)
        assert engine.targets(SEASON, 1, now)[0].hits_remaining == 4-i
        assert engine.throw(SEASON, 1, 3, "quick", f"day6-{i}", now).hit
    now = D6+timedelta(hours=3)
    assert engine.targets(SEASON, 1, now) == []
    assert engine.rival_availability(SEASON, 1, now)["exhausted"] == 1
    with pytest.raises(CombatError, match="4 scoring hits"):
        engine.throw(SEASON, 1, 3, "quick", "day6-rejected", now)
    engine.ready(SEASON, 3, D7)
    assert engine.targets(SEASON, 1, D7)[0].hits_remaining == 4
    assert not reconcile(store, SEASON)["pvp_pair_over_cap"]


@pytest.mark.parametrize("day,kind,limit,user", [
    (D5, "boss", 6, 1), (D5, "siege", 4, 2),
    (D6, "boss", 8, 1), (D6, "siege", 6, 2),
    (D7, "boss", 8, 1), (D7, "siege", 6, 2),
])
def test_npc_attempt_budget_and_display(store, day, kind, limit, user):
    engine = WorldEngine(store, Fixed(.99))
    status = engine.status(SEASON, user, day)
    assert getattr(status, kind+"_limit") == limit
    for i in range(limit):
        result = engine.attack(SEASON, user, kind, f"{kind}-{i}", day+timedelta(seconds=i*31))
        assert not result.hit
    now = day+timedelta(minutes=25)
    assert getattr(engine.status(SEASON, user, now), kind+"_attempts") == limit
    with pytest.raises(WorldError, match="attempt limit"):
        engine.attack(SEASON, user, kind, "one-too-many", now)
    assert not reconcile(store, SEASON)["pve_attempt_over_cap"]
