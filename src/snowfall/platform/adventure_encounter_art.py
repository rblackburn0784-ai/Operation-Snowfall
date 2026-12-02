"""Presentation-only encounter artwork; all actions remain server-authorized.

Region polygons are calibrated on final 1920x1080 backgrounds. A background alone
does not activate image search: every current object must have a verified region.
"""
from snowfall.platform.adventure_art import asset, scene_visual

ROUTES = frozenset({"help", "investigate", "prank"})
# Artwork follow-up fills these with hand-traced polygons on the actual E1-E7 art.
# Keys: (day, "first" | "second" | route). Never guess positions on fallback art.
ENCOUNTER_REGIONS = {}


def object_image(day, key, route=None):
    suffix = route if key == "task" and route in ROUTES else key
    if suffix not in {"first", "second"} | ROUTES:
        return None
    return asset("objects", f"encounter_day_{day}_{suffix}.webp")


def decorate_encounter(encounter, state):
    day = encounter["day"]
    location = encounter["location"]
    stage = encounter["stage"]
    route = encounter.get("route_key")
    fallback = scene_visual("scene", location, "/static/adventure-office.svg", state)["background"]
    visual = scene_visual("encounter", day, fallback, state)
    # Completion art is available only for the saved canonical route.
    if stage == "complete" and route in ROUTES:
        outcome = asset("encounters", f"encounter_day_{day}_{route}_outcome.webp")
        if outcome:
            visual["background"] = outcome
            visual["custom"] = True
    encounter["visual"] = visual
    for obj in encounter["objects"]:
        suffix = route if obj["key"] == "task" else obj["key"]
        obj["region"] = ENCOUNTER_REGIONS.get((day, suffix)) if visual["custom"] else None
        obj["image"] = object_image(day, obj["key"], route) if obj["found"] else None
    for note in encounter["observations"]:
        if note.get("key"):
            note["image"] = object_image(day, note["key"], route)
    return encounter
