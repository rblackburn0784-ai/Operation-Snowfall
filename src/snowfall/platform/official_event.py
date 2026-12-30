"""Official 2026 event lifecycle: fixed UTC window, no reset/pause/extension."""
from datetime import datetime, timezone
import json
import re

from snowfall.db.store import Store, _timestamp
from snowfall.ops import _reconcile

START = datetime(2026, 12, 25, tzinfo=timezone.utc)
END = datetime(2027, 1, 1, tzinfo=timezone.utc)
ARCADE_FLAGS = ("SNOWFALL_ARCADE_V299_ENABLED", "SNOWFALL_ARCADE_V299A_ENABLED",
                "SNOWFALL_ARCADE_V299B_ENABLED", "SNOWFALL_ARCADE_V299C_ENABLED",
                "SNOWFALL_ARCADE_V299D_ENABLED", "SNOWFALL_ARCADE_V299E_ENABLED",
                "SNOWFALL_ARCADE_V299F_ENABLED")


def _date(value):
    if isinstance(value, datetime):
        return value.astimezone(timezone.utc)
    return datetime.fromisoformat(value).astimezone(timezone.utc) if value else None


def verify_schedule(row):
    if row is None:
        raise ValueError("Official season missing")
    planned, started, paused, pause_seconds, finalized, extension = row
    if (_date(planned) != START or _date(started) not in (None, START) or
            paused is not None or pause_seconds != 0 or extension != 0 or
            (finalized is not None and (started is None or _date(finalized) < END))):
        raise ValueError("Official event clock is not the approved fixed window")


def install_official_arcades(store, env):
    from snowfall.platform.fresh_release import verify_official
    dsn, _ = verify_official(env, allow_started=True)
    if store.dsn != dsn:
        raise ValueError("Official arcade database mismatch")
    from snowfall.platform.interactive_arcade import install_practice_schema
    from snowfall.platform.gallery_arcade import install_gallery_schema
    from snowfall.platform.safecracker_arcade import install_safe_schema
    from snowfall.platform.snowman_arcade import install_snowman_schema
    from snowfall.platform.catch_arcade import install_catch_schema
    from snowfall.platform.trivia_arcade import install_trivia_schema
    with store.connect() as con:
        con.execute("BEGIN IMMEDIATE")
        for install in (install_practice_schema, install_gallery_schema, install_safe_schema,
                        install_snowman_schema, install_catch_schema, install_trivia_schema):
            install(con)
        from snowfall.platform.official_arcade import install, activate_safecracker_reset
        now = datetime.now(timezone.utc)
        install(con,env['SNOWFALL_API_SEASON_KEY'],now)
        activate_safecracker_reset(con,env['SNOWFALL_API_SEASON_KEY'],now)
        from snowfall.services.finale_mobs import install_mobs
        install_mobs(con)


def status(store, season, now=None):
    now = now or datetime.now(timezone.utc)
    event = store.season(season)
    phase = "closed" if event.started_at is None and now >= END else event.phase(now)
    return {"phase": phase, "day": event.day(now), "started": event.started_at is not None,
            "start": START.isoformat(), "end": END.isoformat(),
            "can_start": event.started_at is None and START <= now < END,
            "can_finalize": phase == "closed" and event.started_at is not None, "server_time": now.isoformat()}


def change(store, season, actor, body, now=None):
    now = now or datetime.now(timezone.utc)
    action = body.get("action")
    reason = body.get("reason")
    if not isinstance(reason,str) or not 10 <= len(reason.strip()) <= 300:
        raise ValueError("Enter a reason of 10–300 characters")
    phrases = {"start":"START OFFICIAL EVENT","finalize":"FINALIZE OFFICIAL EVENT"}
    if not isinstance(action,str) or action not in phrases or body.get("confirmation") != phrases[action]:
        raise ValueError("Explicit official event confirmation required")
    with store.connect() as con:
        con.execute("BEGIN IMMEDIATE")
        row = con.execute("SELECT * FROM season_state WHERE season_key=?", (season,)).fetchone()
        if row is None:
            raise ValueError("Official season missing")
        verify_schedule(tuple(row[k] for k in ("planned_start_utc","started_at_utc","paused_at_utc",
                        "paused_seconds","finalized_at_utc")) +
                        (row["qa_extension_seconds"] if "qa_extension_seconds" in row.keys() else 0,))
        event = Store._make_season(row)
        if action == "start":
            if event.started_at is not None or not START <= now < END:
                raise ValueError("Kickoff is only permitted once during the scheduled event")
            plan = con.execute("SELECT plan_json FROM snowfall_event_prize_plan WHERE season_key=?",
                               (season,)).fetchone()
            if plan is None or not json.loads(plan[0])["published"]:
                raise ValueError("Publish the approved prize catalogue before kickoff")
            if not _reconcile(con,season)["ok"]:
                raise ValueError("Resolve ledger reconciliation errors before kickoff")
            con.execute("UPDATE season_state SET started_at_utc=? WHERE season_key=?",
                        (_timestamp(START),season))
            con.execute("""INSERT OR IGNORE INTO player_resources
                (season_key,discord_user_id,snowball_regen_at,warmth_regen_at)
                SELECT season_key,discord_user_id,?,? FROM players WHERE season_key=?""",
                        (_timestamp(START),_timestamp(START),season))
        else:
            if event.phase(now) != "closed":
                raise ValueError("Finalize only after the fixed playing window closes")
            if not _reconcile(con,season)["ok"]:
                raise ValueError("Resolve ledger reconciliation errors before finalization")
            con.execute("UPDATE season_state SET finalized_at_utc=? WHERE season_key=?",
                        (_timestamp(now),season))
        Store._audit(con,season,int(actor),0,"official:"+action,reason.strip(),now,
                     before={"phase":event.phase(now)},after={"scheduled_end":END.isoformat()})
    return status(store,season,now)


def official_shell(html):
    from snowfall.platform.release import BUILD_RELEASE
    html = html.replace("Isolated staging preview.", "Official Christmas event.")
    html = re.sub(r"(© Winter Operations Bureau · v)[0-9.a-z]+",lambda m:m.group(1)+BUILD_RELEASE,html)
    html = html.replace("THE WINTER UNDERWORLD · NO-PRIZE SOCIAL GAMES","THE WINTER UNDERWORLD · COMPETITIVE ARCADE").replace("HONORARY SCORES","OFFICIAL ARCADE STANDINGS")
    html = html.replace("Choose a game, resume a saved challenge or improve your personal best. Website practice does not spend snowballs or competitive starts.","Three scored starts per game each day. Your best finished score in each game counts towards the arcade prizes.")
    html = html.replace('<details id="arcadeClassic" class="arcade-classic" hidden><summary>Classic Arcade · Discord-shared games, passport and standings</summary>',
                        '<section id="arcadeClassic" class="arcade-classic" aria-label="Competitive rankings">')
    html = html.replace('</details>\n          <button class="button button-outline" data-nav="activities">Back to Winter Activities</button>',
                        '</section>\n          <button class="button button-outline" data-nav="activities">Back to Winter Activities</button>')
    html = html.replace('<p class="subtle arcade-classic-explain">Classic games retain their existing three daily starts per game, shared character records, passport stamps and honorary standings. Arcade 2.0 practice records above are separate.</p>', "")
    html = html.replace("Honorary rankings only. No championship points or prizes.","Best validated scores count for the daily Arcade Champion and overall Arcade Ace awards. Arcade scores are separate from championship points.")
    html = html.replace('<select id="arcadeBoardMode">','<select id="arcadeBoardMode"><option value="all">Combined best (all five games)</option>')
    html = re.sub(r'<div class="staging-flag">.*?</div>',
                  '<div class="staging-flag">OFFICIAL EVENT · 25 DECEMBER – 1 JANUARY</div>',html)
    html = html.replace("STAGING EXPERIENCE · FICTITIOUS GAMEPLAY · NO LIVE UNDERWORLD ACCOUNT ACCESS",
                        "OFFICIAL OPERATION SNOWFALL · 25 DECEMBER – 1 JANUARY")
    html = html.replace("QA · NO PRIZES","OFFICIAL EVENT").replace(
        "No real prizes in staging.","Official prize catalogue").replace(
        "This is the isolated test ground. Every player and enemy here is fictional. Nothing affects the live game.",
        "Visit Prizes &amp; Standings for the published awards and verified results.")
    html = html.replace("This staging database is independent of the live Discord Christmas event. Only linked QA accounts can share its progress.",
                        "Your registered player account preserves your progress throughout the official event.")
    html = html.replace("Discord players &amp; staff · Private invitation access",
                        "Invitation-only player registration · Staff sign-in")
    html = html.replace("Classic Arcade · Discord-shared games, passport and standings",
                        "Classic Arcade · Prize challenge, passport and standings")
    html = html.replace('<button id="authToggle"', '<a class="button button-outline button-small" href="/#prizes">Prizes</a><a class="button button-outline button-small" href="/">Registration &amp; staff</a><button id="authToggle"')
    html = html.replace('<section id="dailyTracker" data-workspace="daily" hidden aria-label="Daily event dashboard"></section>',
                        '<section id="dailyTracker" data-workspace="daily" hidden aria-label="Daily event dashboard"></section><section data-workspace="daily" hidden class="activity-card"><h3>Daily prizes</h3><a href="/#prizes">View daily challenge standings and rewards</a></section>')
    html = html.replace('<article class="wire-paper" id="wirePaper"', '<p class="subtle"><a href="/#prizes">Official prizes &amp; daily challenge standings</a></p><article class="wire-paper" id="wirePaper"')
    # Preserve dormant QA DOM IDs for the shared client; QA tools remain blocked.
    html = html.replace('class="activity-card staff-section staff-lab" aria-labelledby="staffLabTitle"',
                        'class="activity-card staff-section staff-lab hidden" hidden aria-labelledby="staffLabTitle"')
    html = html.replace("QA · TEST LAB", "OFFICIAL EVENT · STAFF")
    html = html.replace("Monitor the shared QA event, inspect individual players and audit host review decisions. Use the separate Test Lab for safe gameplay rehearsals without affecting shared progress.",
                        "Monitor the live event, inspect players and audit host review decisions. Account administration and prizes are separate.")
    html = html.replace("ACCOUNT INTEGRITY · QA STAFF ONLY", "ACCOUNT INTEGRITY · STAFF ONLY")
    html = html.replace("Find any registered QA character", "Find any registered official character")
    html = html.replace("Host-only QA account review", "Host-only official account review")
    html = html.replace("this reversible QA review", "this reversible official review")
    html = html.replace("FLAG QA PLAYER", "FLAG OFFICIAL PLAYER").replace("CLEAR QA PLAYER", "CLEAR OFFICIAL PLAYER")
    html = html.replace("No automatic sanctions. Actions are confirmation-protected, state-checked and audited in the isolated QA database. Production review changes, account relinking and destructive operations are unavailable.",
                        "No automatic sanctions. Reviews are confirmation-protected, state-checked and audited in the official database. Account relinking and destructive operations are unavailable.")
    html = html.replace("Shared QA lifecycle actions are available above for explicitly authorised hosts. The private Test Lab remains separate.",
                        "The official event uses the fixed seven-day window. Start and finalization controls remain in Account Administration. Resets, pauses and extensions are unavailable.")
    html = html.replace("Discord bot &amp; QA operations", "Private diagnostics &amp; system checks")
    html = html.replace("Discord's separate test-channel rehearsal uses the existing <code>/snowadmin</code> commands. It isn't remotely operated by this website; the live bot worker remains independent and shared-QA host mutations remain disabled.",
                        "Export the current event audit privately. Account Administration contains the production readiness checks; Railway monitors backups and service health.")
    html = html.replace('<button type="button" class="button button-outline" data-staff-copy="/snowadmin test-status">Copy bot test-status command</button>', "")
    html = html.replace("Download private QA diagnostic report", "Download private event diagnostic report")
    html = html.replace('<div id="staffMetrics" class="staff-metrics"', '<div class="activity-actions"><a class="button button-outline" href="/#accounts">Account Administration</a><a class="button button-outline" href="/#prizes">Prize Centre</a></div><div id="staffMetrics" class="staff-metrics"')
    # The shared client expects the legacy element IDs during boot. Keep them
    # inert and permanently hidden in official mode rather than deleting nodes
    # or relying on an asynchronous client-side authorisation check.
    html = html.replace('<body data-authenticated="false">', '<body data-authenticated="false" data-official-event="true">')
    retired = ("alphaBanner", "alphaFeedbackPanel", "alphaStaffFeedback",
               "underworldRequired", "crossPlatformPanel", "discordDiscardPanel",
               "linkDiscord", "privateLoginForm", "privateInviteDetails", "rcLegacyLabel",
               "qaLoginTools", "underworldLogin", "underworldLoginHelp", "underworldResume",
               "staffLifecycle", "staffInvites", "rcRecoveryPanel", "wardrobeAuditPanel",
               "wardrobeStudio", "arcadeLobby", "arcadeRun", "arcadePractice")
    for element_id in retired:
        html = html.replace(f'id="{element_id}"', f'id="{element_id}" data-retired-control="true" inert')
    html = html.replace('class="activity-card staff-section staff-lab hidden" hidden',
                        'class="activity-card staff-section staff-lab hidden" data-retired-control="true" inert hidden')
    html = html.replace('class="activity-card arcade-passport"', 'class="activity-card arcade-passport" data-retired-control="true" inert')
    html = html.replace('class="underworld-auth" hidden', 'class="underworld-auth" data-retired-control="true" inert hidden')
    html = re.sub(r'<button[^>]*data-staff-copy="/snowadmin [^"]+"[^>]*>[^<]*</button>', "", html)
    replacements = {
        "Use your Underworld character. Linking Discord is optional; your progress stays shared.": "Sign in with your invited Snowfall account. Your progress is saved automatically.",
        "You can open Event Control without an Underworld login. Underworld is only required for gameplay.": "Use the Event Control Centre to monitor the official event. Staff sign-in is separate from player registration.",
        "Account settings &amp; connected accounts": "Account &amp; saved progress",
        "YOUR CONNECTED IDENTITIES": "YOUR SNOWFALL ACCOUNT",
        "One character. Two platforms.": "Your event character",
        "Checking linked accounts…": "Checking account…",
        "Your verified shared progress will appear here.": "Your saved event progress will appear here.",
        "Verify progress ↻": "Refresh progress",
        "Decorative achievements only. Equip earned titles in Discord; they appear here after refresh.": "View decorative achievements and equip earned titles from your profile.",
        "Your purchased cosmetics are shared with the Discord game.": "Your purchased cosmetics are saved to your Snowfall character.",
        "Every successful move counts toward your official game ledger. The Discord and web engines use the same rules.": "Eligible combat and assignment points count toward the official event standings.",
        "ART FROM THE ORIGINAL DISCORD EVENT": "OPERATION SNOWFALL · CHRISTMAS 2026",
        "WINTER RADIO · QA EDITION": "RADIO SNOWFALL · CHRISTMAS EDITION",
        "These editions use the Discord newsroom\x27s verified game-ledger reports. Community fiction and editorial submissions remain in Discord. Historical dispatches reflect currently eligible records, not an award announcement.": "These editions report verified event activity. Historical dispatches reflect eligible records; official awards appear in the Prize Centre.",
        "City objectives and arcade records are honorary. Official rewards remain unchanged.": "City objectives are honorary. Competitive arcade scores qualify for separate arcade awards.",
        "check Underworld / Discord linking, and investigate anomalies": "review saved player records, and investigate anomalies",
        "Event Control Centre 2.0": "Event Control Centre",
        "Provisional individual prize preview": "Provisional individual score leaders",
        "Start and finalization controls remain in Account Administration. Resets, pauses and extensions are unavailable.": "Event timing is fixed. Authorised finalization is available in Account Administration.",
        "Registration &amp; staff": "Event home",
        'href="/#accounts"': 'href="/#staffPanel"',
        "DISCORD PLAYERS &amp; EVENT STAFF": "EVENT STAFF ONLY",
        "Continue with Discord": "Staff sign-in with Discord",
        "For players and event staff. Staff permissions are verified separately.": "Reserved for authorised event staff.",
        "Keep your invitation and access key private. Never share them publicly.": "Keep invitations and passwords private.",
        "Interactive arcade practice preview": "Interactive arcade",
    }
    for old, new in replacements.items():
        html = html.replace(old, new)
    return html
