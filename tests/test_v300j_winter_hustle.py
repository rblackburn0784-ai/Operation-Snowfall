from datetime import timedelta
import json

import pytest

from snowfall.db.store import Store
from snowfall.services.combat import CombatEngine
from snowfall.services import winter_hustle as h
from snowfall.platform.arcade_hub import _engine
from snowfall.platform import official_arcade
from snowfall.platform.adventure import _ensure, _load
from snowfall.platform.gallery_arcade import install_gallery_schema
from snowfall.platform.safecracker_arcade import install_safe_schema
from snowfall.platform.snowman_arcade import install_snowman_schema
from snowfall.platform.catch_arcade import install_catch_schema
from snowfall.platform.trivia_arcade import install_trivia_schema

D2 = h.ACTIVATION
D3 = D2 + timedelta(days=1)
SEC = timedelta(seconds=1)


@pytest.fixture
def store(tmp_path):
    s = Store(tmp_path/"hustle.sqlite")
    s.initialize()
    s.ensure_season(h.SEASON,h.START)
    s.register(h.SEASON,1,"Player","Chicago",h.START-timedelta(days=1))
    s.register(h.SEASON,2,"Rival","Detroit",h.START-timedelta(days=1))
    s.transition(h.SEASON,99,"start",h.START,"Test start")
    with s.connect() as con:
        for install in (install_gallery_schema,install_safe_schema,install_snowman_schema,
                        install_catch_schema,install_trivia_schema):
            install(con)
        official_arcade.install(con,h.SEASON,h.START)
    return s


def finish(s, mode, when, score, competitive=True):
    engine = _engine(mode,s,h.SEASON)
    run = engine.start(1,now=when,competitive=competitive)
    with s.connect() as con:
        con.execute("UPDATE "+official_arcade.TABLES[mode]+" SET status='finished',score=?,finished_at_utc=? WHERE session_id=?",
                    (score,when.isoformat(),run["session_id"]))


def test_day_one_unchanged_and_day_two_no_backfill(store):
    finish(store,"gallery",h.START+timedelta(minutes=1),100)
    with store.connect() as con:
        assert not h.active(con,h.SEASON,D2-SEC)
        assert h.status(con,h.SEASON,1,D2-SEC)["interval_seconds"] == 1200
        assert h.active(con,h.SEASON,D2)
        assert h.status(con,h.SEASON,1,D2)["reduction_seconds"] == 0
        assert not h.active(con,"web-qa-2026",D2)
        con.execute("UPDATE player_resources SET snowballs=0,warmth=50,snowball_regen_at=?,warmth_regen_at=? WHERE season_key=? AND discord_user_id=1",
                    ((D2-10*SEC).isoformat(),(D2-10*SEC).isoformat(),h.SEASON))
    snapshot=CombatEngine(store).snapshot(h.SEASON,1,D2)
    assert snapshot.snowballs == 0 and snapshot.warmth == 50
    assert snapshot.next_snowball_at == snapshot.next_warmth_at == D2+1190*SEC


def test_distinct_daily_rewards_no_practice_or_replays(store):
    now = D2+timedelta(minutes=1)
    finish(store,"gallery",now,20)
    finish(store,"gallery",now+SEC,80)
    finish(store,"gallery",now+2*SEC,100)
    finish(store,"safe",now,0)
    finish(store,"snowman",now,100,competitive=False)
    with store.connect() as con:
        con.execute("INSERT INTO mystery_guesses(interaction_id,season_key,discord_user_id,day,suspect_key,correct,created_at_utc) VALUES(?,?,?,?,?,?,?)",
                    ("mystery-test",h.SEASON,1,2,"suspect",1,now.isoformat()))
        con.execute("INSERT INTO encounter_events(interaction_id,season_key,discord_user_id,day,souvenir,choice,encountered_at_utc) VALUES(?,?,?,?,?,?,?)",
                    ("encounter-test",h.SEASON,1,2,"souvenir","choice",now.isoformat()))
        _ensure(con)
        _,_,state,_,_=_load(con,h.SEASON,1,create=True)
        state["case_notes"]={"2":{"puzzle":True,"puzzle_solved_at":now.isoformat()}}
        con.execute("UPDATE web_adventure_progress SET state_json=? WHERE season_key=? AND player_id=1",
                    (json.dumps(state),h.SEASON))
        assert h.status(con,h.SEASON,1,now+3*SEC)["reduction_seconds"] == 180
        assert h.status(con,h.SEASON,2,now+3*SEC)["reduction_seconds"] == 0
        assert h.status(con,h.SEASON,1,D3)["reduction_seconds"] == 0
    for mode in ("safe","snowman","catch","trivia"):
        finish(store,mode,now+10*SEC,90)
    with store.connect() as con:
        status=h.status(con,h.SEASON,1,now+11*SEC)
        assert status["reduction_seconds"] == 300 and status["interval_seconds"] == 900
        assert h.status(con,h.SEASON,1,now+11*SEC) == status


def test_piecewise_rate_and_midnight_reset():
    reward = D2+600*SEC
    changes = [(D2,1200),(reward,900),(D3,1200)]
    assert h.advance(0,12,D2,reward,changes) == (0,D2,D2+1050*SEC)
    assert h.advance(0,12,D2,D2+1049*SEC,changes)[0] == 0
    count,anchor,due=h.advance(0,12,D2,D2+1050*SEC,changes)
    assert (count,anchor,due) == (1,D2+1050*SEC,D2+1950*SEC)
    assert h.advance(count,12,anchor,D2+1050*SEC,changes)==(count,anchor,due)
    # Half a 15-minute tick before midnight, remaining half at 20 minutes.
    assert h.advance(0,12,D3-450*SEC,D3,changes) == (0,D3-450*SEC,D3+600*SEC)
    assert h.advance(11,12,D2,D2+2000*SEC,changes)==(12,D2+2000*SEC,None)


def test_earned_rate_is_used_by_actual_combat_snapshot(store):
    now = D2+10*SEC
    finish(store,"gallery",now,90)
    with store.connect() as con:
        con.execute("UPDATE player_resources SET snowballs=1,warmth=50,snowball_regen_at=?,warmth_regen_at=? WHERE season_key=? AND discord_user_id=1",
                    (now.isoformat(),now.isoformat(),h.SEASON))
    combat=CombatEngine(store)
    view=combat.snapshot(h.SEASON,1,now)
    assert view.next_snowball_at == now+1140*SEC
    assert view.next_warmth_at == now+1200*SEC
    assert combat.snapshot(h.SEASON,1,now+1139*SEC).snowballs==1
    assert combat.snapshot(h.SEASON,1,now+1140*SEC).snowballs==2
    assert combat.snapshot(h.SEASON,1,now+1140*SEC).snowballs==2


def test_official_wire_and_community_use_validated_new_arcade_records(store):
    from snowfall.platform.game import SharedGame
    from snowfall.platform.wire_view import wire_view
    from snowfall.platform.community_view import community_view

    now = h.START + timedelta(minutes=5)
    finish(store,"gallery",now,80)
    finish(store,"safe",now,0)
    finish(store,"snowman",now,100,competitive=False)
    finish(store,"trivia",D2+SEC,90)
    # Old classic results must not appear, even if they belong to this season.
    with store.connect() as con:
        con.execute("""INSERT INTO social_arcade_runs
            (session_id,season_key,discord_user_id,day,mode,attempt,puzzles_json,score,status,started_at_utc,finished_at_utc)
            VALUES(?,?,?,?,?,?,?,?,'finished',?,?)""",
            ("old-run",h.SEASON,1,1,"gallery",1,"[]",100,now.isoformat(),now.isoformat()))
        assert official_arcade.completed_by_city(con,h.SEASON,1) == {"Chicago": (2, now.isoformat())}
    game = SharedGame(store,h.SEASON,official_arcade=True)
    edition = wire_view(game,day=1,now=now+SEC)
    detail = next(row["detail"] for row in edition["headlines"] if row["key"]=="community")
    assert "2 competitive arcade runs completed" in detail
    community = community_view(game,now=now+SEC)
    assert community["totals"]["arcade"]==2
    assert next(c for c in community["cities"] if c["city"]=="Chicago")["activity"]["arcade"]==2
    assert next(c for c in community["cities"] if c["city"]=="Detroit")["activity"]["arcade"]==0
    day2 = wire_view(game,day=2,now=D2+2*SEC)
    assert "1 competitive arcade runs completed" in next(row["detail"] for row in day2["headlines"] if row["key"]=="community")
    with store.connect() as con:
        con.execute("UPDATE players SET review_state='flagged' WHERE season_key=? AND discord_user_id=1",(h.SEASON,))
    assert community_view(game,now=now+SEC)["totals"]["arcade"]==0
    assert "0 competitive arcade runs completed" in next(row["detail"] for row in wire_view(game,day=1,now=now+SEC)["headlines"] if row["key"]=="community")


def test_day_two_safecracker_attempt_refresh_is_idempotent_and_preserves_scores(store):
    now = D2 + timedelta(hours=10)
    cutoff = now + timedelta(hours=1)
    safe = official_arcade.TABLES["safe"]
    gallery = official_arcade.TABLES["gallery"]
    for i, score in enumerate((0, 40, 75)):
        finish(store, "safe", now + i * SEC, score)
        finish(store, "gallery", now + i * SEC, 50)
    with store.connect() as con:
        before = official_arcade.results(con, h.SEASON, 2)
        assert official_arcade.attempts(con, safe, h.SEASON, 1, 2) == 3
        assert official_arcade.activate_safecracker_reset(con, h.SEASON, cutoff)
        assert official_arcade.safecracker_reset_at(con, safe, h.SEASON, 2) == cutoff
        assert official_arcade.attempts(con, safe, h.SEASON, 1, 2) == 0
        assert official_arcade.attempts(con, gallery, h.SEASON, 1, 2) == 3
        assert official_arcade.results(con, h.SEASON, 2) == before
        assert official_arcade.bests(before)[(1, "safe")][0] == 75
    for i, score in enumerate((20, 30, 80)):
        finish(store, "safe", cutoff + i * SEC, score)
    with store.connect() as con:
        assert official_arcade.activate_safecracker_reset(con, h.SEASON, cutoff + timedelta(minutes=5))
        assert official_arcade.safecracker_reset_at(con, safe, h.SEASON, 2) == cutoff
        assert official_arcade.attempts(con, safe, h.SEASON, 1, 2) == 3
        assert official_arcade.attempts(con, safe, h.SEASON, 2, 2) == 0
        assert official_arcade.bests(official_arcade.results(con, h.SEASON, 2))[(1, "safe")][0] == 80
        assert not official_arcade.activate_safecracker_reset(con, h.SEASON, D3)
        assert official_arcade.safecracker_reset_at(con, safe, h.SEASON, 3) is None
    with pytest.raises(ValueError, match="All three competitive attempts"):
        _engine("safe", store, h.SEASON).start(1, now=cutoff+10*SEC, competitive=True)
    finish(store, "safe", D3+SEC, 65)
    with store.connect() as con:
        assert official_arcade.attempts(con, safe, h.SEASON, 1, 3) == 1


def test_safecracker_refresh_does_not_interrupt_saved_run(store):
    now = D2 + timedelta(hours=9)
    engine = _engine("safe", store, h.SEASON)
    saved = engine.start(1, now=now, competitive=True)
    with store.connect() as con:
        assert official_arcade.activate_safecracker_reset(con, h.SEASON, now+SEC)
    resumed = engine.start(1, now=now+2*SEC, competitive=True)
    assert resumed["session_id"] == saved["session_id"]
    with store.connect() as con:
        assert official_arcade.attempts(con, official_arcade.TABLES["safe"], h.SEASON, 1, 2) == 0
