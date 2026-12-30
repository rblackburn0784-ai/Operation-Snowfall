from datetime import datetime, timedelta, timezone

import pytest

from snowfall.db.store import Store
from snowfall.services.economy import (
    EconomyEngine, EconomyError, FESTIVE_GIFT_SEASON, DELUXE_GIFT_TABLE,
    WARDROBE_GIFT_TABLE, festive_reward, gift_description,
)
from snowfall.services.experience import _gift_states
from snowfall.services.economy import QuestView
from snowfall.services.winter_fun import COSMETICS, ACHIEVEMENT_COSMETICS

START = datetime(2026, 12, 25, tzinfo=timezone.utc)
SEASON = FESTIVE_GIFT_SEASON


class Fixed:
    def __init__(self, value):
        self.value = value

    def random(self):
        return self.value


@pytest.fixture
def store(tmp_path):
    s = Store(tmp_path / "gifts.sqlite")
    s.initialize()
    s.ensure_season(SEASON, START)
    for user in (1, 2):
        s.register(SEASON, user, "Player" + str(user), "Chicago", START - timedelta(days=1))
    s.transition(SEASON, 99, "start", START, "Test start")
    return s


def when(day):
    return START + timedelta(days=day-1, minutes=1)


def claims(store, day, user=1, count=3):
    with store.connect() as con:
        for key in ("throws", "rivals", "community")[:count]:
            con.execute("INSERT OR IGNORE INTO quest_claims(season_key,discord_user_id,day,quest_key,claimed_at_utc) VALUES(?,?,?,?,?)",
                        (SEASON, user, day, key, when(day).isoformat()))


def test_reward_tables():
    for day, table in ((4, DELUXE_GIFT_TABLE), (5, WARDROBE_GIFT_TABLE), (6, WARDROBE_GIFT_TABLE), (7, WARDROBE_GIFT_TABLE)):
        assert sum(w for w, _ in table) == 100
        for i, (weight, reward) in enumerate(table):
            start = sum(w for w, _ in table[:i])
            assert festive_reward((start + weight/2)/100, day) == reward
    assert all(r.startswith("cosmetic:") for _, r in WARDROBE_GIFT_TABLE)


def test_bonus_schedule_and_all_three_claims(store):
    e = EconomyEngine(store, Fixed(.25))
    claims(store, 3)
    with pytest.raises(EconomyError):
        e.present(SEASON, 1, "too-early", when(3), "bonus")
    claims(store, 5, count=2)
    q = tuple(QuestView(k, k, 1, 1, i<2) for i, k in enumerate(("throws","rivals","community")))
    assert _gift_states(store, SEASON, 1, 3, q)[1] == "Available on Day 4"
    assert _gift_states(store, SEASON, 1, 5, q)[1] == "Claim all three"
    with pytest.raises(EconomyError):
        e.present(SEASON, 1, "too-few", when(5), "bonus")
    claims(store, 5)
    q = tuple(QuestView(k, k, 1, 1, True) for k in ("throws","rivals","community"))
    assert _gift_states(store, SEASON, 1, 5, q)[1] == "Ready"
    result = e.present(SEASON, 1, "day5", when(5), "bonus")
    assert result.actual_reward.startswith("cosmetic:")
    assert _gift_states(store, SEASON, 1, 5, q)[1] == "Opened"


def test_deluxe_golden_once_and_fallback(store):
    claims(store, 4, 1)
    claims(store, 4, 2)
    e = EconomyEngine(store, Fixed(.01))
    gift = e.present(SEASON, 1, "golden-deluxe", when(4), "bonus")
    assert gift.actual_reward == "golden"
    assert e.inventory(SEASON, 1, when(4)).quantities["golden"] == 1
    assert e.present(SEASON, 1, "another-id", when(4), "bonus").repeated
    with store.connect() as con:
        e._initialize(con, SEASON, 2)
        con.execute("UPDATE player_economy SET golden_awarded=1 WHERE season_key=? AND discord_user_id=2", (SEASON,))
    fallback = e.present(SEASON, 2, "fallback", when(4), "bonus")
    assert COSMETICS[fallback.actual_reward.split(":")[1]].rarity == "Legendary"
    assert e.inventory(SEASON, 2, when(4)).quantities["golden"] == 0
    daily = EconomyEngine(store, Fixed(.999)).present(SEASON, 1, "normal-daily", when(4), "daily")
    assert daily.actual_reward == "snowflakes"


def test_wardrobe_unique_and_no_gameplay_awards(store):
    e = EconomyEngine(store, Fixed(.98))
    awarded = set()
    for day in (5, 6, 7):
        claims(store, day)
        before = e.inventory(SEASON, 1, when(day))
        gift = e.present(SEASON, 1, "wardrobe-"+str(day), when(day), "bonus")
        key = gift.actual_reward.split(":")[1]
        assert key not in awarded and key not in ACHIEVEMENT_COSMETICS
        assert COSMETICS[key].arcade_bonus == 0
        assert COSMETICS[key].name in gift_description(gift)
        awarded.add(key)
        assert e.inventory(SEASON, 1, when(day)) == before
        replay = e.present(SEASON, 1, "wardrobe-"+str(day), when(day), "bonus")
        assert replay.repeated and replay.actual_reward == gift.actual_reward
    with store.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM score_ledger").fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM cosmetic_unlocks WHERE season_key=? AND discord_user_id=1", (SEASON,)).fetchone()[0] == 3


def test_exhausted_tier_and_collection(store):
    e = EconomyEngine(store, Fixed(.99))
    claims(store, 5)
    with store.connect() as con:
        for item in COSMETICS.values():
            if item.rarity == "Legendary" and item.cost > 0 and not item.arcade_bonus:
                con.execute("INSERT INTO cosmetic_unlocks(season_key,discord_user_id,cosmetic_key,unlocked_at_utc) VALUES(?,?,?,?)",
                            (SEASON, 1, item.key, when(5).isoformat()))
    result = e.present(SEASON, 1, "tier-fallback", when(5), "bonus")
    assert COSMETICS[result.actual_reward.split(":")[1]].rarity == "Epic"
    claims(store, 6)
    with store.connect() as con:
        for item in COSMETICS.values():
            if item.cost > 0 and not item.arcade_bonus:
                con.execute("INSERT OR IGNORE INTO cosmetic_unlocks(season_key,discord_user_id,cosmetic_key,unlocked_at_utc) VALUES(?,?,?,?)",
                            (SEASON, 1, item.key, when(6).isoformat()))
    before = e.inventory(SEASON, 1, when(6))
    result = e.present(SEASON, 1, "complete", when(6), "bonus")
    assert result.actual_reward == "wardrobe_complete" and result.amount == 0
    assert e.inventory(SEASON, 1, when(6)) == before


@pytest.mark.parametrize("roll,reward", [
    (0.0,"snowballs"), (.309999,"snowballs"), (.31,"cocoa"), (.56,"mittens"),
    (.76,"fort"), (.86,"bomb"), (.899999,"bomb"), (.90,"golden"), (.999999,"golden"),
])
def test_finale_daily_gift_boundaries(roll,reward):
    assert EconomyEngine._gift_reward(roll, golden_finale=True) == reward


def test_finale_golden_boost_only_on_day_seven_and_no_rerolls(store):
    e = EconomyEngine(store, Fixed(.95))
    claims(store, 6)
    claims(store, 7)
    assert e.present(SEASON, 1, "day6-daily", when(6), "daily").reward == "bomb"
    result = e.present(SEASON, 1, "day7-daily", when(7), "daily")
    assert result.reward == result.actual_reward == "golden"
    assert e.inventory(SEASON, 1, when(7)).quantities["golden"] == 1
    replay = EconomyEngine(store, Fixed(.1)).present(SEASON, 1, "day7-retry", when(7), "daily")
    assert replay.repeated and replay.actual_reward == "golden"
    bonus = e.present(SEASON, 1, "day7-bonus", when(7), "bonus")
    assert bonus.actual_reward.startswith("cosmetic:")


def test_previous_golden_recipient_keeps_standard_odds(store):
    claims(store, 4)
    claims(store, 7)
    first = EconomyEngine(store, Fixed(.01)).present(SEASON, 1, "day4-deluxe", when(4), "bonus")
    assert first.actual_reward == "golden"
    # Even after throwing the first Golden Snowball, the seasonal gift cap remains.
    with store.connect() as con:
        EconomyEngine(store)._set_quantity(con, SEASON, 1, "golden", 0)
    result = EconomyEngine(store, Fixed(.95)).present(SEASON, 1, "day7-standard", when(7), "daily")
    assert result.reward == "bomb"
    assert EconomyEngine(store).inventory(SEASON, 1, when(7)).quantities["golden"] == 0


def test_finale_original_one_per_event_cap_is_preserved(store):
    claims(store, 4)
    claims(store, 7)
    e = EconomyEngine(store, Fixed(.999))
    first = e.present(SEASON, 1, "day4-golden", when(4), "daily")
    assert first.actual_reward == "golden"
    second = e.present(SEASON, 1, "day7-golden-capped", when(7), "daily")
    assert second.reward == "golden" and second.actual_reward == "snowflakes"
    assert e.inventory(SEASON, 1, when(7)).quantities["golden"] == 1
