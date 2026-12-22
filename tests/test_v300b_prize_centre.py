"""Prize plan logic uses disposable event records, not real player data."""
from datetime import datetime, timedelta, timezone

import pytest

from snowfall.db.store import Store
from snowfall.platform import prize_centre as prizes

START = datetime(2026,12,25,tzinfo=timezone.utc)
SEASON = "prize-test"
STAFF = frozenset({"123456789012345678"})


@pytest.fixture
def store(tmp_path):
    db = Store(tmp_path/"prizes.sqlite3")
    db.initialize()
    db.ensure_season(SEASON,START)
    for player,name,city in ((1,"Staff","Chicago"),(2,"Alpha","Chicago"),
                             (3,"Bravo","New York"),(4,"Charlie","Detroit"),
                             (5,"Delta","Chicago"),(6,"Flagged","Chicago")):
        db.register(SEASON,player,name,city,START-timedelta(days=1))
    with db.connect() as con:
        con.execute("CREATE TABLE snowfall_identity_links(player_id INTEGER,provider TEXT,subject TEXT)")
        con.execute("INSERT INTO snowfall_identity_links VALUES(1,'discord',?)", (next(iter(STAFF)),))
        con.execute("UPDATE players SET review_state='flagged' WHERE discord_user_id=6")
    prizes.provision(db,SEASON)
    return db


def change(db,action,rev,now=None,**kwargs):
    return prizes.change(db,SEASON,STAFF,next(iter(STAFF)),
                         {"action":action,"revision":rev,"reason":"Test verified prize change",**kwargs},
                         now=now or START-timedelta(days=1))


def test_draft_publish_sponsors_and_revision(store):
    assert prizes.view(store,SEASON,STAFF)["awards"] == []
    draft = prizes.view(store,SEASON,STAFF,staff=True)
    assert len(draft["awards"]) == 16 and draft["credits"] == 75
    change(store,"publish",0)
    with pytest.raises(prizes.PrizeError,match="refresh"):
        change(store,"sponsor",0,donor="Guest",credits=5)
    change(store,"sponsor",1,donor="Guest",credits=5,gifts=["1 gift"])
    public = prizes.view(store,SEASON,STAFF)
    assert public["credits"] == 80 and "audit" not in public
    assert public["sponsors"][0]["award_id"] == ""
    change(store,"allocate",2,sponsor_id=public["sponsors"][0]["id"],award_id="day-1")
    assert prizes.view(store,SEASON,STAFF)["sponsors"][0]["award_id"] == "day-1"
    prizes.provision(store,SEASON)
    assert prizes.view(store,SEASON,STAFF,staff=True)["revision"] == 3
    with pytest.raises(prizes.PrizeError,match="descriptions"):
        change(store,"sponsor",3,donor="Guest",credits=0,gifts=["https://example.com/private"])


def test_podium_excludes_staff_flagged_and_passes_city_down(store,monkeypatch):
    change(store,"publish",0)
    with pytest.raises(prizes.PrizeError,match="closes"):
        change(store,"lock",1,award_id="overall-1")
    store.transition(SEASON,99,"start",START,"Test kickoff")
    with store.connect() as con:
        for player,points,city in ((1,900,"Chicago"),(2,80,"Chicago"),(3,70,"New York"),
                                   (4,60,"Detroit"),(5,50,"Chicago"),(6,999,"Chicago")):
            con.execute("""INSERT INTO score_ledger(season_key,day,player_id,city,category,points,
                           source_key,created_at_utc) VALUES(?,?,?,?,?,?,?,?)""",
                        (SEASON,1,player,city,"admin_adjustment",points,"test:"+str(player),START.isoformat()))
    final = START+timedelta(days=7)
    store.transition(SEASON,99,"finalize",final,"Test close")
    monkeypatch.setattr(prizes,"_reconcile",lambda con,season:{"ok":False})
    with pytest.raises(prizes.PrizeError,match="reconciliation"):
        change(store,"lock",1,now=final,award_id="overall-1")
    monkeypatch.setattr(prizes,"_reconcile",lambda con,season:{"ok":True})
    with pytest.raises(prizes.PrizeError,match="podium"):
        change(store,"lock",1,now=final,award_id="city-chicago")
    change(store,"lock",1,now=final,award_id="overall-1")
    change(store,"lock",2,now=final,award_id="city-chicago")
    result = prizes.view(store,SEASON,STAFF,staff=True,now=final)
    items = {a["id"]:a for a in result["awards"]}
    assert [items["overall-"+str(i)]["winner"]["name"] for i in (1,2,3)] == ["Alpha","Bravo","Charlie"]
    assert items["city-chicago"]["winner"]["name"] == "Delta"
    change(store,"approve",3,now=final,award_id="city-chicago")
    change(store,"paid",4,now=final,award_id="city-chicago")
    public = prizes.view(store,SEASON,STAFF,now=final)
    winner = next(a for a in public["awards"] if a["id"]=="city-chicago")
    assert winner["status"] == "paid" and "player_id" not in winner["winner"]
    with pytest.raises(prizes.PrizeError,match="freeze"):
        change(store,"edit",5,now=final,award_id="city-chicago",title="Changed",credits=1)


def test_daily_lock_uses_effective_event_day(store,monkeypatch):
    change(store,"publish",0)
    store.transition(SEASON,99,"start",START,"Test kickoff")
    monkeypatch.setattr(prizes,"_reconcile",lambda con,season:{"ok":True})
    with pytest.raises(prizes.PrizeError,match="closes"):
        change(store,"lock",1,now=START+timedelta(hours=23),award_id="day-1")
    change(store,"lock",1,now=START+timedelta(days=1),award_id="day-1")
    item=next(a for a in prizes.view(store,SEASON,STAFF,staff=True)["awards"] if a["id"]=="day-1")
    assert item["status"]=="unawarded"


def test_arcade_best_per_mode_and_detective_time(store):
    with store.connect() as con:
        for key,player,mode,attempt,score,status,day in (
                ("a",2,"gallery",1,90,"finished",2),("b",2,"gallery",2,100,"finished",2),
                ("c",2,"safe",1,60,"finished",2),("d",2,"trivia",1,100,"active",2),
                ("e",3,"gallery",1,99,"finished",2),("f",3,"safe",1,50,"finished",2),
                ("g",3,"trivia",1,100,"finished",1)):
            con.execute("""INSERT INTO social_arcade_runs(session_id,season_key,discord_user_id,day,
                mode,attempt,puzzles_json,score,status,started_at_utc,finished_at_utc)
                VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
                        (key,SEASON,player,day,mode,attempt,"[]",score,status,START.isoformat(),
                         (START+timedelta(minutes=attempt)).isoformat() if status=="finished" else None))
        for key,player,minutes,correct in (("x",2,10,0),("y",2,20,1),("z",3,15,1)):
            con.execute("""INSERT INTO mystery_guesses(interaction_id,season_key,discord_user_id,
                day,suspect_key,correct,created_at_utc) VALUES(?,?,?,?,?,?,?)""",
                        (key,SEASON,player,3,"test",correct,(START+timedelta(minutes=minutes)).isoformat()))
        assert prizes._metric(con,SEASON,"arcade",2)[2][0]==160
        assert prizes._metric(con,SEASON,"arcade",2)[3][0]==149
        eligible=prizes._eligible(con,SEASON,STAFF)
        item=next(a for a in prizes.initial_plan()["awards"] if a["id"]=="day-3")
        assert [r["player_id"] for r in prizes._rank(con,SEASON,item,eligible)]==["3","2"]
