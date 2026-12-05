"""Read-only personal combat dossier, shared by web and Discord records."""
from datetime import datetime, timezone

# Only outgoing encounters for the authenticated canonical character. The
# private result deliberately excludes interaction IDs, rolls and opponent IDs.
_EVENTS = """
SELECT 'throw' AS kind, e.day, e.happened_at_utc AS at,
       COALESCE(p.mr_username, 'Rival') AS opponent, e.target_city AS city,
       e.style, e.hit, e.critical, e.knocked_out, e.armour_damage,
       e.warmth_damage, 0 AS damage, e.points_awarded AS points,
       0 AS echo, 0 AS final_blow, e.interaction_id AS internal_order
FROM combat_events e LEFT JOIN players p
 ON p.season_key=e.season_key AND p.discord_user_id=e.target_id
WHERE e.season_key=? AND e.attacker_id=?
UNION ALL
SELECT e.kind, e.day, e.happened_at_utc, NULL, e.city, NULL,
       e.hit, 0, 0, 0, 0, e.damage, e.points_awarded,
       e.echo, e.final_blow, e.interaction_id
FROM pve_events e WHERE e.season_key=? AND e.attacker_id=?
"""


def _encounter(row):
    result = {key: row[key] for key in (
        "kind", "day", "at", "opponent", "city", "style", "armour_damage",
        "warmth_damage", "damage", "points")}
    for key in ("hit", "critical", "knocked_out", "echo", "final_blow"):
        result[key] = bool(row[key])
    golden = result["kind"] == "throw" and result["style"] == "golden"
    result["snowballs_spent"] = int(not golden)
    result["golden_spent"] = int(golden)
    return result


def _daily(rows):
    totals = {key: 0 for key in (
        "attempts", "pvp_attempts", "pvp_hits", "critical_hits", "knockouts",
        "warmth_damage", "armour_damage", "points", "snowballs_spent",
        "golden_spent", "boss_attempts", "boss_damage", "boss_echo_damage",
        "boss_points", "siege_attempts", "siege_damage", "siege_echo_damage",
        "siege_points")}
    for row in rows:
        r = _encounter(row)
        totals["attempts"] += 1
        for key in ("points", "snowballs_spent", "golden_spent"):
            totals[key] += r[key]
        if r["kind"] == "throw":
            totals["pvp_attempts"] += 1
            totals["pvp_hits"] += int(r["hit"])
            totals["critical_hits"] += int(r["critical"])
            totals["knockouts"] += int(r["knocked_out"])
            totals["warmth_damage"] += r["warmth_damage"]
            totals["armour_damage"] += r["armour_damage"]
        elif r["kind"] in ("boss", "siege"):
            kind = r["kind"]
            totals[kind + "_attempts"] += 1
            totals[kind + ("_echo_damage" if r["echo"] else "_damage")] += r["damage"]
            totals[kind + "_points"] += r["points"]
    totals["accuracy"] = (round(100 * totals["pvp_hits"] / totals["pvp_attempts"], 1)
                          if totals["pvp_attempts"] else None)
    return totals


def combat_report(store, season, player_id, *, now=None):
    now = now or datetime.now(timezone.utc)
    event = store.season(season)
    day = event.day(now)
    registered = store.get_player(season, player_id) is not None
    report = {"player_id": str(player_id), "day": day, "registered": registered,
              "daily": None, "recent": []}
    if not registered:
        return report
    args = (season, player_id, season, player_id)
    # One SQL statement gives daily totals and history the same MVCC snapshot
    # on PostgreSQL, and bounds history without truncating today's aggregates.
    valid_day = day is not None and 1 <= day <= 7
    with store.connect() as con:
        rows = con.execute(
            "WITH encounters AS (" + _EVENTS + "), ranked AS ("
            "SELECT encounters.*, ROW_NUMBER() OVER "
            "(ORDER BY at DESC, kind, internal_order DESC) AS history_rank FROM encounters) "
            "SELECT * FROM ranked WHERE history_rank<=30 OR day=? ORDER BY history_rank",
            (*args, day if valid_day else -1)).fetchall()
    if valid_day:
        report["daily"] = _daily(row for row in rows if row["day"] == day)
    report["recent"] = [_encounter(row) for row in rows if row["history_rank"] <= 30]
    return report
