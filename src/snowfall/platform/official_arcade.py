"""Official interactive competition: transactional starts and ranked bests."""
from datetime import datetime, timedelta, timezone
import sqlite3
from snowfall.db.store import _parse, _timestamp

TABLES = {"gallery":"web_arcade_gallery_sessions","safe":"web_arcade_safe_sessions","snowman":"web_arcade_snowman_sessions","catch":"web_arcade_catch_sessions","trivia":"web_arcade_trivia_sessions"}
DAILY_CAP = 3
RESET_SEASON = "snowfall-2026"
RESET_DAY = 2
RESET_START = datetime(2026, 12, 26, tzinfo=timezone.utc)
RESET_END = RESET_START + timedelta(days=1)


def enabled(con, season):
    if isinstance(con, sqlite3.Connection):
        exists = con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='official_arcade_cutover'").fetchone()
    else:
        exists = con.execute("SELECT to_regclass('public.official_arcade_cutover')").fetchone()[0]
    return bool(exists and con.execute("SELECT 1 FROM official_arcade_cutover WHERE season_key=?", (season,)).fetchone())


def install(con, season, now):
    for table in TABLES.values():
        if isinstance(con, sqlite3.Connection):
            columns = {row[1] for row in con.execute("PRAGMA table_info("+table+")").fetchall()}
            if "competitive" not in columns:
                con.execute("ALTER TABLE "+table+" ADD COLUMN competitive INTEGER NOT NULL DEFAULT 0 CHECK(competitive IN (0,1))")
        else:
            con.execute("ALTER TABLE "+table+" ADD COLUMN IF NOT EXISTS competitive INTEGER NOT NULL DEFAULT 0 CHECK(competitive IN (0,1))")
    con.execute("""CREATE TABLE IF NOT EXISTS official_arcade_cutover (
        season_key TEXT PRIMARY KEY, activated_at_utc TEXT NOT NULL)""")
    con.execute("INSERT OR IGNORE INTO official_arcade_cutover VALUES(?,?)", (season,_timestamp(now)))
    con.execute("""CREATE TABLE IF NOT EXISTS official_arcade_attempt_resets (
        season_key TEXT NOT NULL, day INTEGER NOT NULL, mode TEXT NOT NULL,
        reset_at_utc TEXT NOT NULL, PRIMARY KEY(season_key,day,mode))""")


def activate_safecracker_reset(con, season, now):
    """One-time Day 2 allowance refresh; no changes to any session or score."""
    if season != RESET_SEASON or not RESET_START <= now < RESET_END:
        return False
    if not enabled(con, season):
        return False
    row = con.execute("SELECT started_at_utc FROM season_state WHERE season_key=?", (season,)).fetchone()
    if not row or _parse(row[0]) != RESET_START - timedelta(days=1):
        return False
    con.execute("INSERT OR IGNORE INTO official_arcade_attempt_resets VALUES(?,?,?,?)",
                (season, RESET_DAY, "safe", _timestamp(now)))
    return True


def safecracker_reset_at(con, table, season, day):
    if table != TABLES["safe"] or season != RESET_SEASON or day != RESET_DAY:
        return None
    if isinstance(con, sqlite3.Connection):
        exists = con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='official_arcade_attempt_resets'").fetchone()
    else:
        exists = con.execute("SELECT to_regclass('public.official_arcade_attempt_resets')").fetchone()[0]
    if not exists:
        return None
    row = con.execute("SELECT reset_at_utc FROM official_arcade_attempt_resets WHERE season_key=? AND day=? AND mode=?",
                      (season, day, "safe")).fetchone()
    return _parse(row[0]) if row else None



def ranked(row):
    return "competitive" in row.keys() and bool(row["competitive"])


def prepare_start(con, table, season, user, day, now):
    if not enabled(con, season):
        raise ValueError("Competitive arcade is unavailable")
    # Archive only the old saved practice run when the player elects to compete.
    con.execute("UPDATE "+table+" SET status='finished',resumed_at_utc=NULL,"
                "finished_at_utc=?,updated_at_utc=? WHERE season_key=? AND player_id=? "
                "AND day=? AND competitive=0 AND status IN ('active','paused')",
                (_timestamp(now),_timestamp(now),season,user,day))


def attempts(con, table, season, user, day):
    cutoff = safecracker_reset_at(con, table, season, day)
    if cutoff is not None:
        starts = con.execute("SELECT started_at_utc FROM "+table+" WHERE season_key=? AND player_id=? AND day=? AND competitive=1",
                             (season,user,day)).fetchall()
        return sum(_parse(row[0]) >= cutoff for row in starts)
    return int(con.execute("SELECT COUNT(*) FROM "+table+" WHERE season_key=? AND player_id=? AND day=? AND competitive=1",
                           (season,user,day)).fetchone()[0])


def check_new(con, table, season, user, day):
    if attempts(con,table,season,user,day)>=DAILY_CAP:
        raise ValueError("All three competitive attempts used today. Return tomorrow.")


def mark(con, table, sid):
    con.execute("UPDATE "+table+" SET competitive=1 WHERE session_id=?",(sid,))


def results(con, season, day=0, mode=None):
    """Completed runs only; reject results finalized after their game day."""
    state=con.execute("SELECT started_at_utc FROM season_state WHERE season_key=?",(season,)).fetchone()
    start=_parse(state[0]) if state else None
    if start is None:
        return []
    rows=[]
    for key,table in TABLES.items():
        if mode and mode!=key:
            continue
        sql=("SELECT player_id,day,score,finished_at_utc FROM "+table+
             " WHERE season_key=? AND competitive=1 AND status='finished' AND finished_at_utc IS NOT NULL")
        args=(season,)
        if day:
            sql+=" AND day=?"
            args+=(day,)
        for r in con.execute(sql,args).fetchall():
            finished=_parse(r[3])
            opened=start+timedelta(days=int(r[1])-1)
            if finished and opened<=finished<opened+timedelta(days=1) and 0<=int(r[2])<=100:
                rows.append((int(r[0]),key,int(r[2]),finished.isoformat()))
    return rows


def completed_by_city(con, season, day):
    """Read-only public activity counts using the same validated runs as rankings."""
    cities = {int(row[0]): row[1] for row in con.execute(
        "SELECT discord_user_id,city FROM players WHERE season_key=? "
        "AND review_state NOT IN ('flagged','disqualified')", (season,)).fetchall()}
    counts = {}
    for user, _, _, stamp in results(con, season, day):
        city = cities.get(user)
        if city is None:
            continue
        n, latest = counts.get(city, (0, ""))
        counts[city] = (n + 1, max(latest, stamp))
    return counts


def bests(rows):
    out={}
    for user,mode,score,stamp in rows:
        key=(user,mode)
        old=out.get(key)
        if old is None or (-score,stamp)<(-old[0],old[1]):
            out[key]=(score,stamp)
    return out


def combined(rows):
    total={}
    for (user,_),(score,stamp) in bests(rows).items():
        previous=total.get(user,(0,""))
        total[user]=(previous[0]+score,max(previous[1],stamp))
    return total


def board(store, season, mode, daily, staff_ids, now):
    from snowfall.platform.prize_centre import _eligible
    day=store.season(season).day(now) or 0
    with store.connect() as con:
        if daily and not day:
            return {"mode":mode,"daily":daily,"players":[],"cities":[]}
        eligible=_eligible(con,season,staff_ids)
        rows=[r for r in results(con,season,day if daily else 0) if r[0] in eligible]
    selected=[r for r in rows if mode=="all" or r[1]==mode]
    scores=combined(selected)
    ordered=sorted(scores,key=lambda u:(-scores[u][0],scores[u][1],eligible[u]["mr_username_norm"]))
    players=[{"name":eligible[u]["mr_username"],"city":eligible[u]["city"],
              "best":scores[u][0],"games":sum(r[0]==u for r in selected)} for u in ordered[:25]]
    city_totals={}
    for u,(score,_) in combined(rows).items():
        city=eligible[u]["city"]
        old=city_totals.get(city,(0,0))
        city_totals[city]=(old[0]+score,old[1]+1)
    cities=[{"city":city,"score":value[0],"players":value[1]}
            for city,value in sorted(city_totals.items(),key=lambda item:(-item[1][0],item[0]))]
    return {"mode":mode,"daily":daily,"players":players,"cities":cities}
