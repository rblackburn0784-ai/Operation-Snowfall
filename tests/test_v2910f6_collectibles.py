"""Presentation-only collectible registry regressions."""
from snowfall.platform import adventure_art
from snowfall.platform.adventure_city import DISCOVERIES


def test_collectible_registry_uses_only_canonical_slots(monkeypatch):
    monkeypatch.setattr(adventure_art, "asset", lambda category, name: f"{category}/{name}")
    assert adventure_art.collectible_image("dispatch") == "collectibles/collectible_dispatch.webp"
    for key in DISCOVERIES:
        assert adventure_art.collectible_image(f"city:{key}") == f"collectibles/collectible_{key}.webp"
    for day in range(1, 8):
        for category in ("encounter", "secret"):
            assert adventure_art.collectible_image(f"{category}:{day}") == (
                f"collectibles/collectible_{category}_{day}.webp")
    assert adventure_art.collectible_image("secret:8") is None
    assert adventure_art.collectible_image("city:../hidden") is None


def test_collectible_registry_legacy_fallback(monkeypatch):
    monkeypatch.setattr(adventure_art, "asset",
                        lambda category, name: name if name.endswith(".png") else None)
    assert adventure_art.collectible_image("city:market_token") == "collectible_market_token.png"
