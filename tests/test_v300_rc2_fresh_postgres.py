"""RC2 official registration starts empty; runs only against disposable localhost CI."""
from datetime import datetime, timedelta, timezone
import os
from urllib.parse import urlsplit, urlunsplit

import pytest
from fastapi.testclient import TestClient

from snowfall.platform.fresh_release import (
    CONFIRM, OFFICIAL_DB, OFFICIAL_SEASON, ReleaseError, prepare_official,
    require_official, verify_official,
)
from snowfall.platform.identity import IdentityRepository
from snowfall.platform.registration_web import create_registration_app


def official_env(dsn):
    env = {
        "SNOWFALL_DATABASE_URL":dsn,"RAILWAY_ENVIRONMENT_NAME":"production",
        "SNOWFALL_RELEASE_CONFIRM":CONFIRM,"SNOWFALL_API_ENABLED":"1",
        "SNOWFALL_DB_BACKEND":"postgres","SNOWFALL_REGISTRATION_GATES":"1",
        "SNOWFALL_API_SEASON_KEY":OFFICIAL_SEASON,
        "SNOWFALL_WEB_STAFF_DISCORD_IDS":"111111111111111111,222222222222222222",
        "SNOWFALL_WEB_HOST_DISCORD_IDS":"111111111111111111",
        "SNOWFALL_WEB_PUBLIC_BASE_URL":"https://registration.example",
        "SNOWFALL_DISCORD_OAUTH_CLIENT_ID":"test-oauth-id",
        "SNOWFALL_DISCORD_OAUTH_CLIENT_SECRET":"test-oauth-secret",
        "SNOWFALL_DISCORD_OAUTH_REDIRECT_URI":"https://registration.example/v1/auth/discord/callback",
        "SNOWFALL_RELEASE_PLANNED_START_UTC":(datetime.now(timezone.utc)+timedelta(days=1)).isoformat(),
        "SNOWFALL_RELEASE_BACKUP_REFERENCE":"ci-synthetic-only",
    }
    for suffix,number in (("PROJECT_ID",1),("ENVIRONMENT_ID",2),("SERVICE_ID",3)):
        value = f"00000000-0000-4000-8000-{number:012d}"
        env["RAILWAY_"+suffix] = env["SNOWFALL_RELEASE_"+suffix] = value
    return env


def test_rc2_official_boundaries_are_fail_closed():
    env = official_env("postgresql://test@localhost/"+OFFICIAL_DB)
    require_official(env,serving=True)
    for patch in ({"SNOWFALL_DATABASE_URL":"postgresql://test@localhost/snowfall_web_qa"},
                  {"RAILWAY_ENVIRONMENT_NAME":"staging"},
                  {"SNOWFALL_RELEASE_SERVICE_ID":"wrong"},
                  {"SNOWFALL_WEB_STAFF_DISCORD_IDS":"111111111111111111"},
                  {"SNOWFALL_CLOSED_ALPHA":"1"},
                  {"SNOWFALL_RELEASE_BACKUP_REFERENCE":""}):
        with pytest.raises(ReleaseError):
            require_official({**env,**patch},serving=True)
    old = "43bd3f71-137a-4302-a456-e4c2d637e7a0"
    with pytest.raises(ReleaseError):
        require_official({**env,"RAILWAY_PROJECT_ID":old,"SNOWFALL_RELEASE_PROJECT_ID":old})


@pytest.mark.skipif(not os.getenv("SNOWFALL_PG_TEST_DSN") or
                    os.getenv("SNOWFALL_PG_TEST_CONFIRM") != "EMPTY_TEST_DATABASE",
                    reason="Disposable localhost PostgreSQL required")
def test_rc2_fresh_official_registration_isolated_and_never_started(monkeypatch):
    import psycopg
    from psycopg import sql
    admin = os.environ["SNOWFALL_PG_TEST_DSN"]
    parsed = urlsplit(admin)
    if parsed.hostname not in ("localhost","127.0.0.1") or parsed.path != "/snowfall_test":
        pytest.fail("Refusing non-CI database")
    dsn = urlunsplit(parsed._replace(path="/"+OFFICIAL_DB))
    with psycopg.connect(admin,autocommit=True) as root:
        root.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(OFFICIAL_DB)))
    try:
        env = official_env(dsn)
        report = prepare_official(env,confirmation=CONFIRM)
        assert report["players"] == report["accounts"] == 0
        assert report["staff_allowlist_count"] == 2 and not report["started"]
        with pytest.raises(ReleaseError,match="not empty"):
            prepare_official(env,confirmation=CONFIRM)
        app = create_registration_app(env)
        ids = IdentityRepository(dsn)
        staff = ids.resolve_discord("111111111111111111")
        token,csrf = ids.new_session(staff)
        with TestClient(app,base_url="https://registration.example") as player, TestClient(
                app,base_url="https://registration.example") as host:
            assert player.get("/v1/ready").status_code == 200
            assert "Official registration" in player.get("/").text
            assert player.get("/v1/web/config").json()["registration_only"] is True
            assert not player.get("/v1/web/config").json()["closed_alpha"]
            assert player.post("/v1/auth/demo",json={}).status_code == 403
            host.cookies.set("snowfall_session",token)
            headers={"X-Snowfall-CSRF":csrf}
            assert host.get("/v1/auth/session").json()["staff_access"] is True
            assert host.get("/v1/staff/registration-status").json()["players"] == 0
            assert player.get("/v1/prizes").json()["published"] is False
            assert player.get("/v1/staff/prizes").status_code == 401
            draft = host.get("/v1/staff/prizes").json()
            assert len(draft["awards"]) == 16 and draft["credits"] == 75
            publish = {"action":"publish","revision":draft["revision"],"reason":"Confirm test prize fund"}
            assert host.post("/v1/staff/prizes",json=publish).status_code == 403
            assert host.post("/v1/staff/prizes",headers=headers,json=publish).status_code == 200
            public = player.get("/v1/prizes").json()
            assert public["published"] and len(public["awards"]) == 16 and "audit" not in public
            premature = {"action":"lock","revision":1,"award_id":"day-1","reason":"Attempt premature lock"}
            assert host.post("/v1/staff/prizes",headers=headers,json=premature).status_code == 409
            assert host.post("/v1/staff/lifecycle",json={},headers=headers).status_code == 403
            invitation=host.post("/v1/staff/invitations",headers=headers)
            assert invitation.status_code == 200
            unused = host.get("/v1/staff/registration-directory")
            assert unused.status_code == 200 and unused.headers["cache-control"] == "no-store"
            assert unused.json()["summary"]["unused"] == 1
            assert unused.json()["invitations"][0]["reference"] == invitation.json()["reference"]
            assert player.get("/v1/staff/registration-directory").status_code == 401
            # Staff can revoke one unused link without affecting any other link.
            revoked = host.post("/v1/staff/invitations",headers=headers).json()
            payload = {"reference":revoked["reference"],"confirmed":True}
            route = "/v1/staff/invitations/delete"
            assert player.post(route,json=payload).status_code == 401
            assert host.post(route,json=payload).status_code == 403
            assert host.post(route,headers=headers,json={**payload,"confirmed":False}).status_code == 422
            assert host.post(route,headers={**headers,"Origin":"https://wrong.example"},json=payload).status_code == 403
            assert host.post(route,headers=headers,json=payload).json() == {"deleted":True,"reference":revoked["reference"]}
            assert host.post(route,headers=headers,json=payload).status_code == 409
            assert host.get("/v1/staff/registration-status").json()["outstanding_invites"] == 1
            assert player.post("/v1/auth/player/register",json={
                "invite":revoked["url"].split("#invite=")[1],
                "username":"RevokedPlayer","password":"Long-new-password-1"}).status_code == 401
            body={"invite":invitation.json()["url"].split("#invite=")[1],
                  "username":"NewPlayer","password":"Long-new-password-1"}
            assert player.post("/v1/auth/player/register",json=body).status_code == 200
            current=player.get("/v1/auth/session").json()
            player_headers={"X-Snowfall-CSRF":current["csrf"]}
            assert player.post("/v1/game/register",headers=player_headers,
                               json={"mr_username":"WinterTester","city":"Chicago"}).status_code == 200
            assert player.get("/v1/game/me").json()["phase"] == "registration"
            assert player.get("/v1/game/me").json()["score"] == 0
            assert player.post("/v1/game/throw",json={},headers=player_headers).status_code == 403
            assert player.post("/v1/game/wardrobe/purchase",json={},headers=player_headers).status_code == 403
            assert player.get("/v1/staff/registration-directory").status_code == 403
            directory = host.get("/v1/staff/registration-directory")
            data = directory.json()
            assert data["summary"] == {"registered":1,"accounts":1,"used":1,"unused":0,"expired":0}
            assert data["players"][0]["character"] == "WinterTester"
            assert data["players"][0]["username"] == "NewPlayer"
            assert data["players"][0]["reference"] == invitation.json()["reference"]
            assert data["invitations"][0]["status"] == "used"
            used_payload = {"reference":invitation.json()["reference"],"confirmed":True}
            assert player.post(route,headers=player_headers,json=used_payload).status_code == 403
            assert host.post(route,headers=headers,json=used_payload).status_code == 409
            assert player.get("/v1/game/me").json()["mr_username"] == "WinterTester"
            assert body["invite"] not in directory.text and body["password"] not in directory.text
            assert "token_hash" not in directory.text and "password_hash" not in directory.text
            assert player.get("/v1/staff/registration-status").status_code == 403
            assert player.get("/v1/staff/prizes").status_code == 403
            assert player.post("/v1/staff/prizes",headers=player_headers,json=publish).status_code == 403
            assert host.get("/v1/staff/registration-status").json()["players"] == 1
            assert host.get("/v1/staff/registration-status").json()["accounts"] == 1

            # Manual reset without a player request: staff CSRF + confirmation,
            # no session or character loss, forced change, and no plaintext storage.
            assert host.get("/v1/staff/password-requests").json()["requests"] == []
            reset = {"username":"NewPlayer","confirmed":True,"manual":True}
            assert player.post("/v1/staff/password-reset",headers=player_headers,json=reset).status_code == 403
            assert host.post("/v1/staff/password-reset",json=reset).status_code == 403
            assert host.post("/v1/staff/password-reset",headers=headers,json={**reset,"confirmed":False}).status_code == 422
            assert host.post("/v1/staff/password-reset",headers=headers,json={"username":"NewPlayer","confirmed":True}).status_code >= 400
            issued = host.post("/v1/staff/password-reset",headers=headers,json=reset)
            assert issued.status_code == 200, issued.text
            assert issued.headers["cache-control"] == "no-store"
            temporary = issued.json()["temporary_password"]
            assert issued.json()["expires_in_hours"] == 24
            assert temporary != body["password"] and len(temporary) >= 12
            assert player.get("/v1/auth/session").status_code == 401
            assert player.post("/v1/auth/player/login",json={"username":"NewPlayer","password":body["password"]}).status_code >= 400
            assert player.post("/v1/auth/player/login",json={"username":"NewPlayer","password":temporary}).json() == {"password_change_required":True}
            assert player.get("/v1/auth/session").status_code == 401
            with psycopg.connect(dsn) as con:
                account = con.execute("SELECT password_hash,must_change,temporary_until FROM snowfall_password_accounts WHERE username='NewPlayer'").fetchone()
                assert temporary != account[0] and account[1] and account[2] > datetime.now(timezone.utc)
                audit = con.execute("SELECT resolved_at,resolved_by FROM snowfall_password_requests").fetchone()
                assert audit[0] is not None and audit[1] == "111111111111111111"
            # Restore the test fixture's original password for the subsequent
            # production-upgrade assertions; temporary login must now fail.
            changed = player.post("/v1/auth/player/change-temporary",json={"username":"NewPlayer","password":temporary,"replacement":body["password"]})
            assert changed.status_code == 200, changed.text
            assert player.get("/v1/auth/session").json()["player_id"] == current["player_id"]
            assert player.get("/v1/game/me").json()["mr_username"] == "WinterTester"
            assert host.get("/v1/staff/password-requests").json()["requests"] == []
            assert temporary not in host.get("/v1/staff/registration-directory").text
        verify_official(env)
        with psycopg.connect(dsn) as con:
            assert con.execute("SELECT COUNT(*) FROM score_ledger").fetchone()[0] == 0
            assert con.execute("SELECT COUNT(*) FROM snowfall_web_credentials").fetchone()[0] == 0
            assert con.execute("SELECT started_at_utc FROM season_state").fetchone()[0] is None
        # Exercise the production upgrade without recreating any accounts or data.
        from snowfall.platform import official_event, staging_web
        from snowfall.db.postgres import PostgresStore
        from pathlib import Path
        with psycopg.connect(dsn) as con:
            con.execute("UPDATE season_state SET planned_start_utc=%s WHERE season_key=%s",
                        (official_event.START.isoformat(),OFFICIAL_SEASON))
        env["SNOWFALL_OFFICIAL_GAME"] = "1"

        class Clock(datetime):
            current = official_event.START - timedelta(minutes=1)

            @classmethod
            def now(cls, tz=None):
                return cls.current if tz else cls.current.replace(tzinfo=None)

        monkeypatch.setattr(official_event,"datetime",Clock)
        monkeypatch.setattr(staging_web,"datetime",Clock)
        for flag in official_event.ARCADE_FLAGS:
            env[flag] = "1"
            monkeypatch.setenv(flag,"1")
        full = create_registration_app(env)
        with TestClient(full,base_url="https://registration.example") as player, TestClient(
                full,base_url="https://registration.example") as host:
            host.cookies.set("snowfall_session",token)
            login = player.post("/v1/auth/player/login",json={
                "username":"NewPlayer","password":"Long-new-password-1"})
            assert login.status_code == 200
            assert player.get("/v1/auth/session").json()["player_id"] == current["player_id"]
            assert host.get("/v1/staff/prizes").json()["revision"] == 1
            assert player.get("/v1/web/config").json()["official_game"] is True
            readiness = host.get("/v1/staff/launch-readiness")
            assert readiness.status_code == 200, readiness.text
            assert readiness.json()["scope"] == "OFFICIAL_READ_ONLY"
            assert readiness.json()["can_manage_event"] is True
            assert readiness.json()["players"] == 1
            assert readiness.json()["eligible"] == 1
            assert readiness.json()["awards"] == 16
            expand = {"action":"expand_2026","revision":1,"reason":"Confirmed sponsor donations and expanded test awards"}
            assert player.post("/v1/staff/prizes",headers={"X-Snowfall-CSRF":player.get("/v1/auth/session").json()["csrf"]},json=expand).status_code == 403
            assert host.post("/v1/staff/prizes",headers=headers,json=expand).status_code == 200
            expanded = host.get("/v1/staff/prizes").json()
            assert expanded["credits"] == 250 and len(expanded["awards"]) == 23 and not expanded["published"]
            assert player.get("/v1/prizes").json()["published"] is False
            assert host.post("/v1/staff/prizes",headers=headers,json={"action":"publish","revision":2,"reason":"Confirm expanded test fund"}).status_code == 200
            assert player.get("/v1/staff/launch-readiness").status_code == 403
            assert host.get("/v1/staff/registration-status").json()["can_manage_event"] is True
            assert player.get("/v1/ready").status_code == 200
            assert player.get("/game",follow_redirects=False).status_code == 303
            assert player.get("/v1/game/world").status_code == 403
            assert host.get("/v1/event/status").json()["can_start"] is False
            payload = {"action":"start","confirmation":"START OFFICIAL EVENT",
                       "reason":"Test official scheduled kickoff"}
            assert host.post("/v1/staff/event",headers=headers,json=payload).status_code == 409
            player_headers = {"X-Snowfall-CSRF":player.get("/v1/auth/session").json()["csrf"]}
            assert player.post("/v1/staff/event",headers=player_headers,json=payload).status_code == 403
            from snowfall.platform import official_announcer as announcer
            from pathlib import Path
            announcement_cfg = announcer.Config(dsn, env["RAILWAY_PROJECT_ID"],
                env["RAILWAY_ENVIRONMENT_ID"],env["RAILWAY_SERVICE_ID"],
                frozenset(env["SNOWFALL_WEB_STAFF_DISCORD_IDS"].split(",")),1,2,3)
            reader = announcer.ReadOnlyStore(dsn,practice_root=Path.cwd())
            notices,board,winners,confirmed = announcer.snapshot(
                reader,announcement_cfg,official_event.START-timedelta(minutes=1))
            assert "registration" in dict(notices) and not confirmed
            assert "prizes-expanded-2026" in dict(notices) and "MafiaTrivia" in dict(notices)["prizes-expanded-2026"]
            assert "OFFICIAL STANDINGS" in board
            with pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
                with reader.connect() as con:
                    con.execute("UPDATE season_state SET started_at_utc=NULL")
            Clock.current = official_event.START+timedelta(minutes=2)
            assert host.post("/v1/staff/event",json=payload).status_code == 403
            started = host.post("/v1/staff/event",headers=headers,json=payload)
            assert started.status_code == 200, started.text
            assert started.json()["day"] == 1
            notices,_,_,_ = announcer.snapshot(reader,announcement_cfg,Clock.current)
            assert "day-1" in dict(notices) and "registration" not in dict(notices)
            assert host.post("/v1/staff/event",headers=headers,json=payload).status_code == 409
            assert player.get("/v1/ready").status_code == 200
            assert player.get("/game").status_code == 200
            shell = player.get("/game").text
            assert "OFFICIAL EVENT · 25 DECEMBER" in shell and 'href="/#prizes"' in shell
            assert player.get("/v1/game/cities").status_code == 200
            # Official staff views use the live database, not QA fixtures.
            assert host.get("/game").status_code == 200  # staff need no character
            assert "Competitive Arcade · Leaderboards" not in shell
            assert 'id="arcadeBoard"' in shell
            assert 'staff-lab hidden" data-retired-control="true" inert hidden' in shell
            assert 'data-official-event="true"' in shell
            assert 'id="crossPlatformPanel" data-retired-control="true" inert' in shell
            assert 'id="staffLifecycle" data-retired-control="true" inert' in shell
            assert 'data-staff-copy="/snowadmin' not in shell
            assert "City objectives are honorary. Competitive arcade scores qualify" in shell
            assert 'id="staffPlayerSearchForm"' in shell
            assert 'id="winterHustlePanel"' in shell
            role = host.get("/v1/staff/role").json()
            assert role["scope"] == "OFFICIAL_EVENT_STAFF" and role["can_review"]
            assert not role["can_manage_qa_event"] and not role["can_reset_event"]
            assert player.get("/v1/staff/role").status_code == 403
            control = host.get("/v1/staff/control")
            assert control.status_code == 200, control.text
            assert control.json()["scope"] == "OFFICIAL_EVENT_STAFF"
            assert control.json()["totals"]["players"] == 1
            directory = host.get("/v1/staff/players?q=WinterTester")
            assert directory.status_code == 200, directory.text
            assert directory.json()["scope"] == "OFFICIAL_EVENT_STAFF"
            assert directory.json()["total"] == 1
            pid = directory.json()["players"][0]["player_id"]
            assert pid == current["player_id"]
            dossier = host.get("/v1/staff/players/"+pid)
            assert dossier.status_code == 200, dossier.text
            assert dossier.json()["profile"]["score"] == 0
            for url in ("/v1/staff/control", "/v1/staff/players", "/v1/staff/players/"+pid):
                assert player.get(url).status_code == 403
                assert host.get(url).headers["cache-control"] == "no-store"
            assert host.get("/v1/staff/lab").status_code == 403
            assert host.post("/v1/staff/lab/action",headers=headers,json={}).status_code == 403
            flag = {"player_id":pid,"action":"flag","expected_state":"self_declared",
                    "confirmation":"FLAG OFFICIAL PLAYER","reason":"Integration review rehearsal",
                    "request_id":"test-official-review-001"}
            assert player.post("/v1/staff/players/review",headers=player_headers,json=flag).status_code == 403
            assert host.post("/v1/staff/players/review",json=flag).status_code == 403
            assert host.post("/v1/staff/players/review",headers=headers,json={**flag,"confirmation":"FLAG QA PLAYER"}).status_code == 409
            flagged = host.post("/v1/staff/players/review",headers=headers,json=flag)
            assert flagged.status_code == 200, flagged.text
            assert flagged.json()["review_state"] == "flagged"
            assert host.post("/v1/staff/players/review",headers=headers,json=flag).json()["replayed"]
            clear = {**flag,"action":"clear","expected_state":"flagged",
                     "confirmation":"CLEAR OFFICIAL PLAYER","request_id":"test-official-review-002"}
            cleared = host.post("/v1/staff/players/review",headers=headers,json=clear)
            assert cleared.status_code == 200, cleared.text
            assert cleared.json()["review_state"] == "cleared"
            dossier = host.get("/v1/staff/players/"+pid).json()
            assert dossier["profile"]["score"] == 0 and len(dossier["review_history"]) == 2

            from snowfall.platform.official_arcade import enabled
            with PostgresStore(dsn,practice_root=Path.cwd()).connect() as con:
                assert enabled(con,OFFICIAL_SEASON)
                assert con.execute("SELECT COUNT(*) FROM web_arcade_gallery_sessions WHERE competitive=1").fetchone()[0]==0
            assert player.get("/v1/game/arcade/board?mode=all&daily=true").status_code == 200
            # Stale practice clients must not spend a new competitive slot.
            for mode in ("gallery","safecracker","snowman","catch","trivia"):
                assert player.post(f"/v1/game/arcade/{mode}/start",headers=player_headers,json={}).status_code == 409

            assert host.post("/v1/staff/lifecycle",headers=headers,json={}).status_code == 403
            assert player.get("/v1/prizes").json()["credits"] == 250
            store = PostgresStore(dsn,practice_root=Path.cwd())
            assert store.season(OFFICIAL_SEASON).started_at == official_event.START
            assert store.season(OFFICIAL_SEASON).projected_end(Clock.current) == official_event.END
            assert len(store.registrations(OFFICIAL_SEASON)) == 1
            with store.connect() as con:
                for table in ("web_arcade_gallery_sessions","web_arcade_safe_sessions",
                              "web_arcade_snowman_sessions","web_arcade_catch_sessions",
                              "web_arcade_trivia_sessions","web_arcade_practice_sessions"):
                    assert con.execute("SELECT to_regclass(?)",(table,)).fetchone()[0]
            # Day 2 feature uses the existing verified Postgres data and clock.
            from snowfall.platform.game import SharedGame
            from snowfall.services import winter_hustle
            from snowfall.services.winter_fun import WinterFunEngine
            from snowfall.services.combat import CombatEngine
            live_game = SharedGame(store, OFFICIAL_SEASON, official_arcade=True)
            player_id = int(pid)
            before = live_game.me(player_id,now=Clock.current)
            assert not before["winter_hustle"]["active"]
            day2 = winter_hustle.ACTIVATION
            assert live_game.me(player_id,now=day2)["winter_hustle"]["active"]
            assert live_game.me(player_id,now=day2)["winter_hustle"]["reduction_seconds"] == 0
            from snowfall.services.winter_fun import ENCOUNTER_CHOICES
            WinterFunEngine(store).encounter(OFFICIAL_SEASON,player_id,"hustle-postgres-encounter",day2,next(iter(ENCOUNTER_CHOICES)))
            with store.connect() as con:
                con.execute("UPDATE player_resources SET snowballs=1,warmth=50,snowball_regen_at=?,warmth_regen_at=? WHERE season_key=? AND discord_user_id=?",
                            (day2.isoformat(),day2.isoformat(),OFFICIAL_SEASON,player_id))
            profile=live_game.me(player_id,now=day2)
            assert profile["winter_hustle"]["reduction_seconds"] == 30
            assert profile["score"] == before["score"]
            resources=CombatEngine(store).snapshot(OFFICIAL_SEASON,player_id,day2)
            assert resources.next_snowball_at == day2+timedelta(seconds=1170)
            assert resources.next_warmth_at == day2+timedelta(seconds=1200)
            assert live_game.me(player_id,now=day2+timedelta(days=1))["winter_hustle"]["reduction_seconds"] == 0
            # Production installer, host permissions and canonical PostgreSQL
            # ledger also cover the independent Day 7 mobster engine.
            from snowfall.services.finale_mobs import MobEngine, START as MOB_START
            mob_names = ["TheNewGuy","Frankie","Vinnie","Tommy","Jimmy","Icefinger"]
            payload = {"names":mob_names,"attacks_enabled":False}
            assert player.get("/v1/staff/mobsters").status_code == 403
            assert player.post("/v1/staff/mobsters",headers=player_headers,json=payload).status_code == 403
            assert host.post("/v1/staff/mobsters",json=payload).status_code == 403
            saved = host.post("/v1/staff/mobsters",headers=headers,json=payload)
            assert saved.status_code == 200, saved.text
            assert saved.json()["names"] == mob_names
            assert host.get("/v1/staff/mobsters").json()["attacks_enabled"] is False
            assert not MobEngine(store).view(OFFICIAL_SEASON,player_id,day2)["active"]
            class MobRng:
                def random(self):
                    return 0.0
            mob = MobEngine(store,MobRng())
            initial = mob.view(OFFICIAL_SEASON,player_id,MOB_START)
            assert len(initial["mobsters"]) == 6
            outcome = mob.act(OFFICIAL_SEASON,player_id,"throw",0,"quick","postgres-mob-hit",MOB_START)
            assert outcome["points"] == 10 and not outcome["counter"]
            assert mob.act(OFFICIAL_SEASON,player_id,"throw",0,"quick","postgres-mob-hit",MOB_START)["repeated"]
            assert mob.view(OFFICIAL_SEASON,player_id,MOB_START)["points"] == 10
            from snowfall.ops import reconcile
            assert reconcile(store,OFFICIAL_SEASON)["mobster_violations"] == 0
            Clock.current = official_event.END
            notices,_,_,_ = announcer.snapshot(reader,announcement_cfg,Clock.current)
            assert "closed" in dict(notices) and "recap-7" in dict(notices)
            assert player.post("/v1/game/ready",headers=player_headers,json={}).status_code == 403
            assert player.post("/v1/game/register",headers=player_headers,json={
                "mr_username":"WinterTester","city":"Chicago"}).status_code == 403
            assert host.get("/v1/event/status").json()["can_finalize"]
            final = host.post("/v1/staff/event",headers=headers,json={
                "action":"finalize","confirmation":"FINALIZE OFFICIAL EVENT",
                "reason":"Test fixed event finalization"})
            assert final.status_code == 200, final.text
            assert final.json()["phase"] == "finalized"
            assert player.get("/v1/ready").status_code == 200
        # Full mode must survive a restart after kickoff/finalization.
        create_registration_app(env)
        with pytest.raises(ReleaseError):
            verify_official(env)
    finally:
        with psycopg.connect(admin,autocommit=True) as root:
            root.execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=%s AND pid<>pg_backend_pid()",(OFFICIAL_DB,))
            root.execute(sql.SQL("DROP DATABASE IF EXISTS {}").format(sql.Identifier(OFFICIAL_DB)))
