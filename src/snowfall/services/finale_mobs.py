"""Day 7 neutral mobsters. No synthetic player accounts or PvP event rows."""
from datetime import datetime, timedelta, timezone
import hashlib
import json
import random
import secrets

from snowfall.core.clock import as_utc
from snowfall.db.store import Store, _parse, _timestamp
from snowfall.services.combat import (
    CombatEngine, CombatError, ATTACKS, DAILY_PVP_CAP, SNOWBALL_CAP,
    THROW_COOLDOWN, _game_now,
)

SEASON = "snowfall-2026"
START = datetime(2026, 12, 31, tzinfo=timezone.utc)
END = START + timedelta(days=1)
NAMES = ("TheNewGuy", "FrankieFigs", "SpikeS", "JTG",
         "LadyFighter", "Jeffrey_Lebowski")
# Profiles follow stable roster slots, not editable display names.
STYLES = ("quick", "power", "standard", "quick", "standard", "power")
RETALIATION_PERCENT = (60, 35, 15, 35, 35, 60)
AMBUSH_PERCENT = (10, 25, 50, 25, 25, 45)
PERSONALITIES = ("Hot-headed retaliator", "Heavy hitter", "Surprise ambusher",
                 "Quick-fire rogue", "Balanced fighter", "Aggressive enforcer")
DAMAGE_RANGES = {"quick": (6, 8), "standard": (6, 10), "power": (8, 10)}


def attack_profile(mob):
    style = STYLES[mob]
    low, high = DAMAGE_RANGES[style]
    return {"style": style, "personality": PERSONALITIES[mob],
            "retaliation_percent": RETALIATION_PERCENT[mob],
            "ambush_percent": AMBUSH_PERCENT[mob],
            "min_damage": low, "max_damage": high}


def attack_probability(mob, action):
    return (RETALIATION_PERCENT[mob] if action == "throw" else AMBUSH_PERCENT[mob]) / 100

HIT_LIMIT = 2
POINT_CAP = 60
ATTACK_LIMIT = 3
ATTACK_COOLDOWN = timedelta(minutes=10)
PATROL_COOLDOWN = timedelta(minutes=15)
SCHEMA = (
    """CREATE TABLE IF NOT EXISTS finale_mob_settings (
        season_key TEXT PRIMARY KEY, names_json TEXT NOT NULL,
        attacks_enabled INTEGER NOT NULL CHECK(attacks_enabled IN (0,1)))""",
    """CREATE TABLE IF NOT EXISTS finale_mob_events (
        interaction_id TEXT PRIMARY KEY, season_key TEXT NOT NULL, player_id BIGINT NOT NULL,
        day INTEGER NOT NULL CHECK(day=7), mob INTEGER NOT NULL CHECK(mob BETWEEN 0 AND 5),
        action TEXT NOT NULL CHECK(action IN ('throw','patrol')), style TEXT NOT NULL,
        hit INTEGER NOT NULL CHECK(hit IN (0,1)), damage INTEGER NOT NULL CHECK(damage>=0),
        points INTEGER NOT NULL CHECK(points BETWEEN 0 AND 10),
        counter INTEGER NOT NULL CHECK(counter IN (0,1)),
        warmth_damage INTEGER NOT NULL CHECK(warmth_damage BETWEEN 0 AND 10),
        armour_damage INTEGER NOT NULL CHECK(armour_damage BETWEEN 0 AND 10),
        happened_at_utc TEXT NOT NULL, effective_at_utc TEXT NOT NULL,
        result_json TEXT NOT NULL)""",
    """CREATE INDEX IF NOT EXISTS finale_mob_player_day
        ON finale_mob_events(season_key,player_id,day)""",
)


def install_mobs(con):
    for sql in SCHEMA:
        con.execute(sql)


def installed(con):
    import sqlite3
    if isinstance(con, sqlite3.Connection):
        return bool(con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='finale_mob_events'").fetchone())
    return bool(con.execute("SELECT to_regclass('public.finale_mob_events')").fetchone()[0])


def active(season, state, now):
    return season == SEASON and START <= now < END and state.phase(now) == "live" and state.day(now) == 7


def settings(con, season):
    row = con.execute("SELECT names_json,attacks_enabled FROM finale_mob_settings WHERE season_key=?", (season,)).fetchone()
    return {"names": json.loads(row[0]) if row else list(NAMES),
            "attacks_enabled": bool(row[1]) if row else True}


def configure(store, season, actor, names, enabled, now):
    now = as_utc(now)
    if season != SEASON or now >= END:
        raise CombatError("Mobster settings are only available before the finale ends.")
    if not isinstance(names, list) or len(names) != 6 or any(
        not isinstance(n, str) or not 1 <= len(n.strip()) <= 32 or
        any(not (c.isalnum() or c in " _-'." ) for c in n) for n in names
    ):
        raise CombatError("Enter six names of 1–32 letters, digits or simple punctuation.")
    names = [n.strip() for n in names]
    if len({n.casefold() for n in names}) != 6 or type(enabled) is not bool:
        raise CombatError("Mobster names must be unique and attack status must be boolean.")
    with store.connect() as con:
        con.execute("BEGIN IMMEDIATE")
        install_mobs(con)
        before = settings(con, season)
        if now >= START and names != before["names"]:
            raise CombatError("The mobster roster is locked once Day 7 begins.")
        after = {"names": names, "attacks_enabled": enabled}
        con.execute("""INSERT INTO finale_mob_settings(season_key,names_json,attacks_enabled)
            VALUES(?,?,?) ON CONFLICT(season_key) DO UPDATE SET
            names_json=excluded.names_json,attacks_enabled=excluded.attacks_enabled""",
            (season, json.dumps(names), int(enabled)))
        Store._audit(con, season, int(actor), 0, "finale:mobsters",
                     "Updated finale roster or ambush safety switch", now, before, after)
        return after


def appearance(season, mob):
    """Stable pseudo-random outfit per mob, shared by every viewer."""
    from snowfall.services.winter_fun import COSMETICS, ACHIEVEMENT_COSMETICS
    seed = hashlib.sha256(f"{season}:finale-mob:{mob}".encode()).digest()
    rng = random.Random(int.from_bytes(seed, "big"))
    result = {}
    for slot in ("portrait", "hat", "coat", "eyewear", "neckwear", "gloves",
                 "footwear", "accessory"):
        choices = sorted(item.key for item in COSMETICS.values()
                         if item.category == slot and item.key not in ACHIEVEMENT_COSMETICS)
        if choices and (slot in ("portrait", "coat", "hat") or rng.random() < .8):
            result[slot] = rng.choice(choices)
    return result


class MobEngine:
    def __init__(self, store, rng=None):
        self.store = store
        self.rng = rng or secrets.SystemRandom()

    @staticmethod
    def _stats(con, season, user):
        rows = con.execute("""SELECT mob,SUM(hit),SUM(damage),SUM(points)
            FROM finale_mob_events WHERE season_key=? AND player_id=? AND action='throw'
            GROUP BY mob""", (season, user)).fetchall()
        totals = {int(r[0]): (int(r[1]), int(r[2]), int(r[3])) for r in rows}
        return totals, sum(v[2] for v in totals.values())

    @staticmethod
    def _timing(con, season, user):
        row = con.execute("""SELECT COALESCE(SUM(counter),0),
            MAX(CASE WHEN counter=1 THEN effective_at_utc END),
            MAX(CASE WHEN action='patrol' THEN effective_at_utc END)
            FROM finale_mob_events WHERE season_key=? AND player_id=?""", (season,user)).fetchone()
        return int(row[0]), _parse(row[1]), _parse(row[2])

    def view(self, season, user, now):
        now = as_utc(now)
        with self.store.connect() as con:
            state = CombatEngine._season(con, season)
            if not active(season, state, now) or not installed(con):
                return {"active": False}
            CombatEngine._player(con, season, user)
            cfg = settings(con, season)
            totals, points = self._stats(con, season, user)
            count, last_attack, last_patrol = self._timing(con, season, user)
            combined = CombatEngine._score(con, season, user, 7)
            return {"active": True, "day": 7, "points": points, "point_cap": POINT_CAP,
                    "combined_remaining": max(0, DAILY_PVP_CAP-combined),
                    "attacks_received": count, "attack_limit": ATTACK_LIMIT,
                    "attacks_enabled": cfg["attacks_enabled"],
                    "patrol_at": _timestamp(last_patrol+PATROL_COOLDOWN) if last_patrol else None,
                    "mobsters": [{"id": i, "name": name, **attack_profile(i),
                                  "warmth": max(0, 100-totals.get(i,(0,0,0))[1]),
                                  "hits_remaining": max(0,HIT_LIMIT-totals.get(i,(0,0,0))[0]),
                                  "appearance": appearance(season,i)}
                                 for i,name in enumerate(cfg["names"])]}

    def act(self, season, user, action, mob, style, iid, now):
        now = as_utc(now)
        if action not in ("throw", "patrol") or type(mob) is not int or not 0 <= mob < 6:
            raise CombatError("Choose a valid mobster action.")
        if action == "throw" and style not in ("quick","standard","power"):
            raise CombatError("Use a normal, quick or power snowball against a mobster.")
        if action == "patrol" and (mob != 0 or style != "standard"):
            raise CombatError("Invalid patrol request.")
        if not iid or len(iid)>128:
            raise CombatError("A unique action ID is required.")
        engine = CombatEngine(self.store)
        with self.store.connect() as con:
            con.execute("BEGIN IMMEDIATE")
            state = engine._season(con, season)
            if not installed(con):
                raise CombatError("The finale mob is unavailable.")
            old = con.execute("SELECT * FROM finale_mob_events WHERE interaction_id=?", (iid,)).fetchone()
            if old:
                if (old["season_key"],old["player_id"],old["action"],old["style"]) != (season,user,action,style) or (action=="throw" and old["mob"]!=mob):
                    raise CombatError("Action ID belongs to a different mobster action.")
                return dict(json.loads(old["result_json"]), repeated=True)
            if not active(season,state,now):
                raise CombatError("Mobsters are available on Day 7 only.")
            player = engine._player(con,season,user)
            game_now = _game_now(state,now)
            r = engine._resources(con,season,user,game_now)
            if _parse(r["knockout_until"]):
                raise CombatError("Recover from knockout before entering the alley.")
            cfg = settings(con,season)
            totals, points = self._stats(con,season,user)
            count, last_attack, last_patrol = self._timing(con,season,user)
            from snowfall.services.economy import EconomyEngine
            econ = EconomyEngine(self.store)._initialize(con,season,user)
            hit = damage = earned = 0
            if action=="throw":
                last = _parse(r["last_throw_at"])
                if last and game_now-last < THROW_COOLDOWN:
                    raise CombatError("Throw cooldown is still active.")
                if r["snowballs"]<1:
                    raise CombatError("Out of snowballs.")
                if (_parse(econ["guard_until"]) or game_now)>game_now:
                    raise CombatError("Lower your guard before throwing.")
                if econ["bomb_armed"] or econ["mittens_armed"]:
                    raise CombatError("Use armed combat items against human rivals first.")
                if points>=POINT_CAP or engine._score(con,season,user,7)>=DAILY_PVP_CAP:
                    raise CombatError("Daily mobster or combined combat score cap reached.")
                if totals.get(mob,(0,0,0))[0]>=HIT_LIMIT:
                    raise CombatError("You have landed both scoring hits on this mobster.")
                chance, base_damage, _ = ATTACKS[style]
                hit = int(self.rng.random()<chance)
                damage = base_damage if hit else 0
                earned = min(10, POINT_CAP-points, DAILY_PVP_CAP-engine._score(con,season,user,7)) if hit else 0
                con.execute("""UPDATE player_resources SET snowballs=snowballs-1,
                    snowball_regen_at=?,last_throw_at=?,last_eligible_action_at=?,
                    last_scored_action_at=? WHERE season_key=? AND discord_user_id=?""",
                    (_timestamp(game_now) if r["snowballs"]==SNOWBALL_CAP else r["snowball_regen_at"],
                     _timestamp(game_now),_timestamp(game_now),
                     _timestamp(game_now) if earned else r["last_scored_action_at"],season,user))
            else:
                if not cfg["attacks_enabled"]:
                    raise CombatError("Mobster ambushes are disabled by staff.")
                if count>=ATTACK_LIMIT:
                    raise CombatError("You have reached today's mobster attack limit.")
                if last_patrol and game_now-last_patrol<PATROL_COOLDOWN:
                    raise CombatError("Patrol cooldown is still active.")
                mob = self.rng.randrange(len(NAMES))
            counter = warmth = armour = 0
            # Only during a live authenticated action. No offline/background damage,
            # no points for receiving an attack and no involuntary knockouts.
            eligible = (cfg["attacks_enabled"] and count<ATTACK_LIMIT
                        and (not last_attack or game_now-last_attack>=ATTACK_COOLDOWN)
                        and (_parse(r["shield_until"]) or game_now)<=game_now
                        and (_parse(econ["guard_until"]) or game_now)<=game_now
                        and r["warmth"]>10)
            if eligible and self.rng.random() < attack_probability(mob, action):
                counter = 1
                low, high = DAMAGE_RANGES[STYLES[mob]]
                incoming = self.rng.randrange(low, high+1)
                armour = min(r["armour_hp"],incoming)
                warmth = min(incoming-armour,max(0,r["warmth"]-10))
                con.execute("""UPDATE player_resources SET warmth=warmth-?,
                    warmth_regen_at=?,armour_hp=armour_hp-?,armour_expires_at=?
                    WHERE season_key=? AND discord_user_id=?""",
                    (warmth,_timestamp(game_now) if r["warmth"]==100 else r["warmth_regen_at"],
                     armour,r["armour_expires_at"] if r["armour_hp"]>armour else None,season,user))
            name = cfg["names"][mob]
            result = {"action":action,"mob":mob,"name":name,"hit":bool(hit),
                      "damage":damage,"points":earned,"counter":bool(counter),
                      "npc_style":STYLES[mob],
                      "warmth_damage":warmth,"armour_damage":armour,"repeated":False,
                      "message": (f"{name}: {'hit!' if hit else 'missed.'} +{earned} points."
                                  if action=="throw" else "You patrol the snowy alley.")+
                                 (f" {name} attacked you with a {STYLES[mob]} shot! −{warmth} warmth, −{armour} armour."
                                  if counter else " No mobster attack.")}
            con.execute("""INSERT INTO finale_mob_events(interaction_id,season_key,player_id,day,
                mob,action,style,hit,damage,points,counter,warmth_damage,armour_damage,
                happened_at_utc,effective_at_utc,result_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (iid,season,user,7,mob,action,style,hit,damage,earned,counter,warmth,armour,
                 _timestamp(now),_timestamp(game_now),json.dumps(result)))
            if earned:
                con.execute("""INSERT INTO score_ledger(season_key,day,player_id,city,category,points,
                    source_key,created_at_utc) VALUES(?,?,?,?,?,?,?,?)""",
                    (season,7,user,player["city"],"mobster",earned,"mobster:"+iid,_timestamp(now)))
            return result
