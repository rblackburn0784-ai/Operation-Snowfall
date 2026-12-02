"""Stable public character identities. This registry contains no mystery solutions."""
from snowfall.platform.adventure_art import asset


CHARACTERS = {
    "courier": ("Midnight Courier", "Night messenger"),
    "musician": ("Club Bandleader", "Jazz bandleader"),
    "bellhop": ("Hotel Bellhop", "Hotel attendant"),
    "conductor": ("Night Conductor", "Railway conductor"),
    "mechanic": ("Depot Mechanic", "Railway mechanic"),
    "porter": ("Platform Porter", "Station porter"),
    "bartender": ("Ice Bar Bartender", "Bartender"),
    "florist": ("Midnight Florist", "Flower seller"),
    "locksmith": ("Vault Locksmith", "Lock repair specialist"),
    "caroler": ("Lead Caroler", "Choir leader"),
    "sleigh_driver": ("Sleigh Driver", "Parade driver"),
    "parade_clerk": ("Parade Clerk", "Parade administrator"),
    "tailor": ("Snowy Tailor", "Tailor"),
    "lookout": ("The Alley Lookout", "Street lookout"),
    "photographer": ("Press Photographer", "Newspaper photographer"),
    "relief_driver": ("Relief Truck Driver", "Relief transport driver"),
    "banker": ("Bank Manager", "Bank manager"),
    "operator": ("Telegraph Operator", "Telegraph operator"),
    "mayor": ("Winter Mayor", "Civic official"),
    "janitor": ("Night Janitor", "Night cleaner"),
    "caretaker": ("Vault Caretaker", "Vault caretaker"),
    "market_trader": ("Worried market trader", "Market trader"),
    "street_vendor": ("Street vendor", "Station vendor"),
    "snowbound_driver": ("Snowbound driver", "Stranded driver"),
    "announcer": ("Radio announcer", "Radio broadcaster"),
    "volunteer": ("Winter festival volunteer", "Festival volunteer"),
    "concierge": ("Grand Hotel concierge", "Hotel concierge"),
}
SUSPECT_IDENTITIES = {
    1: {"courier": "courier", "musician": "musician", "bellhop": "bellhop"},
    2: {"conductor": "conductor", "mechanic": "mechanic", "porter": "porter"},
    3: {"bartender": "bartender", "florist": "florist", "locksmith": "locksmith"},
    4: {"caroler": "caroler", "driver": "sleigh_driver", "clerk": "parade_clerk"},
    5: {"tailor": "tailor", "lookout": "lookout", "photographer": "photographer"},
    6: {"driver": "relief_driver", "banker": "banker", "operator": "operator"},
    7: {"mayor": "mayor", "janitor": "janitor", "caretaker": "caretaker"},
}
ENCOUNTER_IDENTITIES = {1: "market_trader", 2: "street_vendor", 3: "snowbound_driver", 4: "caroler", 5: "courier", 6: "announcer", 7: "volunteer"}
DIALOGUE_IDENTITIES = {"Midnight courier": "courier", "Grand Hotel concierge": "concierge"}


def character_view(identity):
    if identity not in CHARACTERS:
        return None
    name, role = CHARACTERS[identity]
    return {"key": identity, "name": name, "role": role,
            "image": asset("portraits", f"character_{identity}.webp")
            or asset("portraits", f"character_{identity}.svg")}


def suspect_character(day, key):
    return character_view(SUSPECT_IDENTITIES.get(day, {}).get(key))


def encounter_character(day):
    return character_view(ENCOUNTER_IDENTITIES.get(day))


def dialogue_character(speaker):
    return character_view(DIALOGUE_IDENTITIES.get(speaker))
