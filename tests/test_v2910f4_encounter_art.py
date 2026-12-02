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


def test_all_35_objects_have_scene_regions_or_explicit_closeups():
    expected = {(d, k) for d in range(1, 8) for k in ("first", "second", "help", "investigate", "prank")}
    assert set(enc.ENCOUNTER_REGIONS) | enc.CLOSEUP_TASKS == expected
    assert not set(enc.ENCOUNTER_REGIONS) & enc.CLOSEUP_TASKS
    assert len(enc.ENCOUNTER_REGIONS) == 25
    for points in [*enc.ENCOUNTER_REGIONS.values(), enc.CLOSEUP_REGION]:
        assert len(points) >= 4
        assert all(0 <= x <= 1920 and 0 <= y <= 1080 for x, y in points)


def test_closeup_uses_only_selected_task_and_saved_discovery(tmp_path, monkeypatch):
    monkeypatch.setattr(art, "ART_ROOT", tmp_path)
    for folder in ("scenes", "encounters", "objects"):
        (tmp_path / folder).mkdir()
    (tmp_path / "encounters/encounter_day_3.webp").touch()
    for route in enc.ROUTES:
        (tmp_path / f"objects/encounter_day_3_{route}.webp").touch()
    view = sample(3)
    view.update(stage="task", route_key="help", objects=[{"key": "task", "found": False}])
    view = enc.decorate_encounter(view, {})
    assert view["visual"]["closeup"]
    assert view["visual"]["background"].endswith("encounter_day_3_help.webp")
    assert view["objects"][0]["region"] == enc.CLOSEUP_REGION
    assert view["objects"][0]["image"] is None
    assert view["history_regions"] == []
    view["objects"][0]["found"] = True
    view = enc.decorate_encounter(view, {})
    assert view["objects"][0]["image"].endswith("encounter_day_3_help.webp")


def test_mapped_task_retains_noninteractive_discovered_leads(tmp_path, monkeypatch):
    monkeypatch.setattr(art, "ART_ROOT", tmp_path)
    (tmp_path / "encounters").mkdir()
    (tmp_path / "encounters/encounter_day_1.webp").touch()
    view = sample()
    view.update(stage="task", route_key="help", objects=[{"key": "task", "found": False}],
                observations=[{"key": "first", "text": "Found"}, {"key": "second", "text": "Found"}])
    view = enc.decorate_encounter(view, {})
    assert view["history_regions"] == [enc.ENCOUNTER_REGIONS[(1, "first")], enc.ENCOUNTER_REGIONS[(1, "second")]]
    assert view["objects"][0]["region"] == enc.ENCOUNTER_REGIONS[(1, "help")]
    assert len(view["objects"]) == 1


def test_archived_task_uses_its_own_route_not_other_platform_completion(tmp_path, monkeypatch):
    monkeypatch.setattr(art, "ART_ROOT", tmp_path)
    (tmp_path / "objects").mkdir()
    for route in ("help", "prank"):
        (tmp_path / f"objects/encounter_day_1_{route}.webp").touch()
    view = sample()
    view.update(stage="complete", route_key="prank", objects=[],
                observations=[{"key": "task", "route_key": "help", "text": "Found"}])
    view = enc.decorate_encounter(view, {})
    assert view["observations"][0]["image"].endswith("_help.webp")
