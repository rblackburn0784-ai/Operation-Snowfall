"""Validated, versioned wardrobe studio export; never changes game data."""
from copy import deepcopy
import json
from math import isfinite
from pathlib import Path

BASE = "2.9.16-ALPHA2f"
SOURCE = Path(__file__).with_name("studio_corrections.json")
DEFAULT = (0, 0, 1, 0)
# The expanded scarves were previously narrowed. Matching the approved
# original scarf requires up to 1.5789 of their earlier width.
EXPANDED_SCARVES = frozenset({
    "cranberry_scarf", "evergreen_scarf", "ivory_scarf", "midnight_scarf",
    "plaid_scarf", "aurora_scarf",
})


def validate_export(data, pack):
    if not isinstance(data, dict) or set(data) != {"schema", "base", "pairs"}:
        raise ValueError("Invalid studio export")
    if type(data["schema"]) is not int or data["schema"] != 1 or data["base"] != BASE:
        raise ValueError("Studio calibration base mismatch")
    pairs = data["pairs"]
    if not isinstance(pairs, dict) or len(pairs) > 800:
        raise ValueError("Invalid studio calibration pairs")
    keys = {key: slot for slot, values in pack.slots.items() for key in values}
    result = {}
    for pair, delta in pairs.items():
        if not isinstance(pair, str) or pair.count(":") != 1:
            raise ValueError("Invalid studio pair")
        profile, key = pair.split(":")
        if profile not in pack.fit or key not in keys:
            raise ValueError("Unknown studio portrait or item")
        if not isinstance(delta, list) or len(delta) != 4 or any(
                type(value) not in (float, int) or not isfinite(value) for value in delta):
            raise ValueError("Invalid studio adjustment")
        dx, dy, scale, angle = delta
        max_scale = 1.6 if key in EXPANDED_SCARVES else 1.5
        if not (-15 <= dx <= 15 and -15 <= dy <= 15 and
                .6 <= scale <= max_scale and -30 <= angle <= 30):
            raise ValueError("Studio adjustment outside safe limits")
        if keys[key] == "coat" and angle != 0:
            raise ValueError("Coat rotation is disabled to preserve clipping parity")
        result[pair] = [dx,dy,scale,angle]
    return result


def load_overrides(pack, path=SOURCE):
    return validate_export(json.loads(Path(path).read_text(encoding="utf-8")), pack)


def adjusted_placement(placement, delta, inset):
    """Translate in crop percentage units, scale about contact anchor."""
    x,y,w,h,ax,ay,angle,z = placement
    dx,dy,scale,da = delta
    well = 1-2*inset/100
    return [round(n,4) for n in (x+dx*well,y+dy*well,w*scale,h*scale,
                                 ax,ay,angle+da)]+[z]


def apply_overrides(layouts, pairs, insets):
    if not pairs:
        return layouts
    result = deepcopy(layouts)
    for pair, delta in pairs.items():
        profile, key = pair.split(":")
        for mode, inset in insets.items():
            result[mode][profile][key] = adjusted_placement(
                layouts[mode][profile][key], delta, inset)
    return result
