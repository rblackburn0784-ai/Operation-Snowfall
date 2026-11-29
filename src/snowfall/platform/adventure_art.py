"""Presentation-only registry; no game permissions depend on artwork."""
from pathlib import Path
import re

ART_ROOT = Path(__file__).resolve().parent / "static" / "adventure-art"
PUBLIC_ROOT = "/static/adventure-art/"
CATEGORIES = frozenset({"scenes", "maps", "mysteries", "encounters", "portraits",
                        "objects", "collectibles", "puzzles", "interface", "layers", "banners"})
SAFE_NAME = re.compile(r"[a-z0-9][a-z0-9_-]*\.(?:png|webp|svg)\Z")
# Percentage positions on a 1920x1080 canvas. Only use overrides with custom art.
HOTSPOT_LAYOUTS = {
    "scene:office": {
        "inspect:drawer": (59, 73), "inspect:window": (23, 35),
        "inspect:courier": (13, 65), "inspect:clock": (63, 16),
        "inspect:door": (90, 49),
    },
    "scene:alley": {
        "inspect:crates": (19, 68), "inspect:parcel": (57, 80),
        "inspect:lantern": (49, 24), "inspect:return": (84, 51),
    },
    "scene:market": {
        "inspect:stall": (18, 50), "inspect:notice": (90, 38),
        "trail_search:cipher_market": (82, 75),
    },
    "scene:hotel": {
        "inspect:concierge": (30, 53), "inspect:directory": (87, 25),
        "inspect:hatch": (92, 59), "trail_search:cipher_hotel": (92, 35),
        "trail_search:safe_hotel": (81, 59),
    },
    "scene:station": {
        "inspect:ticket": (22, 54), "inspect:board": (88, 22),
        "trail_search:safe_station": (84, 34),
    },
    "scene:ice_house": {
        "inspect:desk": (28, 56), "inspect:frost": (68, 28),
        "trail_search:safe_ice": (67, 85),
    },
    "scene:post_office": {
        "inspect:stamp": (33, 49), "inspect:sacks": (80, 56),
        "trail_search:lantern_post": (12, 83),
    },
    "scene:press_room": {
        "inspect:proof": (35, 64), "inspect:press": (81, 36),
        "trail_search:lantern_press": (81, 76),
    },
    "scene:telegraph": {
        "inspect:tape": (17, 72), "inspect:wire": (75, 30),
        "trail_search:lantern_wire": (68, 42),
    },
    "scene:square": {"inspect:tree": (41, 30), "inspect:bench": (83, 76)},
    "scene:archive": {"inspect:cabinet": (25, 65), "inspect:register": (78, 53)},
    "scene:cipher_room": {"inspect:medal": (54, 63), "inspect:letters": (83, 36)},
    "scene:safe_room": {"inspect:emblem": (37, 57), "inspect:register": (86, 48)},
    "scene:lantern_room": {"inspect:charm": (40, 65), "inspect:receiver": (80, 36)},
}
# Physical public locations on the 4:3 painted atlas. Secret rooms have no
# public pin; their cards appear only after the adventure engine reveals them.
MAP_PINS = {
    "office": (1, 15, 51), "hotel": (2, 55, 21), "market": (3, 26, 80),
    "alley": (4, 14, 27), "station": (5, 88, 15), "ice_house": (6, 22, 10),
    "post_office": (7, 90, 53), "press_room": (8, 79, 35),
    "telegraph": (9, 74, 76), "square": (10, 46, 48),
}
SCENE_LAYERS = {
    "scene:office": (("office_drawer_open.png", "i:brass_key"),
                     ("office_door_open.png", "door_open")),
    "scene:alley": (("alley_parcel_recovered.png", "i:dispatch"),),
}
ICONS = {"courier": "speak", "concierge": "speak", "door": "enter",
         "return": "enter", "hatch": "enter", "parcel": "collect"}


def asset(category, filename):
    if category not in CATEGORIES or not isinstance(filename, str) or not SAFE_NAME.fullmatch(filename):
        return None
    if not (ART_ROOT / category / filename).is_file():
        return None
    return PUBLIC_ROOT + category + "/" + filename


def scene_visual(kind, key, fallback, state):
    if kind == "scene":
        category, filename = "scenes", f"scene_{key}.webp"
    elif kind in ("mystery", "encounter"):
        category = "mysteries" if kind == "mystery" else "encounters"
        filename = f"{kind}_day_{key}.webp"
    else:
        category, filename = "maps", "winter_underworld_map.webp"
    primary = asset(category, filename)
    facts = set(state.get("flags", [])) | {"i:" + item for item in state.get("items", [])}
    layers = []
    if primary:
        for name, condition in SCENE_LAYERS.get(f"{kind}:{key}", ()):
            image = asset("layers", name) if condition in facts else None
            if image:
                layers.append({"src": image})
    return {"background": primary or fallback, "fallback": fallback, "layers": layers,
            "custom": bool(primary), "canvas": {"width": 1920, "height": 1440 if kind == "map" and primary else 1080}}


def hotspot_visual(spot, scene_id, action, visual, *, icon=None):
    out = dict(spot)
    position = HOTSPOT_LAYOUTS.get(scene_id, {}).get(action + ":" + spot["key"]) if visual["custom"] else None
    out["fallback_x"], out["fallback_y"] = spot["x"], spot["y"]
    if position:
        out["x"], out["y"] = position
    out["x"] = max(8, min(92, float(out["x"])))
    out["y"] = max(10, min(90, float(out["y"])))
    out["icon"] = icon or ICONS.get(spot["key"], "examine")
    return out


def decorate_casebook(book):
    for loc in book["locations"]:
        loc["image"] = asset("maps", f"map_{loc['key']}.webp")
    for item in book["collectibles"]:
        key = item["key"].replace(":", "_")
        if item["category"] == "city":
            key = item["key"].split(":", 1)[1]
        item["image"] = asset("collectibles", f"collectible_{key}.png")
    for day in book["days"]:
        if day["status"] == "upcoming":
            continue
        for note in day["mystery"]["evidence"]:
            if note.get("key"):
                note["image"] = asset("objects", f"mystery_day_{day['day']}_{note['key']}.png")
        for note in day["mystery"]["interviews"]:
            if note.get("key"):
                note["image"] = asset("portraits", f"suspect_day_{day['day']}_{note['key']}.webp")
    return book


def decorate_adventure(view, state):
    scene = view["scene"]
    key = scene["key"]
    visual = scene_visual("map" if key == "city" else "scene", key, scene["art"], state)
    scene["visual"] = visual
    scene["hotspots"] = [hotspot_visual(h, f"scene:{key}", "inspect", visual) for h in scene["hotspots"]]
    for loc in view["city"]["locations"]:
        loc["image"] = asset("maps", f"map_{loc['key']}.webp")
        pin = MAP_PINS.get(loc["key"])
        loc["map_pin"] = {"number": pin[0], "x": pin[1], "y": pin[2]} if pin else None
    for item in view["inventory"]:
        name = "dispatch_envelope" if item["key"] == "dispatch" else item["key"]
        item["image"] = asset("objects", f"item_{name}.png")
    for h in view["trails"]["objects"]:
        h.update(hotspot_visual(h, f"scene:{key}", "trail_search", visual, icon="search"))
    for lock in view["trails"]["locks"]:
        lock["image"] = asset("puzzles", f"{lock['key']}_panel.png")
    case = view.get("investigation")
    if case:
        day = case["day"]
        visual = scene_visual("mystery", day, case["art"], state)
        case["visual"] = visual
        case["clues"] = [hotspot_visual(h, f"mystery:{day}", "case_search", visual) for h in case["clues"]]
        case["distraction"] = hotspot_visual({"key": "distraction", "label": "Unusual object", "x": 90, "y": 85},
                                             f"mystery:{day}", "case_search", visual)
        for clue in case["clues"]:
            if clue["found"]:
                clue["image"] = asset("objects", f"mystery_day_{day}_{clue['key']}.png")
        for suspect in case["suspects"]:
            suspect["image"] = asset("portraits", f"suspect_day_{day}_{suspect['key']}.webp")
    encounter = view.get("encounter")
    if encounter:
        day = encounter["day"]
        visual = scene_visual("encounter", day, f"/art/v290/mysteries/day_{day}.webp", state)
        encounter["visual"] = visual
        encounter["portrait"] = asset("portraits", f"encounter_day_{day}.webp")
        encounter["objects"] = [hotspot_visual(h, f"encounter:{day}", "encounter_search", visual)
                                for h in encounter["objects"]]
    decorate_casebook(view["casebook"])
    return view
