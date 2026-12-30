from datetime import timedelta

import pytest

from snowfall.db.store import Store
from snowfall.ops import reconcile
from snowfall.services.combat import CombatEngine, CombatError
from snowfall.services.finale_mobs import (
    SEASON, START, END, NAMES, MobEngine, appearance, configure, install_mobs,
    attack_profile, attack_probability,
)
from snowfall.services.winter_fun import COSMETICS, valid_equipped_slot


class Fixed:
    def random(self):
        return 0.0

    def randrange(self, a, b=None):
        return a if b is not None else 0


@pytest.fixture
def store(tmp_path):
    s = Store(tmp_path/"mobsters.sqlite")
    s.initialize()
    kickoff = START-timedelta(days=6)
    s.ensure_season(SEASON,kickoff)
    for user in (1,2):
        s.register(SEASON,user,f"Player{user}","Chicago",kickoff)
    s.transition(SEASON,99,"start",kickoff,"Finale test")
    with s.connect() as con:
        install_mobs(con)
        install_mobs(con)
    return s


def test_day_gate_and_wardrobe(store):
    e = MobEngine(store,Fixed())
    assert not e.view(SEASON,1,START-timedelta(seconds=1))["active"]
    with pytest.raises(CombatError,match="Day 7"):
        e.act(SEASON,1,"throw",0,"quick","too-early",START-timedelta(seconds=1))
    view=e.view(SEASON,1,START)
    assert len(view["mobsters"])==6
    assert [m["name"] for m in view["mobsters"]]==list(NAMES)
    assert view["mobsters"]==e.view(SEASON,2,START)["mobsters"]
    assert len({m["appearance"]["portrait"] for m in view["mobsters"]})>1
    for i in range(6):
        outfit=appearance(SEASON,i)
        assert outfit==appearance(SEASON,i)
        assert all(valid_equipped_slot(slot,key) and key in COSMETICS for slot,key in outfit.items())
        assert {"portrait","hat","coat"}<=outfit.keys()
    assert not e.view(SEASON,1,END)["active"]


def test_name_editor_and_safety_switch(store):
    names=["One","Two","Three","Four","Five","Six"]
    assert configure(store,SEASON,99,names,True,START-timedelta(hours=1))["names"]==names
    with pytest.raises(CombatError,match="unique"):
        configure(store,SEASON,99,["Same"]*6,True,START-timedelta(hours=1))
    with pytest.raises(CombatError,match="locked"):
        configure(store,SEASON,99,list(NAMES),False,START)
    configure(store,SEASON,99,names,False,START)
    engine=MobEngine(store,Fixed())
    result=engine.act(SEASON,1,"throw",0,"quick","attack",START)
    assert result["name"]=="One" and result["hit"] and not result["counter"]
    with pytest.raises(CombatError,match="disabled"):
        engine.act(SEASON,1,"patrol",0,"standard","patrol",START)
    assert reconcile(store,SEASON)["mobster_violations"]==0


def test_personal_mobsters_score_cap_and_replay(store):
    e=MobEngine(store,Fixed())
    configure(store,SEASON,99,list(NAMES),False,START)
    for i in range(6):
        t=START+timedelta(seconds=31*i)
        result=e.act(SEASON,1,"throw",i//2,"quick",f"hit-{i}",t)
        assert result["hit"] and result["points"]==10
        again=e.act(SEASON,1,"throw",i//2,"quick",f"hit-{i}",t)
        assert again["repeated"]
        if i==1:
            with pytest.raises(CombatError,match="both scoring hits"):
                e.act(SEASON,1,"throw",0,"quick","third-hit",t+timedelta(seconds=30))
    view=e.view(SEASON,1,START+timedelta(minutes=4))
    assert view["points"]==60 and view["combined_remaining"]==240
    assert view["mobsters"][0]["warmth"]==84
    assert view["mobsters"][0]["hits_remaining"]==0
    assert e.view(SEASON,2,START+timedelta(minutes=4))["mobsters"][0]["warmth"]==100
    with pytest.raises(CombatError,match="cap"):
        e.act(SEASON,1,"throw",4,"quick","extra",START+timedelta(minutes=4))
    with store.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM combat_events").fetchone()[0]==0
        assert con.execute("SELECT COUNT(*) FROM players").fetchone()[0]==2
        assert con.execute("SELECT SUM(points) FROM score_ledger WHERE category='mobster'").fetchone()[0]==60
        assert CombatEngine._score(con,SEASON,1,7)==60
    assert reconcile(store,SEASON)["ok"]


def test_combined_combat_cap(store):
    e=MobEngine(store,Fixed())
    with store.connect() as con:
        con.execute("""INSERT INTO score_ledger(season_key,day,player_id,city,category,points,source_key,created_at_utc)
        VALUES(?,7,1,'Chicago','pvp',295,'fixture',?)""",(SEASON,START.isoformat()))
    assert e.act(SEASON,1,"throw",0,"quick","last-five",START)["points"]==5
    with pytest.raises(CombatError,match="cap"):
        e.act(SEASON,1,"throw",1,"quick","over-cap",START+timedelta(minutes=1))
    with store.connect() as con:
        assert CombatEngine._score(con,SEASON,1,7)==300


def test_ambush_budget_shields_and_no_offline_damage(store):
    e=MobEngine(store,Fixed())
    for i in range(3):
        t=START+timedelta(minutes=15*i)
        result=e.act(SEASON,1,"patrol",0,"standard",f"patrol-{i}",t)
        assert result["counter"] and result["warmth_damage"]==6 and result["points"]==0
    with pytest.raises(CombatError,match="attack limit"):
        e.act(SEASON,1,"patrol",0,"standard","fourth",START+timedelta(hours=1))
    before=e.view(SEASON,2,START)
    assert before["attacks_received"]==0
    with store.connect() as con:
        con.execute("UPDATE player_resources SET shield_until=? WHERE season_key=? AND discord_user_id=2",
                    ((START+timedelta(minutes=15)).isoformat(),SEASON))
    result=e.act(SEASON,2,"patrol",0,"standard","shielded",START)
    assert not result["counter"]
    with store.connect() as con:
        con.execute("UPDATE player_resources SET warmth=11,warmth_regen_at=? WHERE season_key=? AND discord_user_id=2",
                    ((START+timedelta(minutes=16)).isoformat(),SEASON))
    result=e.act(SEASON,2,"patrol",0,"standard","low-warmth",START+timedelta(minutes=16))
    assert result["counter"] and result["warmth_damage"]==1
    assert reconcile(store,SEASON)["ok"]


class ProfileRng:
    def __init__(self, mob, roll):
        self.mob = mob
        self.roll = roll

    def random(self):
        return self.roll

    def randrange(self, a, b=None):
        return self.mob if b is None else a


@pytest.mark.parametrize("mob,retaliation,ambush,style,minimum,maximum", [
    (0,60,10,"quick",6,8),
    (1,35,25,"power",8,10),
    (2,15,50,"standard",6,10),
    (3,35,25,"quick",6,8),
    (4,35,25,"standard",6,10),
    (5,60,45,"power",8,10),
])
def test_individual_profiles_are_exposed(store,mob,retaliation,ambush,style,minimum,maximum):
    p = attack_profile(mob)
    assert p["retaliation_percent"] == retaliation
    assert p["ambush_percent"] == ambush
    assert p["style"] == style
    assert (p["min_damage"],p["max_damage"]) == (minimum,maximum)
    assert attack_probability(mob,"throw") == retaliation/100
    assert attack_probability(mob,"patrol") == ambush/100
    view = MobEngine(store).view(SEASON,1,START)["mobsters"][mob]
    assert all(view[k] == v for k,v in p.items())


@pytest.mark.parametrize("mob,action,roll,expected", [
    (0,"throw",.59,True), (0,"throw",.60,False),
    (0,"patrol",.09,True), (0,"patrol",.10,False),
    (2,"throw",.14,True), (2,"throw",.15,False),
    (2,"patrol",.49,True), (2,"patrol",.50,False),
    (5,"throw",.59,True), (5,"throw",.60,False),
    (5,"patrol",.44,True), (5,"patrol",.45,False),
])
def test_individual_attack_thresholds(store,mob,action,roll,expected):
    e = MobEngine(store,ProfileRng(mob,roll))
    result = e.act(SEASON,1,action,mob if action=="throw" else 0,
                   "quick" if action=="throw" else "standard","profile-test",START)
    assert result["counter"] is expected
    assert result["mob"] == mob
    assert result["npc_style"] == attack_profile(mob)["style"]
    if expected:
        assert result["warmth_damage"] == attack_profile(mob)["min_damage"]
    else:
        assert result["warmth_damage"] == 0
    assert reconcile(store,SEASON)["ok"]
