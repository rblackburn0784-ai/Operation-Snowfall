"""Reusable, server-owned point-and-click adventures. No official rewards.

Content rules are private. Clients receive visible targets and discovered facts,
never prerequisites, solution flags or undiscovered evidence. The same persisted
state supports mouse, touch and keyboard, and is independent of arcade attempts.
"""
from __future__ import annotations

import json
import secrets

from snowfall.services.winter_fun import WinterFunEngine
from snowfall.services.mysteries import MysteryEngine
from snowfall.platform.adventure_cases import case_view, case_action
from snowfall.platform.adventure_encounters import encounter_view, encounter_action
from snowfall.platform.adventure_trails import trail_view, trail_action
from snowfall.platform.adventure_casebook import casebook_view
from snowfall.platform.adventure_npcs import npc_view, npc_action, normalize_npc
from snowfall.platform.adventure_npc_schedule import event_period, schedule_clock
from snowfall.platform.adventure_art import decorate_adventure, decorate_casebook
from snowfall.platform.adventure_city import (
    CITY, CASE_SCENES, CITY_SCENES, CITY_DIALOGUES, atlas, available, normalize_location,
)

TABLE = "web_adventure_progress"
CHAPTER = "winter_dispatch"
ITEMS = {
    "brass_key": ("Brass key", "A small key with a snowflake engraved on its bow."),
    "dispatch": ("Dispatch envelope", "A recovered envelope with a blue wax seal."),
}
EVIDENCE = {
    "tracks": ("Square-heeled footprints", "Fresh square-heeled prints lead toward the loading bay."),
    "receipt": ("Delivery receipt", "The midnight delivery was redirected to the loading bay, not the front door."),
    "stamp": ("Blue wax seal", "The recovered envelope bears the same blue wax described by the courier."),
}
# Each target supplies coordinates and an action rule. Requirements and effects
# are evaluated exclusively on the server; adding a scene needs no new API.
SCENES = {
    "office": {
        "title": "The detective's office",
        "description": "A winter dispatch has disappeared. Search the office and speak to the courier.",
        "art": "/static/adventure-office.svg",
        "targets": {
            "drawer": {"label": "Desk drawer", "x": 43, "y": 75,
                       "text": "A little brass key lies under the papers.",
                       "give": ["brass_key"]},
            "window": {"label": "Frosted window", "x": 19, "y": 33,
                       "text": EVIDENCE["tracks"][1], "evidence": ["tracks"]},
            "courier": {"label": "Courier", "x": 65, "y": 49,
                        "text": "The courier looks worried. Ask about the delivery.",
                        "dialogue": "courier"},
            "clock": {"label": "Wall clock", "x": 42, "y": 24,
                      "text": "The clock is running. Nothing unusual here."},
            "door": {"label": "Loading-bay door", "x": 86, "y": 52,
                     "text": "The loading bay is locked. Perhaps something in your satchel fits.",
                     "flag": "door_seen",
                     "when": {"door_open": {"move": "alley", "text": "You step into the snow."}}},
        },
        "uses": {
            "brass_key": {"label": "Use key on loading-bay door", "requires": ["door_seen"],
                          "flag": "door_open", "text": "The brass key turns. The loading bay is open."},
        },
    },
    "alley": {
        "title": "The snowy loading bay",
        "description": "A lantern burns above some abandoned parcels. Search carefully.",
        "art": "/static/adventure-alley.svg",
        "targets": {
            "crates": {"label": "Stack of crates", "x": 25, "y": 69,
                       "text": "Only empty packing straw. Someone has already searched here."},
            "parcel": {"label": "Snow-covered parcel", "x": 58, "y": 77,
                       "text": EVIDENCE["stamp"][1], "evidence": ["stamp"],
                       "give": ["dispatch"]},
            "lantern": {"label": "Lantern", "x": 50, "y": 23,
                        "text": "The lantern is warm. The parcel was left here recently."},
            "return": {"label": "Office entrance", "x": 84, "y": 51,
                       "move": "office", "text": "You return to the detective's office."},
        },
        "uses": {},
    },
}
DIALOGUES = {
    "courier": {
        "speaker": "Midnight courier",
        "text": "I was told to leave the dispatch in the usual place. Then a note changed the delivery.",
        "choices": {
            "weather": {"label": "Ask about the weather", "text": "A terrible night for deliveries. The snow is getting deeper."},
            "receipt": {"label": "Ask to see the delivery receipt",
                        "text": EVIDENCE["receipt"][1], "evidence": ["receipt"]},
            "seal": {"label": "Describe the envelope", "text": "A cream envelope with a blue wax seal. Please find it."},
            "report": {"label": "Present your findings", "requires": ["e:tracks", "e:receipt", "e:stamp", "i:dispatch"],
                       "complete": True, "text": "The tracks and receipt led you to the redirected dispatch. The wax seal confirms it. Thank you, detective!"},
            "leave": {"label": "End conversation", "close": True, "text": "The courier waits by the desk."},
        },
    },
}


SCENES.update(CITY_SCENES)
DIALOGUES.update(CITY_DIALOGUES)


def _ensure(con):
    # Additive table, same SQL on SQLite and PostgreSQL. Caller holds the
    # existing global gameplay write lock, including on first deployment.
    con.execute("""CREATE TABLE IF NOT EXISTS web_adventure_progress (
        season_key TEXT NOT NULL, player_id BIGINT NOT NULL, chapter TEXT NOT NULL,
        epoch TEXT NOT NULL, revision INTEGER NOT NULL, state_json TEXT NOT NULL,
        last_request TEXT NOT NULL, last_signature TEXT NOT NULL,
        PRIMARY KEY (season_key, player_id, chapter))""")


def _fresh():
    return {"scene": "office", "items": [], "evidence": [], "flags": [],
            "dialogue": None, "complete": False, "message": "Search the room to begin.",
            "visited": ["office"], "discoveries": [], "inspected": []}


def _load(con, season, user, *, create):
    row = con.execute("""SELECT epoch,revision,state_json,last_request,last_signature
        FROM web_adventure_progress WHERE season_key=? AND player_id=? AND chapter=?""",
                      (season, user, CHAPTER)).fetchone()
    if row is not None:
        state = json.loads(row[2])
        # Upgrade old saved states without resetting the investigation.
        state.setdefault("visited", ["office"] + (["alley"] if
                         "door_open" in state["flags"] and
                         (state["scene"] == "alley" or "dispatch" in state["items"]) else []))
        state.setdefault("discoveries", [])
        state.setdefault("inspected", [])
        return row[0], row[1], state, row[3], row[4]
    if not create:
        return None
    epoch = secrets.token_hex(16)
    state = _fresh()
    con.execute("""INSERT INTO web_adventure_progress
        (season_key,player_id,chapter,epoch,revision,state_json,last_request,last_signature)
        VALUES(?,?,?,?,0,?,'','')""", (season, user, CHAPTER, epoch, json.dumps(state)))
    return epoch, 0, state, "", ""


def _has(state, requirements):
    facts = set(state["flags"]) | {"i:" + x for x in state["items"]} | {
        "e:" + x for x in state["evidence"]}
    return all(x in facts for x in requirements)


def _rule(state, action, target, day):
    if action == "travel":
        if target == CITY:
            return {"move": CITY, "text": "You open the city atlas."}
        if state["scene"] != CITY or not available(target, state, day):
            raise ValueError("That location is not available. Check the city map.")
        return {"move": target, "text": "You arrive at " + SCENES[target]["title"] + "."}
    if state["complete"] and state["scene"] in CASE_SCENES:
        raise ValueError("This adventure is already complete. Explore the city instead.")
    scene = SCENES[state["scene"]]
    if action == "choose" and state["dialogue"]:
        rule = DIALOGUES[state["dialogue"]]["choices"].get(target)
    elif action == "inspect" and not state["dialogue"]:
        rule = scene["targets"].get(target)
    elif action == "use" and not state["dialogue"] and target in state["items"]:
        rule = scene["uses"].get(target)
    else:
        rule = None
    if rule is None or not _has(state, rule.get("requires", [])):
        raise ValueError("That action is not available here. Check your evidence or satchel.")
    for flag, replacement in rule.get("when", {}).items():
        if _has(state, [flag]):
            return {**rule, **replacement}
    return rule


def _apply(state, rule):
    for field, effect in (("items", "give"), ("evidence", "evidence"), ("discoveries", "collect")):
        for value in rule.get(effect, []):
            if value not in state[field]:
                state[field].append(value)
    if rule.get("flag") and rule["flag"] not in state["flags"]:
        state["flags"].append(rule["flag"])
    if rule.get("move"):
        state["scene"] = rule["move"]
        state["dialogue"] = None
        if rule["move"] != CITY and rule["move"] not in state["visited"]:
            state["visited"].append(rule["move"])
    if rule.get("dialogue"):
        state["dialogue"] = rule["dialogue"]
    if rule.get("close") or rule.get("complete"):
        state["dialogue"] = None
    if rule.get("complete"):
        state["complete"] = True
    state["message"] = rule["text"]


def _was_inspected(state, scene, key, rule):
    """Use saved inspection history and safely infer earlier earned discoveries."""
    if scene + ":" + key in state.get("inspected", []):
        return True
    return (any(value in state["items"] for value in rule.get("give", []))
            or any(value in state["evidence"] for value in rule.get("evidence", []))
            or any(value in state["discoveries"] for value in rule.get("collect", []))
            or bool(rule.get("flag") and rule["flag"] in state["flags"])
            or (scene == "office" and key == "courier" and "receipt" in state["evidence"])
            or (scene == "hotel" and key == "concierge" and "hotel_card" in state["discoveries"]))


def _view(con, season, user, record, day, phase, *, repeated=False, archive_day=None, period="morning", npc_clock=None):
    epoch, revision, state, _, _ = record
    normalize_location(state, day)
    normalize_npc(state, day, period)
    scene = SCENES[state["scene"]]
    dialogue = None
    if state["dialogue"]:
        d = DIALOGUES[state["dialogue"]]
        dialogue = {"speaker": d["speaker"], "text": d["text"],
                    "choices": [{"key": k, "label": r["label"]}
                                for k, r in d["choices"].items()
                                if _has(state, r.get("requires", []))]}
    view = {"chapter": CHAPTER, "title": "The Missing Winter Dispatch",
            "day": day, "phase": phase, "epoch": epoch, "revision": revision,
            "city": atlas(state, day, SCENES),
            "investigation": case_view(con, season, user, state, day),
            "encounter": encounter_view(con, season, user, state, day),
            "trails": trail_view(state, day),
            "casebook": casebook_view(con, season, user, state, day, SCENES, archive_day=archive_day),
            "scene": {"key": state["scene"], "title": scene["title"],
                      "description": scene["description"], "art": scene["art"],
                      "hotspots": [{"key": k, "label": r["label"], "x": r["x"], "y": r["y"],
                                    "found": _was_inspected(state, state["scene"], k, r),
                                    "unlocked": ((state["scene"] == "office" and k == "door"
                                                  and "door_open" in state["flags"])
                                                 or (state["scene"] == "hotel" and k == "hatch"
                                                     and "archive_found" in state["flags"]))}
                                   for k, r in scene["targets"].items()
                                   if _has(state, r.get("requires", []))]},
            "dialogue": dialogue, "npcs": npc_view(state, day, period),
            "message": state["message"], "complete": state["complete"],
            "inventory": [{"key": k, "label": ITEMS[k][0], "description": ITEMS[k][1],
                           "use": (scene["uses"][k]["label"] if k in scene["uses"]
                                   and _has(state, scene["uses"][k].get("requires", []))
                                   and (not scene["uses"][k].get("flag")
                                        or scene["uses"][k]["flag"] not in state["flags"])
                                   else None)}
                          for k in state["items"]],
            "evidence": [{"label": EVIDENCE[k][0], "text": EVIDENCE[k][1]}
                         for k in state["evidence"]],
            "souvenir": "Winter Dispatch Detective" if state["complete"] else None,
            "repeated": repeated}
    if npc_clock:
        view["npcs"].update(npc_clock)
    if day is not None:
        view["casebook"]["npc_quests"] = view["npcs"]["quests"]
    return decorate_adventure(view, state)


def adventure_and_casebook(store, season, user, now):
    with store.connect() as con:
        con.execute("BEGIN IMMEDIATE")
        day = WinterFunEngine._current(con, season, user, now, active=False)
        state = store._make_season(con.execute("SELECT * FROM season_state WHERE season_key=?",
                                              (season,)).fetchone())
        phase = state.phase(now)
        archive_day = None
        if phase in ("closed", "finalized") and state.started_at is not None:
            end = state.finalized_at or now
            elapsed = state.effective_now(end) - state.started_at
            archive_day = min(7, max(1, elapsed.days + 1))
        _ensure(con)
        record = _load(con, season, user, create=phase == "live" and day is not None)
        if record:
            adventure = _view(con, season, user, record, day, phase, archive_day=archive_day,
                              period=event_period(state, now, day), npc_clock=schedule_clock(state, now, day))
            return adventure, adventure["casebook"]
        # Discord-only players can review their records even after the event
        # has closed and no web adventure save was ever created.
        state = _fresh()
        state["visited"] = []
        return None, decorate_casebook(casebook_view(con, season, user, state, day, SCENES, archive_day=archive_day))


def adventure_view(store, season, user, now):
    return adventure_and_casebook(store, season, user, now)[0]


def adventure_action(store, season, user, now, *, day, epoch, revision, action, target, request):
    with store.connect() as con:
        con.execute("BEGIN IMMEDIATE")
        current = WinterFunEngine._current(con, season, user, now, active=True)
        season_state = store._make_season(con.execute("SELECT * FROM season_state WHERE season_key=?",
                                                     (season,)).fetchone())
        period = event_period(season_state, now, current)
        npc_clock = schedule_clock(season_state, now, current)
        if current != day:
            raise ValueError("The event day changed. Refresh the adventure.")
        _ensure(con)
        record = _load(con, season, user, create=False)
        if not record or record[0] != epoch:
            raise ValueError("This adventure was reset. Refresh to start again.")
        _, rev, state, last, signature = record
        incoming = json.dumps([revision, action, target], separators=(",", ":"))
        if request == last:
            if incoming != signature:
                raise ValueError("Request already used for another adventure action.")
            return _view(con, season, user, record, day, "live", repeated=True, period=period, npc_clock=npc_clock)
        if revision != rev:
            raise ValueError("Adventure changed in another tab. Refresh before continuing.")
        normalize_location(state, day)
        normalize_npc(state, day, period)
        if not action.startswith("npc_"):
            state["npc_active"] = None
            state.pop("npc_message_day", None)
        if action.startswith("npc_"):
            npc_action(state, day, action, target, period)
        elif action.startswith("case_"):
            case_action(con, MysteryEngine(store), season, user, state, day,
                        action, target, request, now)
            if action == "case_open":
                state["encounter_day"] = None
        elif action.startswith("encounter_"):
            encounter_action(con, WinterFunEngine(store), season, user, state, day,
                             action, target, request, now)
        elif action.startswith("trail_"):
            trail_action(state, day, action, target)
            if action == "trail_search":
                trail_key = target.split("_", 1)[0]
                state["message"] = state["trail_notes"][trail_key]["message"]
        else:
            rule = _rule(state, action, target, day)
            if action == "inspect":
                inspected = state.setdefault("inspected", [])
                entry = state["scene"] + ":" + target
                if entry not in inspected:
                    inspected.append(entry)
            _apply(state, rule)
            if action == "travel" or rule.get("move"):
                state["case_day"] = None
                state["encounter_day"] = None
        con.execute("""UPDATE web_adventure_progress SET revision=?,state_json=?,
            last_request=?,last_signature=? WHERE season_key=? AND player_id=? AND chapter=?""",
                    (rev + 1, json.dumps(state), request, incoming, season, user, CHAPTER))
        return _view(con, season, user, (epoch, rev + 1, state, request, incoming), day, "live", period=period, npc_clock=npc_clock)
