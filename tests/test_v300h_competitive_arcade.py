"""Live competitive arcade: real interactive starts, no practice conversion."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timedelta,timezone

import pytest

from snowfall.db.store import Store
from snowfall.platform import official_arcade as comp
from snowfall.platform import prize_centre
from snowfall.platform.arcade_hub import _engine, ArcadeHubEngine, GAMES
from snowfall.platform.gallery_arcade import install_gallery_schema
from snowfall.platform.safecracker_arcade import install_safe_schema
from snowfall.platform.snowman_arcade import install_snowman_schema
from snowfall.platform.catch_arcade import install_catch_schema
from snowfall.platform.trivia_arcade import install_trivia_schema

START=datetime(2026,12,25,tzinfo=timezone.utc)
SEASON="test-interactive-official"


@pytest.fixture
def game(tmp_path):
    s=Store(tmp_path/"competition.sqlite")
    s.initialize()
    s.ensure_season(SEASON,START)
    s.register(SEASON,1,"Player","Chicago",START-timedelta(days=1))
    s.register(SEASON,2,"Rival","Detroit",START-timedelta(days=1))
    s.transition(SEASON,99,"start",START,"Test start")
    with s.connect() as con:
        for install in (install_gallery_schema,install_safe_schema,install_snowman_schema,install_catch_schema,install_trivia_schema):
            install(con)
        con.execute("CREATE TABLE snowfall_identity_links(player_id INTEGER,provider TEXT,subject TEXT)")
    return s


@pytest.mark.parametrize("mode",list(comp.TABLES))
def test_real_engine_three_starts_and_no_conversion(game,mode):
    engine=_engine(mode,game,SEASON)
    prior=engine.start(1,now=START)
    assert not prior["competitive"]
    with game.connect() as con:
        comp.install(con,SEASON,START)
        comp.install(con,SEASON,START)
    table=comp.TABLES[mode]
    for attempt,score in enumerate((35,89,51),1):
        now=START+timedelta(minutes=attempt)
        one=engine.start(1,now=now,competitive=True)
        assert one["competitive"] and one["session_id"]!=prior["session_id"]
        assert engine.start(1,now=now,competitive=True)["session_id"]==one["session_id"]
        with game.connect() as con:
            assert comp.attempts(con,table,SEASON,1,1)==attempt
            # Completed fixtures; never accept client-provided scores.
            con.execute("UPDATE "+table+" SET status='finished',score=?,finished_at_utc=? WHERE session_id=?",
                        (score,now.isoformat(),one["session_id"]))
    with pytest.raises(ValueError,match="three competitive attempts"):
        engine.start(1,now=START+timedelta(minutes=5),competitive=True)
    with game.connect() as con:
        assert not comp.ranked(con.execute("SELECT * FROM "+table+" WHERE session_id=?",(prior["session_id"],)).fetchone())
        assert prize_centre._metric(con,SEASON,"arcade",1)[1][0]==89
        assert prize_centre._metric(con,SEASON,"arcade",0)[1][0]==89
        assert not con.execute("SELECT 1 FROM score_ledger").fetchone()
    hub=ArcadeHubEngine(game,SEASON,env={g[5]:"1" for g in GAMES},competitive=True).overview(1,now=START+timedelta(minutes=6))
    card=next(m for m in hub["modes"] if m["key"]==mode)
    assert card["attempts_remaining"]==0 and card["today_best"]==89 and not card["can_start"]
    assert engine.start(1,now=START+timedelta(days=1),competitive=True)["competitive"]


def test_parallel_start_reuses_one_slot(game):
    with game.connect() as con:
        comp.install(con,SEASON,START)
    def start(_):
        return _engine("gallery",game,SEASON).start(1,now=START,competitive=True)["session_id"]
    with ThreadPoolExecutor(max_workers=4) as pool:
        assert len(set(pool.map(start,range(4))))==1
    with game.connect() as con:
        assert comp.attempts(con,comp.TABLES["gallery"],SEASON,1,1)==1


def test_combined_best_and_deadline(game):
    with game.connect() as con:
        comp.install(con,SEASON,START)
    for mode,score in (("gallery",95),("safe",82),("trivia",100)):
        view=_engine(mode,game,SEASON).start(1,now=START,competitive=True)
        with game.connect() as con:
            finished=START+timedelta(days=1 if mode=="trivia" else 0,minutes=2)
            con.execute("UPDATE "+comp.TABLES[mode]+" SET status='finished',score=?,finished_at_utc=? WHERE session_id=?",
                        (score,finished.isoformat(),view["session_id"]))
    with game.connect() as con:
        assert prize_centre._metric(con,SEASON,"arcade",0)[1][0]==177
    assert comp.board(game,SEASON,"all",True,(),START+timedelta(hours=1))["players"][0]["best"]==177
