"""Event-relative public NPC routines. No saved clocks or client-controlled time."""
from datetime import timedelta
from snowfall.platform.adventure_city import available

PERIODS = ("morning", "afternoon", "evening")
LABELS = {"morning": "Morning", "afternoon": "Afternoon", "evening": "Evening"}

# Afternoon and evening stops; morning is the original home location.
STOPS = {
    "market_trader": ("hotel", "market"),
    "florist": ("hotel", "market"),
    "concierge": ("hotel", "hotel"),
    "bellhop": ("market", "hotel"),
    "porter": ("market", "station"),
    "street_vendor": ("market", "hotel"),
    "bartender": ("market", "ice_house"),
    "parade_clerk": ("hotel", "post_office"),
    "photographer": ("market", "hotel"),
    "operator": ("post_office", "telegraph"),
    "caroler": ("market", "square"),
    "volunteer": ("hotel", "square"),
}
ACTIVITIES = {
    "market_trader": ("Opening the stall", "Delivering market supplies", "Closing the stall"),
    "florist": ("Preparing greenery", "Delivering hotel wreaths", "Tidying the display"),
    "concierge": ("Welcoming arrivals", "Checking guest arrangements", "Overseeing the evening lobby"),
    "bellhop": ("Preparing reception", "Collecting seasonal supplies", "Helping arriving guests"),
    "porter": ("Checking platforms", "Taking a market break", "Welcoming evening trains"),
    "street_vendor": ("Serving travellers", "Running the cocoa stall", "Delivering refreshments"),
    "bartender": ("Preparing the bar", "Shopping for supplies", "Serving the evening crowd"),
    "parade_clerk": ("Sorting the post", "Delivering hotel greetings", "Preparing outgoing mail"),
    "photographer": ("Developing prints", "Photographing the market", "Meeting hotel guests"),
    "operator": ("Checking the wires", "Delivering messages", "Sending evening telegrams"),
    "caroler": ("Rehearsing in the square", "Visiting the market", "Singing in the square"),
    "volunteer": ("Preparing the celebration", "Collecting hotel supplies", "Welcoming the crowd"),
}
# Distinct time-of-day topics, still counted as the existing single daily topic.
PERIOD_LINES = {
    "morning": "The city is waking up. There's a good deal to prepare before the crowds arrive.",
    "afternoon": "The streets are busy with deliveries and errands. The daylight never seems to last long.",
    "evening": "The lanterns are lit now. Everyone seems ready for a little warmth and company.",
}
AWAY_LINES = {
    "market": "I've come to the market for a little while. There's always something to see here.",
    "hotel": "I'm stopping at the hotel for a short visit. The lobby is a welcome escape from the cold.",
    "post_office": "I'm dropping by the post office while the streets are still busy.",
}


def routine_hours(season, day):
    """Keep Days 1–2 and isolated QA unchanged; official Day 3 starts at 00:00 GMT."""
    return 4 if getattr(season, "season_key", None) == "snowfall-2026" and day is not None and day >= 3 else 8


def schedule_clock(season, now, day):
    """Server-owned display metadata, with a stable next boundary for polling."""
    if day is None or season.started_at is None:
        return {}
    hours = routine_hours(season, day)
    elapsed = max(0, (season.effective_now(now) - season.started_at).total_seconds())
    slot = int(elapsed % 86400) // (hours * 3600)
    day_start = season.started_at + timedelta(days=int(elapsed // 86400), seconds=season.paused_seconds)
    live = season.phase(now) == "live"
    windows = [{"period": PERIODS[i % 3], "start": (day_start + timedelta(hours=i * hours)).strftime("%H:%M"),
                "end": (day_start + timedelta(hours=(i+1) * hours)).strftime("%H:%M"), "slot": i}
               for i in range(24 // hours)]
    return {"rotation_hours": hours, "windows": windows, "current_slot": slot,
            "next_rotation_at": (day_start + timedelta(hours=(slot+1)*hours)).isoformat() if live else None,
            "paused": not live, "day3_change": getattr(season, "season_key", None) == "snowfall-2026" and day < 3}


def event_period(season, now, day):
    if day is None or season.started_at is None:
        return "morning"
    elapsed = max(0, (season.effective_now(now) - season.started_at).total_seconds())
    # Extensions keep day seven live; the daily routine continues repeating.
    return PERIODS[(int(elapsed % 86400) // (routine_hours(season, day) * 3600)) % len(PERIODS)]


def npc_location(key, state, day, period="morning"):
    from snowfall.platform.adventure_npcs import PEOPLE
    if key not in PEOPLE or period not in PERIODS or not isinstance(day, int) or not 1 <= day <= 7:
        return None
    home, opens, *_ = PEOPLE[key]
    if day < opens:
        return None
    candidate = home if period == "morning" else STOPS[key][PERIODS.index(period)-1]
    return candidate if available(candidate, state, day) else home if available(home, state, day) else None


def can_offer(key, state, day, period="morning"):
    from snowfall.platform.adventure_npcs import PEOPLE
    location = npc_location(key, state, day, period)
    # On the final day, accept at any scheduled stop so no late arrival is stranded.
    return bool(location and (day == 7 or location == PEOPLE[key][0]))


def schedule_profile(key, state, day, period):
    from snowfall.platform.adventure_npc_quests import LOCATIONS
    location = npc_location(key, state, day, period)
    if not location:
        return {}
    return {"location": location, "location_title": LOCATIONS[location],
            "activity": ACTIVITIES[key][PERIODS.index(period)],
            "offers_favours": can_offer(key,state,day,period),
            "routine": [{"period": p, "label": LABELS[p], "location": npc_location(key,state,day,p),
                         "location_title": LOCATIONS.get(npc_location(key,state,day,p), ""),
                         "activity": ACTIVITIES[key][i], "offers_favours": can_offer(key,state,day,p)}
                        for i,p in enumerate(PERIODS)]}
