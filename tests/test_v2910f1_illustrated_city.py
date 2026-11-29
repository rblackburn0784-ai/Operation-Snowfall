"""The complete illustrated atlas must ship with aligned scene artwork."""
from PIL import Image

from snowfall.platform import adventure_art as art
from snowfall.platform.adventure import SCENES
from snowfall.platform.adventure_city import LOCATIONS, atlas
from snowfall.platform.adventure_trails import TRAILS


def test_all_29_illustrations_decode_at_production_dimensions():
    paths = {art.ART_ROOT / "maps" / "winter_underworld_map.webp": (1920, 1440)}
    for key in LOCATIONS:
        paths[art.ART_ROOT / "scenes" / f"scene_{key}.webp"] = (1920, 1080)
        paths[art.ART_ROOT / "maps" / f"map_{key}.webp"] = (768, 512)
    assert len(paths) == 29
    assert sum(path.stat().st_size for path in paths) < 12_000_000
    for path, size in paths.items():
        with Image.open(path) as image:
            assert image.format == "WEBP"
            assert image.size == size
            image.load()


def test_every_exploration_and_trail_hotspot_is_aligned():
    expected = {
        f"scene:{key}": {f"inspect:{target}" for target in SCENES[key]["targets"]}
        for key in LOCATIONS
    }
    for trail, rule in TRAILS.items():
        for clue, (location, *_rest) in rule["clues"].items():
            expected[f"scene:{location}"].add(f"trail_search:{trail}_{clue}")
    assert set(expected) == set(art.HOTSPOT_LAYOUTS)
    assert sum(len(v) for v in expected.values()) == 42
    for scene_id, actions in expected.items():
        assert actions == set(art.HOTSPOT_LAYOUTS[scene_id])
        key = scene_id.split(":")[1]
        visual = art.scene_visual("scene", key, SCENES[key]["art"], {})
        assert visual["custom"]
        for action in actions:
            x, y = art.HOTSPOT_LAYOUTS[scene_id][action]
            assert 8 <= x <= 92 and 10 <= y <= 90
            assert visual["background"].endswith(f"scene_{key}.webp")


def test_atlas_has_only_public_building_regions():
    assert set(art.MAP_REGIONS) == {key for key, rule in LOCATIONS.items() if not rule[4]}
    assert set(art.MAP_PARENTS) == {key for key, rule in LOCATIONS.items() if rule[4]}
    assert set(art.MAP_PARENTS.values()) <= set(art.MAP_REGIONS)
    for region in art.MAP_REGIONS.values():
        assert len(region) >= 8
        assert all(0 <= x <= 960 and 0 <= y <= 720 for x, y in region)
    city = atlas({"flags": [], "visited": [], "discoveries": []}, 1, SCENES)
    assert all(loc["key"] in art.MAP_REGIONS for loc in city["locations"])
    visual = art.scene_visual("map", "city", "/static/snowfall-city-wallpaper.webp", {})
    assert visual["custom"] and visual["canvas"] == {"width": 1920, "height": 1440}
    assert visual["background"].endswith("winter_underworld_map.webp")
