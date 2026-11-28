"""Presentation-only registry; no game permissions depend on artwork."""
from pathlib import Path
import re

ART_ROOT = Path(__file__).resolve().parent / "static" / "adventure-art"
PUBLIC_ROOT = "/static/adventure-art/"
CATEGORIES = frozenset({"scenes", "maps", "mysteries", "encounters", "portraits",
                        "objects", "collectibles", "puzzles", "interface", "layers", "banners"})
SAFE_NAME = re.compile(r"[a-z0-9][a-z0-9_-]*\.(?:png|webp|svg)\Z")
# Percentage positions on a 1920x1080 canvas. Only use overrides with custom art.
HOTSPOT_LAYOUTS = {}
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
            "custom": bool(primary), "canvas": {"width": 1920, "height": 1080}}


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
