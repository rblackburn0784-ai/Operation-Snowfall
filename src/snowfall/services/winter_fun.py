"""Scoring-neutral v0.2.2 cosmetics, equipment, encounters and winter arcade modes.

No methods insert score_ledger, mutate combat/PvE ledgers, create paid awards,
or alter official combat rules. All data is season-scoped and isolated in the
existing disposable practice database when invoked from a test-day channel.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
import secrets
from typing import Protocol

from snowfall.core.clock import as_utc
from snowfall.db.store import Store, _timestamp
from snowfall.services.combat import CombatEngine


class WinterFunError(ValueError):
    """Rejected cosmetic/arcade action with no wallet or record changes."""


@dataclass(frozen=True)
class Cosmetic:
    key: str
    name: str
    category: str
    cost: int
    detail: str
    # Arcade gear advantages never apply to PvP, siege or boss fights.
    arcade_bonus: float = 0.0
    rarity: str = "Common"  # Fixed cosmetic tier; never a loot-box or drop chance.


COSMETICS: dict[str, Cosmetic] = {x.key: x for x in (
    Cosmetic("ice_frame", "Icy Noir Frame", "frame", 8, "Frosted portrait edging", rarity="Common"),
    Cosmetic("gold_frame", "Golden Gutter Frame", "frame", 15, "Golden art-deco profile frame", rarity="Epic"),
    Cosmetic("holly_frame", "Holly & Ivy Frame", "frame", 10, "Festive green and berry trim", rarity="Rare"),
    Cosmetic("snow_trail", "Snowstorm Trail", "trail", 6, "Blue sparkling snowball trail", rarity="Common"),
    Cosmetic("candy_trail", "Candy Cane Trail", "trail", 10, "Candy-red and white snow trail", rarity="Rare"),
    Cosmetic("goggles", "Glacier Goggles", "gear", 10, "Improved aim in Target Practice only", .10, "Rare"),
    Cosmetic("boots", "Froststep Boots", "gear", 10, "Better evasion in Blizzard Dodge only", .10, "Rare"),
    Cosmetic("scarf", "Snow Don Scarf", "gear", 12, "Extra damage in Boss Drill only", .10, "Epic"),
    Cosmetic("midnight_banner", "Midnight Mob Banner", "banner", 8, "1930s midnight profile header", rarity="Rare"),
    Cosmetic("aurora_banner", "Aurora Skyline Banner", "banner", 14, "Icy violet aurora skyline", rarity="Epic"),
    Cosmetic("gilded_banner", "Gilded Speakeasy Banner", "banner", 18, "Gold 1930s art-deco marquee", rarity="Legendary"),
    Cosmetic("noir_detective", "Noir Detective", "portrait", 8, "Illustrated trench-coat detective", rarity="Common"),
    Cosmetic("winter_enforcer", "Winter Enforcer", "portrait", 14, "Illustrated winter mob enforcer", rarity="Epic"),
    Cosmetic("frost_spectre", "Frost Spectre", "portrait", 18, "Illustrated mysterious frost figure", rarity="Legendary"),
    Cosmetic("midnight_fedora", "Midnight Fedora", "hat", 9, "Charcoal felt and antique brass ribbon.", rarity="Uncommon"),
    Cosmetic("santa_cap", "Snowfall Santa Cap", "hat", 8, "Crimson velvet and cream fur trim.", rarity="Common"),
    Cosmetic("cranberry_scarf", "Cranberry Club Scarf", "neckwear", 10, "Crimson woven scarf with gold stitching.", rarity="Rare"),
    Cosmetic("evergreen_scarf", "Evergreen Scarf", "neckwear", 8, "Deep evergreen wool with silver stitching.", rarity="Uncommon"),
    Cosmetic("fur_collar_coat", "Winter Don Overcoat", "coat", 16, "Midnight wool coat with a broad fur collar.", rarity="Epic"),
    Cosmetic("driving_gloves", "Speakeasy Driving Gloves", "gloves", 12, "Brown leather gloves displayed beside the bust.", rarity="Rare"),
    Cosmetic("brass_pocket_watch", "Brass Pocket Watch", "accessory", 12, "Antique brass watch and chain, displayed at the lapel.", rarity="Rare"),
    Cosmetic("holly_brooch", "Holly Brooch", "accessory", 8, "Evergreen enamel leaves and festive red berries.", rarity="Common"),
    Cosmetic("crystal_lapel_pin", "Crystal Lapel Pin", "accessory", 14, "Silver and ice-blue snowflake jewellery.", rarity="Epic"),
    Cosmetic("gutter_club_badge", "Gutter Club Badge", "accessory", 10, "Gold and midnight enamel Art Deco club crest.", rarity="Uncommon"),
    Cosmetic("ivory_fedora", "Ivory Fedora", "hat", 5, "Illustrated winter hat; appearance only.", rarity="Common"),
    Cosmetic("burgundy_cloche", "Burgundy Cloche", "hat", 8, "Illustrated winter hat; appearance only.", rarity="Uncommon"),
    Cosmetic("emerald_beret", "Emerald Beret", "hat", 12, "Illustrated winter hat; appearance only.", rarity="Rare"),
    Cosmetic("frost_trilby", "Frost Trilby", "hat", 12, "Illustrated winter hat; appearance only.", rarity="Rare"),
    Cosmetic("midnight_top_hat", "Midnight Top Hat", "hat", 17, "Illustrated winter hat; appearance only.", rarity="Epic"),
    Cosmetic("gilded_crown", "Gilded Winter Crown", "hat", 24, "Illustrated winter hat; appearance only.", rarity="Legendary"),
    Cosmetic("charcoal_trench", "Charcoal Trench Coat", "coat", 5, "Illustrated winter coat; appearance only.", rarity="Common"),
    Cosmetic("crimson_peacoat", "Crimson Peacoat", "coat", 8, "Illustrated winter coat; appearance only.", rarity="Uncommon"),
    Cosmetic("evergreen_overcoat", "Evergreen Overcoat", "coat", 12, "Illustrated winter coat; appearance only.", rarity="Rare"),
    Cosmetic("ivory_fur_coat", "Ivory Fur Coat", "coat", 12, "Illustrated winter coat; appearance only.", rarity="Rare"),
    Cosmetic("navy_greatcoat", "Navy Greatcoat", "coat", 17, "Illustrated winter coat; appearance only.", rarity="Epic"),
    Cosmetic("gilded_don_coat", "Gilded Don Coat", "coat", 24, "Illustrated winter coat; appearance only.", rarity="Legendary"),
    Cosmetic("wool_mittens", "Wool Mittens", "gloves", 5, "Illustrated winter gloves; appearance only.", rarity="Common"),
    Cosmetic("crimson_mittens", "Crimson Mittens", "gloves", 8, "Illustrated winter gloves; appearance only.", rarity="Uncommon"),
    Cosmetic("black_leather_gloves", "Black Leather Gloves", "gloves", 12, "Illustrated winter gloves; appearance only.", rarity="Rare"),
    Cosmetic("ivory_silk_gloves", "Ivory Silk Gloves", "gloves", 17, "Illustrated winter gloves; appearance only.", rarity="Epic"),
    Cosmetic("gilded_leather_gloves", "Gilded Leather Gloves", "gloves", 24, "Illustrated winter gloves; appearance only.", rarity="Legendary"),
    Cosmetic("ivory_scarf", "Ivory Scarf", "neckwear", 5, "Illustrated winter neckwear; appearance only.", rarity="Common"),
    Cosmetic("midnight_scarf", "Midnight Scarf", "neckwear", 8, "Illustrated winter neckwear; appearance only.", rarity="Uncommon"),
    Cosmetic("plaid_scarf", "Plaid Scarf", "neckwear", 12, "Illustrated winter neckwear; appearance only.", rarity="Rare"),
    Cosmetic("silk_cravat", "Silk Cravat", "neckwear", 17, "Illustrated winter neckwear; appearance only.", rarity="Epic"),
    Cosmetic("aurora_scarf", "Aurora Scarf", "neckwear", 24, "Illustrated winter neckwear; appearance only.", rarity="Legendary"),
    Cosmetic("wool_boots", "Wool Winter Boots", "footwear", 5, "Illustrated winter footwear; appearance only.", rarity="Common"),
    Cosmetic("black_oxfords", "Black Oxfords", "footwear", 8, "Illustrated winter footwear; appearance only.", rarity="Uncommon"),
    Cosmetic("burgundy_boots", "Burgundy Boots", "footwear", 12, "Illustrated winter footwear; appearance only.", rarity="Rare"),
    Cosmetic("fur_snow_boots", "Fur Snow Boots", "footwear", 17, "Illustrated winter footwear; appearance only.", rarity="Epic"),
    Cosmetic("gilded_brogues", "Gilded Brogues", "footwear", 24, "Illustrated winter footwear; appearance only.", rarity="Legendary"),
    Cosmetic("round_spectacles", "Round Spectacles", "eyewear", 5, "Illustrated winter eyewear; appearance only.", rarity="Common"),
    Cosmetic("tortoise_spectacles", "Tortoise Spectacles", "eyewear", 8, "Illustrated winter eyewear; appearance only.", rarity="Uncommon"),
    Cosmetic("silver_aviators", "Silver Aviators", "eyewear", 12, "Illustrated winter eyewear; appearance only.", rarity="Rare"),
    Cosmetic("snow_blind_goggles", "Snow Blind Goggles", "eyewear", 17, "Illustrated winter eyewear; appearance only.", rarity="Epic"),
    Cosmetic("gold_monocle", "Gold Monocle", "eyewear", 24, "Illustrated winter eyewear; appearance only.", rarity="Legendary"),
    Cosmetic("candy_cane_pin", "Candy Cane Pin", "accessory", 5, "Illustrated winter accessory; appearance only.", rarity="Common"),
    Cosmetic("silver_tie_clip", "Silver Tie Clip", "accessory", 8, "Illustrated winter accessory; appearance only.", rarity="Uncommon"),
    Cosmetic("ruby_brooch", "Ruby Brooch", "accessory", 12, "Illustrated winter accessory; appearance only.", rarity="Rare"),
    Cosmetic("pearl_pin", "Pearl Pin", "accessory", 17, "Illustrated winter accessory; appearance only.", rarity="Epic"),
    Cosmetic("diamond_snowflake", "Diamond Snowflake", "accessory", 24, "Illustrated winter accessory; appearance only.", rarity="Legendary"),
    Cosmetic("railway_courier", "Railway Courier — Male", "portrait", 8, "Illustrated winter character portrait.", rarity="Uncommon"),
    Cosmetic("railway_courier_f", "Railway Courier — Female", "portrait", 8, "Illustrated winter character portrait.", rarity="Uncommon"),
    Cosmetic("speakeasy_boss", "Speakeasy Boss — Male", "portrait", 12, "Illustrated winter character portrait.", rarity="Rare"),
    Cosmetic("speakeasy_boss_f", "Speakeasy Boss — Female", "portrait", 12, "Illustrated winter character portrait.", rarity="Rare"),
    Cosmetic("winter_socialite", "Winter Socialite — Male", "portrait", 17, "Illustrated winter character portrait.", rarity="Epic"),
    Cosmetic("winter_socialite_f", "Winter Socialite — Female", "portrait", 17, "Illustrated winter character portrait.", rarity="Epic"),
    Cosmetic("frost_agent", "Frost Agent — Male", "portrait", 24, "Illustrated winter character portrait.", rarity="Legendary"),
    Cosmetic("frost_agent_f", "Frost Agent — Female", "portrait", 24, "Illustrated winter character portrait.", rarity="Legendary"),
    Cosmetic("snowy_alley", "Winter Streets", "background", 5, "Illustrated collector-card setting; appearance only.", rarity="Common"),
    Cosmetic("christmas_square", "Christmas Square", "background", 8, "Illustrated collector-card setting; appearance only.", rarity="Uncommon"),
    Cosmetic("winter_market", "Christmas Market", "background", 12, "Illustrated collector-card setting; appearance only.", rarity="Rare"),
    Cosmetic("grand_hotel", "Grand Hotel", "background", 17, "Illustrated collector-card setting; appearance only.", rarity="Epic"),
    Cosmetic("dons_office", "The Don’s Office", "background", 24, "Illustrated collector-card setting; appearance only.", rarity="Legendary"),
    Cosmetic("reward_midnight_station", "Midnight Station", "background", 0, "Land your first PvP hit. Achievement exclusive; appearance only.", rarity="Uncommon"),
    Cosmetic("reward_cipher_vault", "Cipher Vault", "background", 0, "Deal 150 shared fortress damage. Achievement exclusive; appearance only.", rarity="Rare"),
    Cosmetic("reward_secret_archive", "Secret Archive", "background", 0, "Claim 10 quests. Achievement exclusive; appearance only.", rarity="Epic"),
    Cosmetic("reward_golden_vault", "Golden Vault", "background", 0, "Win a Golden Snowball. Achievement exclusive; appearance only.", rarity="Legendary"),
    Cosmetic("reward_veteran_lantern", "Veteran’s Lantern Room", "background", 0, "Score on all seven event days. Achievement exclusive; appearance only.", rarity="Legendary"),
)}
# The legacy gear slot still selects exactly one classic arcade advantage.
# Separate appearance slots allow clothing to coexist without stacking bonuses.
APPEARANCE_SLOTS = ("background", "coat", "footwear", "gloves", "neckwear", "eyewear", "hat", "accessory")
SLOTS = ("frame", "trail", "gear", "banner", "portrait") + APPEARANCE_SLOTS
LEGACY_GEAR_APPEARANCE = {"goggles": "eyewear", "boots": "footwear", "scarf": "neckwear"}


def valid_equipped_slot(slot: str, key: str) -> bool:
    item = COSMETICS.get(key)
    return bool(slot in SLOTS and item is not None and
                (item.category == slot or
                 (item.category == "gear" and LEGACY_GEAR_APPEARANCE.get(key) == slot)))


def appearance_slot(key: str) -> str:
    return LEGACY_GEAR_APPEARANCE.get(key, COSMETICS[key].category)

RARITY_ORDER = ("Common", "Uncommon", "Rare", "Epic", "Legendary")
# Metadata only: collections are not set bonuses or additional equipment slots.
COSMETIC_COLLECTIONS = {
    "ice_frame": "winter", "gold_frame": "speakeasy", "holly_frame": "christmas",
    "snow_trail": "winter", "candy_trail": "christmas", "goggles": "winter",
    "boots": "winter", "scarf": "christmas", "midnight_banner": "speakeasy",
    "aurora_banner": "winter", "gilded_banner": "speakeasy",
    "noir_detective": "speakeasy", "noir_detective_f": "speakeasy",
    "winter_enforcer": "winter", "winter_enforcer_f": "winter",
    "frost_spectre": "winter", "frost_spectre_f": "winter", "recruit_f": "classic",
    "midnight_fedora": "speakeasy",
    "santa_cap": "christmas",
    "cranberry_scarf": "christmas",
    "evergreen_scarf": "winter",
    "fur_collar_coat": "winter",
    "driving_gloves": "speakeasy",
    "brass_pocket_watch": "speakeasy",
    "holly_brooch": "christmas",
    "crystal_lapel_pin": "winter",
    "gutter_club_badge": "speakeasy",
    "ivory_fedora": "speakeasy",
    "burgundy_cloche": "christmas",
    "emerald_beret": "winter",
    "frost_trilby": "winter",
    "midnight_top_hat": "speakeasy",
    "gilded_crown": "christmas",
    "charcoal_trench": "speakeasy",
    "crimson_peacoat": "christmas",
    "evergreen_overcoat": "winter",
    "ivory_fur_coat": "winter",
    "navy_greatcoat": "speakeasy",
    "gilded_don_coat": "speakeasy",
    "wool_mittens": "winter",
    "crimson_mittens": "christmas",
    "black_leather_gloves": "speakeasy",
    "ivory_silk_gloves": "speakeasy",
    "gilded_leather_gloves": "speakeasy",
    "ivory_scarf": "speakeasy",
    "midnight_scarf": "speakeasy",
    "plaid_scarf": "christmas",
    "silk_cravat": "speakeasy",
    "aurora_scarf": "winter",
    "wool_boots": "winter",
    "black_oxfords": "speakeasy",
    "burgundy_boots": "christmas",
    "fur_snow_boots": "winter",
    "gilded_brogues": "speakeasy",
    "round_spectacles": "speakeasy",
    "tortoise_spectacles": "speakeasy",
    "silver_aviators": "speakeasy",
    "snow_blind_goggles": "winter",
    "gold_monocle": "speakeasy",
    "candy_cane_pin": "christmas",
    "silver_tie_clip": "speakeasy",
    "ruby_brooch": "speakeasy",
    "pearl_pin": "speakeasy",
    "diamond_snowflake": "winter",
    "railway_courier": "winter",
    "railway_courier_f": "winter",
    "speakeasy_boss": "speakeasy",
    "speakeasy_boss_f": "speakeasy",
    "winter_socialite": "speakeasy",
    "winter_socialite_f": "speakeasy",
    "frost_agent": "winter",
    "frost_agent_f": "winter",
    "snowy_alley": "winter",
    "christmas_square": "christmas",
    "winter_market": "christmas",
    "grand_hotel": "speakeasy",
    "dons_office": "speakeasy",
    "reward_midnight_station": "achievement",
    "reward_cipher_vault": "achievement",
    "reward_secret_archive": "achievement",
    "reward_golden_vault": "achievement",
    "reward_veteran_lantern": "achievement",
}


# Earned exclusively through existing authoritative trophy records.
ACHIEVEMENT_COSMETICS = {
    "reward_midnight_station": "first_flurry",
    "reward_cipher_vault": "fort_breaker",
    "reward_secret_archive": "quest_master",
    "reward_golden_vault": "golden_legend",
    "reward_veteran_lantern": "seven_days",
}


def achievement_cosmetic_progress(con, season, user):
    from snowfall.services.achievements import SPEC_BY_KEY, _records
    records = _records(con, season, user)
    result = {}
    for key, trophy in ACHIEVEMENT_COSMETICS.items():
        spec = SPEC_BY_KEY[trophy]
        progress = getattr(records, spec.measure)
        result[key] = {"progress": min(progress, spec.required), "target": spec.required,
                       "eligible": progress >= spec.required}
    return result


def cosmetic_catalogue():
    """Read the active shared registry, including art-pack variants at startup."""
    return [
        {"key": item.key, "name": item.name, "category": item.category,
         "cost": item.cost, "detail": item.detail, "rarity": item.rarity,
         "collection": COSMETIC_COLLECTIONS.get(item.key, "classic"),
         "effect": "arcade" if item.arcade_bonus > 0 else "visual",
         "appearance_slot": appearance_slot(item.key),
         "achievement": ACHIEVEMENT_COSMETICS.get(item.key)}
        for item in COSMETICS.values()
    ]

MODES = {
    "target": ("Target Practice", "Five practice throws at ice cans; the goggles improve accuracy"),
    "dodge": ("Blizzard Dodge", "Dodge five flying snowdrifts; Froststep Boots help"),
    "boss": ("Boss Drill", "Four training hits against a cardboard Snow Don; scarf helps"),
}
ENCOUNTER_CHOICES = {
    "help": ("Offer a hand", "Kindness"),
    "investigate": ("Investigate clues", "Detective"),
    "prank": ("Pull a harmless prank", "Mischief"),
}
ARCADE_STYLES = {
    "steady": ("Steady Shot", "Higher accuracy, lower arcade score per hit"),
    "risky": ("All-or-Nothing", "Lower accuracy, double arcade score per hit"),
}
DAILY_MODE_CAP = 3
ENCOUNTERS = (
    ("The Stray Reindeer", "You found a reindeer outside a Chicago speakeasy!", "Reindeer Postcard"),
    ("The Missing Mittens", "A street vendor has lost his Christmas gloves.", "Lost Mittens Pin"),
    ("Frozen Getaway Car", "A mobster's getaway car is buried in snow.", "Snowbound Keyring"),
    ("Carolers at the Club", "A chorus is singing right outside the hideout.", "Silver Jingle Bell"),
    ("The Midnight Courier", "A courier left a parcel wrapped in brown paper.", "Courier Ribbon"),
    ("The Blizzard Warning", "The city radio predicts a rough night of snowfall.", "Storm Warning Card"),
    ("The Last Snowflake", "One silver snowflake settles on your coat.", "Final Night Memento"),
)


class RandomSource(Protocol):
    def random(self) -> float: ...


@dataclass(frozen=True)
class ArcadeResult:
    mode: str
    points: int
    personal_best: int
    attempts_used: int
    equip: str | None
    repeated: bool = False
    style: str = "steady"


@dataclass(frozen=True)
class EncounterResult:
    day: int
    title: str
    story: str
    souvenir: str
    repeated: bool = False
    choice: str = "help"


@dataclass(frozen=True)
class ShopView:
    balance: int
    unlocked: frozenset[str]
    equipped: dict[str, str]
    day: int | None
    arcade_used: dict[str, int]
    arcade_best: dict[str, int]
    encounter: EncounterResult | None
    achievement_rewards: dict = field(default_factory=dict)


class WinterFunEngine:
    def __init__(self, store: Store, rng: RandomSource | None = None):
        self.store = store
        self.rng = rng or secrets.SystemRandom()

    @staticmethod
    def _unique_id(interaction: str) -> None:
        if not isinstance(interaction, str) or not 1 <= len(interaction) <= 128:
            raise WinterFunError("A unique interaction ID is required.")

    @staticmethod
    def _current(con, season: str, user: int, now: datetime, *, active: bool):
        state = CombatEngine._season(con, season)
        person = con.execute("SELECT city FROM players WHERE season_key=? AND discord_user_id=? "
                             "AND review_state NOT IN ('flagged','disqualified')", (season, user)).fetchone()
        if not person:
            raise WinterFunError("Register and pass identity review before opening winter activities.")
        if active and state.phase(now) != "live":
            raise WinterFunError("Winter activities run only while the event day is live.")
        day = state.day(now)
        if active and day is None:
            raise WinterFunError("The host has not started an event day yet.")
        return day

    def shop(self, season: str, user: int, now: datetime) -> ShopView:
        now = as_utc(now)
        with self.store.connect() as con:
            day = self._current(con, season, user, now, active=False)
            resource = con.execute("SELECT snowflakes FROM player_resources WHERE "
                                   "season_key=? AND discord_user_id=?", (season, user)).fetchone()
            balance = int(resource[0]) if resource else 0
            unlocks = frozenset(r[0] for r in con.execute(
                "SELECT cosmetic_key FROM cosmetic_unlocks WHERE season_key=? AND discord_user_id=?",
                (season, user)))
            equipped = {r[0]: r[1] for r in con.execute(
                "SELECT category,cosmetic_key FROM cosmetic_equipped WHERE season_key=? AND discord_user_id=?",
                (season, user))}
            used, best = {}, {}
            for key in MODES:
                used[key] = int(con.execute(
                    "SELECT COUNT(*) FROM arcade_events WHERE season_key=? AND discord_user_id=? "
                    "AND day=? AND mode=?", (season, user, day or 0, key)).fetchone()[0])
                best[key] = int(con.execute(
                    "SELECT COALESCE(MAX(score),0) FROM arcade_events WHERE season_key=? "
                    "AND discord_user_id=? AND mode=?", (season, user, key)).fetchone()[0])
            encounter_row = con.execute("SELECT day,souvenir,choice FROM encounter_events WHERE "
                                        "season_key=? AND discord_user_id=? AND day=?",
                                        (season, user, day or 0)).fetchone()
            encounter = None
            if encounter_row:
                story = ENCOUNTERS[day - 1]
                encounter = EncounterResult(day, story[0], story[1], encounter_row[1], True, encounter_row[2])
            rewards = achievement_cosmetic_progress(con, season, user)
            return ShopView(balance, unlocks, equipped, day, used, best, encounter, rewards)

    def buy(self, season: str, user: int, key: str, interaction: str, now: datetime) -> str:
        """Single IMMEDIATE transaction; retrying an interaction never spends twice."""
        self._unique_id(interaction)
        if key not in COSMETICS:
            raise WinterFunError("Unknown cosmetic or equipment.")
        now = as_utc(now)
        if key in ACHIEVEMENT_COSMETICS:
            return self.claim_achievement_cosmetic(season, user, key, now)
        with self.store.connect() as con:
            con.execute("BEGIN IMMEDIATE")
            day = self._current(con, season, user, now, active=True)
            replay = con.execute("SELECT season_key,discord_user_id,cosmetic_key,detail FROM cosmetic_purchases "
                                 "WHERE interaction_id=?", (interaction,)).fetchone()
            if replay:
                if replay[0] != season or replay[1] != user or replay[2] != key:
                    raise WinterFunError("Interaction ID has already been used for another purchase.")
                return replay[3]
            item = COSMETICS[key]
            already = con.execute("SELECT 1 FROM cosmetic_unlocks WHERE season_key=? "
                                  "AND discord_user_id=? AND cosmetic_key=?", (season, user, key)).fetchone()
            if already:
                raise WinterFunError("Already owned. Open Wardrobe to equip it.")
            row = con.execute("SELECT snowflakes FROM player_resources WHERE "
                              "season_key=? AND discord_user_id=?", (season, user)).fetchone()
            if not row or int(row[0]) < item.cost:
                raise WinterFunError(f"You need {item.cost} Snowflakes to buy {item.name}.")
            con.execute("UPDATE player_resources SET snowflakes=snowflakes-? WHERE "
                        "season_key=? AND discord_user_id=? AND snowflakes>=?",
                        (item.cost, season, user, item.cost))
            con.execute("INSERT INTO cosmetic_unlocks(season_key,discord_user_id,cosmetic_key," 
                        "unlocked_at_utc) VALUES (?,?,?,?)", (season, user, key, _timestamp(now)))
            detail = f"🛍️ {item.name} unlocked for {item.cost} Snowflakes. Cosmetic/arcade only."
            con.execute("INSERT INTO cosmetic_purchases(interaction_id,season_key,discord_user_id," 
                        "day,cosmetic_key,cost,detail,purchased_at_utc) VALUES(?,?,?,?,?,?,?,?)",
                        (interaction, season, user, day, key, item.cost, detail, _timestamp(now)))
            return detail

    def claim_achievement_cosmetic(self, season: str, user: int, key: str, now: datetime) -> str:
        if key not in ACHIEVEMENT_COSMETICS:
            raise WinterFunError("Unknown achievement cosmetic.")
        with self.store.connect() as con:
            con.execute("BEGIN IMMEDIATE")
            self._current(con, season, user, as_utc(now), active=False)
            already = con.execute("SELECT 1 FROM cosmetic_unlocks WHERE season_key=? "
                                  "AND discord_user_id=? AND cosmetic_key=?", (season,user,key)).fetchone()
            if already:
                return f"{COSMETICS[key].name} already claimed."
            reward = achievement_cosmetic_progress(con, season, user)[key]
            if not reward["eligible"]:
                raise WinterFunError("Complete the required achievement before claiming this cosmetic.")
            con.execute("INSERT INTO cosmetic_unlocks(season_key,discord_user_id,cosmetic_key,"
                        "unlocked_at_utc) VALUES (?,?,?,?) ON CONFLICT DO NOTHING",
                        (season,user,key,_timestamp(as_utc(now))))
        return f"{COSMETICS[key].name} claimed. No Snowflakes spent."

    def equip(self, season: str, user: int, key: str, now: datetime) -> str:
        now = as_utc(now)
        if key not in COSMETICS:
            raise WinterFunError("Unknown cosmetic or equipment.")
        with self.store.connect() as con:
            con.execute("BEGIN IMMEDIATE")
            self._current(con, season, user, now, active=False)
            unlocked = con.execute("SELECT 1 FROM cosmetic_unlocks WHERE season_key=? "
                                   "AND discord_user_id=? AND cosmetic_key=?",
                                   (season, user, key)).fetchone()
            if not unlocked:
                raise WinterFunError("You must unlock this item before equipping it.")
            item = COSMETICS[key]

            def put(slot, cosmetic_key, *, preserve=False):
                update = "DO NOTHING" if preserve else "DO UPDATE SET cosmetic_key=excluded.cosmetic_key"
                con.execute("INSERT INTO cosmetic_equipped(season_key,discord_user_id,category,"
                            "cosmetic_key) VALUES (?,?,?,?) ON CONFLICT(season_key,discord_user_id,"
                            "category) " + update, (season, user, slot, cosmetic_key))

            if item.category == "gear":
                # Preserve the previously active legacy gear's appearance on first use.
                # No migration, new unlock, additional spend or change to arcade selection.
                prior = con.execute(
                    "SELECT e.cosmetic_key FROM cosmetic_equipped e JOIN cosmetic_unlocks u "
                    "ON u.season_key=e.season_key AND u.discord_user_id=e.discord_user_id "
                    "AND u.cosmetic_key=e.cosmetic_key WHERE e.season_key=? "
                    "AND e.discord_user_id=? AND e.category='gear'", (season, user)).fetchone()
                if prior and prior[0] in LEGACY_GEAR_APPEARANCE:
                    put(LEGACY_GEAR_APPEARANCE[prior[0]], prior[0], preserve=True)
                visual_slot = LEGACY_GEAR_APPEARANCE.get(key)
                if visual_slot:
                    put(visual_slot, key)
                put("gear", key)
                return f"🎩 Equipped {item.name}. Appearance saved; selected classic arcade gear."
            if item.category not in SLOTS:
                raise WinterFunError("Unknown equipment slot.")
            put(item.category, key)
            return f"🎩 Equipped {item.name} in your {item.category} slot."

    def apply_outfit(self, season: str, user: int, outfit: dict, now: datetime) -> str:
        """Replace the exact outfit atomically; never unlock or spend anything."""
        if not isinstance(outfit, dict) or set(outfit) != set(SLOTS):
            raise WinterFunError("A complete outfit with every equipment slot is required.")
        for slot, key in outfit.items():
            if key is not None and (not isinstance(key, str) or not valid_equipped_slot(slot, key)):
                raise WinterFunError("Invalid outfit item or slot.")
        # Canonicalise legacy gear-only snapshots so they render consistently.
        # Explicit removal through the studio clears the corresponding gear too.
        outfit = dict(outfit)
        physical = LEGACY_GEAR_APPEARANCE.get(outfit["gear"])
        if physical and outfit[physical] is None:
            outfit[physical] = outfit["gear"]
        with self.store.connect() as con:
            con.execute("BEGIN IMMEDIATE")
            self._current(con, season, user, as_utc(now), active=False)
            owned = {row[0] for row in con.execute(
                "SELECT cosmetic_key FROM cosmetic_unlocks WHERE season_key=? AND discord_user_id=?",
                (season, user))}
            if any(key is not None and key not in owned for key in outfit.values()):
                raise WinterFunError("Unlock all outfit items before applying this outfit.")
            con.execute("DELETE FROM cosmetic_equipped WHERE season_key=? AND discord_user_id=?",
                        (season, user))
            for slot in SLOTS:
                key = outfit[slot]
                if key is not None:
                    con.execute("INSERT INTO cosmetic_equipped(season_key,discord_user_id,category,"
                                "cosmetic_key) VALUES (?,?,?,?)", (season, user, slot, key))
        return "Outfit equipped. No Snowflakes spent."

    def encounter(self, season: str, user: int, interaction: str, now: datetime,
                  choice: str = "help") -> EncounterResult:
        self._unique_id(interaction)
        if choice not in ENCOUNTER_CHOICES:
            raise WinterFunError("Unknown encounter response.")
        now = as_utc(now)
        with self.store.connect() as con:
            con.execute("BEGIN IMMEDIATE")
            day = self._current(con, season, user, now, active=True)
            return self.encounter_in_transaction(con, season, user, day, interaction, now, choice)

    def encounter_in_transaction(self, con, season: str, user: int, day: int,
                                 interaction: str, now: datetime, choice: str) -> EncounterResult:
        """Use an existing validated, serialized game transaction."""
        self._unique_id(interaction)
        if choice not in ENCOUNTER_CHOICES:
            raise WinterFunError("Unknown encounter response.")
        previous_id = con.execute("SELECT season_key,discord_user_id,day FROM encounter_events "
                                  "WHERE interaction_id=?", (interaction,)).fetchone()
        if previous_id and tuple(previous_id) != (season, user, day):
            raise WinterFunError("This interaction was used in another encounter.")
        old = con.execute("SELECT souvenir,choice FROM encounter_events WHERE season_key=? "
                          "AND discord_user_id=? AND day=?", (season, user, day)).fetchone()
        title, story, souvenir = ENCOUNTERS[day - 1]
        if old:
            return EncounterResult(day, title, story, old[0], True, old[1])
        souvenir = f"{souvenir} — {ENCOUNTER_CHOICES[choice][1]}"
        con.execute("INSERT INTO encounter_events(interaction_id,season_key,discord_user_id,"
                    "day,souvenir,choice,encountered_at_utc) VALUES (?,?,?,?,?,?,?)",
                    (interaction, season, user, day, souvenir, choice, _timestamp(now)))
        return EncounterResult(day, title, story, souvenir, False, choice)

    def play(self, season: str, user: int, mode: str, interaction: str, now: datetime,
             style: str = "steady") -> ArcadeResult:
        self._unique_id(interaction)
        if style not in ARCADE_STYLES:
            raise WinterFunError("Unknown arcade strategy.")
        if mode not in MODES:
            raise WinterFunError("Unknown winter mini-game.")
        now = as_utc(now)
        with self.store.connect() as con:
            con.execute("BEGIN IMMEDIATE")
            day = self._current(con, season, user, now, active=True)
            seen = con.execute("SELECT season_key,discord_user_id,mode,score,day,equip,style FROM "
                               "arcade_events WHERE interaction_id=?", (interaction,)).fetchone()
            if seen:
                if seen[0] != season or seen[1] != user or seen[2] != mode or seen[6] != style:
                    raise WinterFunError("Interaction ID already belongs to a different mini-game.")
                prior = con.execute("SELECT MAX(score) FROM arcade_events WHERE season_key=? "
                                    "AND discord_user_id=? AND mode=?", (season, user, mode)).fetchone()
                used = con.execute("SELECT COUNT(*) FROM arcade_events WHERE season_key=? AND "
                                   "discord_user_id=? AND day=? AND mode=?", (season, user, seen[4], mode)).fetchone()
                return ArcadeResult(mode, seen[3], prior[0], used[0], seen[5], True, seen[6])
            used = int(con.execute("SELECT COUNT(*) FROM arcade_events WHERE season_key=? "
                                   "AND discord_user_id=? AND day=? AND mode=?",
                                   (season, user, day, mode)).fetchone()[0])
            if used >= DAILY_MODE_CAP:
                raise WinterFunError("You've used all three attempts in this mini-game today.")
            gear = con.execute("SELECT cosmetic_key FROM cosmetic_equipped WHERE season_key=? "
                               "AND discord_user_id=? AND category='gear'", (season, user)).fetchone()
            equip = gear[0] if gear else None
            advantage = COSMETICS[equip].arcade_bonus if equip in COSMETICS and (
                (mode == "target" and equip == "goggles") or
                (mode == "dodge" and equip == "boots") or
                (mode == "boss" and equip == "scarf")) else 0
            total = 0
            base_chance = (.65 if mode != "dodge" else .55) - (.20 if style == "risky" else 0)
            reward = 20 if style == "risky" else 10
            for _ in range(4 if mode == "boss" else 5):
                roll = self.rng.random()
                if not 0 <= roll < 1:
                    raise WinterFunError("Invalid game random roll; no attempt used.")
                if roll < base_chance + advantage:
                    total += reward + (2 if mode == "boss" and advantage else 0)
            con.execute("INSERT INTO arcade_events(interaction_id,season_key,discord_user_id,day,"
                        "mode,style,score,equip,played_at_utc) VALUES(?,?,?,?,?,?,?,?,?)",
                        (interaction, season, user, day, mode, style, total, equip, _timestamp(now)))
            best = int(con.execute("SELECT MAX(score) FROM arcade_events WHERE season_key=? "
                                   "AND discord_user_id=? AND mode=?", (season, user, mode)).fetchone()[0])
            return ArcadeResult(mode, total, best, used + 1, equip, False, style)
