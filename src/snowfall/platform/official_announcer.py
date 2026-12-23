"""Announcement-only official Discord worker. Never imports the gameplay bot."""
from __future__ import annotations

import asyncio
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import os
from pathlib import Path
import re
import sqlite3
import time
from urllib.parse import urlsplit

import discord

from snowfall.db.postgres import PostgresStore
from snowfall.db.store import DB_VERSION
from snowfall.platform.fresh_release import OFFICIAL_DB, OFFICIAL_SEASON, EXCLUDED_PROJECTS
from snowfall.platform.official_event import START, END, verify_schedule
from snowfall.platform.prize_centre import view, _eligible, _rank
from snowfall.services.boss_personality import BOSS_PHASES
from snowfall.services.world import THEMES

SITE = "https://operation-snowfall.up.railway.app"
ROOT = Path("/announcements")
CONFIRM = "OFFICIAL_DISCORD_ANNOUNCEMENTS_ONLY"
# The two confirmed rejected sends from the initial launch, not arbitrary pending deliveries.
RETRY_START = datetime(2026,12,22,19,36,0,tzinfo=timezone.utc)
RETRY_END = datetime(2026,12,22,19,36,30,tzinfo=timezone.utc)
RETRY_KEYS = frozenset({"registration", "leaderboard"})


@dataclass(frozen=True)
class Config:
    dsn: str
    project: str
    environment: str
    web_service: str
    staff: frozenset[str]
    guild: int
    announcements: int
    leaderboard: int


def config_from_env(env):
    project = env.get("RAILWAY_PROJECT_ID", "")
    environment = env.get("RAILWAY_ENVIRONMENT_ID", "")
    web = env.get("SNOWFALL_ANNOUNCER_WEB_SERVICE_ID", "")
    own = env.get("RAILWAY_SERVICE_ID", "")
    if (env.get("SNOWFALL_ANNOUNCER_CONFIRM") != CONFIRM or
            env.get("RAILWAY_ENVIRONMENT_NAME") != "production" or
            not project or project in EXCLUDED_PROJECTS or
            project != env.get("SNOWFALL_ANNOUNCER_PROJECT_ID") or
            not environment or environment != env.get("SNOWFALL_ANNOUNCER_ENVIRONMENT_ID") or
            not own or not web or own == web or
            own != env.get("SNOWFALL_ANNOUNCER_SERVICE_ID")):
        raise ValueError("Official announcement service ownership required")
    dsn = env.get("SNOWFALL_ANNOUNCER_DSN", "")
    uri = urlsplit(dsn)
    if (uri.scheme not in ("postgres", "postgresql") or
            uri.path != "/" + OFFICIAL_DB or not uri.hostname or
            not uri.hostname.endswith(".railway.internal") or not uri.username or
            not uri.password or uri.query or uri.fragment):
        raise ValueError("Private official database required")
    staff = frozenset(x.strip() for x in env.get(
        "SNOWFALL_WEB_STAFF_DISCORD_IDS", "").split(",") if x.strip())
    if len(staff) != 2 or not all(re.fullmatch(r"[0-9]{15,25}", x) for x in staff):
        raise ValueError("Two verified staff identities required")
    ids = [env.get(k, "") for k in ("SNOWFALL_GUILD_ID",
           "SNOWFALL_ANNOUNCEMENT_CHANNEL_ID", "SNOWFALL_LEADERBOARD_CHANNEL_ID")]
    if not all(re.fullmatch(r"[0-9]{15,25}", x) for x in ids) or ids[1] == ids[2]:
        raise ValueError("Configure one guild and two distinct Discord channels")
    if not env.get("DISCORD_TOKEN", "").strip():
        raise ValueError("Discord bot token required")
    return Config(dsn, project, environment, web, staff, *map(int, ids))


class ReadOnlyStore(PostgresStore):
    @contextmanager
    def connect(self):
        with super().connect() as con:
            con.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            yield con


def verify_source(store, cfg):
    with store.connect() as con:
        row = con.execute("""SELECT project_id,environment_id,service_id,season_key,staff_digest
             FROM snowfall_official_marker WHERE singleton=1""").fetchone()
        digest = sha256(",".join(sorted(cfg.staff)).encode("ascii")).hexdigest()
        if row is None or tuple(row[i] for i in range(5)) != (
                cfg.project, cfg.environment, cfg.web_service, OFFICIAL_SEASON, digest):
            raise ValueError("Wrong official ownership marker")
        if con.execute("SELECT to_regclass('public.snowfall_web_qa_marker')").fetchone()[0]:
            raise ValueError("QA source refused")
        if con.execute("SELECT version FROM snowfall_pg_meta WHERE singleton=1").fetchone()[0] != DB_VERSION:
            raise ValueError("Schema mismatch")
        rows = con.execute("""SELECT season_key,planned_start_utc,started_at_utc,paused_at_utc,
             paused_seconds,finalized_at_utc,
             COALESCE((to_jsonb(season_state)->>'qa_extension_seconds')::int,0)
             FROM season_state""").fetchall()
        if len(rows) != 1 or rows[0][0] != OFFICIAL_SEASON:
            raise ValueError("Foreign season")
        verify_schedule(tuple(rows[0][i] for i in range(1, 7)))


def safe(value, limit=110):
    # Untrusted names and reward descriptions must never introduce pings,
    # markdown links, embedded newlines or a fake announcement marker.
    value = " ".join(str(value).split())[:limit]
    value = value.replace("@", "＠").replace("<", "‹").replace(">", "›")
    value = value.replace("[", "(").replace("]", ")").replace(":", "：")
    return discord.utils.escape_markdown(value)


def prize_text(award, sponsors):
    assigned = [s for s in sponsors if s["award_id"] == award["id"]]
    credits = award["credits"] + sum(s["credits"] for s in assigned)
    gifts = award["gifts"] + [g for s in assigned for g in s["gifts"]]
    parts = ([f"{credits} credits"] if credits else []) + [safe(g) for g in gifts]
    return " · ".join(parts)[:550] or "See website"


def snapshot(store, cfg, now):
    """Read the same published prize data as the website; no world ticks or writes."""
    verify_source(store, cfg)
    season = store.season(OFFICIAL_SEASON)
    phase = season.phase(now)
    if season.started_at is None and now >= END:
        phase = "closed"
    day = season.day(now) if phase == "live" else None
    finished = (7 if phase in ("closed", "finalized") and season.started_at else
                day - 1 if day else 0)
    public = view(store, OFFICIAL_SEASON, cfg.staff, now=now)
    awards = public["awards"]
    notices = []
    if phase in ("registration", "ready"):
        notices.append(("registration", "❄️ **OPERATION SNOWFALL — REGISTRATION OPEN**\n"
                        f"Ask an organiser for a private invitation and register at {SITE}. "
                        "Players use username and password; Discord sign-in is staff only. "
                        f"Scheduled kickoff <t:{int(START.timestamp())}:F>; "
                        f"competition closes <t:{int(END.timestamp())}:F>."))
        if START - timedelta(hours=24) <= now < START:
            notices.append(("countdown-24h", "⏳ **Christmas Day kickoff is approaching!** "
                            f"Complete your character registration at {SITE}."))
        if phase == "ready":
            notices.append(("awaiting-host", "⏳ Awaiting the official host to start Snowfall. "
                            "Gameplay remains locked; the 1 January deadline will not move."))
    if phase in ("registration", "ready") and public["published"]:
        donor_names=sorted({safe(s["donor"],45) for s in public["sponsors"]})
        key="prizes-expanded-2026" if public.get("expansion_2026") else "prizes-published"
        notices.append((key, f"🎁 **Official prizes are published!** "
                        f"{len(awards)} awards, {public['credits']} credits including sponsor reserve, plus gifts. "
                        + ("Thanks to our sponsors: "+", ".join(donor_names[:12])+". " if donor_names else "")
                        + f"Check the prize catalogue: {SITE}/#prizes"))
    if day:
        daily = next((a for a in awards if a["group"] == "daily" and a["day"] == day), None)
        message = f"❄️ **OPERATION SNOWFALL — DAY {day}/7**\n**{THEMES[day-1]}**"
        if daily:
            message += ("\n🏆 " + safe(daily["title"]) + ": " + safe(daily["criteria"]) +
                        "\nReward: " + prize_text(daily, public["sponsors"]))
        message += f"\nPlay and check standings: {SITE}/game"
        notices.append((f"day-{day}", message))
        if day == 7:
            notices.append(("final-day", f"⏳ **Final day!** Competition ends <t:{int(END.timestamp())}:F>."))
    with store.connect() as con:
        eligible = _eligible(con, OFFICIAL_SEASON, cfg.staff)
        for previous in range(1, finished + 1):
            ranks = _rank(con, OFFICIAL_SEASON,
                          {"metric":"score","day":previous,"city":""}, eligible)
            top = ", ".join(f"{safe(r['name'], 45)} ({r['value']:,})" for r in ranks[:3])
            notices.append((f"recap-{previous}",
                            f"📰 **SNOWFALL WIRE — DAY {previous} RECAP**\n"
                            f"Eligible daily score leaders: {top or 'No scoring players'}. "
                            f"Provisional results; see the full newspaper at {SITE}/game."))
        if day:
            boss = con.execute("""SELECT w.boss_hp,w.boss_initial_hp,COALESCE(s.boss_enabled,1)
                 FROM world_days w LEFT JOIN world_settings s ON s.season_key=w.season_key
                 WHERE w.season_key=? AND w.day=?""", (OFFICIAL_SEASON, day)).fetchone()
            if boss and boss[2]:
                if boss[0] == 0:
                    notices.append((f"boss-defeated-{day}", f"☃️ **SNOW DON DEFEATED — DAY {day}!** "
                                    f"View raid results at {SITE}/game."))
                elif boss[1] > 0:
                    reached = [(n,title) for n,title,_ in BOSS_PHASES if 100*boss[0] <= n*boss[1]]
                    # Avoid a burst of superseded phases after an outage.
                    if reached:
                        threshold,title = reached[-1]
                        notices.append((f"boss-phase-{day}-{threshold}",
                                        f"☃️ **DAY {day}: {safe(title)}** — {threshold}% threshold reached."))
            for row in con.execute("""SELECT city FROM world_sieges WHERE season_key=?
                     AND day=? AND hp=0 AND cleared_at_utc IS NOT NULL ORDER BY city""",
                     (OFFICIAL_SEASON, day)).fetchall():
                city = str(row[0])
                slug = city.lower().replace(" ", "-")
                if re.fullmatch(r"[a-z-]+", slug):
                    notices.append((f"fort-{day}-{slug}",
                                    f"🏰 **DAY {day}: {safe(city)} FORTRESS CLEARED!** "
                                    f"View city progress at {SITE}/game."))
    if phase in ("closed", "finalized"):
        notices.append(("closed", "🏁 **THE LAST SNOWBALL HAS LANDED!**\n"
                        "Competition is closed. Prize results are subject to organiser approval. "
                        f"Follow confirmed awards: {SITE}/#prizes"))
    # Only the published Prize Centre can declare an approved winner. No
    # private identities, unpublished plans or staff audit details leave the DB.
    confirmed = [a for a in awards if a["status"] in ("approved", "paid") and a["winner"]]
    overall = next((a for a in awards if a["id"] == "overall-1"), None)
    leaders = overall["leaders"] if overall else []
    if overall and overall["status"] != "pending":
        leaders = [a["winner"] for a in sorted(awards,key=lambda a:a["place"])
                   if a["group"] == "overall" and a["winner"]]
    lines = [f"**{i}.** {safe(r['name'],45)} · {safe(r['city'],30)} — {r['value']:,}"
             for i,r in enumerate(leaders[:10],1)]
    cities = []
    for a in awards:
        if a["group"] == "city":
            r = a["winner"] or a["provisional"]
            cities.append(f"{safe(a['city'])}: {safe(r['name'],45) if r else 'Awaiting result'}")
    board = ("❄️ **OPERATION SNOWFALL — OFFICIAL STANDINGS**\n"
             f"Phase: {phase.upper()}" + (f" · Day {day}/7" if day else "") +
             "\n**Eligible overall standings (subject to review)**\n" +
             ("\n".join(lines) or "No eligible scoring players yet.") +
             "\n\n**City prize contenders** (overall podium excluded)\n" +
             ("\n".join(cities) or "Prize catalogue awaiting publication.") +
             f"\n\nFull standings: {SITE}/#prizes")
    winners = ("🏆 **APPROVED PRIZE WINNERS**\n" +
               ("\n".join(f"{safe(a['title'],32)} — {safe(a['winner']['name'],28)}"
                           for a in confirmed[:23]) or "No prizes approved yet.") +
               f"\n{len(confirmed)} confirmed of {len(awards)} published awards. "
               f"All approved awards and fulfilment status: {SITE}/#prizes")
    return notices, board, winners, bool(confirmed)


class Journal:
    """Persistent, single-worker delivery state. Ambiguous sends fail closed."""
    def __init__(self, path, scope):
        self.path = path
        with self.connect() as con:
            con.execute("CREATE TABLE IF NOT EXISTS scope (value TEXT PRIMARY KEY)")
            previous = con.execute("SELECT value FROM scope").fetchone()
            if previous and previous[0] != scope:
                raise ValueError("Announcement volume belongs to another destination")
            con.execute("INSERT OR IGNORE INTO scope VALUES(?)", (scope,))
            con.execute("""CREATE TABLE IF NOT EXISTS deliveries (
                key TEXT PRIMARY KEY, channel TEXT NOT NULL, message TEXT,
                created TEXT NOT NULL)""")

    def connect(self):
        return sqlite3.connect(self.path, timeout=10)

    def claim_initial_retry(self, key, saved, now):
        # Only the known launch permission failure can be retried once.
        if key not in RETRY_KEYS or not RETRY_START <= datetime.fromisoformat(saved[2]) < RETRY_END:
            return False
        with self.connect() as con:
            con.execute("BEGIN IMMEDIATE")
            con.execute("CREATE TABLE IF NOT EXISTS initial_retry (key TEXT PRIMARY KEY)")
            row = con.execute("SELECT channel,message,created FROM deliveries WHERE key=?",
                              (key,)).fetchone()
            if row != saved or row[1] is not None:
                return False
            if con.execute("INSERT OR IGNORE INTO initial_retry VALUES(?)",(key,)).rowcount != 1:
                return False
            con.execute("UPDATE deliveries SET created=? WHERE key=?",
                        (now.isoformat(),key))
            return True

    def get(self, key):
        with self.connect() as con:
            return con.execute("SELECT channel,message,created FROM deliveries WHERE key=?", (key,)).fetchone()

    def begin(self, key, channel, now):
        with self.connect() as con:
            return con.execute("INSERT OR IGNORE INTO deliveries VALUES(?,?,NULL,?)",
                               (key, str(channel), now.isoformat())).rowcount == 1

    def finish(self, key, message):
        with self.connect() as con:
            con.execute("UPDATE deliveries SET message=? WHERE key=?", (str(message), key))


class Publisher:
    def __init__(self, client, journal):
        self.client, self.journal = client, journal

    async def deliver(self, channel, key, content, now, *, update=False):
        marker = f"Snowfall official:{OFFICIAL_SEASON}:{key}"
        text = content[:1850] + "\n\n-# " + marker
        mentions = discord.AllowedMentions.none()
        saved = self.journal.get(key)
        if saved and saved[0] != str(channel.id):
            raise ValueError("Announcement channel changed")
        if saved and saved[1]:
            if not update:
                return
            # Do not silently recreate a deleted message: a moderator may have
            # removed it on purpose. Leave the journal intact.
            message = await channel.fetch_message(int(saved[1]))
            if message.author.id != self.client.user.id:
                raise ValueError("Saved message not owned by this bot")
            if message.content != text:
                await message.edit(content=text, allowed_mentions=mentions)
            return
        if saved:
            # An uncertain network send must never be retried blindly.
            after = datetime.fromisoformat(saved[2]) - timedelta(minutes=2)
            initial_retry = (key in RETRY_KEYS and RETRY_START <= datetime.fromisoformat(saved[2]) < RETRY_END)
            async for message in channel.history(limit=None if initial_retry else 200, after=after):
                if message.author.id == self.client.user.id and marker in message.content:
                    self.journal.finish(key, message.id)
                    if update and message.content != text:
                        await message.edit(content=text, allowed_mentions=mentions)
                    return
            if not initial_retry or not self.journal.claim_initial_retry(key,saved,now):
                print("ANNOUNCEMENT_REVIEW_REQUIRED " + key, flush=True)
                return
            print("ANNOUNCEMENT_INITIAL_403_RETRY " + key, flush=True)
        elif not self.journal.begin(key, channel.id, now):
            return
        message = await channel.send(text, allowed_mentions=mentions)
        self.journal.finish(key, message.id)
        print("ANNOUNCEMENT_DELIVERED " + key, flush=True)


class Announcer(discord.Client):
    def __init__(self, cfg, store, journal):
        super().__init__(intents=discord.Intents(guilds=True))
        self.cfg, self.store = cfg, store
        self.publisher = Publisher(self, journal)
        self.job = None

    async def channel(self, channel_id):
        channel = await self.fetch_channel(channel_id)
        if (not isinstance(channel, discord.TextChannel) or channel.guild.id != self.cfg.guild):
            raise ValueError("Discord destination must be a text channel in the configured guild")
        # Test history access without posting a message.
        async for _ in channel.history(limit=1):
            break
        return channel

    async def on_ready(self):
        if self.job is None or self.job.done():
            self.job = asyncio.create_task(self.run_loop())

    async def run_loop(self):
        last_board = 0.0
        while not self.is_closed():
            try:
                if not self.is_ready():
                    await asyncio.sleep(10)
                    continue
                announcements = await self.channel(self.cfg.announcements)
                leaderboard = await self.channel(self.cfg.leaderboard)
                now = datetime.now(timezone.utc)
                notices,board,winners,has_winners = await asyncio.to_thread(
                    snapshot,self.store,self.cfg,now)
                for key,content in notices:
                    try:
                        await self.publisher.deliver(announcements,key,content,now)
                    except discord.HTTPException as exc:
                        print("ANNOUNCEMENT_SEND_FAILED " + key + " " + str(exc.status),flush=True)
                if time.monotonic() - last_board >= 300 or last_board == 0:
                    await self.publisher.deliver(leaderboard,"leaderboard",board,now,update=True)
                    if has_winners:
                        await self.publisher.deliver(leaderboard,"approved-winners",winners,now,update=True)
                    last_board = time.monotonic()
                print("OFFICIAL_ANNOUNCER_SYNC_OK",flush=True)
            except Exception as exc:
                # Never emit tokens, DSNs, message content or raw driver errors.
                print("OFFICIAL_ANNOUNCER_SYNC_FAILED " + type(exc).__name__,flush=True)
            await asyncio.sleep(60)


def main():
    os.umask(0o077)
    try:
        cfg = config_from_env(os.environ)
        if os.environ.get("RAILWAY_VOLUME_MOUNT_PATH") != str(ROOT) or not ROOT.is_mount():
            raise ValueError("Persistent announcement journal required")
        store = ReadOnlyStore(cfg.dsn,practice_root=ROOT)
        verify_source(store,cfg)
        journal = Journal(ROOT/"delivery.sqlite3",
                          f"{cfg.project}:{cfg.environment}:{cfg.guild}:{cfg.announcements}:{cfg.leaderboard}")
    except Exception as exc:
        print("OFFICIAL_ANNOUNCER_CONFIGURATION_BLOCKED " + type(exc).__name__,flush=True)
        return 2
    # No slash-command registration, gateway gameplay handlers or event lifecycle actions.
    try:
        Announcer(cfg,store,journal).run(os.environ["DISCORD_TOKEN"].strip(),log_handler=None)
    except Exception as exc:
        print("OFFICIAL_ANNOUNCER_CONNECTION_FAILED " + type(exc).__name__,flush=True)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
