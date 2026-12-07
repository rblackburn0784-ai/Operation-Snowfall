"""Seven-day persistent simulation. No live credentials, database or Discord calls."""
from datetime import timedelta
from random import Random

import pytest

from test_v2910_adventure import NOW, view, move, game as adventure_fixture

# Alias the imported fixture to keep pytest discovery without shadowing a module name.
game = adventure_fixture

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
    assert adventure["phase"] == "closed" and adventure["day"] is None
    assert adventure["casebook"] == archive and len(archive["chronicle"]) == 7
    with pytest.raises(ValueError,match="live"):
        move(game,adventure,"inspect","stall",now=NOW+timedelta(days=8))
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
        with game.store.connect() as con:
            points = con.execute("SELECT COALESCE(SUM(points),0) FROM score_ledger WHERE season_key=? AND player_id=? AND day=?", (game.season,101,day)).fetchone()[0]
        assert combat.ledger_total(game.season,101,day) == combat.snapshot(game.season,101,now+timedelta(minutes=24)).today_pvp
        assert points > 0
        record_property(f"day_{day}_points",points)
        print(f"SIM COMBAT DAY {day}: points={points} boss={end.boss_hp} siege={end.siege_hp}")
    closed = NOW+timedelta(days=8)
    with game.store.connect() as con:
        totals = con.execute("SELECT day,SUM(points) FROM score_ledger WHERE season_key=? AND player_id=? GROUP BY day ORDER BY day", (game.season,101)).fetchall()
    assert [r[0] for r in totals] == list(range(1,8))
    assert combat.ledger_total(game.season,101) == sum(r[1] for r in totals)
    assert any(row[2]==101 and row[3]==combat.ledger_total(game.season,101) for row in combat.leaderboard(game.season))
    assert len(world.standings(game.season,closed)) == 6
    cabinet = AchievementEngine(game.store).cabinet(game.season,101)
    assert cabinet.records.active_days == 7
    assert next(t for t in cabinet.trophies if t.key=="seven_days").unlocked
    with pytest.raises(CombatError):
        combat.throw(game.season,101,103,"standard","sim-closed",closed)
    with game.store.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM prize_awards").fetchone()[0] == 0


def test_seven_day_legacy_trophies_and_dry_prize_snapshot(game, record_property):
    """Earn the legacy trophies through real engine operations, not seeded ledger rows."""
    from snowfall.services.economy import EconomyEngine
    from snowfall.platform.game import SharedGame
    from snowfall.ops import capture_final_awards, award_csv, reconcile, OperationsError

    class GiftRoll:
        value = .995
        def random(self):
            return self.value

    store, season = game.store, game.season
    for user in range(201,209):
        store.register(season,user,f"Rival{user}","Detroit",NOW)
    for user in range(301,304):
        store.register(season,user,f"Helper{user}","Chicago",NOW)
    combat = CombatEngine(store,rng=AlwaysHit())
    world = WorldEngine(store,rng=AlwaysHit())
    rolls = GiftRoll()
    economy = EconomyEngine(store,rng=rolls)
    web = SharedGame(store,season)
    shop = WinterFunEngine(store)
    for day in range(1,8):
        now = NOW+timedelta(days=day-1)
        assert all(not q.claimed for q in economy.quests(season,101,now))
        # Three legal supporting hits trigger the anti-camping shield.
        # The main player waits for its expiry before finishing the target.
        ko_target = 200+day if day <= 3 else None
        if ko_target:
            combat.ready(season,ko_target,now)
            for i,helper in enumerate(range(301,304)):
                combat.throw(season,helper,ko_target,"power",f"sim-soften-{day}-{helper}",now+timedelta(minutes=i))
            with pytest.raises(CombatError,match="shield"):
                combat.throw(season,101,ko_target,"power",f"sim-shield-{day}",now+timedelta(minutes=3))
            result = combat.throw(season,101,ko_target,"power",f"sim-ko-{day}",now+timedelta(minutes=18))
            assert result.knocked_out
        rivals = [201+((day-1)*4+i)%8 for i in range(8)]
        rivals = [r for r in rivals if r != ko_target][:4]
        for i,rival in enumerate(rivals):
            t = now+timedelta(minutes=40+21*i)
            combat.ready(season,rival,t)
            assert combat.throw(season,101,rival,"standard",f"sim-trophy-{day}-{i}",t).hit
        for i,kind in enumerate(["boss"]*4+["siege"]*2):
            t = now+timedelta(minutes=130+21*i)
            assert world.attack(season,101,kind,f"sim-trophy-{day}-{kind}-{i}",t).hit
        t = now+timedelta(hours=5)
        quests = economy.quests(season,101,t)
        assert all(q.progress >= q.target for q in quests)
        for q in quests:
            economy.claim_quest(season,101,q.key,t)
            assert economy.claim_quest(season,101,q.key,t).repeated
        rolls.value = .995 if day == 1 else .5
        gift = economy.present(season,101,f"sim-gift-{day}",t)
        assert gift.actual_reward == ("golden" if day == 1 else "cocoa")
        assert economy.present(season,101,f"sim-gift-{day}",t).repeated
        # Receive one legitimate rival hit so cocoa restores actual warmth.
        combat.ready(season,101,t)
        assert combat.throw(season,208,101,"quick",f"sim-cocoa-warmth-{day}",t).hit
        economy.use(season,101,"cocoa",f"sim-cocoa-{day}",t)
        progress = web.progress(101,now=t)
        assert progress["score"] == combat.ledger_total(season,101)
        assert progress["inventory"] == economy.inventory(season,101,t).quantities
        assert progress["boss_hp"] == world.status(season,101,t).boss_hp
        record_property(f"day_{day}_trophies",AchievementEngine(store).cabinet(season,101).unlocked_count)
    t = NOW+timedelta(days=6,hours=6)
    for key in ("ice_frame","snow_trail","goggles","midnight_banner","noir_detective"):
        shop.buy(season,101,key,"sim-buy-"+key,t)
        shop.equip(season,101,key,t)
    cabinet = AchievementEngine(store).cabinet(season,101)
    missing = [x.key for x in cabinet.trophies if not x.unlocked]
    assert cabinet.unlocked_count == 16, missing
    record_property("legacy_trophies",cabinet.unlocked_count)
    assert reconcile(store,season)["ok"]
    with pytest.raises(OperationsError,match="finalized"):
        capture_final_awards(store,season,900,t)
    # Only this temporary SQLite file receives simulated award rows.
    closed = NOW+timedelta(days=8)
    store.transition(season,900,"finalize",closed,"Isolated simulation only")
    awards = capture_final_awards(store,season,900,closed)
    assert len(awards)==3 and [row["place"] for row in awards]==[1,2,3]
    assert all(row["status"]=="pending" for row in awards)
    assert awards == capture_final_awards(store,season,900,closed)
    assert "Awaiting Kat's prize assignment" in award_csv(awards).decode("utf-8-sig")
    assert all(row["points"]==combat.ledger_total(season,row["discord_user_id"]) for row in awards)
    print("SIM LEGACY: 16/16 trophies; three pending fictional prize records; zero payouts")


def test_simulation_pause_resume_restart_and_reconnection(game):
    from snowfall.platform.game import SharedGame
    from snowfall.platform.qa_lifecycle import apply_qa_lifecycle, CONFIRMATIONS

    web = SharedGame(game.store,game.season)
    a = move(game,view(game),"inspect","drawer")
    later = NOW+timedelta(hours=1)
    game.store.transition(game.season,900,"pause",later,"Isolated pause test")
    paused = later+timedelta(days=2)
    assert web.me(101,now=paused)["phase"] == "paused"
    with pytest.raises(ValueError):
        move(game,a,"inspect","window",now=paused)
    game.store.transition(game.season,900,"resume",paused,"Isolated resume test")
    assert web.me(101,now=paused)["day"] == 1
    reconnect = view(game,now=paused)
    assert reconnect["epoch"] == a["epoch"] and reconnect["revision"] == a["revision"]
    assert reconnect["inventory"] == a["inventory"]
    args = dict(actor_id=900,action="restart",confirmation=CONFIRMATIONS["restart"],
                reason="Isolated full simulation restart",request_id="sim-restart-00001",now=paused)
    result = apply_qa_lifecycle(game,**args)
    assert result["gameplay_reset"] and result["accounts_preserved"]
    assert apply_qa_lifecycle(game,**args)["replayed"]
    assert web.me(101,now=paused)["registered"]
    fresh = view(game,now=paused)
    assert fresh["epoch"] != a["epoch"] and not fresh["inventory"]
    with pytest.raises(ValueError,match="reset"):
        move(game,a,"inspect","window",now=paused)
