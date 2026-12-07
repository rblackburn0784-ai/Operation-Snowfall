"""Honorary milestones derived from existing canonical records. No awards or writes."""
from snowfall.platform.adventure_npcs import PEOPLE, relationship
from snowfall.platform.adventure_npc_quests import QUESTS, quest_stage
from snowfall.platform.adventure_rumours import RUMOURS, rumours_view
from snowfall.services.social_arcade import GAMES

# key, label, group, rarity, measure, target, description, hidden
SPECS = (
    ("dispatch", "The First Dispatch", "Exploration", "Common", "dispatch", 1, "Complete the opening dispatch.", False),
    ("city_explorer", "Winter Wanderer", "Exploration", "Uncommon", "public_visited", 5, "Visit five open public city locations.", False),
    ("detective", "Winter Detective", "Exploration", "Rare", "mysteries", 3, "Solve three Christmas mysteries.", False),
    ("seven_cases", "Master of Mysteries", "Exploration", "Legendary", "mysteries", 7, "Solve all seven Christmas mysteries.", False),
    ("encounters", "Seasonal Adventurer", "Exploration", "Rare", "encounters", 3, "Complete three winter encounters.", False),
    ("trails", "Keeper of the Trails", "Exploration", "Epic", "trails", 3, "Solve all three treasure trails.", False),
    ("first_contact", "A Friendly Face", "Neighbourhood", "Common", "met", 1, "Meet a resident.", False),
    ("familiar", "Known Around Town", "Neighbourhood", "Rare", "familiar", 6, "Become familiar or trusted with six residents.", False),
    ("trusted", "A Friend in Winter", "Neighbourhood", "Epic", "trusted", 3, "Become a trusted friend of three residents.", False),
    ("all_contacts", "Everybody Knows Your Name", "Neighbourhood", "Epic", "met", 12, "Meet all twelve residents.", False),
    ("first_favour", "A Helping Hand", "Neighbourhood", "Common", "favours", 1, "Complete a neighbourhood favour.", False),
    ("all_favours", "Heart of the Neighbourhood", "Neighbourhood", "Legendary", "favours", 12, "Complete all twelve favours.", False),
    ("first_story", "Between the Lanterns", "Neighbourhood", "Uncommon", "rumours", 1, "Discover a local story.", False),
    ("all_stories", "Keeper of Winter Stories", "Neighbourhood", "Legendary", "rumours", 12, "Discover all twelve rumours.", False),
    ("arcade_first", "Arcade Regular", "Arcade", "Common", "arcade_games", 1, "Finish a classic shared arcade game.", False),
    ("arcade_tour", "Grand Arcade Tour", "Arcade", "Epic", "arcade_modes", 5, "Finish all five classic shared arcade game types.", False),
    ("arcade_ten", "Winter Arcade Enthusiast", "Arcade", "Rare", "arcade_games", 10, "Finish ten classic shared arcade games.", False),
    ("collection_ten", "Cabinet of Curiosities", "Collection", "Rare", "collectibles", 10, "Earn ten adventure keepsakes.", False),
    ("collection_all", "The Complete Winter", "Collection", "Legendary", "collectibles", 39, "Earn all 39 adventure keepsakes.", False),
    ("hidden_secret", "A Secret in the Snow", "Hidden", "Rare", "secret_encounters", 1, "Discover a secret encounter.", True),
    ("hidden_all", "The City's Best-Kept Secrets", "Hidden", "Legendary", "secret_encounters", 7, "Discover all seven secret encounters.", True),
)


def milestone_view(con, season, user, state, book, through):
    through = max(0, min(7, int(through or 0)))
    history = state.get("npc_history", {})
    profiles = [relationship(history, key, through) for key in PEOPLE]
    counts = book.get("progress", {})
    arcade = con.execute(
        "SELECT mode,COUNT(*) AS played FROM social_arcade_runs WHERE season_key=? "
        "AND discord_user_id=? AND day<=? AND status='finished' GROUP BY mode",
        (season,user,through)).fetchall()
    arcade_counts = {row["mode"]:int(row["played"]) for row in arcade if row["mode"] in GAMES}
    measures = {
        "dispatch": int(bool(book.get("dispatch"))),
        "public_visited": sum(bool(loc["visited"]) and not loc["secret"] and loc["opens_day"] <= through
                              for loc in book.get("locations", [])),
        "mysteries": counts.get("mysteries", {}).get("done", 0),
        "encounters": counts.get("encounters", {}).get("done", 0),
        "trails": counts.get("trails", {}).get("done", 0),
        "met": sum(p["days_met"] > 0 for p in profiles),
        "familiar": sum(p["level"] in ("Familiar face","Trusted friend") for p in profiles),
        "trusted": sum(p["level"] == "Trusted friend" for p in profiles),
        "favours": sum(quest_stage(state,k,through) == "completed" for k in QUESTS),
        "rumours": sum(r["found"] for r in rumours_view(state,through) if r["key"] in RUMOURS),
        "arcade_games": sum(arcade_counts.values()),
        "arcade_modes": len(arcade_counts),
        "collectibles": counts.get("collectibles", {}).get("done", 0),
        "secret_encounters": sum(bool(d.get("secret")) for d in book.get("days", [])),
    }
    rows = []
    hidden_remaining = 0
    for key,label,category,rarity,measure,target,description,hidden in SPECS:
        progress = min(target,max(0,int(measures[measure])))
        unlocked = progress >= target
        if hidden and not unlocked:
            hidden_remaining += 1
            continue
        rows.append({"key":key,"label":label,"category":category,"rarity":rarity,
                     "progress":progress,"target":target,"description":description,
                     "unlocked":unlocked})
    return {"items":rows,"hidden_remaining":hidden_remaining,
            "total":len(SPECS),"earned":sum(row["unlocked"] for row in rows)}
