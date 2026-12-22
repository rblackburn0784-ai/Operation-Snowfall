"""Official production readiness report. No changes to accounts or gameplay."""
from datetime import datetime, timezone, timedelta
import re
from urllib.parse import urlsplit

from snowfall.ops import _reconcile
from snowfall.platform.fresh_release import verify_official, OFFICIAL_SEASON
from snowfall.platform.official_event import status, ARCADE_FLAGS
from snowfall.platform.prize_centre import _load, _eligible

TABLES = ("web_arcade_gallery_sessions", "web_arcade_safe_sessions",
          "web_arcade_snowman_sessions", "web_arcade_catch_sessions",
          "web_arcade_trivia_sessions", "web_arcade_practice_sessions")
MANUAL_CHECKS = (
    "Both authorised staff have tested real Discord sign-in.",
    "A real invited player has tested account creation, character registration and recovery.",
    "Check the latest backup worker log for OFFICIAL_BACKUP_VERIFIED and restore_verified=true.",
    "Check the official landing page, artwork, radio, chat and mobile layout.",
    "Verify the published gift quantities and credit transfer eligibility in MafiaReturns.",
    "Confirm host availability at kickoff and prize review after finalization.",
)


def backup_age(reference, now):
    """Reference date only; never represent a timestamp as proof of restore."""
    if not isinstance(reference, str) or not re.fullmatch(r"official-[0-9]{8}T[0-9]{12}Z", reference):
        return None
    try:
        stamp = datetime.strptime(reference, "official-%Y%m%dT%H%M%S%fZ").replace(tzinfo=timezone.utc)
    except ValueError:
        return None
    age = now - stamp
    return int(age.total_seconds() // 60) if age >= timedelta(0) else None


def report(store, env, staff_ids, host_ids, *, actor, wardrobe_active, assets, now=None):
    now = now or datetime.now(timezone.utc)
    checks = []

    def check(label, ok, detail, *, warning=False):
        checks.append({"label":label, "status":"pass" if ok else "warning" if warning else "blocked",
                       "detail":detail})

    # Verify the exact official environment and identity marker before any reads.
    dsn, verified = verify_official(env, allow_started=True)
    if store.dsn != dsn or verified != frozenset(staff_ids):
        raise ValueError("Official readiness scope mismatch")
    check("Production ownership",True,"Official database marker, schema, season and staff allowlist verified.")
    event = status(store,OFFICIAL_SEASON,now)
    check("Host permissions", bool(host_ids) and host_ids.issubset(staff_ids),
          "At least one explicitly authorised kickoff host is required.")
    age = backup_age(env.get("SNOWFALL_RELEASE_BACKUP_REFERENCE"),now)
    check("Recorded backup reference",age is not None and age <= 720,
          "Recorded reference age: "+(str(age)+" minutes" if age is not None else "unknown")+
          ". This does not verify the current backup worker or a new restore.",warning=True)
    redirect = urlsplit(env.get("SNOWFALL_DISCORD_OAUTH_REDIRECT_URI",""))
    base = urlsplit(env.get("SNOWFALL_WEB_PUBLIC_BASE_URL",""))
    check("OAuth configuration",bool(base.hostname) and base.scheme=="https" and
          redirect.scheme=="https" and redirect.netloc==base.netloc and
          redirect.path=="/v1/auth/discord/callback" and not redirect.query and not redirect.fragment and
          bool(env.get("SNOWFALL_DISCORD_OAUTH_CLIENT_ID")) and bool(env.get("SNOWFALL_DISCORD_OAUTH_CLIENT_SECRET")),
          "HTTPS callback matches the official origin; Discord portal and real login still need testing.")
    check("Arcade flags",all(env.get(flag)=="1" for flag in ARCADE_FLAGS),
          "All five full arcade modes, practice and hub configured.",warning=True)
    check("Cinematic wardrobe",wardrobe_active,
          "Verified R2 pack active" if wardrobe_active else "Bundled fallback; inspect the wardrobe archive.",warning=True)
    check("Landing and game assets",all((assets/name).is_file() for name in (
          "registration.html","index.html","app.js","app.css","snowfall-welcome-f9g2.webp",
          "snowfall-site-icon.webp","snowfall-title.png","radio-playlist.js","prize-centre.js")),
          "Required local presentation assets exist; browser and audio checks remain manual.")
    with store.connect() as con:
        con.execute("SET TRANSACTION READ ONLY")
        def scalar(sql, params=()):
            return int(con.execute(sql,params).fetchone()[0])

        season = OFFICIAL_SEASON
        players = scalar("SELECT COUNT(*) FROM players WHERE season_key=?", (season,))
        accounts = scalar("SELECT COUNT(*) FROM snowfall_password_accounts WHERE season_key=?", (season,))
        eligible = _eligible(con,season,staff_ids)
        orphan = scalar("""SELECT COUNT(*) FROM players p WHERE p.season_key=?
            AND NOT EXISTS(SELECT 1 FROM snowfall_password_accounts a
                WHERE a.season_key=p.season_key AND a.player_id=p.discord_user_id)
            AND NOT EXISTS(SELECT 1 FROM snowfall_identity_links l
                WHERE l.player_id=p.discord_user_id AND l.provider='discord')""",(season,))
        bad = scalar("""SELECT COUNT(*) FROM player_resources r WHERE r.season_key=?
            AND (r.snowballs NOT BETWEEN 0 AND 12 OR r.warmth NOT BETWEEN 0 AND 100
                 OR r.snowflakes NOT BETWEEN 0 AND 100 OR r.armour_hp NOT BETWEEN 0 AND 25
                 OR NOT EXISTS(SELECT 1 FROM players p WHERE p.season_key=r.season_key
                              AND p.discord_user_id=r.discord_user_id))""",(season,))
        check("Registered identity integrity",orphan==0,str(orphan)+" characters without a recognised account.")
        check("Resource integrity",bad==0,str(bad)+" invalid or orphaned resource rows.")
        reconciled = _reconcile(con,season)
        check("Score reconciliation",reconciled["ok"],
              str(reconciled["ledger_entries"])+" ledger entries inspected.")
        check("Pre-kickoff score boundary",event["started"] or reconciled["ledger_entries"]==0,
              "Unstarted official event must have no score entries.")
        check("Arcade schema",all(con.execute("SELECT to_regclass(?)",(name,)).fetchone()[0]
                                 for name in TABLES),"All six session tables required.")
        revision, plan = _load(con,season)
        check("Prize catalogue",bool(plan["published"]),"Published" if plan["published"] else
              "Draft: staff must publish approved prizes before kickoff.")
        winners = [a["winner"] for a in plan["awards"] if a["winner"] and a["status"]!="paid"]
        check("Unpaid winner eligibility",all(int(w["player_id"]) in eligible for w in winners),
              "Locked unpaid winners must still be eligible.")
        check("Player turnout",bool(eligible),str(len(eligible))+" currently eligible registered players.",warning=True)
    return {"scope":"OFFICIAL_READ_ONLY","server_time":now.isoformat(),
            "can_manage_event":actor in host_ids, "event":event, "checks":checks,
            "status":"blocked" if any(c["status"]=="blocked" for c in checks) else
                     "review_required",
            "manual_checks":list(MANUAL_CHECKS),
            "players":players,"accounts":accounts,"eligible":len(eligible),
            "prize_revision":revision,"awards":len(plan["awards"]),
            "credits":sum(a["credits"] for a in plan["awards"])+sum(s["credits"] for s in plan["sponsors"])}
