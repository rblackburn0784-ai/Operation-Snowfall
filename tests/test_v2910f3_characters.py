"""Character art and mappings must remain complete and spoiler-independent."""
from xml.etree import ElementTree

from snowfall.platform.adventure_art import ART_ROOT
from snowfall.platform.adventure_characters import (
    CHARACTERS, SUSPECT_IDENTITIES, ENCOUNTER_IDENTITIES, character_view,
    dialogue_character, encounter_character, suspect_character,
)
from snowfall.services.mysteries import CASES


def test_all_suspects_and_encounters_have_stable_portraits():
    assert len(CHARACTERS) == 27
    assert set(ENCOUNTER_IDENTITIES) == set(range(1, 8))
    for case in CASES:
        assert set(SUSPECT_IDENTITIES[case.day]) == {key for key, _ in case.suspects}
        for key, _ in case.suspects:
            profile = suspect_character(case.day, key)
            assert set(profile) == {"key", "name", "role", "image"}
            assert profile["image"]
    for key in CHARACTERS:
        svg = ART_ROOT / "portraits" / f"character_{key}.svg"
        assert ElementTree.parse(svg).getroot().attrib["viewBox"] == "0 0 360 480"
        assert character_view(key)["image"]


def test_recurring_identity_and_day_scoped_drivers():
    assert suspect_character(1, "courier") == encounter_character(5)
    assert suspect_character(1, "courier") == dialogue_character("Midnight courier")
    assert suspect_character(4, "caroler") == encounter_character(4)
    assert suspect_character(4, "driver") != suspect_character(6, "driver")
    assert character_view("unknown") is None
