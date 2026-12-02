"""Seven branching side adventures, sharing the canonical encounter award.

The browser receives only the current stage and discovered observations.
All choices, navigation, completion and reward ownership are server-validated.
"""
from hashlib import sha256

from snowfall.services.winter_fun import ENCOUNTERS, ENCOUNTER_CHOICES

# Each route: label, character dialogue, task object, discovered observation,
# two possible resolutions, index of the appropriate resolution, final story.
def route(label, dialogue, task, observation, options, answer, ending):
    return (label, dialogue, task, observation, options, answer, ending)


# Location, character, opening, two search objects, three distinct routes.
# Route names deliberately correspond to the existing Discord souvenir suffixes.
CONTENT = (
    ("market", "Worried market trader",
     "A stray reindeer is wandering between the stalls. The trader asks what you can do.",
     (("Snowy tracks", "Small hoofprints lead from the market towards a stable."),
      ("Loose collar", "The collar bears a blue stable ribbon, but no name.")),
     {
        "help": route("Guide the reindeer home", "The trader offers some feed to calm the animal.",
                      "Feed basket", "A small basket of reindeer feed is labelled for the stable.",
                      ("Offer the feed and walk slowly beside it", "Chase it down the street"), 0,
                      "The reindeer follows you quietly home. The relieved keeper offers a postcard."),
        "investigate": route("Find its owner", "The trader remembers a keeper with blue ribbons.",
                             "Stable notice", "The blue ribbon identifies the north stable.",
                             ("Ask the south stable", "Contact the north stable keeper"), 1,
                             "The ribbon and tracks identify the right keeper, who comes to collect the reindeer."),
        "prank": route("Give the trader a festive surprise", "The trader laughs at the idea of a little festive joke.",
                       "Spare paper antlers", "A spare pair of paper antlers is meant for the market mascot.",
                       ("Put them on the mascot with permission", "Put them on the frightened reindeer"), 0,
                       "The trader finds the newly antlered mascot hilarious. The keeper arrives and takes the reindeer home."),
     }),
    ("station", "Street vendor",
     "The vendor has lost a pair of Christmas mittens somewhere near the station.",
     (("Snowy bench", "A mitten-shaped mark is visible beside the bench."),
      ("Vendor's bag", "A red thread matches the vendor's missing woollen gloves.")),
     {
        "help": route("Search the lost property", "The vendor asks you to check the station's lost-property tray.",
                      "Lost-property tray", "A pair of red woollen mittens is labelled with the vendor's initials.",
                      ("Return the labelled pair", "Take the unrelated black pair"), 0,
                      "The vendor warms his hands in the recovered mittens and gives you a pin."),
        "investigate": route("Trace the missing mittens", "A porter remembers seeing a red thread.",
                             "Porter's note", "The note says the gloves were collected from platform two.",
                             ("Search the empty platform one", "Ask the platform two porter"), 1,
                             "The porter retrieves the matching mittens from his office."),
        "prank": route("Make a mitten surprise", "The vendor agrees to a little display joke after finding the gloves.",
                       "Spare paper gloves", "The paper gloves are marked as display decorations.",
                       ("Decorate the vendor's sign and return the real mittens", "Hide the real mittens again"), 0,
                       "The vendor chuckles at his decorated sign and happily puts on his recovered mittens."),
     }),
    ("ice_house", "Snowbound driver",
     "A driver's parked getaway car is buried under a drift. Everyone is safely outside.",
     (("Snow drift", "The wheels are surrounded by loose snow."),
      ("Driver's note", "The driver has already called the recovery team.")),
     {
        "help": route("Help the stranded driver", "The driver needs somewhere warm to wait.",
                      "Reception shelter", "The ice-house clerk has prepared a warm waiting area.",
                      ("Wait outside in the cold", "Escort the driver to the shelter"), 1,
                      "The driver waits safely indoors until the recovery crew arrives."),
        "investigate": route("Find the recovery crew", "The driver cannot remember which entrance the crew will use.",
                             "Recovery notice", "The recovery crew is assigned to the east reception entrance.",
                             ("Direct the crew to east reception", "Send them to the closed west gate"), 0,
                             "The crew reaches the stranded car and thanks you for the directions."),
        "prank": route("Cheer up the driver", "The driver agrees to a joke while waiting for recovery.",
                       "Cardboard sign", "A removable sign reads 'Snowmobile of the year'.",
                       ("Attach it to the moving vehicle", "Set it beside the parked car"), 1,
                       "The driver laughs at the sign and poses beside the snowbound car."),
     }),
    ("post_office", "Lead caroler",
     "A chorus is looking for a place to perform without blocking the club entrance.",
     (("Song sheet", "The choir has two verses and a chorus prepared."),
      ("Parade notice", "A public performance spot is marked beside the post office.")),
     {
        "help": route("Arrange a performance", "The caroler asks for a suitable place to gather.",
                      "Performance notice", "The public stage is available for the chorus.",
                      ("Direct the choir to the public stage", "Block the club doorway"), 0,
                      "The chorus performs beautifully on the stage, leaving the entrance clear."),
        "investigate": route("Find the missing song sheet", "The lead singer has misplaced the final verse.",
                             "Choir folder", "A page marked 'final verse' is filed behind the chorus.",
                             ("Hand over the opening verse", "Return the marked final verse"), 1,
                             "The recovered verse lets the choir finish its performance."),
        "prank": route("Add a festive comic verse", "The choir agrees to a silly extra verse.",
                       "Spare lyric card", "A playful verse about snowballs is approved by the lead singer.",
                       ("Offer the approved comic verse", "Replace the song without telling them"), 0,
                       "The chorus performs the comic verse and the crowd applauds."),
     }),
    ("press_room", "Midnight courier",
     "A courier has left a brown-paper parcel at the press room and is trying to find its recipient.",
     (("Parcel tag", "The recipient is listed as the night editor."),
      ("Delivery board", "The editor is working at the proofing desk.")),
     {
        "help": route("Deliver the parcel", "The courier asks you to find the correct recipient.",
                      "Proofing desk", "The night editor confirms the name on the parcel.",
                      ("Hand the parcel to the verified editor", "Leave it outside unattended"), 0,
                      "The editor receives the parcel and thanks you for helping the courier."),
        "investigate": route("Check the delivery trail", "The courier worries the address may have been altered.",
                             "Delivery register", "The register confirms the same editor and parcel number.",
                             ("Ignore the matching record", "Confirm the register and tag match"), 1,
                             "The delivery trail is verified and the parcel reaches the right person."),
        "prank": route("Add a harmless festive greeting", "The courier agrees to a surprise greeting, without opening the parcel.",
                       "Blank greeting card", "The spare card can be handed over separately.",
                       ("Give the editor the card alongside the sealed parcel", "Open the parcel to insert the card"), 0,
                       "The editor laughs at the festive greeting and accepts the still-sealed parcel."),
     }),
    ("telegraph", "Radio announcer",
     "A blizzard is approaching. The radio announcer wants to make sure the city gets the warning.",
     (("Weather bulletin", "The official bulletin asks everyone to stay in safe shelter."),
      ("Broadcast log", "The next scheduled announcement is in five minutes.")),
     {
        "help": route("Share the warning", "The announcer asks you to prepare an accurate notice.",
                      "Official notice", "The bulletin includes the shelter instructions.",
                      ("Repeat the official shelter instructions", "Tell everyone to go outside"), 0,
                      "The city receives the warning and people make their way to safe shelter."),
        "investigate": route("Verify the bulletin", "A second, outdated message has arrived.",
                             "Time stamp", "The current bulletin is clearly dated later than the old message.",
                             ("Use the outdated message", "Confirm the latest official bulletin"), 1,
                             "The announcer broadcasts the verified current information."),
        "prank": route("Lift spirits after the warning", "The announcer agrees to a cheerful sign-off after the safety message.",
                       "Festive sign-off", "A short approved joke about snowmen follows the official warning.",
                       ("Read the official warning then the joke", "Replace the warning with a joke"), 0,
                       "The warning is broadcast intact, followed by a joke that cheers the listeners."),
     }),
    ("square", "Winter festival volunteer",
     "A silver snowflake lands on your coat. A volunteer is arranging the final winter celebration.",
     (("Silver snowflake", "The snowflake matches the festival's commemorative decorations."),
      ("Festival board", "The final display welcomes every city.")),
     {
        "help": route("Complete the display", "The volunteer is missing one decoration.",
                      "Display ribbon", "A ribbon is prepared for the commemorative snowflake.",
                      ("Place it on the shared display with permission", "Keep the display incomplete"), 0,
                      "The final decoration is hung, and the volunteer offers a memento."),
        "investigate": route("Discover the snowflake's story", "The volunteer points you towards the festival records.",
                             "Festival ledger", "The silver snowflake commemorates all six cities together.",
                             ("Claim it belongs to one city", "Record its shared-city meaning"), 1,
                             "The volunteer shares the story behind the last snowflake and presents a keepsake."),
        "prank": route("End the event with a smile", "The volunteer agrees to a playful photo at the display.",
                       "Paper snowflake props", "The props are set aside for the festive photo booth.",
                       ("Pose with the paper props", "Take decorations from the shared display"), 0,
                       "The final photo raises a laugh as the festival closes."),
     }),
)


def _note(state, day):
    return state.setdefault("encounter_notes", {}).setdefault(str(day), {
        "seen": [], "route": None, "task": False, "message": "Search the scene and speak to the character.",
        "ending": None,
    })


def _completed(con, season, user, day):
    return con.execute("SELECT souvenir,choice FROM encounter_events WHERE season_key=? "
                       "AND discord_user_id=? AND day=?", (season, user, day)).fetchone()


def encounter_view(con, season, user, state, day):
    if day is None:
        return None
    location, character, opening, leads, routes = CONTENT[day - 1]
    note = _note(state, day)
    completed = _completed(con, season, user, day)
    active = state.get("encounter_day") == day and state["scene"] == location
    branch = routes.get(note["route"])
    stage = "complete" if completed else "task" if branch else "approach" if len(note["seen"]) == 2 else "search"
    objects = []
    if not completed and not branch:
        objects = [{"key": key, "label": label, "x": x, "y": y,
                    "found": key in note["seen"], "text": text if key in note["seen"] else None}
                   for key, (label, text), x, y in zip(("first", "second"), leads, (28, 75), (65, 34))]
    elif not completed and branch:
        objects = [{"key": "task", "label": branch[2], "x": 52, "y": 57,
                    "found": note["task"], "text": branch[3] if note["task"] else None}]
    return {
        "day": day, "title": ENCOUNTERS[day - 1][0], "location": location,
        "active": active, "character": character, "opening": opening, "stage": stage,
        "route_key": completed["choice"] if completed else note["route"],
        "message": note["message"], "objects": objects,
        "observations": [{"key": key, "label": label, "text": text} for key, (label, text)
                         in zip(("first", "second"), leads) if key in note["seen"]]
                        + ([{"key": "task", "label": branch[2], "text": branch[3], "route_key": note["route"]}] if branch and note["task"] else []),
        "approaches": [{"key": key, "label": value[0]} for key, value in routes.items()]
                      if stage == "approach" else [],
        "dialogue": branch[1] if branch and not completed else None,
        "route_label": branch[0] if branch and not completed else None,
        "resolutions": [{"key": "option_" + chr(97 + i), "label": label}
                        for i, label in enumerate(branch[4])]
                       if branch and note["task"] and not completed else [],
        "souvenir": completed["souvenir"] if completed else None,
        "outcome": (note["ending"] or "Already completed through the shared winter event.")
                   if completed else None,
        "choice": completed["choice"] if completed else None,
        "can_reconsider": bool(branch and not completed),
    }


def encounter_action(con, engine, season, user, state, day, action, target, request, now):
    location, _, _, leads, routes = CONTENT[day - 1]
    note = _note(state, day)
    if action == "encounter_open":
        if target != "today" or state["scene"] != location:
            raise ValueError("Visit today's encounter location first.")
        state["encounter_day"] = day
        state["case_day"] = None
        state["dialogue"] = None
        return
    if action == "encounter_close":
        if target != "today" or state.get("encounter_day") != day:
            raise ValueError("No current encounter is open.")
        state["encounter_day"] = None
        return
    if state.get("encounter_day") != day or state["scene"] != location:
        raise ValueError("Open today's encounter before taking an action.")
    if _completed(con, season, user, day):
        raise ValueError("Today's encounter has already been completed.")
    branch = routes.get(note["route"])
    if action == "encounter_search":
        if not branch and target in ("first", "second"):
            if target not in note["seen"]:
                note["seen"].append(target)
            note["message"] = leads[("first", "second").index(target)][1]
        elif branch and target == "task":
            note["task"] = True
            note["message"] = branch[3]
        else:
            raise ValueError("That object is not available at this stage.")
    elif action == "encounter_choose":
        if branch or len(note["seen"]) != 2 or target not in routes:
            raise ValueError("Search both leads before choosing an available approach.")
        note["route"] = target
        note["task"] = False
        note["message"] = routes[target][1]
    elif action == "encounter_reconsider":
        if target != "today" or not branch:
            raise ValueError("No approach to reconsider.")
        note["route"] = None
        note["task"] = False
        note["message"] = "Choose another approach. Your original observations are retained."
    elif action == "encounter_finish":
        if not branch or not note["task"] or target not in ("option_a", "option_b"):
            raise ValueError("Inspect the task object before resolving the encounter.")
        if target != "option_" + chr(97 + branch[5]):
            note["message"] = "That does not fit what you discovered. Try a different response."
            return
        iid = "encounter-web:" + sha256(f"{season}:{user}:{day}:{request}".encode()).hexdigest()
        result = engine.encounter_in_transaction(con, season, user, day, iid, now, note["route"])
        # A single shared award; another platform cannot earn a second souvenir.
        if not result.repeated:
            note["ending"] = branch[6]
        note["message"] = note["ending"] or "Already completed through the shared winter event."
    else:
        raise ValueError("Unknown encounter action.")


# Fail at import if future content accidentally changes the canonical outcomes.
assert len(CONTENT) == len(ENCOUNTERS)
assert all(set(entry[4]) == set(ENCOUNTER_CHOICES) for entry in CONTENT)
