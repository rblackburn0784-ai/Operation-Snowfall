"""Private, read-only daily recaps from canonical records."""
 
def chronicle_view(con, season, user, state, book, through):
    args = (season, user, through)
    points = {int(r[0]): int(r[1]) for r in con.execute(
        "SELECT day,COALESCE(SUM(points),0) FROM score_ledger "
        "WHERE season_key=? AND player_id=? AND day<=? GROUP BY day", args)}
    claims = {int(r[0]): int(r[1]) for r in con.execute(
        "SELECT day,COUNT(*) FROM quest_claims WHERE season_key=? "
        "AND discord_user_id=? AND day<=? GROUP BY day", args)}
    gifts = {int(r[0]): int(r[1]) for r in con.execute(
        "SELECT day,COUNT(*) FROM mystery_gifts WHERE season_key=? "
        "AND discord_user_id=? AND day<=? GROUP BY day", args)}
    result = []
    for record in book.get("days", []):
        day = record["day"]
        if day > through or record["status"] == "upcoming":
            continue
        result.append({
            "day": day, "points": points.get(day, 0),
            "assignments": claims.get(day, 0), "presents": gifts.get(day, 0),
            "mystery_solved": record["mystery"]["status"] == "solved",
            "clues": len(record["mystery"]["evidence"]),
            "encounter_completed": record["encounter"]["status"] == "completed",
            "secret_completed": bool(record["secret"]),
            "favours": sum(q.get("completed") == day for q in state.get("npc_quests", {}).values()),
            "stories": sum(r.get("found") == day for r in state.get("npc_rumours", {}).values()),
            "dated_keepsakes": sum(c.get("day") == day for c in book.get("collectibles", [])),
        })
    return result
