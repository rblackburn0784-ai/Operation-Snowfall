"""Opt-in Railway web entrypoint for isolated Operation Snowfall QA.

The live Discord process never imports this module. A staging-secret login
is permitted only in the explicitly identified staging Railway project.
"""
from __future__ import annotations

from dataclasses import asdict, replace
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit
import json
import logging
import mimetypes
import os
import re
import secrets
import time
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse, JSONResponse, HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from snowfall.db.postgres import PostgresStore
from snowfall.platform.api import APISettings, create_app
from snowfall.platform.alpha import AlphaPolicy, AlphaFeedback
from snowfall.platform.game import SharedGame
from snowfall.platform.identity import IdentityRepository
from snowfall.platform.release import BUILD_RELEASE, VERSION, WEB_RELEASE
from snowfall.platform.staging import StagingGame, prepare_web_qa, require_staging

ASSETS = Path(__file__).resolve().parent / "static"
ART = Path(__file__).resolve().parents[1] / "graphics" / "art"


def safe_streets_url(value: str) -> str:
    """Allow links to a specific Discord guild text channel, not arbitrary URLs.

    This is a read-only external link, never a Discord chat relay or bot token.
    """
    raw = (value or "").strip()
    try:
        url = urlsplit(raw)
    except ValueError:
        return ""
    if (url.scheme != "https" or url.netloc != "discord.com" or
            url.query or url.fragment or
            not re.fullmatch(r"/channels/[0-9]{15,25}/[0-9]{15,25}", url.path)):
        return ""
    return raw



class DemoLogin(BaseModel):
    code: str = Field(min_length=1, max_length=256)
    slot: int = Field(ge=1, le=3)


class StaffLabAction(BaseModel):
    action: Literal["start", "day", "pvp", "boss", "siege", "resupply", "end",
                    "configure", "arcade", "mission", "simulate_week", "reset_all"]
    day: int | None = Field(default=None, ge=1, le=7)
    reason: str = Field(min_length=8, max_length=220)
    confirmation: str = Field(default="", max_length=40)
    request_id: str = Field(min_length=16, max_length=96,
                            pattern=r"^[A-Za-z0-9_-]+$")
    session_id: str | None = Field(default=None, pattern=r"^[0-9a-f]{32}$")
    options: dict[str, str | int] = Field(default_factory=dict, max_length=8)


class StaffReviewAction(BaseModel):
    player_id: str = Field(pattern=r"^[1-9][0-9]{0,18}$")
    action: Literal["flag", "clear"]
    expected_state: Literal["self_declared", "cleared", "flagged", "disqualified"]
    confirmation: str = Field(min_length=12, max_length=40)
    reason: str = Field(min_length=12, max_length=220)
    request_id: str = Field(min_length=16, max_length=96,
                            pattern=r"^[A-Za-z0-9_-]+$")


class StaffLifecycleAction(BaseModel):
    action: Literal["restart", "day", "extend", "reset"]
    day: int | None = Field(default=None, ge=1, le=7)
    extension_days: int | None = Field(default=None, ge=1, le=7)
    reason: str = Field(min_length=8, max_length=220)
    confirmation: str = Field(min_length=1, max_length=40)
    request_id: str = Field(min_length=16, max_length=96,
                            pattern=r"^[A-Za-z0-9_-]+$")


class AlphaFeedbackBody(BaseModel):
    kind: Literal["bug", "feedback"]
    message: str = Field(min_length=5, max_length=1500)
    request_id: str = Field(pattern=r"^[A-Za-z0-9_-]{16,96}$")


class PrivateLogin(BaseModel):
    key: str = Field(pattern=r"^sf-key-[0-9a-f]{64}$")


class ActivateInvite(PrivateLogin):
    invite: str = Field(pattern=r"^sf-invite-[0-9a-f]{64}$")



class PlayerUsername(BaseModel):
    username: str = Field(min_length=3, max_length=32)


class PlayerPassword(PlayerUsername):
    password: str = Field(min_length=1, max_length=128)


class PlayerRegistration(PlayerPassword):
    invite: str = Field(pattern=r"^sf-invite-[0-9a-f]{64}$")


class PlayerPasswordChange(PlayerPassword):
    replacement: str = Field(min_length=12, max_length=128)


class StaffPasswordReset(PlayerUsername):
    confirmed: Literal[True]
    manual: bool = False


class StaffInvitationDelete(BaseModel):
    reference: str = Field(pattern=r"^[0-9a-f]{16}$")
    confirmed: Literal[True]


def attach_web_ui(app: FastAPI, identities, cfg: APISettings, *, env=None, game=None) -> FastAPI:
    """Add client UI and temporary demo logins; callable with CI fakes."""
    env = dict(os.environ if env is None else env)
    if cfg.registration_only:
        from snowfall.platform.fresh_release import verify_official
        dsn, confirmed_ids = verify_official(env,allow_started=cfg.official_game)
        if cfg.database_url != dsn or cfg.staff_discord_ids != confirmed_ids or not cfg.registration_gates:
            raise ValueError("Official registration configuration mismatch")
    else:
        if cfg.official_game:
            raise ValueError("Official game requires official runtime verification")
        require_staging(env)
    alpha = AlphaPolicy.from_env(env)
    if alpha.enabled and (not cfg.standalone_login or cfg.season_key != "web-qa-2026" or game is None):
        raise ValueError("Alpha requires isolated standalone QA")
    access_code = env.get("SNOWFALL_WEB_DEMO_ACCESS_CODE", "")
    if not cfg.registration_only and len(access_code) < 28:
        raise ValueError("WEB QA REFUSED: demo access code must be 28+ characters")
    attempts = {}
    gate = Lock()
    from snowfall.platform.staff_lab import WebStaffTestLab
    lab = WebStaffTestLab()  # Ephemeral; no access to shared Postgres resources.
    # Staff authorisation is a verified Discord OAuth subject in the explicit
    # allowlist. Gameplay eligibility is independent of staff authorisation.
    # Client-provided IDs, account names and Discord roles never grant access.
    raw_staff = env.get("SNOWFALL_WEB_STAFF_DISCORD_IDS", "").strip()
    staff_ids = frozenset(part.strip() for part in raw_staff.split(",") if part.strip())
    if len(staff_ids) > 30 or any(not re.fullmatch(r"[0-9]{15,25}", item)
                                  for item in staff_ids):
        raise ValueError("WEB QA REFUSED: invalid staff Discord ID allowlist")
    # Existing staff IDs retain organiser access and Test Lab access.
    # Shared-QA review writes require an *additional* explicit host allowlist.
    # With no host list configured, all web staff operations stay read-only.
    raw_hosts = env.get("SNOWFALL_WEB_HOST_DISCORD_IDS", "").strip()
    host_ids = frozenset(part.strip() for part in raw_hosts.split(",") if part.strip())
    if (len(host_ids) > 10 or not host_ids.issubset(staff_ids) or
            any(not re.fullmatch(r"[0-9]{15,25}", item) for item in host_ids)):
        raise ValueError("WEB QA REFUSED: host IDs must be a subset of staff IDs")

    def staff_allowed(request: Request, *, strict=False) -> bool:
        from snowfall.platform.api import COOKIE
        session = identities.session(request.cookies.get(COOKIE, ""))
        if session is None:
            if strict:
                raise HTTPException(401, "Authentication required")
            return False
        expected = request.headers.get("X-Snowfall-Player")
        if expected is not None and expected != str(session.player_id):
            raise HTTPException(409, "Account changed; sign in again")
        # Fail closed if identity lookup is not currently available.
        try:
            links = identities.links(session.player_id)
        except Exception:
            raise HTTPException(503, "Staff verification unavailable") from None
        verified_discord_staff = any(link["provider"] == "discord" and
                                     link["subject"] in staff_ids for link in links)
        allowed = bool(verified_discord_staff and
                       (cfg.registration_only or cfg.season_key == "web-qa-2026") and game is not None)
        if strict and not allowed:
            raise HTTPException(403, "Staff access required")
        return allowed

    @app.get("/v1/staff/access")
    def staff_access(request: Request, response: Response):
        response.headers["Cache-Control"] = "no-store"
        return {"allowed": staff_allowed(request)}

    @app.get("/v1/staff/control")
    def control_centre(request: Request, response: Response):
        staff_allowed(request, strict=True)
        response.headers["Cache-Control"] = "no-store"
        from snowfall.platform.control_centre import control_centre_view
        from fastapi.encoders import jsonable_encoder
        return jsonable_encoder(control_centre_view(game))


    def staff_lab_actor(request: Request, *, mutate=False) -> str:
        from snowfall.platform.api import COOKIE
        staff_allowed(request, strict=True)
        token = request.cookies.get(COOKIE, "")
        session = identities.session(token)
        if mutate:
            if not identities.csrf_ok(token, request.headers.get("X-Snowfall-CSRF", "")):
                raise HTTPException(403, "Missing or invalid staff CSRF token")
            origin = request.headers.get("origin")
            if origin is not None and origin.rstrip("/") != cfg.public_base_url.rstrip("/"):
                raise HTTPException(403, "Cross-origin staff action refused")
        # Re-derive the trusted Discord actor from server-managed identity links.
        for link in identities.links(session.player_id):
            if link["provider"] == "discord" and link["subject"] in staff_ids:
                return link["subject"]
        raise HTTPException(403, "Staff Discord identity not verified")

    if cfg.registration_gates and (len(staff_ids) != 2 or cfg.staff_discord_ids != staff_ids):
        raise ValueError("Registration Gates requires exactly two verified staff IDs")
    if cfg.registration_only:
        # Only the verified official service may install these tables.
        from snowfall.platform import prize_centre as prizes
        prizes.provision(game.store, cfg.season_key)

        if cfg.official_game:
            from snowfall.platform import official_event

            @app.get("/v1/staff/mobsters")
            def mobster_settings(request: Request, response: Response):
                actor = staff_lab_actor(request)
                if actor not in host_ids:
                    raise HTTPException(403, "Host access required")
                from snowfall.services.finale_mobs import settings, START, END
                response.headers["Cache-Control"] = "no-store"
                with game.store.connect() as con:
                    result = settings(con, cfg.season_key)
                now = datetime.now(timezone.utc)
                return {**result, "names_locked": now >= START, "closed": now >= END}

            @app.post("/v1/staff/mobsters")
            def mobster_update(body: dict, request: Request, response: Response):
                actor = staff_lab_actor(request, mutate=True)
                if actor not in host_ids:
                    raise HTTPException(403, "Host access required")
                from snowfall.services.finale_mobs import configure
                response.headers["Cache-Control"] = "no-store"
                return configure(game.store, cfg.season_key, actor, body.get("names"),
                                 body.get("attacks_enabled"), datetime.now(timezone.utc))

            @app.get("/v1/event/status")
            def official_event_status(response: Response):
                response.headers["Cache-Control"] = "no-store"
                return official_event.status(game.store,cfg.season_key)

            @app.get("/v1/staff/launch-readiness")
            def official_launch_readiness(request: Request, response: Response):
                actor = staff_lab_actor(request)
                from snowfall.platform.official_readiness import report
                try:
                    result = report(game.store,env,staff_ids,host_ids,actor=actor,
                                    wardrobe_active=wardrobe_pack is not None,assets=ASSETS)
                except Exception:
                    raise HTTPException(503,"Official readiness inspection unavailable") from None
                response.headers["Cache-Control"] = "no-store"
                return result

            @app.post("/v1/staff/event")
            def official_event_action(body: dict, request: Request, response: Response):
                actor = staff_lab_actor(request,mutate=True)
                if actor not in host_ids:
                    raise HTTPException(403,"Only an authorised event host may start or finalize")
                try:
                    result = official_event.change(game.store,cfg.season_key,actor,body)
                except ValueError as exc:
                    raise HTTPException(409,str(exc)) from None
                response.headers["Cache-Control"] = "no-store"
                return result

        @app.get("/v1/prizes")
        def public_prizes(request: Request, response: Response):
            response.headers["Cache-Control"] = "no-store"
            current = identities.session(request.cookies.get("snowfall_session", ""))
            return prizes.view(game.store, cfg.season_key, staff_ids,
                               viewer_id=current.player_id if current else None)

        @app.get("/v1/staff/prizes")
        def staff_prizes(request: Request, response: Response):
            staff_lab_actor(request)
            response.headers["Cache-Control"] = "no-store"
            return prizes.view(game.store, cfg.season_key, staff_ids, staff=True)

        @app.post("/v1/staff/prizes")
        def staff_prize_action(body: dict, request: Request, response: Response):
            actor = staff_lab_actor(request, mutate=True)
            try:
                result = prizes.change(game.store, cfg.season_key, staff_ids, actor, body)
            except prizes.PrizeError as exc:
                raise HTTPException(409, str(exc)) from None
            response.headers["Cache-Control"] = "no-store"
            return result

    if cfg.standalone_login:
        from snowfall.platform.web_access import WebAccessRepository
        from snowfall.platform.identity import IdentityError
        web_accounts = WebAccessRepository(identities, cfg.season_key, alpha_since=alpha.since)
        feedback = AlphaFeedback(identities, cfg.season_key) if alpha.enabled else None
        from snowfall.platform.player_accounts import PlayerAccounts, staff_identity
        accounts = PlayerAccounts(identities,cfg.season_key,since=alpha.since)

        def alpha_member(session):
            links = identities.links(session.player_id)
            if cfg.registration_gates:
                return staff_identity(links,staff_ids) or accounts.has_account(session.player_id)
            if alpha.allows_discord(links, staff_ids):
                return True
            return web_accounts.has_alpha_account(session.player_id)

        def require_alpha_member(request, *, mutate=False):
            token = request.cookies.get("snowfall_session", "")
            session = identities.session(token)
            if not session:
                raise HTTPException(401, "Authentication required")
            if not alpha_member(session):
                raise HTTPException(403, "Closed alpha invitation required")
            expected = request.headers.get("X-Snowfall-Player")
            if expected is not None and expected != str(session.player_id):
                raise HTTPException(409, "Account changed; sign in again")
            if mutate:
                if not identities.csrf_ok(token, request.headers.get("X-Snowfall-CSRF", "")):
                    raise HTTPException(403, "Invalid CSRF token")
                origin = request.headers.get("origin")
                if origin is not None and origin.rstrip("/") != cfg.public_base_url.rstrip("/"):
                    raise HTTPException(403, "Cross-origin action refused")
            return session

        @app.get("/v1/alpha/access")
        def alpha_access(request: Request, response: Response):
            response.headers["Cache-Control"] = "no-store"
            if not alpha.enabled:
                return {"enabled": False, "allowed": False}
            session = identities.session(request.cookies.get("snowfall_session", ""))
            return {"enabled": True, "allowed": bool(session and alpha_member(session))}

        @app.post("/v1/web/alpha/feedback")
        def submit_alpha_feedback(body: AlphaFeedbackBody, request: Request, response: Response):
            if not alpha.enabled:
                raise HTTPException(404, "Alpha is not active")
            session = require_alpha_member(request, mutate=True)
            response.headers["Cache-Control"] = "no-store"
            try:
                feedback.submit(session.player_id, body.kind, body.message, body.request_id)
            except ValueError as exc:
                raise HTTPException(409, str(exc)) from None
            return {"saved": True}

        @app.get("/v1/staff/alpha/feedback")
        def read_alpha_feedback(request: Request, response: Response):
            staff_lab_actor(request)
            if not alpha.enabled:
                raise HTTPException(404, "Alpha is not active")
            response.headers["Cache-Control"] = "no-store"
            return feedback.summary(alpha.since)

        @app.middleware("http")
        async def signed_in_game_data(request: Request, call_next):
            path = request.url.path
            game_route = False
            if cfg.registration_only and path.startswith("/v1/"):
                allowed = {
                    ("GET","/v1/health"),("GET","/v1/ready"),("GET","/v1/web/config"),
                    ("GET","/v1/auth/session"),("POST","/v1/auth/logout"),
                    ("POST","/v1/auth/discord/start"),("GET","/v1/auth/discord/callback"),
                    ("POST","/v1/auth/player/register"),("POST","/v1/auth/player/login"),
                    ("POST","/v1/auth/player/forgot"),("POST","/v1/auth/player/change-temporary"),
                    ("GET","/v1/game/me"),("POST","/v1/game/register"),
                    ("GET","/v1/staff/access"),("GET","/v1/staff/registration-status"),
                    ("GET","/v1/staff/registration-directory"),
                    ("POST","/v1/staff/invitations"),("POST","/v1/staff/invitations/delete"),
                     ("GET","/v1/staff/password-requests"),
                    ("POST","/v1/staff/password-reset"),
                    ("GET","/v1/prizes"),("GET","/v1/staff/prizes"),("POST","/v1/staff/prizes"),
                }
                if cfg.official_game:
                    allowed.update({("GET","/v1/event/status"),("POST","/v1/staff/event"),
                                    ("GET","/v1/staff/launch-readiness"),("GET","/v1/staff/control"),
                                    ("GET","/v1/staff/mobsters"),("POST","/v1/staff/mobsters"),
                                    ("GET","/v1/staff/role"),("GET","/v1/staff/players"),
                                    ("POST","/v1/staff/players/review")})
                    if request.method == "GET" and re.fullmatch(r"/v1/staff/players/[1-9][0-9]{0,18}",path):
                        allowed.add(("GET",path))
                game_route = cfg.official_game and (
                    path.startswith("/v1/game/") or
                    (request.method == "GET" and path in (
                        "/v1/web/boss","/v1/web/territory","/v1/web/community","/v1/web/wire")))
                if (request.method,path) not in allowed and not game_route:
                    return JSONResponse({"detail":"Only pre-event registration is open"},
                                        status_code=403,headers={"Cache-Control":"no-store"})
                if cfg.official_game and request.method == "POST" and path in (
                        "/v1/game/register","/v1/auth/player/register","/v1/staff/invitations"):
                    from snowfall.platform.official_event import END
                    if datetime.now(timezone.utc) >= END:
                        return JSONResponse({"detail":"Official registration is closed"},status_code=403)
                if path == "/v1/ready":
                    try:
                        from snowfall.platform.fresh_release import verify_official
                        verify_official(env,allow_started=cfg.official_game)
                    except Exception:
                        return JSONResponse({"detail":"Official registration not ready"},
                                            status_code=503,headers={"Cache-Control":"no-store"})
            if cfg.registration_gates and (path.startswith(("/v1/auth/private/", "/v1/auth/underworld", "/v1/auth/discord/discard/")) or path == "/v1/auth/demo"):
                return JSONResponse({"detail":"Use the invitation-based player login"},status_code=403,
                                    headers={"Cache-Control":"no-store"})
            if path.startswith(("/v1/game/", "/v1/verification/")) or (path.startswith("/v1/web/") and path != "/v1/web/config"):
                try:
                    current = identities.session(request.cookies.get("snowfall_session", ""))
                except Exception:
                    return JSONResponse({"detail": "Sign-in verification unavailable"}, status_code=503,
                                        headers={"Cache-Control": "no-store"})
                if not current:
                    return JSONResponse({"detail": "Authentication required"}, status_code=401,
                                        headers={"Cache-Control": "no-store"})
                if alpha.enabled or cfg.registration_gates:
                    try:
                        permitted = alpha_member(current)
                    except Exception:
                        return JSONResponse({"detail": "Invitation verification unavailable"}, status_code=503,
                                            headers={"Cache-Control": "no-store"})
                    if not permitted:
                        return JSONResponse({"detail": "Closed alpha invitation required"}, status_code=403,
                                            headers={"Cache-Control": "no-store"})
                    # Invited players may use all regular gameplay routes. The
                    # backup gate belongs to destructive staff lifecycle actions.
            if cfg.official_game and game_route:
                event = game.store.season(cfg.season_key)
                phase = event.phase(datetime.now(timezone.utc))
                registration_route = path in ("/v1/game/me","/v1/game/register")
                if not registration_route:
                    if event.started_at is None or phase == "ready" or (request.method != "GET" and phase != "live"):
                        return JSONResponse({"detail":"The official playing window is not open"},
                                            status_code=403,headers={"Cache-Control":"no-store"})
                    if game.store.get_player(cfg.season_key,current.player_id) is None:
                        return JSONResponse({"detail":"Register your character first"},
                                            status_code=403,headers={"Cache-Control":"no-store"})
                elif path == "/v1/game/register" and phase in ("closed","finalized"):
                    return JSONResponse({"detail":"Registration is closed"},status_code=403)
            return await call_next(request)

        def private_login_guard(request, username=None):
            origin = request.headers.get("origin")
            if origin is not None and origin.rstrip("/") != cfg.public_base_url.rstrip("/"):
                raise HTTPException(403, "Cross-origin login refused")
            if identities.session(request.cookies.get("snowfall_session", "")):
                raise HTTPException(409, "Sign out before changing accounts")
            host = "private:" + (request.client.host if request.client else "unknown")
            if username is not None:
                # Password mode limits both the connection and account;
                # a shared Railway ingress must not impose the legacy
                # 12-attempt limit on the entire player population.
                from snowfall.platform.identity import digest
                account_key = "password:" + digest(username.lower())
                now = time.monotonic()
                with gate:
                    for expired in [k for k, (_, end) in attempts.items() if end <= now]:
                        attempts.pop(expired,None)
                    if len(attempts) >= 4094:
                        raise HTTPException(429, "Too many attempts; try again later")
                    for key,limit in ((host,120),(account_key,12)):
                        count,until = attempts.get(key,(0,now+600))
                        if count >= limit:
                            raise HTTPException(429, "Too many attempts; try again later")
                        attempts[key] = (count+1,until)
                return account_key
            now = time.monotonic()
            with gate:
                for expired in [k for k, (_, end) in attempts.items() if end <= now]:
                    attempts.pop(expired, None)
                if host not in attempts and len(attempts) >= 4096:
                    raise HTTPException(429, "Too many attempts; try again later")
                count, until = attempts.get(host, (0, now + 600))
                if count >= 12:
                    raise HTTPException(429, "Too many attempts; try again later")
                attempts[host] = (count + 1, until)
            return host

        def private_session(player_id, response, host):
            token, csrf = identities.new_session(player_id)
            response.set_cookie("snowfall_session", token, httponly=True, secure=cfg.cookie_secure,
                                samesite="lax", max_age=12 * 3600, path="/")
            with gate:
                attempts.pop(host, None)
            return {"authenticated": True, "player_id": str(player_id), "csrf": csrf}

        @app.post("/v1/auth/private/activate")
        def activate_private(body: ActivateInvite, request: Request, response: Response):
            host = private_login_guard(request)
            try:
                principal = web_accounts.redeem(body.invite, body.key)
            except IdentityError:
                raise HTTPException(401, "Invalid or expired invitation. If already activated, use your saved key.") from None
            return private_session(principal, response, host)

        @app.post("/v1/auth/private/login")
        def private_login(body: PrivateLogin, request: Request, response: Response):
            host = private_login_guard(request)
            try:
                principal = web_accounts.authenticate(body.key)
            except IdentityError:
                raise HTTPException(401, "Invalid private access key") from None
            return private_session(principal, response, host)


        def require_registration_gates():
            if not cfg.registration_gates:
                raise HTTPException(404, "Player registration mode is not active")

        def password_session(result, response, host):
            if result is None:
                return {"password_change_required": True}
            player, token, csrf = result
            response.set_cookie("snowfall_session", token, httponly=True, secure=cfg.cookie_secure,
                                samesite="lax", max_age=12*3600, path="/")
            with gate:
                attempts.pop(host,None)
            return {"authenticated": True, "player_id": str(player), "csrf": csrf}

        @app.post("/v1/auth/player/register")
        def player_register(body: PlayerRegistration, request: Request, response: Response):
            require_registration_gates()
            host = private_login_guard(request,body.username)
            return password_session(accounts.register(body.invite,body.username,body.password),
                                    response,host)

        @app.post("/v1/auth/player/login")
        def player_login(body: PlayerPassword, request: Request, response: Response):
            require_registration_gates()
            host = private_login_guard(request,body.username)
            return password_session(accounts.login(body.username,body.password),response,host)

        @app.post("/v1/auth/player/change-temporary")
        def player_change(body: PlayerPasswordChange, request: Request, response: Response):
            require_registration_gates()
            host = private_login_guard(request,body.username)
            return password_session(accounts.login(body.username,body.password,body.replacement),
                                    response,host)

        @app.post("/v1/auth/player/forgot")
        def player_forgot(body: PlayerUsername, request: Request):
            require_registration_gates()
            private_login_guard(request,body.username)
            accounts.request_reset(body.username)
            return {"message":"If this account exists, staff have received a recovery request."}

        @app.get("/v1/staff/password-requests")
        def password_requests(request: Request):
            require_registration_gates()
            staff_lab_actor(request)
            return {"requests":accounts.pending()}

        @app.post("/v1/staff/password-reset")
        def password_reset(body: StaffPasswordReset, request: Request, response: Response):
            require_registration_gates()
            actor = staff_lab_actor(request,mutate=True)
            if body.manual and not cfg.registration_only:
                raise HTTPException(403, "Manual reset is only available in official Account Administration")
            temporary = accounts.reset(body.username,actor,manual=body.manual)
            response.headers["Cache-Control"] = "no-store"
            return {"temporary_password":temporary,"expires_in_hours":24}

        @app.get("/v1/staff/registration-status")
        def registration_status(request: Request):
            if not cfg.registration_only:
                raise HTTPException(404,"Official registration only")
            actor = staff_lab_actor(request)
            with identities._connect() as con:
                players = con.execute("SELECT COUNT(*) FROM players WHERE season_key=%s",
                                      (cfg.season_key,)).fetchone()[0]
                count = con.execute("SELECT COUNT(*) FROM snowfall_password_accounts WHERE season_key=%s",
                                    (cfg.season_key,)).fetchone()[0]
                invitations = con.execute("""SELECT COUNT(*) FROM snowfall_web_invites
                    WHERE season_key=%s AND redeemed_at IS NULL AND expires_at>now()""",
                    (cfg.season_key,)).fetchone()[0]
            return {"scope":"OFFICIAL_REGISTRATION_ONLY","players":players,
                    "can_manage_event":cfg.official_game and actor in host_ids,
                    "accounts":count,"outstanding_invites":invitations,
                    "pending_recovery":len(accounts.pending()),
                    "event_started":game.store.season(cfg.season_key).started_at is not None}

        @app.get("/v1/staff/registration-directory")
        def registration_directory(request: Request, response: Response):
            if not cfg.registration_only:
                raise HTTPException(404, "Official registration only")
            actor = staff_lab_actor(request)
            from snowfall.platform.registration_directory import directory
            response.headers["Cache-Control"] = "no-store"
            return directory(identities,cfg.season_key,staff_ids,actor)

        @app.post("/v1/staff/invitations")
        def create_invitation(request: Request, response: Response):
            actor = staff_lab_actor(request, mutate=True)
            if actor not in host_ids and not cfg.registration_gates:
                raise HTTPException(403, "Only an authorised host may issue invitations")
            try:
                token, expiry = web_accounts.issue(actor)
            except IdentityError as exc:
                raise HTTPException(409, str(exc)) from None
            response.headers["Cache-Control"] = "no-store"
            from snowfall.platform.identity import digest
            return {"url": cfg.public_base_url + "/#invite=" + token, "expires_at": expiry.isoformat(),
                    "reference": digest(token)[:16]}

        @app.post("/v1/staff/invitations/delete")
        def delete_invitation(body: StaffInvitationDelete, request: Request, response: Response):
            require_registration_gates()
            if not cfg.registration_only:
                raise HTTPException(404, "Official registration only")
            actor = staff_lab_actor(request, mutate=True)
            try:
                web_accounts.delete_unused(body.reference)
            except IdentityError as exc:
                raise HTTPException(409, str(exc)) from None
            logging.getLogger(__name__).info("Unused invitation deleted: reference=%s actor=%s",
                                             body.reference, actor)
            response.headers["Cache-Control"] = "no-store"
            return {"deleted": True, "reference": body.reference}

    @app.get("/v1/staff/role")
    def staff_role_status(request: Request, response: Response):
        actor = staff_lab_actor(request)
        response.headers["Cache-Control"] = "no-store"
        return {"scope": "OFFICIAL_EVENT_STAFF" if cfg.official_game else "ISOLATED_QA_ONLY",
                "role": "host" if actor in host_ids else "organiser",
                "can_review": actor in host_ids,
                "can_edit_scores": False, "can_pay_prizes": False,
                "can_reset_event": not cfg.registration_only and actor in host_ids,
                "can_manage_qa_event": not cfg.registration_only and actor in host_ids}

    @app.post("/v1/staff/lifecycle")
    def staff_lifecycle(body: StaffLifecycleAction, request: Request, response: Response):
        if cfg.registration_only:
            raise HTTPException(403, "QA lifecycle is unavailable in production")
        actor = staff_lab_actor(request, mutate=True)
        if actor not in host_ids:
            raise HTTPException(403, "Only explicitly authorised hosts can manage shared QA")
        if alpha.enabled:
            try:
                alpha.check_lifecycle(body.action)
            except ValueError as exc:
                raise HTTPException(409, str(exc)) from None
        from snowfall.platform.qa_lifecycle import apply_qa_lifecycle
        response.headers["Cache-Control"] = "no-store"
        try:
            return apply_qa_lifecycle(
                game, actor_id=int(actor), action=body.action,
                confirmation=body.confirmation, reason=body.reason,
                request_id=body.request_id, day=body.day,
                extension_days=body.extension_days)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc

    @app.get("/v1/staff/players")
    def staff_player_search(request: Request, response: Response,
                            q: str = Query(default="", max_length=60),
                            city: str = Query(default="all", max_length=50),
                            state: str = Query(default="all", max_length=20),
                            page: int = Query(default=1, ge=1, le=100)):
        staff_lab_actor(request)
        from snowfall.platform.staff_operations import player_directory
        response.headers["Cache-Control"] = "no-store"
        try:
            return player_directory(game, query=q, city=city, state=state, page=page)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc

    @app.get("/v1/staff/players/{player_id}")
    def staff_player_details(player_id: str, request: Request, response: Response):
        staff_lab_actor(request)
        if not re.fullmatch(r"[1-9][0-9]{0,18}", player_id):
            raise HTTPException(400, "Invalid QA player ID")
        from snowfall.platform.staff_operations import player_dossier
        response.headers["Cache-Control"] = "no-store"
        try:
            return player_dossier(game, int(player_id))
        except ValueError as exc:
            raise HTTPException(404, str(exc)) from exc

    @app.post("/v1/staff/players/review")
    def staff_review_player(body: StaffReviewAction, request: Request,
                            response: Response):
        actor = staff_lab_actor(request, mutate=True)
        if actor not in host_ids:
            raise HTTPException(403, "Only explicitly authorised hosts can review players")
        from snowfall.platform.staff_operations import apply_player_review
        response.headers["Cache-Control"] = "no-store"
        try:
            return apply_player_review(
                game, actor_id=int(actor), player_id=int(body.player_id),
                action=body.action, expected_state=body.expected_state,
                confirmation=body.confirmation, reason=body.reason,
                request_id=body.request_id)
        except ValueError as exc:
            raise HTTPException(409, str(exc)) from exc

    @app.get("/v1/staff/lab")
    def lab_status(request: Request, response: Response):
        if cfg.registration_only:
            raise HTTPException(403, "QA Test Lab is unavailable in production")
        actor = staff_lab_actor(request)
        response.headers["Cache-Control"] = "no-store"
        return lab.snapshot(actor)

    @app.post("/v1/staff/lab/action")
    def lab_action(body: StaffLabAction, request: Request, response: Response):
        if cfg.registration_only:
            raise HTTPException(403, "QA Test Lab is unavailable in production")
        actor = staff_lab_actor(request, mutate=True)
        response.headers["Cache-Control"] = "no-store"
        # All operations run against a disposable per-staff SQLite file.
        # Not a bot control relay and never a command against shared QA.
        return lab.act(actor, body.action, body.day, body.reason,
                       body.confirmation, body.request_id, body.session_id,
                       options=body.options)

    @app.get("/v1/web/config")
    def config():
        from snowfall.services.combat import ATTACKS, DAILY_PVP_CAP
        from snowfall.services.economy import ITEM_COSTS, ITEM_CAPS
        from snowfall.services.world import BOSS_LIMIT, SIEGE_LIMIT, BOSS_CAP, SIEGE_CAP
        from snowfall.services.territory import schedule_for_day
        return {
            "version": VERSION, "build_release": BUILD_RELEASE, "staging": not cfg.registration_only,
            "registration_only": cfg.registration_only and not cfg.official_game,
            "official_game": cfg.official_game,
            "prize_centre": cfg.registration_only,
            "branding": {"banner": (ASSETS / "snowfall-site-banner.webp").is_file(),
                         "icon": (ASSETS / "snowfall-site-icon.webp").is_file(),
                         "title": (ASSETS / "snowfall-title.png").is_file(),
                         "city_header": (ASSETS / "snowfall-header-city.webp").is_file(),
                         "wallpaper": (ASSETS / "snowfall-city-wallpaper.webp").is_file(),
                         "wire_template": (ASSETS / "snowfall-wire-frontpage.webp").is_file()},
            "web_artwork_version": WEB_RELEASE,
            "interactive_arcade_enabled": env.get("SNOWFALL_ARCADE_V299_ENABLED", "") == "1",
            "gallery_v299a_enabled": env.get("SNOWFALL_ARCADE_V299A_ENABLED", "") == "1",
            "safe_v299b_enabled": env.get("SNOWFALL_ARCADE_V299B_ENABLED", "") == "1",
            "snowman_v299c_enabled": env.get("SNOWFALL_ARCADE_V299C_ENABLED", "") == "1",
            "catch_v299d_enabled": env.get("SNOWFALL_ARCADE_V299D_ENABLED", "") == "1",
            "trivia_v299e_enabled": env.get("SNOWFALL_ARCADE_V299E_ENABLED", "") == "1",
            "hub_v299f_enabled": env.get("SNOWFALL_ARCADE_V299F_ENABLED", "") == "1",
            "season": cfg.season_key,
            "demo_enabled": not alpha.enabled and not cfg.registration_gates,
            "registration_gates": cfg.registration_gates,
            "closed_alpha": alpha.enabled,
            "alpha_backup_recorded": bool(alpha.backup_reference),
            "underworld_url": "" if cfg.standalone_login else cfg.underworld_origin,
            "standalone_login": cfg.standalone_login,
            "rival_schedule": {day: schedule_for_day(day) for day in range(1, 8)},
            "play_rules": {"pvp_cap": DAILY_PVP_CAP, "boss_limit": BOSS_LIMIT,
                           "siege_limit": SIEGE_LIMIT, "boss_cap": BOSS_CAP,
                           "siege_cap": SIEGE_CAP, "styles": ATTACKS,
                           "craft_costs": ITEM_COSTS, "item_caps": ITEM_CAPS},
            "discord_oauth": bool(cfg.discord_client_id),
            "underworld_assertions": bool(cfg.underworld_secret) and not cfg.standalone_login,
            "streets_url": safe_streets_url(env.get("SNOWFALL_DISCORD_STREETS_URL", "")),
        }

    @app.get("/v1/web/boss")
    def boss_visual_status(response: Response):
        from snowfall.platform.boss_visuals import current_boss
        if game is None:
            raise HTTPException(503, "Boss visual status unavailable")
        response.headers["Cache-Control"] = "no-store"
        return current_boss(game)

    @app.get("/v1/web/territory")
    def territory_status(response: Response, day: int | None = Query(default=None, ge=1, le=7)):
        from snowfall.services.territory import TerritoryEngine, TerritoryError
        if game is None:
            raise HTTPException(503, "City Wars unavailable")
        try:
            board = TerritoryEngine(game.store).public_board(
                game.season, datetime.now(timezone.utc), day=day)
        except TerritoryError as exc:
            raise HTTPException(400, str(exc)) from exc
        response.headers["Cache-Control"] = "no-store"
        return {"day": board.day, "current_day": board.current_day, "phase": board.phase,
                "banners": [asdict(b) for b in board.banners],
                "matches": [asdict(m) for m in board.matches],
                "districts": [asdict(d) for d in board.districts],
                "honorary_only": True}

    @app.get("/v1/web/community")
    def community_status(response: Response):
        from snowfall.platform.community_view import community_view
        if game is None:
            raise HTTPException(503, "Community feed unavailable")
        response.headers["Cache-Control"] = "no-store"
        return community_view(game)

    @app.get("/v1/web/wire")
    def wire_status(response: Response, day: int | None = Query(default=None, ge=1, le=7)):
        from snowfall.platform.wire_view import wire_view
        from snowfall.services.wire import WireError
        if game is None:
            raise HTTPException(503, "Snowfall Wire unavailable")
        try:
            result = wire_view(game, day=day)
        except WireError as exc:
            raise HTTPException(400, str(exc)) from exc
        response.headers["Cache-Control"] = "no-store"
        return result

    @app.post("/v1/auth/demo")
    def demo_login(body: DemoLogin, request: Request, response: Response):
        # This route must never be present in the production web application.
        if alpha.enabled:
            raise HTTPException(403, "Demo login disabled during closed alpha")
        host = request.client.host if request.client else "unknown"
        now = time.monotonic()
        with gate:
            # Bound transient unauthenticated rate-limit state without evicting
            # active blocked clients. Never trust arbitrary forwarded IP headers.
            for expired in [key for key, (_, end) in attempts.items() if end <= now]:
                attempts.pop(expired, None)
            if host not in attempts and len(attempts) >= 4096:
                raise HTTPException(429, "Too many attempts; try again later")
            count, until = attempts.get(host, (0, now + 600))
            if until < now:
                count, until = 0, now + 600
            if count >= 6:
                raise HTTPException(429, "Too many attempts; try again later")
            if not secrets.compare_digest(body.code, access_code):
                attempts[host] = (count + 1, until)
                raise HTTPException(401, "Invalid staging access code")
            attempts.pop(host, None)
        # Test-only fictitious Underworld identities — never real account IDs.
        slot = body.slot
        expiry = datetime.now(timezone.utc) + timedelta(minutes=1)
        player = identities.resolve_underworld(
            f"web-qa-account-{slot}", f"web-qa-character-{slot}",
            secrets.token_urlsafe(24), expiry,
        )
        token, csrf = identities.new_session(player)
        response.set_cookie(
            "snowfall_session", token, httponly=True, secure=cfg.cookie_secure,
            samesite="lax", max_age=12 * 3600, path="/",
        )
        return {"authenticated": True, "player_id": str(player), "csrf": csrf,
                "demo_slot": slot}

    # Reuse the artwork already bundled with the existing Discord bot. Mount
    # only the public art directory; no user data or game-write endpoint.
    # Slim Linux images may omit the system WebP MIME mapping. Register it
    # explicitly so both the original art and new branding decode in browsers.
    mimetypes.add_type("image/webp", ".webp", strict=True)
    # The configured, verified R2 archive is fetched once at startup.
    # Same-origin delivery preserves the existing CSP and needs no bucket CORS.
    from snowfall.graphics.cinematic_wardrobe import ENV_KEY, PREFIX, load_pack, apply_portrait_names
    wardrobe_pack = load_pack(env.get(ENV_KEY, "").strip())
    apply_portrait_names(wardrobe_pack)
    if wardrobe_pack is not None:
        app.mount(PREFIX, StaticFiles(directory=str(wardrobe_pack.root)), name="cinematic-wardrobe")

    @app.get("/cinematic-wardrobe-config.js", include_in_schema=False)
    def cinematic_wardrobe_config():
        config = wardrobe_pack.config if wardrobe_pack is not None else None
        return Response("globalThis.SNOWFALL_CINEMATIC_WARDROBE = " + json.dumps(config, ensure_ascii=True) + ";",
                        media_type="application/javascript", headers={"Cache-Control": "no-store"})

    @app.get("/v1/staff/wardrobe/contact-sheet", include_in_schema=False)
    def wardrobe_contact_sheet(request: Request, item: str = Query(max_length=60),
                               frame: Literal["ice_frame", "gold_frame", "holly_frame"] = "ice_frame"):
        staff_lab_actor(request)
        if wardrobe_pack is None:
            raise HTTPException(503, "Cinematic wardrobe archive unavailable")
        from snowfall.graphics.wardrobe_contact_sheet import contact_sheet
        try:
            data = contact_sheet(wardrobe_pack, ART / "v290", item, frame)
        except ValueError:
            raise HTTPException(400, "Unknown wardrobe item or frame") from None
        return Response(data, media_type="image/png", headers={"Cache-Control": "no-store"})

    @app.get("/wardrobe-assets/status", include_in_schema=False)
    def wardrobe_assets_status():
        return {"release": "2.9.12c4", "calibration_release": "2.9.16-ALPHA2g", "active": wardrobe_pack is not None,
                "configured": bool(env.get(ENV_KEY, "").strip()),
                "source": "r2-pack" if wardrobe_pack is not None else "bundled",
                "images": 124 if wardrobe_pack is not None else 0}

    app.mount("/art", StaticFiles(directory=str(ART)), name="snowfall-art")
    app.mount("/static", StaticFiles(directory=str(ASSETS)), name="snowfall-static")

    @app.get("/favicon.ico", include_in_schema=False)
    def favicon():
        icon = ASSETS / "snowfall-site-icon.webp"
        if icon.is_file():
            return FileResponse(icon, media_type="image/webp")
        return FileResponse(ASSETS / "favicon.svg", media_type="image/svg+xml")

    if cfg.official_game:
        @app.get("/game")
        def official_game_page(request: Request):
            current = identities.session(request.cookies.get("snowfall_session",""))
            staff = bool(current and staff_identity(identities.links(current.player_id),staff_ids))
            if (current is None or (not staff and (not accounts.has_account(current.player_id) or
                    game.store.get_player(cfg.season_key,current.player_id) is None)) or
                    game.store.season(cfg.season_key).phase(datetime.now(timezone.utc)) not in ("live","closed","finalized")):
                return RedirectResponse("/",status_code=303,headers={"Cache-Control":"no-store"})
            from snowfall.platform.official_event import official_shell
            return HTMLResponse(official_shell((ASSETS/"index.html").read_text(encoding="utf-8")),
                                headers={"Cache-Control":"no-store"})

    @app.get("/")
    def index():
        response = FileResponse(ASSETS / ("registration.html" if cfg.registration_only else "index.html"), media_type="text/html")
        response.headers["Cache-Control"] = "no-store"
        return response

    return app


def create_staging_app(env=None) -> FastAPI:
    env = dict(os.environ if env is None else env)
    require_staging(env)
    # The bot activates this same art registry at startup. The web process
    # otherwise would not reliably register the original female portrait keys.
    from snowfall.graphics import snowverhaul
    snowverhaul.activate()
    cfg = APISettings.from_env(env)
    qa_url = prepare_web_qa(env)
    registration_gates = env.get("SNOWFALL_REGISTRATION_GATES") == "1"
    staff_ids = frozenset(x.strip() for x in env.get("SNOWFALL_WEB_STAFF_DISCORD_IDS","").split(",") if x.strip())
    cfg = replace(cfg, database_url=qa_url, standalone_login=True,
                  registration_gates=registration_gates,staff_discord_ids=staff_ids)
    identities = IdentityRepository(qa_url)
    from snowfall.platform.web_access import WebAccessRepository
    WebAccessRepository(identities, cfg.season_key).provision()
    if cfg.registration_gates:
        from snowfall.platform.player_accounts import PlayerAccounts
        PlayerAccounts(identities,cfg.season_key).provision()
    store = PostgresStore(qa_url, practice_root=Path.cwd())
    alpha = AlphaPolicy.from_env(env)
    if alpha.enabled:
        AlphaFeedback(identities, cfg.season_key).provision()
    shared = StagingGame(SharedGame(store, cfg.season_key), alpha=alpha.enabled)
    # v2.9.9h: enabled QA-only modes must not serve a half-migrated database.
    # Explicit migration remains manual; this check never installs tables.
    from snowfall.platform.arcade_readiness import require_arcade_schema
    require_arcade_schema(qa_url, env=env)
    # An aggregate, isolated-QA-only check. Never expose DSNs, player names,
    # IDs or exceptions. Keep readiness independent from audit reporting.
    from snowfall.platform.launch_audit import audit_qa_database

    logger = logging.getLogger(__name__)
    try:
        result = audit_qa_database(qa_url)
        logger.warning("QA_RELEASE_AUDIT %s", json.dumps({
            key: result[key] for key in (
                "scope", "season", "status", "linked_registered_players",
                "orphan_resources", "bad_resources", "prize_awards",
                "blockers", "warnings",
            )
        }, sort_keys=True))
    except Exception:
        logger.error("QA_RELEASE_AUDIT unavailable; no credentials logged")
    return attach_web_ui(create_app(cfg, identity=identities, game=shared),
                         identities, cfg, env=env, game=shared)


def main():
    import uvicorn
    app = create_staging_app()
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8080")),
                proxy_headers=False, server_header=False)


if __name__ == "__main__":
    main()
