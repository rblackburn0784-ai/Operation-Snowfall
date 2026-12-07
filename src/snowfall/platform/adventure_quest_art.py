"""Exact public R2 artwork registry for illustrated neighbourhood favours."""
from snowfall.platform.adventure_npc_quests import QUESTS

ORIGIN = "https://pub-4a64d40ff594486598346c74ef331a0f.r2.dev"
ROOT = ORIGIN + "/quests/v2913c1/"
INTERFACE = ("journal_cover", "journal_pages", "available", "turn_in", "completed", "showcase")


def quest_art(category, key):
    if category in ("collectibles", "objects", "outcomes") and key in QUESTS:
        return ROOT + category + "/" + key + ".webp"
    if category == "interface" and key in INTERFACE:
        return ROOT + category + "/" + key + ".webp"
    return None


def decorate_quest_rows(rows):
    for row in rows:
        key = row["key"]
        row["object_image"] = quest_art("objects", key)
        if row["status"] in ("ready", "completed"):
            row["outcome_image"] = quest_art("outcomes", key)
        if row["status"] == "completed":
            row["reward_image"] = quest_art("collectibles", key)
            row["seal_image"] = quest_art("interface", "completed")


def decorate_quest_npcs(data):
    for person in data["people"]:
        status = person.get("quest_marker")
        if status in ("available", "turn_in", "completed"):
            person["quest_marker_image"] = quest_art("interface", status)
    decorate_quest_rows(data["quests"])
    data["quest_interface"] = {key: quest_art("interface", key) for key in INTERFACE}
    conversation = data.get("conversation")
    if conversation:
        key = conversation["character"]["key"]
        row = next((row for row in data["quests"] if row["key"] == key), None)
        if row and row["status"] in ("ready", "completed"):
            conversation["quest_outcome"] = row["outcome_image"]
        if row and row["status"] == "completed":
            conversation["quest_reward"] = row["reward_image"]
