"""Official prize catalogue, ledger-derived standings and manual fulfilment.

No scoring, gameplay, credit transfer or inventory mutations occur here.
Published awards are separate from the legacy individual prize_awards table.
"""
from __future__ import annotations

from copy import deepcopy
from collections import Counter
from datetime import datetime, timezone
import json
import re
from uuid import uuid4

from snowfall.db.store import Store
from snowfall.ops import _reconcile

CITIES = ("New York", "Philadelphia", "Las Vegas", "Chicago", "Detroit", "Los Angeles")
METRICS = {
    "score": "Event points",
    "hits": "Scoring snowball hits",
    "arcade": "Sum of best completed competitive scores across five arcade games, maximum 500",
    "detective": "Correct daily mystery solution; earliest correct answer wins ties",
    "boss": "Actual Snow Don damage (excluding echo)",
    "explorer": "Completed winter encounters and secret discoveries",
    "siege": "Actual siege damage (excluding echo)",
    "master_detective": "Most distinct daily mysteries solved; earliest final correct solution wins ties",
    "spirit": "Organiser-selected sportsmanship and community contribution; evidence required",
    "underdog": "Active bottom half after Day 3; highest Days 4–7 points; overall podium excluded",
    "city_supremacy": "Most actual siege damage in the winning qualified city; no echo damage",
}
DAILY = (
    ("Sharpshooter", "hits", "HQ Attack Proficiency (30 Days)"),
    ("Arcade Champion", "arcade", "Organized Crime Proficiency (30 Days)"),
    ("Winter Detective", "detective", "HQ Attack Proficiency (30 Days)"),
    ("Snow Don Slayer", "boss", "Organized Crime Proficiency (30 Days)"),
    ("Winter Explorer", "explorer", "HQ Attack Proficiency (30 Days)"),
    ("City Warrior", "siege", "Organized Crime Proficiency (30 Days)"),
    ("New Year's Champion", "score", "HQ Attack Proficiency (30 Days)"),
)


class PrizeError(ValueError):
    pass


def award(key, title, metric, credits, gifts, *, day=0, city="", place=1, group="extra"):
    return {"id": key, "title": title, "metric": metric, "credits": credits,
            "gifts": gifts, "day": day, "city": city, "place": place,
            "group": group, "status": "pending", "winner": None}


def initial_plan():
    awards = [
        award("overall-1", "Snowfall Kingpin", "score", 25,
              ["1 Instant Named Bodyguard", "1 Quad Corrupt Agents", "1 Super VIP (30 Days)",
               "1 Bodyguard Upkeep (365 Days)", "2 Pied Piper (30 Days)", "10 Durden Mapping"],
              group="overall"),
        award("overall-2", "Winter Underboss", "score", 15,
              ["1 Quad Corrupt Agents", "1 Organized Crime Proficiency (30 Days)",
               "1 Achievement Reveal/Bookkeeper (60 Days)", "1 Pied Piper (30 Days)",
               "5 Durden Mapping"], place=2, group="overall"),
        award("overall-3", "Frost Enforcer", "score", 10,
              ["1 Quad Corrupt Agents", "1 DFP Stacking (60 Days)",
               "1 Achievement Reveal/Bookkeeper (60 Days)", "1 Pied Piper (30 Days)",
               "5 Durden Mapping"], place=3, group="overall"),
    ]
    for city in CITIES:
        awards.append(award("city-"+city.lower().replace(" ", "-"), city+" Champion", "score", 3,
                            ["1 Quad Corrupt Agents", "1 Achievement Reveal/Bookkeeper (60 Days)",
                             "1 Pied Piper (30 Days)", "3 Durden Mapping"], city=city, group="city"))
    for day, (title, metric, perk) in enumerate(DAILY, 1):
        awards.append(award("day-"+str(day), title, metric, 1,
                            ["1 "+perk, "1 Police Bribe (7 Days)", "1 Pied Piper (30 Days)",
                             "2 Durden Mapping"], day=day, group="daily"))
    return {"published": False, "awards": awards, "sponsors": []}


SPECIAL = (
    ("golden-snowball","The Golden Snowball","hits",10,True),
    ("dons-nightmare","The Don's Nightmare","boss",10,True),
    ("arcade-ace","The Arcade Ace","arcade",10,True),
    ("master-detective","The Master Detective","master_detective",10,True),
    ("christmas-spirit","The Christmas Spirit","spirit",10,False),
    ("underdog","The Underdog","underdog",8,False),
    ("city-supremacy","City Supremacy","city_supremacy",8,True),
)


def expand_2026(plan):
    """Apply explicitly confirmed sponsor allocation once, never overwrite custom prizes."""
    if plan.get("expansion_2026"):
        raise PrizeError("The 2026 expansion is already applied")
    baseline = initial_plan()["awards"]
    by_id = {a["id"]:a for a in plan["awards"]}
    if len(by_id) != len(plan["awards"]) or any(by_id.get(a["id"]) != a for a in baseline):
        raise PrizeError("Original rewards have been edited; review the existing catalogue before applying")
    if any(a["status"] != "pending" for a in plan["awards"]):
        raise PrizeError("Cannot change locked awards")
    if any(key in by_id for key, *_ in SPECIAL):
        raise PrizeError("Special award already exists")
    # Reconcile already recorded exact, unallocated donations; never double count.
    for donor, amount, expected in (("MafiaTrivia",150,5),("Angry_Goose",25,0)):
        existing = [s for s in plan["sponsors"] if s["donor"].casefold() == donor.casefold()]
        if existing:
            count = 0
            for s in existing:
                for gift in s["gifts"]:
                    m = re.fullmatch(r"(\d+)\s+(?:Quad Corrupt Agents|Quad CAs?|Quad CA's)",gift,re.I)
                    if not m:
                        raise PrizeError("Existing sponsor gifts differ; review before expansion")
                    count += int(m[1])
            if any(s["award_id"] for s in existing) or sum(s["credits"] for s in existing)!=amount or count!=expected:
                raise PrizeError("Existing sponsor allocation differs; review before expansion")
            plan["sponsors"] = [s for s in plan["sponsors"] if s not in existing]
    additions = [("overall-1",35,False),("overall-2",20,False),("overall-3",15,False)]
    additions += [(a["id"],3,False) for a in baseline if a["group"] in ("city","daily")]
    for key,title,metric,credits,quad in SPECIAL:
        plan["awards"].append(award(key,title,metric,0,[]))
        additions.append((key,credits,quad))
    remaining = {"MafiaTrivia":150,"Angry_Goose":25}
    for key,credits,quad in additions:
        for donor in remaining:
            part = min(credits,remaining[donor])
            gift = ["1 Quad Corrupt Agents"] if quad and donor=="MafiaTrivia" else []
            if part or gift:
                plan["sponsors"].append({"id":uuid4().hex,"donor":donor,"credits":part,
                                         "gifts":gift,"award_id":key})
            remaining[donor]-=part
            credits-=part
        if credits:
            raise PrizeError("Sponsor allocation mismatch")
    if any(remaining.values()):
        raise PrizeError("Sponsor reserve mismatch")
    plan["expansion_2026"] = True
    # A staff member must review the enlarged fund before publishing.
    plan["published"] = False


def provision(store, season):
    """Additive, idempotent schema installation; never overwrite a saved plan."""
    with store.connect() as con:
        con.execute("BEGIN IMMEDIATE")
        con.execute("""CREATE TABLE IF NOT EXISTS snowfall_event_prize_plan (
            season_key TEXT PRIMARY KEY, revision INTEGER NOT NULL,
            plan_json TEXT NOT NULL)""")
        con.execute("""CREATE TABLE IF NOT EXISTS snowfall_event_prize_audit (
            event_id TEXT PRIMARY KEY, season_key TEXT NOT NULL, revision INTEGER NOT NULL,
            actor TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL,
            recorded_at_utc TEXT NOT NULL, before_json TEXT NOT NULL, after_json TEXT NOT NULL)""")
        con.execute("""INSERT INTO snowfall_event_prize_plan(season_key,revision,plan_json)
            VALUES(?,0,?) ON CONFLICT(season_key) DO NOTHING""",
                    (season, json.dumps(initial_plan(), sort_keys=True)))


def _load(con, season):
    row = con.execute("SELECT revision,plan_json FROM snowfall_event_prize_plan WHERE season_key=?",
                      (season,)).fetchone()
    if row is None:
        raise PrizeError("Prize Centre has not been provisioned")
    return int(row[0]), json.loads(row[1])


def _eligible(con, season, staff_ids):
    # Real verified staff links, not a player's displayed name or Discord role.
    staff = {int(r[0]) for r in con.execute(
        "SELECT player_id,subject FROM snowfall_identity_links WHERE provider='discord'"
    ).fetchall() if r[1] in staff_ids}
    return {int(r["discord_user_id"]): dict(r) for r in con.execute(
        """SELECT discord_user_id,mr_username,mr_username_norm,city FROM players
           WHERE season_key=? AND review_state NOT IN ('flagged','disqualified','retired')""",
        (season,)).fetchall() if int(r["discord_user_id"]) not in staff}


def _metric(con, season, key, day):
    suffix = " AND day=?" if day else ""
    args = (season, day) if day else (season,)
    if key == "score":
        sql = ("SELECT player_id,SUM(points),MAX(created_at_utc) FROM score_ledger "
               "WHERE season_key=?" + suffix + " GROUP BY player_id")
    elif key == "hits":
        sql = ("SELECT attacker_id,COUNT(*),MAX(effective_at_utc) FROM combat_events "
               "WHERE season_key=? AND hit=1 AND points_awarded>0" + suffix + " GROUP BY attacker_id")
    elif key in ("boss", "siege"):
        sql = ("SELECT attacker_id,SUM(damage),MAX(effective_at_utc) FROM pve_events "
               "WHERE season_key=? AND kind=? AND echo=0 AND damage>0" + suffix + " GROUP BY attacker_id")
        args = (season, key, day) if day else (season, key)
    elif key == "detective":
        sql = ("SELECT discord_user_id,COUNT(DISTINCT day),MIN(created_at_utc) FROM mystery_guesses "
               "WHERE season_key=? AND correct=1" + suffix + " GROUP BY discord_user_id")
    elif key == "master_detective":
        sql = ("SELECT player,COUNT(*),MAX(stamp) FROM (SELECT discord_user_id AS player,day,"
               "MIN(created_at_utc) AS stamp FROM mystery_guesses WHERE season_key=? AND correct=1"
               + suffix + " GROUP BY discord_user_id,day) solved GROUP BY player")
    elif key == "explorer":
        sql = ("SELECT player,COUNT(*),MAX(stamp) FROM ("
               "SELECT discord_user_id AS player,encountered_at_utc AS stamp FROM encounter_events "
               "WHERE season_key=?" + suffix +
               " UNION ALL SELECT discord_user_id,found_at_utc FROM mystery_secrets "
               "WHERE season_key=?" + suffix + ") discoveries GROUP BY player")
        args = args + args
    elif key == "arcade":
        from snowfall.platform import official_arcade as competition
        if competition.enabled(con,season):
            return competition.combined(competition.results(con,season,day))
        # Each classic mode has a 0-100 server-side score, max three attempts.
        # Unranked interactive/practice tables are intentionally never queried.
        sql = ("SELECT player,SUM(best),MAX(stamp) FROM (SELECT player,mode,best,MIN(stamp) AS stamp FROM ("
               "SELECT discord_user_id AS player,mode,score,finished_at_utc AS stamp,"
               "MAX(score) OVER(PARTITION BY discord_user_id,mode) AS best "
               "FROM social_arcade_runs WHERE season_key=? AND status='finished' "
               "AND mode IN ('gallery','safe','snowman','catch','trivia')" + suffix +
               ") runs WHERE score=best GROUP BY player,mode,best) bests GROUP BY player")
    else:
        raise PrizeError("Unknown prize metric")
    return {int(r[0]): (int(r[1]), str(r[2] or "")) for r in con.execute(sql, args).fetchall()}


def _city_winner(con, season):
    # Same ordering and qualification rules as the existing city scoreboard,
    # but do not call WorldEngine.standings, which writes world state.
    from snowfall.services.world import WorldEngine
    if not con.execute("SELECT 1 FROM score_ledger WHERE season_key=? AND points>0 LIMIT 1",(season,)).fetchone():
        return None
    totals = {city:[0,0,0] for city in CITIES}
    for day in range(1,8):
        rows = {}
        for city in CITIES:
            snap = con.execute("""SELECT score_x100,active_players,qualified,siege_cleared,siege_damage
                FROM city_day_snapshots WHERE season_key=? AND day=? AND city=?""",
                (season,day,city)).fetchone()
            rows[city] = tuple(snap[i] for i in range(5)) if snap else WorldEngine._city_day(con,season,day,city)
        best = max((r[0] for r in rows.values() if r[2]),default=0)
        for city,r in rows.items():
            totals[city][0] += r[0]
            totals[city][1] += int(bool(r[2] and best>0 and r[0]==best))
            totals[city][2] += r[4]
    winner = min(CITIES,key=lambda city:(*[-x for x in totals[city]],city))
    return winner if totals[winner][0]>0 else None


def _underdog_values(con, season, eligible):
    first = con.execute("""SELECT player_id,SUM(points),MAX(created_at_utc)
        FROM score_ledger WHERE season_key=? AND day<=3 GROUP BY player_id""",(season,)).fetchall()
    active = [(int(r[0]),int(r[1]),str(r[2])) for r in first if int(r[0]) in eligible and r[1]>0]
    active.sort(key=lambda r:(-r[1],r[2],eligible[r[0]]["mr_username_norm"]))
    if len(active)<2:
        return {}
    lower = {r[0] for r in active[(len(active)+1)//2:]}
    return {int(r[0]):(int(r[1]),str(r[2])) for r in con.execute("""
        SELECT player_id,SUM(points),MAX(created_at_utc) FROM score_ledger
        WHERE season_key=? AND day>=4 GROUP BY player_id""",(season,)).fetchall()
        if int(r[0]) in lower}


def _rank(con, season, item, eligible, exclude=()):
    metric = item["metric"]
    if metric == "spirit":
        return []
    if metric == "underdog":
        values = _underdog_values(con,season,eligible)
    elif metric == "city_supremacy":
        city = _city_winner(con,season)
        if city is None:
            return []
        eligible = {player:info for player,info in eligible.items() if info["city"]==city}
        values = _metric(con,season,"siege",0)
    else:
        values = _metric(con, season, metric, item["day"])
    # Use canonical overall tie-breaks (unique scoring rivals, actual boss
    # damage, earliest score reached, normalized name) for overall/city scores.
    canonical = item["metric"] == "score" and not item["day"]
    rivals = {}
    boss = {}
    if canonical:
        rivals = {int(r[0]): int(r[1]) for r in con.execute(
            """SELECT attacker_id,COUNT(DISTINCT target_id) FROM combat_events
               WHERE season_key=? AND hit=1 AND points_awarded>0 GROUP BY attacker_id""",
            (season,)).fetchall()}
        boss = _metric(con, season, "boss", 0)
    rows = []
    for player, (value, stamp) in values.items():
        if value <= 0 or player not in eligible or player in exclude:
            continue
        info = eligible[player]
        if item["city"] and info["city"] != item["city"]:
            continue
        rows.append({"player_id": str(player), "name": info["mr_username"], "city": info["city"],
                     "value": value, "stamp": stamp, "norm": info["mr_username_norm"],
                     "rivals": rivals.get(player, 0), "boss": boss.get(player, (0, ""))[0]})
    rows.sort(key=lambda r: (-r["value"], -r["rivals"], -r["boss"], r["stamp"], r["norm"]))
    return [{k: r[k] for k in ("player_id", "name", "city", "value")} for r in rows]


def _standings(con, season, plan, staff_ids):
    eligible = _eligible(con, season, staff_ids)
    overall = [a for a in plan["awards"] if a["group"] == "overall"]
    if all(a["status"] != "pending" for a in overall):
        excluded = {int(a["winner"]["player_id"]) for a in overall if a["winner"]}
    else:
        first = next(a for a in overall if a["place"] == 1)
        excluded = {int(r["player_id"]) for r in _rank(con, season, first, eligible)[:3]}
    return {a["id"]: _rank(con, season, a, eligible, excluded if a["group"] == "city" or a["metric"] == "underdog" else ())
            for a in plan["awards"] if a["status"] == "pending"}


def view(store, season, staff_ids, *, staff=False, viewer_id=None, now=None):
    now = now or datetime.now(timezone.utc)
    with store.connect() as con:
        revision, plan = _load(con, season)
        if not staff and not plan["published"]:
            return {"published": False, "awards": [], "sponsors": [], "credits": 0}
        ranks = _standings(con, season, plan, staff_ids)
        result = deepcopy(plan)
        state = con.execute("SELECT * FROM season_state WHERE season_key=?", (season,)).fetchone()
        event = Store._make_season(state)
        result["phase"] = event.phase(now)
        result["day"] = event.day(now)
        for a in result["awards"]:
            leaders = ranks.get(a["id"], [])
            a["criteria"] = METRICS[a["metric"]]
            a["leaders"] = leaders[:10]
            a["my_rank"] = next((i for i, r in enumerate(leaders, 1)
                                 if r["player_id"] == str(viewer_id)), None)
            a["closed"] = _day_closed(event, a, now)
            a["provisional"] = leaders[a["place"]-1] if len(leaders) >= a["place"] else None
            if not staff:
                for r in [*a["leaders"], a["provisional"], a["winner"]]:
                    if r:
                        r.pop("player_id", None)
        result["credits"] = sum(a["credits"] for a in result["awards"]) + sum(
            s["credits"] for s in result["sponsors"])
        result["revision"] = revision
        if staff:
            result["manual_candidates"] = [{"name":p["mr_username"],"city":p["city"],"player_id":str(k)}
                for k,p in sorted(_eligible(con,season,staff_ids).items(),key=lambda row:row[1]["mr_username_norm"])]
        result["metrics"] = METRICS
        if staff:
            result["audit"] = [dict(r) for r in con.execute(
                """SELECT revision,actor,action,reason,recorded_at_utc
                   FROM snowfall_event_prize_audit WHERE season_key=?
                   ORDER BY revision DESC LIMIT 50""", (season,)).fetchall()]
        return result


def _text(value, length):
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > length:
        raise PrizeError("Invalid prize text")
    value = value.strip()
    if re.search(r"https?://|sf-invite-|[\x00-\x1f]", value, re.I):
        raise PrizeError("Use descriptions only; never enter private links or codes")
    return value


def _reward(body, *, allow_empty=False):
    credits = body.get("credits", 0)
    gifts = body.get("gifts", [])
    if type(credits) is not int or not 0 <= credits <= 10000:
        raise PrizeError("Invalid credit amount")
    if not isinstance(gifts, list) or len(gifts) > 30:
        raise PrizeError("Too many gift entries")
    gifts = [_text(g, 150) for g in gifts]
    if not credits and not gifts and not allow_empty:
        raise PrizeError("Provide credits or a gift")
    return credits, gifts


def _find(plan, key):
    item = next((a for a in plan["awards"] if a["id"] == key), None)
    if item is None:
        raise PrizeError("Unknown prize")
    return item


def _day_closed(event, item, now):
    phase = event.phase(now)
    if not item["day"]:
        return phase == "finalized"
    return phase in ("closed", "finalized") or (
        phase in ("live", "paused") and (event.day(now) or 0) > item["day"])


def change(store, season, staff_ids, actor, body, *, now=None):
    now = now or datetime.now(timezone.utc)
    reason = _text(body.get("reason"), 300)
    if len(reason) < 10:
        raise PrizeError("Enter an audit reason of at least ten characters")
    action = body.get("action")
    with store.connect() as con:
        con.execute("BEGIN IMMEDIATE")
        revision, plan = _load(con, season)
        if body.get("revision") != revision:
            raise PrizeError("Plan changed; refresh before making another change")
        state = con.execute("SELECT * FROM season_state WHERE season_key=?", (season,)).fetchone()
        if state is None:
            raise PrizeError("Unknown event")
        event = Store._make_season(state)
        before = json.dumps(plan, sort_keys=True)
        pre_event = state["started_at_utc"] is None
        if action == "expand_2026":
            if not pre_event:
                raise PrizeError("Prize definitions freeze at kickoff")
            expand_2026(plan)
        elif action == "publish":
            if not pre_event:
                raise PrizeError("Publish before the event starts")
            plan["published"] = True
        elif action in ("edit", "create"):
            if not pre_event:
                raise PrizeError("Prize definitions freeze at kickoff")
            title = _text(body.get("title"), 100)
            if action == "edit":
                item = _find(plan, body.get("award_id"))
                if item["status"] != "pending":
                    raise PrizeError("Prize already locked")
                sponsored = any(s["award_id"] == item["id"] and (s["credits"] or s["gifts"])
                                for s in plan["sponsors"])
                credits, gifts = _reward(body, allow_empty=sponsored)
                item.update(title=title, credits=credits, gifts=gifts)
            else:
                credits, gifts = _reward(body)
                if len(plan["awards"]) >= 100:
                    raise PrizeError("Prize limit reached")
                metric, day = body.get("metric"), body.get("day", 0)
                if metric not in METRICS or type(day) is not int or not 0 <= day <= 7 or (metric in ("spirit","underdog","city_supremacy","master_detective") and day):
                    raise PrizeError("Invalid metric or day")
                plan["awards"].append(award("extra-"+uuid4().hex, title, metric, credits, gifts, day=day))
        elif action == "sponsor":
            if len(plan["sponsors"]) >= 200:
                raise PrizeError("Contribution limit reached")
            donor = _text(body.get("donor"), 80)
            credits, gifts = _reward(body)
            target = body.get("award_id") or ""
            if target and _find(plan, target)["status"] != "pending":
                raise PrizeError("Prize already locked")
            plan["sponsors"].append({"id": uuid4().hex, "donor": donor, "credits": credits,
                                      "gifts": gifts, "award_id": target})
        elif action == "split":
            sponsor = next((s for s in plan["sponsors"] if s["id"] == body.get("sponsor_id")),None)
            if not sponsor or (sponsor["award_id"] and _find(plan,sponsor["award_id"])["status"]!="pending"):
                raise PrizeError("Unknown or locked contribution")
            if len(plan["sponsors"])>=200:
                raise PrizeError("Contribution limit reached")
            credits,gifts = _reward(body)
            if credits>sponsor["credits"] or Counter(gifts)-Counter(sponsor["gifts"]):
                raise PrizeError("Split exceeds original contribution")
            target=body.get("award_id") or ""
            if target and _find(plan,target)["status"]!="pending":
                raise PrizeError("Prize already locked")
            if credits==sponsor["credits"] and Counter(gifts)==Counter(sponsor["gifts"]):
                raise PrizeError("Allocate the entire contribution instead of splitting")
            sponsor["credits"]-=credits
            for gift in gifts:
                sponsor["gifts"].remove(gift)
            plan["sponsors"].append({"id":uuid4().hex,"donor":sponsor["donor"],"credits":credits,"gifts":gifts,"award_id":target})
        elif action == "allocate":
            sponsor = next((s for s in plan["sponsors"] if s["id"] == body.get("sponsor_id")), None)
            if not sponsor:
                raise PrizeError("Unknown contribution")
            if sponsor["award_id"] and _find(plan, sponsor["award_id"])["status"] != "pending":
                raise PrizeError("Contribution belongs to a locked prize")
            target = body.get("award_id") or ""
            if target and _find(plan, target)["status"] != "pending":
                raise PrizeError("Prize already locked")
            sponsor["award_id"] = target
        elif action in ("lock", "approve", "paid"):
            if not plan["published"]:
                raise PrizeError("Publish the prize plan first")
            item = _find(plan, body.get("award_id"))
            if action == "lock":
                if item["status"] != "pending" or not _day_closed(event, item, now):
                    raise PrizeError("Prize can only be locked after its competition closes")
                if not _reconcile(con, season)["ok"]:
                    raise PrizeError("Resolve score reconciliation errors first")
                overall = [a for a in plan["awards"] if a["group"] == "overall"]
                if (item["group"] == "city" or item["metric"] == "underdog") and any(a["status"] == "pending" for a in overall):
                    raise PrizeError("Lock the overall podium before city champions")
                targets = overall if item["group"] == "overall" else [item]
                if any(a["status"] != "pending" for a in targets):
                    raise PrizeError("Already locked")
                ranks = _standings(con, season, plan, staff_ids)
                for a in targets:
                    leaders = ranks[a["id"]]
                    if a["metric"] == "spirit":
                        chosen = str(body.get("manual_player_id",""))
                        eligible = _eligible(con,season,staff_ids)
                        if not chosen.isdigit() or int(chosen) not in eligible:
                            raise PrizeError("Select an eligible player and record evidence in the audit reason")
                        info = eligible[int(chosen)]
                        winner = {"player_id":chosen,"name":info["mr_username"],"city":info["city"],"value":1}
                    else:
                        winner = leaders[a["place"]-1] if len(leaders) >= a["place"] else None
                    a.update(winner=winner, status="locked" if winner else "unawarded",
                             locked_at=now.isoformat())
            else:
                needed = "locked" if action == "approve" else "approved"
                if item["status"] != needed or not item["winner"]:
                    raise PrizeError("Prize must follow locked, approved, paid order")
                if int(item["winner"]["player_id"]) not in _eligible(con, season, staff_ids):
                    raise PrizeError("Winner is no longer eligible; payout blocked for staff review")
                item["status"] = "approved" if action == "approve" else "paid"
                item[action+"_at"] = now.isoformat()
        else:
            raise PrizeError("Unknown prize action")
        # A fully sponsored award must remain funded if contributions are moved.
        if action in ("allocate", "split"):
            for a in plan["awards"]:
                if (not a["credits"] and not a["gifts"] and
                        not any(s["award_id"] == a["id"] and (s["credits"] or s["gifts"])
                                for s in plan["sponsors"])):
                    raise PrizeError("Cannot leave a prize without a reward; fund it before moving its sponsorship")
        after = json.dumps(plan, sort_keys=True)
        con.execute("""UPDATE snowfall_event_prize_plan SET revision=?,plan_json=?
                       WHERE season_key=?""", (revision+1, after, season))
        con.execute("""INSERT INTO snowfall_event_prize_audit
                       (event_id,season_key,revision,actor,action,reason,recorded_at_utc,before_json,after_json)
                       VALUES(?,?,?,?,?,?,?,?,?)""",
                    (uuid4().hex, season, revision+1, str(actor), action, reason, now.isoformat(), before, after))
        return {"revision": revision+1}
