"""Fixed official lifecycle using a disposable SQLite fixture."""
from datetime import timedelta
from pathlib import Path

import pytest

from snowfall.db.store import Store
from snowfall.platform import official_event as event, prize_centre as prizes


def test_official_fixed_clock_and_no_reset(tmp_path):
    store = Store(tmp_path/"event.sqlite3")
    store.initialize()
    season = "snowfall-2026"
    store.ensure_season(season,event.START)
    store.register(season,101,"Tester","Chicago",event.START-timedelta(days=1))
    prizes.provision(store,season)
    start = {"action":"start","confirmation":"START OFFICIAL EVENT",
             "reason":"Host approved official start"}
    with pytest.raises(ValueError,match="scheduled event"):
        event.change(store,season,99,start,now=event.START-timedelta(seconds=1))
    with pytest.raises(ValueError,match="Publish"):
        event.change(store,season,99,start,now=event.START)
    prizes.change(store,season,frozenset(),"99",{
        "action":"publish","revision":0,"reason":"Confirm test prize catalogue"},
        now=event.START-timedelta(days=1))
    assert event.change(store,season,99,start,now=event.START+timedelta(hours=1))["day"]==1
    assert store.season(season).started_at == event.START
    assert store.season(season).projected_end(event.START+timedelta(hours=1))==event.END
    assert len(store.registrations(season))==1
    with pytest.raises(ValueError):
        event.change(store,season,99,start,now=event.START+timedelta(hours=2))
    with pytest.raises(ValueError):
        event.change(store,season,99,{**start,"action":"reset"},now=event.START+timedelta(hours=2))
    finalize={"action":"finalize","confirmation":"FINALIZE OFFICIAL EVENT",
              "reason":"Close verified seven-day event"}
    with pytest.raises(ValueError,match="closes"):
        event.change(store,season,99,finalize,now=event.END-timedelta(seconds=1))
    assert event.status(store,season,now=event.END)["phase"]=="closed"
    assert event.change(store,season,99,finalize,now=event.END)["phase"]=="finalized"
    assert store.season(season).finalized_at==event.END


def test_official_schedule_and_shell():
    event.verify_schedule((event.START,None,None,0,None,0))
    for row in ((event.START,None,None,0,None,1),
                (event.START,event.START+timedelta(minutes=1),None,0,None,0),
                (event.START,event.START,event.START,0,None,0)):
        with pytest.raises(ValueError):
            event.verify_schedule(row)
    source = Path(__file__).resolve().parents[1]/"src/snowfall/platform/static/index.html"
    html=event.official_shell(source.read_text(encoding="utf-8"))
    assert "STAGING PLAYGROUND" not in html
    assert "QA · NO PRIZES" not in html
    assert 'href="/#prizes"' in html
    assert 'id="dailyTracker"' in html and 'id="wirePaper"' in html
