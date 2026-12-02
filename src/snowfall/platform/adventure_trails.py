"""Persistent optional city trails, with private solutions and server keypads.

Each trail is a self-contained investigation available from its opening day.
There is no official reward or resource cost. A wrong combination can be
retried; all input and discovery effects are serialized with adventure state.
"""
from string import ascii_uppercase

LETTERS = {"letter_" + ch.lower(): ch for ch in ascii_uppercase}
DIGITS = {"digit_" + word: str(i) for i, word in enumerate(
    ("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"))}
SYMBOLS = {"symbol_star": "Star", "symbol_bell": "Bell", "symbol_moon": "Moon",
           "symbol_tree": "Tree", "symbol_snow": "Snowflake"}
# All answer keys are private. Clue text is exposed only after local discovery.
TRAILS = {
    "cipher": {
        "day": 1, "title": "The Frost Cipher", "lock": "hotel",
        "hint": "A trader and a hotel clerk have left two scraps of a coded message.",
        "prompt": "Decode the three-letter passphrase using your recovered cipher scraps.",
        "keys": LETTERS, "answer": ("letter_i", "letter_c", "letter_e"),
        "flag": "trail_cipher_open",
        "clues": {
            "market": ("market", "Folded scrap beneath a stall", 86, 68,
                       "The scrap reads L F H."),
            "hotel": ("hotel", "Faded note behind the directory", 18, 32,
                      "Shift each coded letter three places backwards in the alphabet. A follows Z when wrapping."),
        },
    },
    "safe": {
        "day": 3, "title": "The Midnight Combination", "lock": "ice_house",
        "hint": "Look for old numbered seals at the hotel, station and ice house.",
        "prompt": "Enter the three numbered seals in their marked first, second and third order.",
        "keys": DIGITS, "answer": ("digit_four", "digit_seven", "digit_two"),
        "flag": "trail_safe_open",
        "clues": {
            "station": ("station", "Numbered seal behind the departure board", 15, 27,
                        "The FIRST seal is stamped 4."),
            "ice": ("ice_house", "Seal tucked beneath the reception mat", 66, 82,
                    "The SECOND seal is stamped 7."),
            "hotel": ("hotel", "Third seal under a luggage tag", 83, 65,
                      "The THIRD seal is stamped 2."),
        },
    },
    "lantern": {
        "day": 6, "title": "The Lantern Trail", "lock": "telegraph",
        "hint": "Three winter messengers have left emblems at the post office, press room and telegraph office.",
        "prompt": "Arrange the emblems in the order described on the three recovered cards.",
        "keys": SYMBOLS, "answer": ("symbol_star", "symbol_bell", "symbol_moon"),
        "flag": "trail_lantern_open",
        "clues": {
            "post": ("post_office", "Card inside a discarded envelope", 13, 78,
                     "The STAR leads the procession."),
            "press": ("press_room", "Card underneath a spare proof", 86, 72,
                      "The BELL follows the first emblem."),
            "wire": ("telegraph", "Card tucked beside a wire cabinet", 14, 27,
                     "The MOON closes the procession."),
        },
    },
}


def _note(state, key):
    return state.setdefault("trail_notes", {}).setdefault(key, {
        "found": [], "buffer": [], "attempts": 0, "message": "",
    })


def _ready(rule, note):
    return set(note["found"]) == set(rule["clues"])


def trail_view(state, day):
    if day is None:
        return {"trails": [], "objects": [], "locks": []}
    trails, objects, locks = [], [], []
    for key, rule in TRAILS.items():
        if day < rule["day"]:
            continue
        note = _note(state, key)
        solved = rule["flag"] in state["flags"]
        ready = _ready(rule, note)
        found = [{"key": clue, "label": rule["clues"][clue][1], "text": rule["clues"][clue][4]}
                 for clue in note["found"]]
        trails.append({"key": key, "title": rule["title"], "hint": rule["hint"],
                       "found": found, "total": len(rule["clues"]),
                       "solved": solved, "ready": ready, "lock_location": rule["lock"],
                       "message": note["message"]})
        if not solved:
            for clue, (location, label, x, y, _) in rule["clues"].items():
                if state["scene"] == location:
                    objects.append({"key": key + "_" + clue, "label": label,
                                    "x": x, "y": y, "found": clue in note["found"]})
            if state["scene"] == rule["lock"]:
                locks.append({"key": key, "title": rule["title"], "prompt": rule["prompt"],
                              "ready": ready, "length": len(rule["answer"]),
                              "buffer": [rule["keys"][token] for token in note["buffer"]],
                              "keys": [{"key": key + "_" + token, "label": label}
                                       for token, label in rule["keys"].items()] if ready else [],
                              "attempts": note["attempts"], "message": note["message"]})
    return {"trails": trails, "objects": objects, "locks": locks}


def trail_action(state, day, action, target):
    key, _, part = target.partition("_")
    rule = TRAILS.get(key)
    if not rule or day is None or day < rule["day"]:
        raise ValueError("That trail is not available today.")
    if (state.get("dialogue") or state.get("case_day") == day
            or state.get("encounter_day") == day):
        raise ValueError("Return to the city location before exploring a trail.")
    note = _note(state, key)
    if rule["flag"] in state["flags"]:
        raise ValueError("This trail is already solved.")
    if action == "trail_search":
        clue = rule["clues"].get(part)
        if not clue or state["scene"] != clue[0]:
            raise ValueError("That hidden object is not available here.")
        if part not in note["found"]:
            note["found"].append(part)
        note["message"] = clue[4]
    else:
        if state["scene"] != rule["lock"] or not _ready(rule, note):
            raise ValueError("Recover all trail clues and visit the lock first.")
        if action == "trail_input":
            if part not in rule["keys"] or len(note["buffer"]) >= len(rule["answer"]):
                raise ValueError("Invalid keypad entry. Clear the lock to try again.")
            note["buffer"].append(part)
            note["message"] = "Entry added."
        elif action == "trail_clear" and not part:
            note["buffer"] = []
            note["message"] = "Entry cleared."
        elif action == "trail_submit" and not part:
            if len(note["buffer"]) != len(rule["answer"]):
                raise ValueError("Enter the complete combination first.")
            if tuple(note["buffer"]) == rule["answer"]:
                state["flags"].append(rule["flag"])
                note["message"] = "The lock opens. A secret room has appeared on the city map."
            else:
                note["attempts"] += 1
                note["message"] = "The lock remains closed. Recheck your clues and try again."
            note["buffer"] = []
        else:
            raise ValueError("Unknown trail action.")
    state["message"] = note["message"]
