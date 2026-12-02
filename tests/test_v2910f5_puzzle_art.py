from snowfall.platform import adventure_art as art


def test_puzzle_art_recovered_notes_and_solved_trails_only(tmp_path, monkeypatch):
    monkeypatch.setattr(art, "ART_ROOT", tmp_path)
    (tmp_path / "puzzles").mkdir()
    for name in ("trail_cipher_market.webp", "trail_cipher_hotel.webp", "cipher_open.webp"):
        (tmp_path / "puzzles" / name).touch()
    data = [{"key": "cipher", "solved": False, "found": [{"key": "market", "text": "Recovered"}]}]
    result = art.decorate_trail_art(data)[0]
    assert result["found"][0]["image"].endswith("trail_cipher_market.webp")
    assert "open_image" not in result
    assert len(result["found"]) == 1
    result["solved"] = True
    assert art.decorate_trail_art(data)[0]["open_image"].endswith("cipher_open.webp")
