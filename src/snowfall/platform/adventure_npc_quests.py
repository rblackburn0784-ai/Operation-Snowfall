"""Narrative-only side favours, stored in the existing canonical adventure save."""
from snowfall.platform.adventure_city import available

# Title, destination, task, souvenir, giver prompt, completion line.
QUESTS = {
    "market_trader": ("A Warm Welcome", "hotel", "Leave a market welcome notice at the hotel",
                      "Trader's brass token", "Would you leave our welcome notice at the hotel?",
                      "Now the new arrivals will know where to find us."),
    "florist": ("Winter Greenery", "market", "Arrange a display of winter greenery",
                "Holly ribbon", "Could you arrange the winter greenery for our display?",
                "A little green makes the whole street brighter."),
    "concierge": ("A Neighbourly Courtesy", "market", "Deliver the hotel's seasonal greetings",
                  "Concierge’s courtesy seal", "Please carry our seasonal greetings to the market.",
                  "A courteous greeting goes a long way."),
    "bellhop": ("The Welcome Desk", "hotel", "Lay out welcome cards at the reception desk",
                "Bellhop's luggage tag", "Could you help me lay out our welcome cards?",
                "The next guests will feel right at home."),
    "porter": ("Platform Greetings", "station", "Put up a seasonal platform welcome sign",
               "Porter's platform ticket", "Could you put up the welcome sign for arriving families?",
               "That will give the platform a warmer welcome."),
    "street_vendor": ("Cocoa for the City", "market", "Set out the vendor's cocoa menu",
                      "Cocoa stall ticket", "Would you take my cocoa menu over to the market?",
                      "There is always room for another warm cup."),
    "bartender": ("A Quiet Evening", "ice_house", "Arrange the winter evening table cards",
                  "Ice Bar coaster", "Help me set out the table cards, would you?",
                  "Now the evening can begin in peace."),
    "parade_clerk": ("Seasonal Post", "post_office", "Sort the festive greeting cards",
                    "Clerk’s festive postage label", "Could you put these greeting cards in order?",
                    "Every greeting has a home to go to now."),
    "photographer": ("A City in Snow", "market", "Choose a public winter street scene for a photograph",
                     "Photographer's winter print", "Find me a lovely public winter scene in the market.",
                     "That picture will preserve a wonderful memory."),
    "operator": ("Warm Words", "telegraph", "Prepare a festive public greeting for the noticeboard",
                 "Telegraph greeting slip", "Would you prepare a festive greeting for the noticeboard?",
                 "A few kind words can travel a long way."),
    "caroler": ("A Song for Everyone", "square", "Arrange song sheets for the community singers",
                "Caroler's song sheet", "Could you set out the song sheets for our singers?",
                "Now everyone can sing along."),
    "volunteer": ("A Place for Everyone", "square", "Set out the community celebration welcome cards",
                  "Winter volunteer ribbon", "Help me prepare a welcome for the celebration.",
                  "Everyone belongs at this celebration."),
}

LOCATIONS = {
    "market": "Winter Market", "hotel": "Grand Hotel", "station": "Midnight Railway Station",
    "ice_house": "Ice House", "post_office": "Christmas Post Office",
    "press_room": "Snowfall Wire Press Room", "telegraph": "Telegraph Office",
    "square": "Christmas Square",
}


def quest_stage(state, key, day):
    """Project saved milestones onto the current event day (including QA rewinds)."""
    if not isinstance(day, int) or not 1 <= day <= 7:
        return "unaccepted"
    record = state.get("npc_quests", {}).get(key, {})
    for field, stage in (("completed", "completed"), ("worked", "ready"), ("accepted", "active")):
        value = record.get(field)
        if isinstance(value, int) and 1 <= value <= day:
            return stage
    return "unaccepted"


def _mark(state, key, field, day):
    record = state.setdefault("npc_quests", {}).setdefault(key, {})
    record[field] = min(record.get(field, day), day)


def quest_accept(state, key, day, level):
    if key not in QUESTS or level not in ("Familiar face", "Trusted friend"):
        raise ValueError("Get to know this character before accepting a favour.")
    if quest_stage(state, key, day) != "unaccepted":
        raise ValueError("This favour has already been accepted.")
    _mark(state, key, "accepted", day)
    return QUESTS[key][4] + " " + QUESTS[key][2] + "."


def quest_work(state, key, day):
    if key not in QUESTS or quest_stage(state, key, day) != "active":
        raise ValueError("That favour is not ready for this task.")
    destination = QUESTS[key][1]
    if state.get("scene") != destination or not available(destination, state, day):
        raise ValueError("Travel to the favour's destination first.")
    _mark(state, key, "worked", day)
    return "Task completed. Return to the character who asked for your help."


def quest_finish(state, key, day):
    if key not in QUESTS or quest_stage(state, key, day) != "ready":
        raise ValueError("Complete the favour before returning for its reward.")
    _mark(state, key, "completed", day)
    return QUESTS[key][5] + " Keepsake earned: " + QUESTS[key][3] + "."


def quest_choices(state, key, day, level):
    stage = quest_stage(state, key, day)
    if key not in QUESTS:
        return []
    if stage == "unaccepted" and level in ("Familiar face", "Trusted friend"):
        return [{"key": "quest_accept", "label": "Offer to help: " + QUESTS[key][0], "heard": False}]
    if stage == "ready":
        return [{"key": "quest_finish", "label": "Report completed favour", "heard": False}]
    return []


def quest_journal(state, day, period="morning"):
    # Imported here to avoid a module initialization cycle.
    from snowfall.platform.adventure_npcs import PEOPLE
    from snowfall.platform.adventure_npc_schedule import npc_location
    from snowfall.platform.adventure_characters import character_view

    rows = []
    for key, spec in QUESTS.items():
        stage = quest_stage(state, key, day)
        if stage == "unaccepted":
            continue
        destination = spec[1]
        giver = npc_location(key, state, day, period) or PEOPLE[key][0]
        rows.append({
            "key": key, "title": spec[0], "status": stage,
            "giver": character_view(key)["name"], "return_location": LOCATIONS[giver],
            "return_location_key": giver,
            "destination": LOCATIONS[destination], "task": spec[2],
            "reward": spec[3] if stage == "completed" else None,
            "can_work": stage == "active" and state.get("scene") == destination
                        and available(destination, state, day),
        })
    return rows


def quest_collectibles(state, through):
    return [
        {"key": "npc_quest:" + key, "category": "npc_quest",
         "label": spec[3], "description": spec[0],
         "day": state["npc_quests"][key]["completed"]}
        for key, spec in QUESTS.items()
        if quest_stage(state, key, through) == "completed"
    ]
