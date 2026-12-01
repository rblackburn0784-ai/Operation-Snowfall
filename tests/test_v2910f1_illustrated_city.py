"""The complete illustrated atlas must ship with aligned scene artwork."""
from PIL import Image

from snowfall.platform import adventure_art as art
from snowfall.platform.adventure import SCENES
from snowfall.platform.adventure_city import LOCATIONS, atlas
from snowfall.platform.adventure_trails import TRAILS
from snowfall.services.mysteries import CASES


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
    assert set(expected) == {key for key in art.HOTSPOT_LAYOUTS if key.startswith("scene:")}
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


def test_mystery_hotspots_and_illustrations_when_installed():
    expected = {
        f"mystery:{case.day}": {f"case_search:{key}" for key, *_ in case.leads}
        | {"case_search:distraction"}
        for case in CASES
    }
    layouts = {key for key in art.HOTSPOT_LAYOUTS if key.startswith("mystery:")}
    scenes = list((art.ART_ROOT / "mysteries").glob("mystery_day_*.webp"))
    objects = list((art.ART_ROOT / "objects").glob("mystery_day_*.png"))
    if not layouts and not scenes and not objects:
        return  # Pre-import branch: artwork is optional until the release is installed.
    assert layouts == set(expected)
    assert len(scenes) == 7 and len(objects) == 28
    for case in CASES:
        layout = art.HOTSPOT_LAYOUTS[f"mystery:{case.day}"]
        assert set(layout) == expected[f"mystery:{case.day}"]
        visual = art.scene_visual("mystery", case.day, "/fallback.webp", {})
        assert visual["custom"]
        with Image.open(art.ART_ROOT / "mysteries" / f"mystery_day_{case.day}.webp") as image:
            assert image.format == "WEBP" and image.size == (1920, 1080)
            image.load()
        for action, (x, y) in layout.items():
            assert 8 <= x <= 92 and 10 <= y <= 90
            key = action.split(":", 1)[1]
            with Image.open(art.ART_ROOT / "objects" / f"mystery_day_{case.day}_{key}.png") as image:
                assert image.format == "PNG" and image.size == (512, 512)
                image.load()

def test_all_mystery_regions_cover_the_canonical_objects():
    assert set(art.MYSTERY_REGIONS) == {case.day for case in CASES}
    for case in CASES:
        regions = art.MYSTERY_REGIONS[case.day]
        assert set(regions) == {key for key, *_ in case.leads} | {"distraction"}
        for points in regions.values():
            assert len(points) >= 4
            assert all(0 <= x <= 1920 and 0 <= y <= 1080 for x, y in points)
            assert max(x for x, _ in points) - min(x for x, _ in points) >= 80
            assert max(y for _, y in points) - min(y for _, y in points) >= 45

def test_environment_regions_cover_every_scene_and_trail_target():
    for key in LOCATIONS:
        regions = art.SCENE_REGIONS[key]
        assert set(regions) == set(art.HOTSPOT_LAYOUTS[f"scene:{key}"])
        for action, points in regions.items():
            assert len(points) >= 4
            assert all(0 <= x <= 1920 and 0 <= y <= 1080 for x, y in points)
            spot = {"key": action.split(":", 1)[1], "x": 50, "y": 50}
            decorated = art.hotspot_visual(spot, f"scene:{key}", action.split(":")[0],
                                           {"custom": True})
            assert decorated["region"] == points
            assert "region" not in art.hotspot_visual(
                spot, f"scene:{key}", action.split(":")[0], {"custom": False})


def test_environment_inspection_state_and_legacy_inference():
    from snowfall.platform.adventure import _fresh, _was_inspected

    state = _fresh()
    assert not _was_inspected(state, "office", "clock", {})
    state["inspected"].append("office:clock")
    assert _was_inspected(state, "office", "clock", {})
    assert not _was_inspected(state, "hotel", "clock", {})
    state["items"].append("brass_key")
    assert _was_inspected(state, "office", "drawer", {"give": ["brass_key"]})
    state.pop("inspected")
    assert _was_inspected(state, "office", "drawer", {"give": ["brass_key"]})
