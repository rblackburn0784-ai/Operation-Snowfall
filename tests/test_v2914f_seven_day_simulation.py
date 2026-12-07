"""Seven-day persistent simulation. No live credentials, database or Discord calls."""
from datetime import timedelta
from random import Random

import pytest

from test_v2910_adventure import game, NOW, view, move  # noqa: F401
from snowfall.platform.adventure_cases import CONTENT as CASE_CONTENT
from snowfall.platform.adventure_encounters import CONTENT as ENCOUNTER_CONTENT
from snowfall.platform.adventure_npcs import PEOPLE
from snowfall.platform.adventure_npc_quests import QUESTS
from snowfall.platform.adventure_rumours import RUMOURS
from snowfall.platform.adventure_trails import TRAILS
from snowfall.platform.adventure import adventure_and_casebook
from snowfall.services.mysteries import CASES, MysteryEngine
from snowfall.services.winter_fun import WinterFunEngine
from snowfall.services.social_arcade import SocialArcadeEngine, GAMES, SocialArcadeError
from snowfall.services.achievements import AchievementEngine
from snowfall.services.combat import CombatEngine, CombatError, DAILY_PVP_CAP
from snowfall.services.world import WorldEngine, BOSS_CAP, SIEGE_CAP


class AlwaysHit:
    def random(self):
        return 0.0


def test_seven_day_persistent_adventure_completion(game, record_property):
    """One character, no inserted rewards, public action handlers throughout."""
    now = NOW
    a = view(game)

    def step(action, target):
        nonlocal a
        a = move(game, a, action, target, now=now)
        return a

    def travel(location):
        if a["scene"]["key"] != location:
            if a["scene"]["key"] != "city":
                step("travel", "city")
            if location != "city":
                step("travel", location)

    def talk(key):
        travel(PEOPLE[key][0])
        step("npc_talk", key)
        for topic in ("local", "personal", "day"):
            step("npc_choose", topic)

    for action, target in (
        ("inspect","drawer"), ("inspect","window"), ("inspect","courier"),
        ("choose","receipt"), ("choose","leave"), ("inspect","door"),
        ("use","brass_key"), ("inspect","door"), ("inspect","parcel"),
        ("inspect","return"), ("inspect","courier"), ("choose","report"),
    ):
        step(action,target)
    assert a["complete"]
    travel("market")
    step("inspect","stall")
    travel("hotel")
    for action,target in (("inspect","directory"),("inspect","concierge"),
                          ("choose","card"),("choose","archive"),("choose","leave"),
                          ("inspect","hatch")):
        step(action,target)
    travel("archive")
    step("inspect","cabinet")
    souvenirs = {2:("station","ticket"),3:("ice_house","desk"),
                 4:("post_office","stamp"),5:("press_room","proof"),
                 6:("telegraph","tape"),7:("square","tree")}
    trail_rewards = {"cipher":("cipher_room","medal"),"safe":("safe_room","emblem"),
                     "lantern":("lantern_room","charm")}
    arcade = SocialArcadeEngine(game.store, rng=Random(2914))
    mystery = MysteryEngine(game.store)
    modes = list(GAMES)
    for day in range(1,8):
        now = NOW + timedelta(days=day-1)
        a = view(game, now=now)
        assert a["day"] == day
        assert len(a["casebook"]["chronicle"]) == day
        assert all(d["status"] == "upcoming" for d in a["casebook"]["days"][day:])
        if day in souvenirs:
            location,target = souvenirs[day]
            travel(location)
            step("inspect",target)
        case = CASES[day-1]
        location,_,_,_,_,answer,_ = CASE_CONTENT[day-1]
        travel(location)
        step("case_open","today")
        keys = [k for k, *_ in case.leads]
        for key in keys[:2]:
            step("case_search",key)
        step("case_puzzle","option_"+chr(97+answer))
        step("case_search",keys[2])
        for suspect,_ in case.suspects:
            step("case_interview",suspect)
        for key in keys[1:]:
            step("case_proof",key)
        step("case_accuse",case.culprit)
        assert a["investigation"]["solved"], f"Day {day}: mystery"
        assert mystery.snapshot(game.season,101,now).solved
        step("case_close","today")

        location,_,_,_,routes = ENCOUNTER_CONTENT[day-1]
        travel(location)
        for action,target in (("encounter_open","today"),("encounter_search","first"),
                              ("encounter_search","second"),("encounter_choose","help"),
                              ("encounter_search","task"),
                              ("encounter_finish","option_"+chr(97+routes["help"][5]))):
            step(action,target)
        assert a["encounter"]["stage"] == "complete"
        shared = WinterFunEngine(game.store).shop(game.season,101,now)
        assert shared.encounter.souvenir == a["encounter"]["souvenir"]
        step("encounter_close","today")
        secret = mystery.secret(game.season,101,"listen",f"sim-secret-{day}",now)
        assert secret.souvenir
        a = view(game,now=now)

        for key,rule in TRAILS.items():
            if rule["day"] != day:
                continue
            for clue,(location,*_) in rule["clues"].items():
                travel(location)
                step("trail_search",key+"_"+clue)
            travel(rule["lock"])
            for token in rule["answer"]:
                step("trail_input",key+"_"+token)
            step("trail_submit",key)
            room,target = trail_rewards[key]
            travel(room)
            step("inspect",target)

        for key,(_,opens,*_) in PEOPLE.items():
            if opens != day:
                continue
            talk(key)
            step("npc_choose","quest_accept")
            step("npc_choose","leave")
            travel(QUESTS[key][1])
            step("npc_quest_task",key)
            travel(PEOPLE[key][0])
            step("npc_talk",key)
            step("npc_choose","quest_finish")
            step("npc_choose","rumour")
            step("npc_choose","leave")
            travel(RUMOURS[key][2])
            step("npc_rumour_search",key)
        if day == 2:
            for key in ("market_trader","florist","concierge"):
                talk(key)
                step("npc_choose","leave")

        # Two runs per classic game across first five days. Use offered
        # choices, never the sealed answers: completion, not perfect scores.
        if day <= len(modes):
            mode = modes[day-1]
            assert arcade.lobby(game.season,101,now).record(mode).attempts_today == 0
            for run_no in range(2):
                session = arcade.begin(game.season,101,mode,now)
                assert arcade.begin(game.season,101,mode,now).session_id == session.session_id
                with pytest.raises(SocialArcadeError):
                    arcade.session(game.season,102,session.session_id,now)
                while not session.finished:
                    args = (game.season,101,session.session_id,session.step,
                            session.current.choices[0],f"sim-arcade-{day}-{run_no}-{session.step}",now)
                    outcome = arcade.move(*args)
                    assert arcade.move(*args).repeated
                    session = outcome.session
            assert arcade.lobby(game.season,101,now).record(mode).attempts_today == 2

        a = view(game,now=now)
        book = a["casebook"]
        assert book["progress"]["mysteries"]["done"] == day
        assert book["progress"]["encounters"]["done"] == day
        assert sum(bool(row.get("secret")) for row in book["days"]) == day
        assert len(book["collectibles"]) == len({row["key"] for row in book["collectibles"]})
        assert not view(game,102,now=now)["casebook"]["collectibles"]
        record_property(f"day_{day}_collectibles",len(book["collectibles"]))
        record_property(f"day_{day}_milestones",book["milestones"]["earned"])
        print(f"SIM DAY {day}: mysteries={day} encounters={day} secrets={day} collectibles={len(book['collectibles'])}")

    assert book["progress"]["collectibles"] == {"done":39,"total":39}
    assert book["progress"]["trails"]["done"] == 3
    assert sum(row["category"]=="npc_quest" for row in book["collectibles"]) == 12
    assert len(book["rumours"]) == 12 and all(row["found"] for row in book["rumours"])
    assert book["milestones"]["earned"] == 21, [row["key"] for row in book["milestones"]["items"] if not row["unlocked"]]
    assert book["milestones"]["hidden_remaining"] == 0
    cabinet = AchievementEngine(game.store).cabinet(game.season,101)
    assert len(cabinet.trophies)+book["milestones"]["total"] == 37
    adventure, archive = adventure_and_casebook(game.store,game.season,101,NOW+timedelta(days=8))
    assert adventure is None and len(archive["chronicle"]) == 7
    assert archive["progress"]["collectibles"]["done"] == 39
    with game.store.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM prize_awards").fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM score_ledger").fetchone()[0] == 0


def test_seven_day_combat_reset_and_shared_world(game, record_property):
    game.store.register(game.season,103,"Rival","Detroit",NOW)
    combat = CombatEngine(game.store,rng=AlwaysHit())
    world = WorldEngine(game.store,rng=AlwaysHit())
    for day in range(1,8):
        now = NOW + timedelta(days=day-1)
        start = combat.snapshot(game.season,101,now)
        assert start.day == day and start.today_pvp == 0
        before = world.status(game.season,101,now)
        assert before.day == day and before.boss_attempts == before.siege_attempts == 0
        combat.ready(game.season,103,now)
        hit = combat.throw(game.season,101,103,"standard",f"sim-hit-{day}",now)
        assert hit.hit and hit.day == day
        assert combat.throw(game.season,101,103,"standard",f"sim-hit-{day}",now).repeated
        with pytest.raises(CombatError,match="cooldown"):
            combat.throw(game.season,101,103,"standard",f"sim-fast-{day}",now)
        after = combat.snapshot(game.season,101,now)
        assert after.snowballs == start.snowballs-1
        regenerated = combat.snapshot(game.season,101,now+timedelta(minutes=21))
        assert regenerated.snowballs >= after.snowballs+1
        for kind,minutes in (("boss",22),("siege",23)):
            t = now+timedelta(minutes=minutes)
            result = world.attack(game.season,101,kind,f"sim-{kind}-{day}",t)
            assert result.day == day and result.hit
            assert world.attack(game.season,101,kind,f"sim-{kind}-{day}",t).repeated
        end = world.status(game.season,101,now+timedelta(minutes=24))
        assert end.boss_attempts == end.siege_attempts == 1
        assert end.boss_points <= BOSS_CAP and end.siege_points <= SIEGE_CAP
        assert combat.snapshot(game.season,101,now+timedelta(minutes=24)).today_pvp <= DAILY_PVP_CAP
        points = combat.ledger_total(game.season,101,day)
        assert points > 0
        record_property(f"day_{day}_points",points)
        print(f"SIM COMBAT DAY {day}: points={points} boss={end.boss_hp} siege={end.siege_hp}")
    closed = NOW+timedelta(days=8)
    assert combat.ledger_total(game.season,101) == sum(combat.ledger_total(game.season,101,d) for d in range(1,8))
    assert any(row[3]==101 for row in combat.leaderboard(game.season))
    assert len(world.standings(game.season,closed)) == 6
    cabinet = AchievementEngine(game.store).cabinet(game.season,101)
    assert cabinet.records.active_days == 7
    assert next(t for t in cabinet.trophies if t.key=="seven_days").unlocked
    with pytest.raises(CombatError):
        combat.throw(game.season,101,103,"standard","sim-closed",closed)
    with game.store.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM prize_awards").fetchone()[0] == 0
