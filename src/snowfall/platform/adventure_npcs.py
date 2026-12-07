"""Non-scoring, day-gated street conversations in existing adventure state."""
from snowfall.platform.adventure_rumours import can_hear, hear_rumour, investigate_rumour, rumours_view
from snowfall.platform.adventure_characters import character_view
from snowfall.platform.adventure_city import available
from snowfall.platform.adventure_npc_schedule import (
    npc_location, can_offer, schedule_profile, PERIOD_LINES, AWAY_LINES, LABELS,
)
from snowfall.platform.adventure_npc_quests import (
    quest_accept, quest_choices, quest_finish, quest_journal, quest_work, quest_stage,
)

# Location, opening day, greeting, local question, reply.
PEOPLE = {
    "market_trader": ("market",1,"Mind the ice by the stalls, friend.","How is business?","Cold hands, warm lanterns. The stalls keep the neighbourhood going."),
    "florist": ("market",1,"Evergreen sprigs survive even this weather.","What are you selling?","Holly and winter wreaths. A little colour helps on grey mornings."),
    "concierge": ("hotel",1,"Welcome to the Grand Hotel.","Tell me about the hotel","Travellers from every district stop here to escape the wind."),
    "bellhop": ("hotel",1,"Need a hand with your luggage?","How is the lobby?","The lobby is warm, and the brass fittings have just been polished."),
    "porter": ("station",2,"Stand clear of the platform edge, please.","Are trains running?","The crews are clearing snow from the public platforms."),
    "street_vendor": ("station",2,"A warm drink makes the wait easier.","What's on offer?","Hot drinks and paper-wrapped snacks."),
    "bartender": ("ice_house",3,"Cold outside, colder in here.","How do you keep warm?","A thick coat and a good fire at the end of the shift."),
    "parade_clerk": ("post_office",4,"The festive post is keeping us busy.","How is the Christmas post?","Everyone has a card to send. The sorting tables are full."),
    "photographer": ("press_room",5,"Hold still a moment—the light is lovely.","What's in the paper?","Winter street scenes and portraits. Every neighbourhood has a story."),
    "operator": ("telegraph",6,"The wires are humming tonight.","How are the lines?","The equipment needs tending when temperatures drop."),
    "caroler": ("square",7,"Good evening! The square is full of music.","What are you singing?","Old winter songs, the kind everyone can join in with."),
    "volunteer": ("square",7,"Welcome to the celebration.","How is the festival?","Neighbours have brought decorations and shared their time."),
}
# Portrait-marker anchors in percentage coordinates on the illustrated scenes.
# These are presentation-only; NPC authorization remains in present()/npc_action().
PLACEMENTS = {
    "market_trader": (46, 58),
    "florist": (64, 39),
    "concierge": (49, 46),
    "bellhop": (64, 73),
    "porter": (39, 40),
    "street_vendor": (63, 60),
    "bartender": (45, 44),
    "parade_clerk": (55, 34),
    "photographer": (50, 35),
    "operator": (45, 43),
    "caroler": (20, 56),
    "volunteer": (60, 70),
}

# Personality, personal question, and safe, non-investigation reply.
PERSONALITIES = {
    "market_trader": ("Practical and generous", "What keeps you going?", "A good neighbour is worth more than a full till. We look after our own."),
    "florist": ("Quiet and hopeful", "Why flowers in winter?", "Even a single sprig of holly can remind someone that spring will come."),
    "concierge": ("Formal and discreet", "What makes a good host?", "Knowing when to offer a hand and when to give a guest their privacy."),
    "bellhop": ("Eager and cheerful", "Do you enjoy the job?", "Every suitcase belongs to someone with a story. One day I hope to travel myself."),
    "porter": ("Dependable and reserved", "What do you like about the railway?", "Seeing families reunited on the platform makes the early starts worthwhile."),
    "street_vendor": ("Talkative and resourceful", "What is your favourite winter tradition?", "Sharing the last pot of cocoa when the market closes."),
    "bartender": ("Dry-witted and observant", "What makes a good evening?", "A warm room, a quiet tune and nobody arguing over the last chair."),
    "parade_clerk": ("Organised and earnest", "What do you enjoy about Christmas?", "A properly addressed card arriving just when someone needs it."),
    "photographer": ("Curious and artistic", "What makes a good photograph?", "A little patience. The best moments rarely happen on command."),
    "operator": ("Precise and thoughtful", "Why did you choose this work?", "A message can bridge a thousand miles. I like making that possible."),
    "caroler": ("Warm and spirited", "What does singing mean to you?", "For a few minutes strangers breathe together and nobody feels alone."),
    "volunteer": ("Kind and community-minded", "Why do you volunteer?", "A celebration belongs to everyone, even those who have very little."),
}


def relationship(history, key, day):
    """Derive familiarity from unique heard topics, never from repeated clicks."""
    days = range(1, day + 1) if isinstance(day, int) and 1 <= day <= 7 else ()
    visits = [history.get(str(d), {})[key] for d in days if key in history.get(str(d), {})]
    points = sum(len(set(topics) & {"local", "day", "personal"}) for topics in visits)
    # Trust requires repeat visits on separate event days, not just topic spam.
    level = ("Trusted friend" if points >= 6 and len(visits) >= 2 else
             "Familiar face" if points >= 2 else
             "Acquaintance" if visits else "Stranger")
    return {"level": level, "days_met": len(visits), "topics": points}


def npc_profile(key, history, day):
    return {"personality": PERSONALITIES[key][0],
            "relationship": relationship(history, key, day)}


def city_reputation(history, met, day):
    profiles = [relationship(history, key, day) for key in met]
    trusted = sum(p["level"] == "Trusted friend" for p in profiles)
    familiar = sum(p["level"] == "Familiar face" for p in profiles)
    level = ("Neighbourhood favourite" if trusted >= 4 else
             "Known around town" if trusted + familiar >= 4 else
             "Friendly newcomer" if trusted + familiar >= 1 else "New in town")
    return {"level": level, "known": len(met), "familiar": familiar, "trusted": trusted}


DAY_LINES = (
    "The first snow has everyone watching the streets.",
    "Another cold day. The city is getting used to the snow.",
    "The frost is thick today. Take care on the pavements.",
    "The festive lights are shining through the early dusk.",
    "The streets are busy with winter errands.",
    "A quiet evening under the street lamps, if we're lucky.",
    "The whole city seems ready for the celebration.",
)


def present(scene, state, day, period="morning"):
    if not isinstance(day,int) or not 1 <= day <= 7 or not available(scene,state,day):
        return []
    return [key for key in PEOPLE if npc_location(key, state, day, period) == scene]


def normalize_npc(state, day, period="morning"):
    message_day = state.get("npc_message_day")
    if isinstance(message_day, int) and (day is None or message_day > day):
        state["message"] = "Explore the city and speak to its residents."
        state.pop("npc_message_day", None)
    active = state.get("npc_active")
    if active and (active["day"] != day or active.get("period", "morning") != period or active["key"] not in present(state["scene"],state,day,period)
                   or state.get("dialogue") or state.get("case_day") == day
                   or state.get("encounter_day") == day):
        state["npc_active"] = None


def quest_marker(state, key, day, history, period="morning"):
    stage = quest_stage(state, key, day)
    if stage == "completed":
        return "completed"
    if stage == "ready":
        return "turn_in"
    if stage == "unaccepted" and can_offer(key,state,day,period) and quest_choices(state, key, day, relationship(history, key, day)["level"]):
        return "available"
    return None


def npc_placements(scene, local, period):
    """Keep markers separated from other NPCs and known hotspot centres."""
    from snowfall.platform.adventure_art import HOTSPOT_LAYOUTS
    reserved = tuple(HOTSPOT_LAYOUTS.get("scene:" + scene, {}).values())
    candidates = [(x,y) for y in (28, 48, 68, 82) for x in (16, 33, 50, 67, 84)]
    result = {}
    def distance(a,b):
        return ((a[0]-b[0])**2 + ((a[1]-b[1])*0.72)**2)**0.5
    for key in local:
        occupied = reserved + tuple(result.values())
        preferred = PLACEMENTS[key]
        if period == "morning" and all(distance(preferred,p) >= 10 for p in occupied):
            result[key] = preferred
        else:
            result[key] = max(candidates, key=lambda p: min((distance(p,q) for q in occupied), default=100))
    return result


def npc_view(state, day, period="morning"):
    normalize_npc(state,day,period)
    history = state.get("npc_history",{})
    days = range(1,day+1) if isinstance(day,int) and 1 <= day <= 7 else ()
    met = {key for d in days for key in history.get(str(d),{}) if key in PEOPLE}
    today = history.get(str(day),{})
    local = present(state["scene"],state,day,period)
    placement = npc_placements(state["scene"], local, period)
    people = [{"character":character_view(key),"met":key in met,
               "placement":{"x":placement[key][0],"y":placement[key][1]},
               **schedule_profile(key,state,day,period),
               "topics_heard":len(today.get(key,[])),"topics_total":3,
               "quest_marker":quest_marker(state,key,day,history,period),
               **npc_profile(key, history, day)}
              for key in local]
    active = state.get("npc_active")
    conversation = None
    if active:
        key = active["key"]
        topics = today.get(key,[])
        conversation = {"character":character_view(key),"text":active["text"],
                        **schedule_profile(key,state,day,period),
                        **npc_profile(key, history, day),
                        "choices":[{"key":"local","label":PEOPLE[key][3],"heard":"local" in topics},
                                   {"key":"day","label":"How is the city today?","heard":"day" in topics},
                                   {"key":"personal","label":PERSONALITIES[key][1],"heard":"personal" in topics},
                                   *[c for c in quest_choices(state, key, day, relationship(history, key, day)["level"])
                                     if c["key"] != "quest_accept" or can_offer(key,state,day,period)],
                                   *([{"key":"rumour","label":"Ask about local rumours","heard":any(r["key"]==key for r in rumours_view(state,day))}]
                                     if can_hear(state,key,day,relationship(history,key,day)["level"]) else []),
                                   {"key":"leave","label":"End conversation","heard":False}]}
    return {"period":period,"period_label":LABELS[period],
            "schedule":[{"character":character_view(key), **schedule_profile(key,state,day,period)}
                        for key in PEOPLE if npc_location(key,state,day,period)],
            "people":people,"conversation":conversation,
            "journal":[{**character_view(key), **npc_profile(key, history, day)} for key in PEOPLE if key in met],
            "met_count":len(met), "reputation":city_reputation(history, met, day),
            "quests":quest_journal(state, day, period), "rumours":rumours_view(state,day)}


def npc_action(state, day, action, target, period="morning"):
    normalize_npc(state,day,period)
    if state.get("dialogue") or state.get("case_day")==day or state.get("encounter_day")==day:
        raise ValueError("Finish the current investigation or conversation first.")
    local = present(state["scene"],state,day,period)
    active = state.get("npc_active")
    if action == "npc_rumour_search":
        if active:
            raise ValueError("End the current conversation before investigating a rumour.")
        text = investigate_rumour(state,target,day)
    elif action == "npc_quest_task":
        if active:
            raise ValueError("End the current conversation before working on a favour.")
        text = quest_work(state, target, day)
    elif action == "npc_talk":
        if target not in local or active:
            raise ValueError("That character is not available here.")
        history = state.setdefault("npc_history",{})
        met = any(target in history.get(str(d),{}) for d in range(1,day+1))
        history.setdefault(str(day),{}).setdefault(target,[])
        level = relationship(history, target, day)["level"]
        prefix = ("Good to see you again, my friend. " if level == "Trusted friend" else
                  "Good to see you again. " if met else "")
        text = prefix + (PEOPLE[target][2] if state["scene"] == PEOPLE[target][0]
                         else AWAY_LINES[state["scene"]])
        state["npc_active"] = {"key":target,"day":day,"period":period,"text":text}
    elif action == "npc_choose":
        if not active or active["key"] not in local or target not in ("local","day","personal","leave","quest_accept","quest_finish","rumour"):
            raise ValueError("That conversation response is not available.")
        key = active["key"]
        if target == "leave":
            state["npc_active"] = None
            text = "You end the conversation."
        elif target == "rumour":
            level = relationship(state.get("npc_history", {}), key, day)["level"]
            text = hear_rumour(state,key,day,level)
            active["text"] = text
        elif target in ("quest_accept", "quest_finish"):
            if target == "quest_accept" and not can_offer(key,state,day,period):
                raise ValueError("This character offers favours during their home routine. Check the city schedule.")
            level = relationship(state.get("npc_history", {}), key, day)["level"]
            text = (quest_accept(state, key, day, level) if target == "quest_accept"
                    else quest_finish(state, key, day))
            active["text"] = text
        else:
            topics = state["npc_history"][str(day)][key]
            if target not in topics:
                topics.append(target)
            text = ((PEOPLE[key][4] if state["scene"] == PEOPLE[key][0] else AWAY_LINES[state["scene"]]) if target == "local" else
                    PERSONALITIES[key][2] if target == "personal" else DAY_LINES[day-1] + " " + PERIOD_LINES[period])
            active["text"] = text
    else:
        raise ValueError("Unknown character action.")
    state["message"] = text
    state["npc_message_day"] = day
