"""Artwork is optional, scoped to visible content and never affects gameplay."""
from snowfall.platform import adventure_art as art


def test_art_registry_and_state_layers(tmp_path, monkeypatch):
    monkeypatch.setattr(art, "ART_ROOT", tmp_path)
    fallback = "/static/adventure-office.svg"
    assert not art.asset("scenes", "../outside.webp")
    assert not art.asset("unknown", "scene_office.webp")
    assert art.scene_visual("scene", "office", fallback, {})["background"] == fallback
    (tmp_path / "scenes").mkdir()
    (tmp_path / "layers").mkdir()
    (tmp_path / "scenes" / "scene_office.webp").touch()
    (tmp_path / "layers" / "office_drawer_open.png").touch()
    visual = art.scene_visual("scene", "office", fallback, {})
    assert visual["custom"] and visual["background"].endswith("scene_office.webp")
    assert visual["fallback"] == fallback and not visual["layers"]
    assert visual["canvas"] == {"width": 1920, "height": 1080}
    opened = art.scene_visual("scene", "office", fallback, {"items": ["brass_key"]})
    assert opened["layers"] == [{"src": "/static/adventure-art/layers/office_drawer_open.png"}]
    monkeypatch.setattr(art, "HOTSPOT_LAYOUTS", {"scene:office": {"inspect:drawer": (100, -8)}})
    spot = {"key": "drawer", "label": "Drawer", "x": 43, "y": 75}
    moved = art.hotspot_visual(spot, "scene:office", "inspect", visual)
    assert (moved["x"], moved["y"]) == (92, 10)
    assert (moved["fallback_x"], moved["fallback_y"]) == (43, 75)
    assert moved["key"] == spot["key"] and spot["x"] == 43
    legacy = art.hotspot_visual(spot, "scene:office", "inspect", {"custom": False})
    assert (legacy["x"], legacy["y"]) == (43, 75)


def test_casebook_only_decorates_visible_earned_records(tmp_path, monkeypatch):
    monkeypatch.setattr(art, "ART_ROOT", tmp_path)
    for folder, filename in (
        ("maps", "map_archive.webp"),
        ("collectibles", "collectible_market_token.png"),
        ("collectibles", "collectible_archive_badge.png"),
    ):
        path = tmp_path / folder
        path.mkdir(exist_ok=True)
        (path / filename).touch()
    book = {"locations": [{"key": "market"}], "collectibles": [
        {"key": "city:market_token", "category": "city"}],
        "days": [{"day": 2, "status": "upcoming"}]}
    result = art.decorate_casebook(book)
    assert result["collectibles"][0]["image"].endswith("collectible_market_token.png")
    assert "archive" not in str(result)
    assert result["days"] == [{"day": 2, "status": "upcoming"}]
