"""Artwork must not change encounter authorization or expose undiscovered notes."""
from snowfall.platform import adventure_art as art
from snowfall.platform import adventure_encounter_art as enc
from snowfall.platform.adventure_encounters import CONTENT


def sample(day=1):
    return {"day": day, "location": CONTENT[day - 1][0], "stage": "search",
            "objects": [{"key": "first", "found": False}, {"key": "second", "found": True}],
            "observations": [{"key": "second", "text": "Found"}], "route_key": None}


def test_all_encounters_have_correct_location_fallback():
    for day in range(1, 8):
        view = enc.decorate_encounter(sample(day), {})
        assert view["visual"]["fallback"].endswith(f"scene_{CONTENT[day - 1][0]}.webp")
        assert not view["objects"][0]["image"]


def test_art_requires_scene_and_calibration_and_reveals_only_found_items(tmp_path, monkeypatch):
    monkeypatch.setattr(art, "ART_ROOT", tmp_path)
    for folder in ("scenes", "encounters", "objects"):
        (tmp_path / folder).mkdir()
    (tmp_path / "scenes/scene_market.webp").touch()
    (tmp_path / "objects/encounter_day_1_first.webp").touch()
    (tmp_path / "objects/encounter_day_1_second.webp").touch()
    points = ((10, 10), (100, 10), (100, 100), (10, 100))
    monkeypatch.setattr(enc, "ENCOUNTER_REGIONS", {(1, "first"): points, (1, "second"): points})
    view = enc.decorate_encounter(sample(), {})
    assert not view["visual"]["custom"]
    assert view["objects"][0]["region"] is None
    (tmp_path / "encounters/encounter_day_1.webp").touch()
    view = enc.decorate_encounter(sample(), {})
    assert view["objects"][0]["region"] == points
    assert view["objects"][0]["image"] is None
    assert view["objects"][1]["image"].endswith("encounter_day_1_second.webp")
    assert view["observations"][0]["image"] == view["objects"][1]["image"]


def test_outcome_art_only_after_completion_and_for_saved_route(tmp_path, monkeypatch):
    monkeypatch.setattr(art, "ART_ROOT", tmp_path)
    (tmp_path / "encounters").mkdir()
    (tmp_path / "encounters/encounter_day_1_help_outcome.webp").touch()
    (tmp_path / "encounters/encounter_day_1_prank_outcome.webp").touch()
    view = sample()
    view.update(stage="task", route_key="help", objects=[])
    assert "outcome" not in enc.decorate_encounter(view, {})["visual"]["background"]
    view.update(stage="complete")
    assert enc.decorate_encounter(view, {})["visual"]["background"].endswith("help_outcome.webp")
    view.update(route_key="investigate")
    assert "prank_outcome" not in enc.decorate_encounter(view, {})["visual"]["background"]
