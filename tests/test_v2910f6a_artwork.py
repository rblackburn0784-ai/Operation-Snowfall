"""Actual shipped collectible images, not a mocked asset registry."""
from snowfall.platform.adventure_art import ART_ROOT, collectible_image
from snowfall.platform.adventure_city import DISCOVERIES
from snowfall.services.mysteries import CASES
from snowfall.services.winter_fun import ENCOUNTERS


def test_all_canonical_collectible_artwork_is_shipped():
    keys = ["dispatch", *[f"city:{key}" for key in DISCOVERIES],
            *[f"encounter:{day}" for day in range(1, len(ENCOUNTERS) + 1)],
            *[f"secret:{case.day}" for case in CASES]]
    assert len(keys) == 27
    urls = [collectible_image(key) for key in keys]
    assert all(url and url.endswith(".webp") for url in urls)
    assert len(set(urls)) == 27
    total = 0
    for url in urls:
        data = (ART_ROOT / "collectibles" / url.rsplit("/", 1)[-1]).read_bytes()
        assert data[:4] == b"RIFF" and data[8:12] == b"WEBP"
        assert int.from_bytes(data[4:8], "little") + 8 == len(data)
        # Optimised, lossy VP8 key frame.
        assert data[12:16] == b"VP8 " and data[23:26] == b"\x9d\x01\x2a"
        assert int.from_bytes(data[26:28], "little") & 0x3fff == 512
        assert int.from_bytes(data[28:30], "little") & 0x3fff == 512
        total += len(data)
    assert total < 2_000_000
