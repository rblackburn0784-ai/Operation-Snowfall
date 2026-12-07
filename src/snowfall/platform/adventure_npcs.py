"""Non-scoring, day-gated street conversations in existing adventure state."""
from snowfall.platform.adventure_characters import character_view
from snowfall.platform.adventure_city import available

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

DAY_LINES = (
    "The first snow has everyone watching the streets.",
    "Another cold day. The city is getting used to the snow.",
    "The frost is thick today. Take care on the pavements.",
    "The festive lights are shining through the early dusk.",
    "The streets are busy with winter errands.",
    "A quiet evening under the street lamps, if we're lucky.",
    "The whole city seems ready for the celebration.",
)


def present(scene, state, day):
    if not isinstance(day,int) or not 1 <= day <= 7 or not available(scene,state,day):
        return []
    return [key for key, spec in PEOPLE.items() if spec[0] == scene and day >= spec[1]]


def normalize_npc(state, day):
    active = state.get("npc_active")
    if active and (active["day"] != day or active["key"] not in present(state["scene"],state,day)
                   or state.get("dialogue") or state.get("case_day") == day
                   or state.get("encounter_day") == day):
        state["npc_active"] = None


def npc_view(state, day):
    normalize_npc(state,day)
    history = state.get("npc_history",{})
    days = range(1,day+1) if isinstance(day,int) and 1 <= day <= 7 else ()
    met = {key for d in days for key in history.get(str(d),{}) if key in PEOPLE}
    today = history.get(str(day),{})
    people = [{"character":character_view(key),"met":key in met,
               "placement":{"x":PLACEMENTS[key][0],"y":PLACEMENTS[key][1]},
               "topics_heard":len(today.get(key,[])),"topics_total":2}
              for key in present(state["scene"],state,day)]
    active = state.get("npc_active")
    conversation = None
    if active:
        key = active["key"]
        topics = today.get(key,[])
        conversation = {"character":character_view(key),"text":active["text"],
                        "choices":[{"key":"local","label":PEOPLE[key][3],"heard":"local" in topics},
                                   {"key":"day","label":"How is the city today?","heard":"day" in topics},
                                   {"key":"leave","label":"End conversation","heard":False}]}
    return {"people":people,"conversation":conversation,
            "journal":[character_view(key) for key in PEOPLE if key in met],"met_count":len(met)}


def npc_action(state, day, action, target):
    normalize_npc(state,day)
    if state.get("dialogue") or state.get("case_day")==day or state.get("encounter_day")==day:
        raise ValueError("Finish the current investigation or conversation first.")
    local = present(state["scene"],state,day)
    active = state.get("npc_active")
    if action == "npc_talk":
        if target not in local or active:
            raise ValueError("That character is not available here.")
        history = state.setdefault("npc_history",{})
        met = any(target in history.get(str(d),{}) for d in range(1,day+1))
        history.setdefault(str(day),{}).setdefault(target,[])
        text = ("Good to see you again. " if met else "") + PEOPLE[target][2]
        state["npc_active"] = {"key":target,"day":day,"text":text}
    elif action == "npc_choose":
        if not active or active["key"] not in local or target not in ("local","day","leave"):
            raise ValueError("That conversation response is not available.")
        key = active["key"]
        if target == "leave":
            state["npc_active"] = None
            text = "You end the conversation."
        else:
            topics = state["npc_history"][str(day)][key]
            if target not in topics:
                topics.append(target)
            text = PEOPLE[key][4] if target == "local" else DAY_LINES[day-1]
            active["text"] = text
    else:
        raise ValueError("Unknown character action.")
    state["message"] = text
