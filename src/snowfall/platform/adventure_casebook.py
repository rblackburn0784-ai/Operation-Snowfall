"""Read-only personal winter casebook built from canonical game records.

Do not store a second award ledger or expose unrecovered evidence, private
puzzle answers, unsolved conclusions, or undiscovered secret room names.
The caller holds the same adventure transaction used to render the city.
"""
from snowfall.platform.adventure_cases import CONTENT as CASE_CONTENT
from snowfall.platform.adventure_city import DISCOVERIES, LOCATIONS, atlas
from snowfall.platform.adventure_encounters import CONTENT as ENCOUNTER_CONTENT
from snowfall.platform.adventure_trails import TRAILS
from snowfall.platform.adventure_rumours import rumours_view
from snowfall.platform.personal_milestones import milestone_view
from snowfall.platform.daily_chronicle import chronicle_view
from snowfall.platform.adventure_npc_quests import QUESTS, quest_collectibles, quest_journal
from snowfall.services.mysteries import CASES, MAX_GUESSES
from snowfall.services.winter_fun import ENCOUNTERS, ENCOUNTER_CHOICES


def casebook_view(con, season, user, state, day, scenes, *, archive_day=None):
    # Bulk reads, scoped to the canonical character and season. QA rewinds
    # conceal later daily files until their event day is open again.
    through = day or archive_day or 0
    args = (season, user, through)
    found = {}
    for row in con.execute("SELECT day,lead_key FROM mystery_clues WHERE season_key=? "
                           "AND discord_user_id=? AND day<=?", args):
        found.setdefault(int(row["day"]), set()).add(row["lead_key"])
    guesses = {}
    for row in con.execute("SELECT day,suspect_key,correct FROM mystery_guesses WHERE season_key=? "
                           "AND discord_user_id=? AND day<=?", args):
        guesses.setdefault(int(row["day"]), []).append(row)
    secrets = {int(row["day"]): row for row in con.execute(
        "SELECT day,souvenir FROM mystery_secrets WHERE season_key=? AND discord_user_id=? AND day<=?", args)}
    encounters = {int(row["day"]): row for row in con.execute(
        "SELECT day,souvenir,choice FROM encounter_events WHERE season_key=? AND discord_user_id=? AND day<=?", args)}
    case_notes = state.get("case_notes", {})
    encounter_notes = state.get("encounter_notes", {})
    trail_notes = state.get("trail_notes", {})
    days, collectibles = [], []
    if state["complete"]:
        collectibles.append({"key": "dispatch", "category": "dispatch",
                             "label": "Winter Dispatch Detective",
                             "description": "Completed the opening dispatch investigation."})
    for key in state["discoveries"]:
        label, description = DISCOVERIES[key]
        collectibles.append({"key": "city:" + key, "category": "city",
                             "label": label, "description": description})
    for case in CASES:
        number = case.day
        if number > through:
            days.append({"day": number, "status": "upcoming"})
            continue
        note = case_notes.get(str(number), {})
        clues = found.get(number, set())
        attempts = guesses.get(number, [])
        solved = any(row["correct"] for row in attempts)
        secret = secrets.get(number)
        encounter = encounters.get(number)
        enote = encounter_notes.get(str(number), {})
        location, _, _, encounter_leads, encounter_routes = ENCOUNTER_CONTENT[number - 1]
        route = encounter_routes.get(enote.get("route"))
        testimony = CASE_CONTENT[number - 1][6]
        seen = note.get("interviews", [])
        evidence = [{"key": key, "label": label, "text": text, "selected": key in note.get("proof", [])}
                    for key, label, text in case.leads if key in clues]
        interviews = [{"key": key, "label": label, "text": testimony[i]}
                      for i, (key, label) in enumerate(case.suspects) if key in seen]
        case_status = ("solved" if solved else "exhausted" if len(attempts) >= MAX_GUESSES
                       else "unfinished" if day is None or number < through else "open")
        encounter_status = ("completed" if encounter else "unfinished" if day is None or number < through
                            else "in_progress" if enote.get("seen") else "open")
        record = {
            "day": number, "status": "current" if number == day else "past",
            "mystery": {
                "title": case.title, "status": case_status, "evidence": evidence,
                "clues_total": len(case.leads), "interviews": interviews,
                "interviews_total": len(case.suspects), "puzzle_solved": bool(note.get("puzzle")),
                "attempts": len(attempts), "max_attempts": MAX_GUESSES,
                "conclusion": case.conclusion if solved else None,
                "culprit_key": case.culprit if solved else None,
                "location": CASE_CONTENT[number - 1][0],
            },
            "encounter": {
                "title": ENCOUNTERS[number - 1][0], "status": encounter_status,
                "location": location, "observations": len(enote.get("seen", [])),
                "notes": [{"key": key, "label": label, "text": text} for key, (label, text)
                          in zip(("first", "second"), encounter_leads) if key in enote.get("seen", [])]
                         + ([{"key": "task", "label": route[2], "text": route[3], "route_key": enote.get("route")}] if route and enote.get("task") else []),
                "route_key": encounter["choice"] if encounter else enote.get("route"),
                "route": ENCOUNTER_CHOICES[encounter["choice"]][0] if encounter else route[0] if route else None,
                "outcome": enote.get("ending") if encounter else None,
                "souvenir": encounter["souvenir"] if encounter else None,
            },
            # A secret is named only after the canonical award exists.
            "secret": {"title": case.secret_title, "souvenir": secret["souvenir"]} if secret else None,
        }
        days.append(record)
        if encounter:
            collectibles.append({"key": f"encounter:{number}", "category": "encounter",
                                 "day": number, "label": encounter["souvenir"],
                                 "description": ENCOUNTERS[number - 1][0]})
        if secret:
            collectibles.append({"key": f"secret:{number}", "category": "secret",
                                 "day": number, "label": secret["souvenir"], "description": case.secret_title})
    collectibles.extend(quest_collectibles(state, through))
    trails = []
    for key, rule in TRAILS.items():
        if rule["day"] > through:
            continue
        note = trail_notes.get(key, {})
        trails.append({
            "key": key, "title": rule["title"], "day": rule["day"],
            "solved": rule["flag"] in state["flags"], "total": len(rule["clues"]),
            "found": [{"key": k, "label": rule["clues"][k][1], "text": rule["clues"][k][4]}
                      for k in note.get("found", [])],
            "location": rule["lock"],
        })
    city = atlas(state, through or None, scenes)
    locations = [{"key": loc["key"], "title": loc["title"], "status": loc["status"],
                  "visited": loc["visited"], "opens_day": loc["opens_day"],
                  "secret": bool(LOCATIONS[loc["key"]][4])}
                 for loc in city["locations"]]
    def count(category):
        return sum(item["category"] == category for item in collectibles)
    # A daily outcome is one collection slot, not three required variants.
    categories = [
        {"key": "dispatch", "label": "Opening adventure", "earned": count("dispatch"), "total": 1},
        {"key": "city", "label": "City discoveries", "earned": count("city"), "total": len(DISCOVERIES)},
        {"key": "encounter", "label": "Daily encounters", "earned": count("encounter"), "total": len(ENCOUNTERS)},
        {"key": "secret", "label": "Secret encounters", "earned": count("secret"), "total": len(CASES)},
        {"key": "npc_quest", "label": "Neighbourhood favours", "earned": count("npc_quest"), "total": len(QUESTS)},
    ]
    book = {
        "day": day, "dispatch": bool(state["complete"]), "days": days,
        "locations": locations, "trails": trails, "collectibles": collectibles,
        "npc_quests": quest_journal(state, through),
        "rumours": rumours_view(state, through),
        "categories": categories,
        "progress": {
            "mysteries": {"done": sum(d.get("mystery", {}).get("status") == "solved" for d in days), "total": len(CASES)},
            "encounters": {"done": len(encounters), "total": len(ENCOUNTERS)},
            "locations": {"done": city["visited"], "total": city["visible"]},
            "trails": {"done": sum(t["solved"] for t in trails), "total": len(TRAILS)},
            "secret_rooms": {"done": sum(loc["secret"] for loc in locations)},
            "collectibles": {"done": len(collectibles), "total": sum(c["total"] for c in categories)},
        },
    }
    book["milestones"] = milestone_view(con, season, user, state, book, through)
    book["chronicle"] = chronicle_view(con, season, user, state, book, through)
    return book
