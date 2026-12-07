"""Private, scoring-neutral city folklore; no mystery solutions or hidden-room unlocks."""
from snowfall.platform.adventure_city import available
from snowfall.platform.adventure_npc_quests import quest_stage

# Source, first day, relationship gate, public destination, lead, discovery.
# Each NPC supplies a distinct lead; every destination opens by the lead's day.
RUMOURS = {
    "market_trader": (1, "Familiar face", "market", "The brass bell",
        "Look beneath the market's old bell. The traders used to leave a Christmas wish there.",
        "A faded wish reads: May no neighbour go hungry this winter."),
    "florist": (1, "Familiar face", "hotel", "The evergreen tradition",
        "The hotel lobby wreath has an old dedication tucked behind its ribbon.",
        "The dedication remembers the florist who brought greenery to the city during a bitter winter."),
    "concierge": (1, "Trusted friend", "hotel", "The guest's promise",
        "An old guest's handwritten promise is tucked into the public lobby guestbook.",
        "The guest promised to return every Christmas to thank the staff who sheltered him."),
    "bellhop": (1, "Familiar face", "hotel", "The travelling postcard",
        "A forgotten postcard sits in the public reception display. It has travelled farther than most guests.",
        "A postcard from a distant snowy town thanks the hotel for a warm welcome."),
    "porter": (2, "Familiar face", "station", "The midnight whistle",
        "There is a dedication beside the public departure board to the crews who kept the trains running.",
        "The inscription honours railway workers who brought families home through the snow."),
    "street_vendor": (2, "Familiar face", "market", "The last cup",
        "Find the little chalk inscription at the cocoa stall.",
        "The stall once offered its last cup free to anyone who had nowhere warm to go."),
    "bartender": (3, "Trusted friend", "ice_house", "The quiet toast",
        "An old toast is written on a card in the public reception area.",
        "The card proposes a toast to absent friends and those working through Christmas."),
    "parade_clerk": (4, "Familiar face", "post_office", "The unaddressed greeting",
        "The public noticeboard holds a greeting addressed to the whole neighbourhood.",
        "The greeting wishes every household a peaceful Christmas, signed simply: A neighbour."),
    "photographer": (5, "Familiar face", "market", "A winter frame",
        "A small caption beside the market's public photo display tells an overlooked story.",
        "The photograph preserves the year neighbours rebuilt the market stalls together after a storm."),
    "operator": (6, "Familiar face", "telegraph", "The faraway greeting",
        "A festive message has been pinned on the public telegraph noticeboard.",
        "A distant family sent their thanks to the operators for keeping them connected."),
    "caroler": (7, "Familiar face", "square", "The forgotten verse",
        "Look for the dedication on the public song sheets in the square.",
        "The dedication remembers the neighbours who first gathered to sing through the winter."),
    "volunteer": (7, "Familiar face", "square", "The empty chair",
        "The celebration welcome table has a little note about an extra chair.",
        "The extra chair is a reminder that there is always room for one more neighbour."),
}


def _seen(state, key, field, day):
    value = state.get("npc_rumours", {}).get(key, {}).get(field)
    return isinstance(day, int) and isinstance(value, int) and 1 <= value <= day


def _mark(state, key, field, day):
    record = state.setdefault("npc_rumours", {}).setdefault(key, {})
    record[field] = min(record.get(field, day), day)


def can_hear(state, key, day, level):
    if key not in RUMOURS or not isinstance(day, int) or not 1 <= day <= 7:
        return False
    opens, required, location, *_ = RUMOURS[key]
    rank = {"Stranger": 0, "Acquaintance": 1, "Familiar face": 2, "Trusted friend": 3}
    # Completing the giver's favour offers an alternative to multi-day trust.
    return day >= opens and available(location, state, day) and (
        rank.get(level, 0) >= rank[required] or quest_stage(state,key,day) == "completed")


def hear_rumour(state, key, day, level):
    if not can_hear(state,key,day,level):
        raise ValueError("This character is not ready to share that rumour.")
    _mark(state,key,"heard",day)
    return RUMOURS[key][4]


def investigate_rumour(state, key, day):
    if key not in RUMOURS or not _seen(state,key,"heard",day):
        raise ValueError("Hear the rumour before investigating.")
    if _seen(state,key,"found",day):
        raise ValueError("This story has already been discovered.")
    destination = RUMOURS[key][2]
    if state["scene"] != destination or not available(destination,state,day):
        raise ValueError("Visit the rumour's location first.")
    _mark(state,key,"found",day)
    return RUMOURS[key][5]


def rumours_view(state, day):
    from snowfall.platform.adventure_characters import character_view
    from snowfall.platform.adventure_npc_quests import LOCATIONS
    rows = []
    for key, (_, _, location, title, lead, discovery) in RUMOURS.items():
        if not _seen(state,key,"heard",day):
            continue
        found = _seen(state,key,"found",day)
        rows.append({"key":key,"title":title,"source":character_view(key)["name"],
                     "location":LOCATIONS[location],"lead":lead,"found":found,
                     "discovery":discovery if found else None,
                     "can_search":not found and state["scene"] == location and available(location,state,day)})
    return rows
