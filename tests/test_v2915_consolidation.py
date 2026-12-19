"""Consolidation checks for the shipped web shell and soundtrack registry."""
import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

from snowfall.platform.release import BUILD_RELEASE, VERSION, WEB_RELEASE

STATIC = Path(__file__).resolve().parents[1] / "src/snowfall/platform/static"


class StaticReferences(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ("src", "href") and value and value.startswith("/static/"):
                self.paths.add(urlsplit(value).path.removeprefix("/static/"))


def test_static_shell_references_exist():
    parser = StaticReferences()
    parser.feed((STATIC / "index.html").read_text(encoding="utf-8"))
    assert {"app.js", "app.css", "radio-playlist.js", "radio-v2911.js"} <= parser.paths
    for path in parser.paths:
        assert (STATIC / path).is_file(), path
        assert (STATIC / path).stat().st_size > 0, path


def test_radio_playlist_registry_is_consistent():
    script = (STATIC / "radio-playlist.js").read_text(encoding="utf-8")
    tracks = json.loads(script[script.index("["):script.rindex("]")+1])
    assert len(tracks) == len({track["id"] for track in tracks}) == 10
    for track in tracks:
        assert track["title"] and track["artist"]
        for key, suffix in (("src", ".mp3"), ("cover", ".png")):
            url = urlsplit(track[key])
            assert url.scheme == "https"
            assert url.hostname == "pub-7fff57b508884e0aa219f95ff6531eac.r2.dev"
            assert url.path == "/" + track["id"] + suffix


def test_build_identity_is_independent_of_compatibility():
    assert BUILD_RELEASE == "2.9.16-ALPHA2f"
    assert VERSION == "2.9.7"
    assert WEB_RELEASE == "2.9.10f1a"
