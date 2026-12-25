"""Day 2 official snowball regeneration incentives; no score or item writes.

All reductions derive from timestamped, server-validated activity records.
Replaying actions, restarting a browser or deploying again cannot multiply
a reward. Regeneration is piecewise across reward times and UTC day boundaries,
so neither a new reward nor a reset changes elapsed regeneration retroactively.
"""
from datetime import datetime, timedelta, timezone
from fractions import Fraction
import json
import sqlite3

from snowfall.db.store import _parse
from snowfall.platform.official_arcade import TABLES, enabled

SEASON = "snowfall-2026"
START = datetime(2026, 12, 25, tzinfo=timezone.utc)
ACTIVATION = START + timedelta(days=1)
END = START + timedelta(days=7)
BASE = 1200
CAP = 300
HIGH_SCORE = 80
MICROS = 1000000


def active(con, season, now):
    return season == SEASON and now >= ACTIVATION and enabled(con, season)


def _exists(con, table):
    if isinstance(con, sqlite3.Connection):
        return bool(con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone())
    return bool(con.execute("SELECT to_regclass(?)", (table,)).fetchone()[0])


def _events(con, season, user, first, last, now):
    """Yield unique reward milestones, with physical UTC completion times."""
    found = {}

    def remember(day, key, amount, raw):
        stamp = _parse(raw)
        opened = START + timedelta(days=int(day)-1)
        if stamp is None or not (opened <= stamp < opened+timedelta(days=1) and stamp <= now):
            return
        ident = (int(day), key)
        previous = found.get(ident)
        if previous is None or stamp < previous[0]:
            found[ident] = (stamp, amount)

    args = (season, user, first, last)
    for mode, table in TABLES.items():
        for day, score, stamp in con.execute(
                "SELECT day,score,finished_at_utc FROM "+table+
                " WHERE season_key=? AND player_id=? AND day BETWEEN ? AND ?"
                " AND competitive=1 AND status='finished' AND finished_at_utc IS NOT NULL", args).fetchall():
            if 0 < int(score) <= 100:
                remember(day, mode, 30, stamp)
                if int(score) >= HIGH_SCORE:
                    remember(day, mode+":high", 30, stamp)
    for day, stamp in con.execute(
            "SELECT day,created_at_utc FROM mystery_guesses WHERE season_key=?"
            " AND discord_user_id=? AND day BETWEEN ? AND ? AND correct=1", args).fetchall():
        remember(day, "mystery", 60, stamp)
    for day, stamp in con.execute(
            "SELECT day,encountered_at_utc FROM encounter_events WHERE season_key=?"
            " AND discord_user_id=? AND day BETWEEN ? AND ?", args).fetchall():
        remember(day, "encounter", 30, stamp)
    if _exists(con, "web_adventure_progress"):
        row = con.execute("SELECT state_json FROM web_adventure_progress WHERE season_key=?"
                          " AND player_id=? AND chapter='winter_dispatch'", (season,user)).fetchone()
        if row:
            notes = json.loads(row[0]).get("case_notes", {})
            for day in range(first, last+1):
                note = notes.get(str(day), {})
                if note.get("puzzle") and note.get("puzzle_solved_at"):
                    remember(day, "puzzle", 30, note["puzzle_solved_at"])
    return found


def schedule(con, season, user, anchor, now):
    """Return interval changes since the anchor, including future daily reset."""
    first = max(2, (anchor-START).days+1)
    last = min(7, (now-START).days+1)
    events = _events(con, season, user, first, last, min(now, END)) if first <= last else {}
    changes = {}
    for day in range(first, min(8, last+1)+1):
        opened = START+timedelta(days=day-1)
        changes[opened] = BASE
        reduction = 0
        for stamp, amount in sorted(value for (d,_),value in events.items() if d == day):
            reduction = min(CAP, reduction+amount)
            changes[stamp] = BASE-reduction
    # A future reset can change the due time of a partially completed cycle.
    return sorted(changes.items())


def _micros(delta):
    return (delta.days*86400+delta.seconds)*MICROS+delta.microseconds


def _ceil(value):
    return -(-value.numerator//value.denominator)


def advance(value, cap, anchor, now, changes):
    """Regenerate against the piecewise rate, preserving fractional progress.

    The persisted anchor is the real timestamp of the last completed tick.
    Any partial cycle is reconstructed from the same historical milestones.
    Round due times up to a microsecond so a tick can never be granted early.
    """
    if value >= cap:
        return cap, now, None
    anchor = min(anchor, now)
    current = anchor
    interval = BASE
    progress = Fraction(0)
    upcoming = []
    for stamp, seconds in changes:
        if stamp <= anchor:
            interval = seconds
        else:
            upcoming.append((stamp,seconds))
    for boundary, next_interval in upcoming+[(max(now,current)+timedelta(days=2),BASE)]:
        while True:
            duration = _ceil((1-progress)*interval*MICROS)
            due = current+timedelta(microseconds=duration)
            if due <= boundary:
                if due > now:
                    return value, anchor, due
                value += 1
                anchor = current = due
                progress = Fraction(0)
                if value >= cap:
                    return cap, now, None
                continue
            # Even a future boundary matters when computing the next due time.
            progress += Fraction(_micros(boundary-current),interval*MICROS)
            current = boundary
            interval = next_interval
            break
    raise AssertionError("Snowball due time not found")


def status(con, season, user, now):
    if not active(con, season, now) or now >= END:
        return {"active": False, "starts_at": ACTIVATION.isoformat(),
                "reduction_seconds": 0, "interval_seconds": BASE, "daily_cap_seconds": CAP}
    day = (now-START).days+1
    events = _events(con,season,user,day,day,now)
    reduction = min(CAP,sum(amount for _,amount in events.values()))
    return {"active": True, "starts_at": ACTIVATION.isoformat(),
            "reduction_seconds": reduction, "interval_seconds": BASE-reduction,
            "daily_cap_seconds": CAP, "high_score_target": HIGH_SCORE}
