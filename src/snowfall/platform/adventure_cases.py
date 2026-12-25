"""Seven interactive case files, backed by the canonical MysteryEngine.

All case content and solution keys live here, not in the client bundle.
Only the current day's case is playable; daily notes persist in the adventure
record while clues, attempts and solved status remain shared with Discord.
"""
from hashlib import sha256

from snowfall.services.mysteries import CASES, MAX_GUESSES, MysteryEngine

# location, three evidence hotspot coordinates, red herring, puzzle prompt,
# options, correct option, suspect testimony in canonical suspect order.
CONTENT = (
    ("office", ((19, 32), (44, 72), (84, 52)), "A spilled glass of eggnog. It is fresh, but unrelated to the ledger.",
     "The collection slip reads 10:15. The stopped clock reads 10:17. Which happened first?",
     ("The clock stopped", "The keys were collected", "Both happened together"), 1,
     ("I delivered a parcel at ten. The window was already shut.",
      "I played until closing. The hotel staff handled spare keys.",
      "I collected keys, but never went behind the counter.")),
    ("station", ((23, 72), (52, 45), (78, 28)), "A torn holiday timetable advertises a train cancelled last week.",
     "The depot log shows departure at 23:00 and the timer at 00:00. How long elapsed?",
     ("30 minutes", "Two hours", "One hour"), 2,
     ("My shift finished before eleven. I left the service hatch locked.",
      "I checked the engine earlier, but the timer was not mine.",
      "No one followed the train. The snow beside the rails was clean.")),
    ("ice_house", ((76, 48), (38, 75), (23, 30)), "A crushed flower lies beside the entrance. The florist delivered decorations earlier.",
     "The lock has no forced-entry damage. The wax imprint matches its shape. Which explanation fits both?",
     ("A copied key or lock impression", "The door was smashed", "The vault was never locked"), 0,
     ("I served cocoa in the reception. The vault door was closed.",
      "I dropped off flowers before closing. I never entered the vault.",
      "I repaired the lock; I did not take an impression.")),
    ("post_office", ((25, 65), (51, 29), (78, 53)), "A red ribbon from the parade lies on the floor. It matches every parade decoration.",
     "A delivery slip lists square at 18:00, side street at 18:10 and depot at 18:25. Which was the middle stop?",
     ("Depot", "Side street", "Square"), 1,
     ("I sang at the square; the route changed after our performance.",
      "I followed the amended route. The harness was intact.",
      "I changed the schedule, but I never sent a parcel.")),
    ("press_room", ((23, 48), (55, 70), (79, 29)), "A spare hat on the rack is a different colour and size from the missing fedora.",
     "The contact sheet shows a hat on its stand, an open camera case, then an empty stand. What is the chronological order?",
     ("Empty stand, hat, open case", "Open case, empty stand, hat", "Hat, open case, empty stand"), 2,
     ("My measuring case stayed sealed while the portrait was taken.",
      "I watched the alley, not the camera equipment.",
      "I left early. My equipment case contained only camera gear.")),
    ("telegraph", ((22, 55), (52, 28), (78, 70)), "A torn receipt for a bank deposit has no connection to the relief route.",
     "The decoder gives A = .-, B = -..., C = -.-. The tape reads -... . What letter does it spell?",
     ("B", "C", "A"), 0,
     ("I followed the dispatch. I never entered the telegraph office.",
      "I was balancing accounts when the message was sent.",
      "I was alone on shift. I did not change the dispatch.")),
    ("square", ((24, 38), (54, 73), (80, 40)), "A silver ornament fell off the tree; it is not part of the missing gift.",
     "The key register shows the master key signed out before dusk and no return entry. Which statement is supported?",
     ("The key was returned", "The key remained signed out", "No one took the key"), 1,
     ("I signed the gift register but had no master key.",
      "I cleared the courtyard. I never handled the vault key.",
      "I signed out the master key. I was trying to keep the gift safe.")),
)


def _note(state, day):
    return state.setdefault("case_notes", {}).setdefault(str(day), {
        "interviews": [], "puzzle": False, "red_herring": False, "proof": [],
        "message": "Search the scene, interview the suspects and solve the evidence puzzle.",
    })


def _shared(con, season, user, day):
    found = MysteryEngine._clues(con, season, user, day)
    guesses = MysteryEngine._guesses(con, season, user, day)
    solved = any(bool(row["correct"]) for row in guesses)
    return found, guesses, solved


def case_view(con, season, user, state, day):
    if day is None:
        return None
    case = CASES[day - 1]
    location, coords, distraction, prompt, options, _, testimony = CONTENT[day - 1]
    note = _note(state, day)
    found, guesses, solved = _shared(con, season, user, day)
    active = state.get("case_day") == day and state["scene"] == location
    ready = (len(found) == len(case.leads) and len(note["interviews"]) == len(case.suspects)
             and note["puzzle"] and len(note["proof"]) == 2)
    return {
        "day": day, "title": case.title, "intro": case.scene, "location": location,
        "active": active, "solved": solved, "locked": len(guesses) >= MAX_GUESSES and not solved,
        "attempts": len(guesses), "max_attempts": MAX_GUESSES,
        "art": f"/art/v290/mysteries/day_{day}.webp",
        "message": note["message"],
        "clues": [{"key": key, "label": title, "x": coords[i][0], "y": coords[i][1],
                   "found": key in found, "text": detail if key in found else None,
                   "accessible": i != 2 or note["puzzle"] or key in found,
                   "selected": key in note["proof"]}
                  for i, (key, title, detail) in enumerate(case.leads)],
        "suspects": [{"key": key, "label": label,
                      "statement": testimony[i] if key in note["interviews"] else None,
                      "ruled_out": any(row["suspect_key"] == key and not row["correct"]
                                       for row in guesses)}
                     for i, (key, label) in enumerate(case.suspects)],
        "red_herring": distraction if note["red_herring"] else None,
        "puzzle": {"prompt": prompt, "choices": [{"key": "option_" + chr(97+i), "label": label}
                                                 for i, label in enumerate(options)],
                   "solved": note["puzzle"]},
        "ready": bool(ready and not solved and len(guesses) < MAX_GUESSES),
        "conclusion": case.conclusion if solved else None,
        "culprit_key": case.culprit if solved else None,
    }


def case_action(con, engine, season, user, state, day, action, target, request, now):
    case = CASES[day - 1]
    location, _, distraction, _, options, answer, testimony = CONTENT[day - 1]
    note = _note(state, day)
    if action == "case_open":
        if target != "today" or state["scene"] != location:
            raise ValueError("Visit today's case location first.")
        state["case_day"] = day
        state["dialogue"] = None
        return
    if action == "case_close":
        if target != "today" or state.get("case_day") != day:
            raise ValueError("No current case is open.")
        state["case_day"] = None
        return
    if state.get("case_day") != day or state["scene"] != location:
        raise ValueError("Open today's investigation before examining evidence.")
    found, guesses, solved = _shared(con, season, user, day)
    leads = {key: (title, text) for key, title, text in case.leads}
    suspects = dict(case.suspects)
    # IDs are bounded, namespace-separated, and tied to the existing action
    # epoch/revision replay protection. They cannot collide with Discord IDs.
    iid = "case-web:" + sha256(f"{season}:{user}:{day}:{request}".encode()).hexdigest()
    if action == "case_search":
        if target == "distraction":
            note["red_herring"] = True
            note["message"] = distraction
        elif target not in leads:
            raise ValueError("That object is not part of this case.")
        elif target == case.leads[2][0] and not note["puzzle"] and target not in found:
            raise ValueError("Solve the evidence puzzle to examine this object.")
        else:
            clue, _ = engine.investigate_in_transaction(con, season, user, day, target, iid, now)
            note["message"] = clue.text
    elif action == "case_interview":
        if target not in suspects:
            raise ValueError("That person is not a suspect in this case.")
        if target not in note["interviews"]:
            note["interviews"].append(target)
        note["message"] = testimony[list(suspects).index(target)]
    elif action == "case_puzzle":
        keys = ["option_" + chr(97+i) for i in range(len(options))]
        if target not in keys:
            raise ValueError("Choose a valid puzzle answer.")
        if note["puzzle"]:
            note["message"] = "The puzzle is already solved."
        elif keys.index(target) == answer:
            note["puzzle"] = True
            from snowfall.services.winter_hustle import SEASON, ACTIVATION, END
            if season == SEASON and ACTIVATION <= now < END and day >= 2:
                note["puzzle_solved_at"] = now.isoformat()
            note["message"] = "Correct. The final evidence object is now accessible."
        else:
            note["message"] = "That does not fit the information. Read the puzzle carefully and try again."
    elif action == "case_proof":
        if target not in found:
            raise ValueError("Discover this evidence before selecting it.")
        if target in note["proof"]:
            note["proof"].remove(target)
        elif len(note["proof"]) < 2:
            note["proof"].append(target)
        else:
            raise ValueError("Select exactly two clues. Remove one before adding another.")
        note["message"] = "Evidence board updated."
    elif action == "case_accuse":
        if solved or len(guesses) >= MAX_GUESSES:
            raise ValueError("This case has no remaining accusations.")
        if target not in suspects:
            raise ValueError("Choose a suspect from today's case.")
        if (len(found) != len(case.leads) or len(note["interviews"]) != len(suspects)
                or not note["puzzle"] or len(note["proof"]) != 2):
            raise ValueError("Finish the investigation and select two supporting clues first.")
        # Evidence pair must identify the method and link the suspect. Incorrect
        # pair does not spend an accusation; the canonical engine owns attempts.
        if set(note["proof"]) != {case.leads[1][0], case.leads[2][0]}:
            note["message"] = "The selected clues do not establish both method and responsibility. Reconsider the evidence."
        else:
            result = engine.accuse_in_transaction(con, season, user, day, target, iid, now)
            note["message"] = result.message
    else:
        raise ValueError("Unknown investigation action.")
