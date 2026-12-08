"""Closed alpha policy: never run against a real database."""
import pytest

from snowfall.platform.alpha import AlphaPolicy
from snowfall.platform.staging import StagingError
from test_v293a_web import staging_env


def test_alpha_is_opt_in_and_rejects_production():
    assert not AlphaPolicy.from_env({}).enabled
    env = {**staging_env(), "SNOWFALL_CLOSED_ALPHA": "1",
           "SNOWFALL_ALPHA_INVITES_SINCE": "2026-12-08T00:00:00+00:00"}
    assert AlphaPolicy.from_env(env).enabled
    with pytest.raises(StagingError):
        AlphaPolicy.from_env({**env, "RAILWAY_ENVIRONMENT_NAME": "production"})
    with pytest.raises(ValueError, match="cutoff"):
        AlphaPolicy.from_env({**env, "SNOWFALL_ALPHA_INVITES_SINCE": ""})


def test_alpha_invites_staff_and_backup_gate():
    env = {**staging_env(), "SNOWFALL_CLOSED_ALPHA": "1",
           "SNOWFALL_ALPHA_INVITES_SINCE": "2026-12-08T00:00:00+00:00",
           "SNOWFALL_ALPHA_DISCORD_IDS": "123456789012345678"}
    policy = AlphaPolicy.from_env(env)
    assert policy.allows_discord([{"provider": "discord", "subject": "123456789012345678"}], frozenset())
    assert not policy.allows_discord([{"provider": "underworld", "subject": "123456789012345678"}], frozenset())
    assert not policy.allows_discord([{"provider": "discord", "subject": "999999999999999999"}], frozenset())
    with pytest.raises(ValueError, match="backup"):
        policy.check_lifecycle("restart")
    approved = AlphaPolicy.from_env({**env, "SNOWFALL_ALPHA_BACKUP_REFERENCE": "verified-backup-123"})
    approved.check_lifecycle("restart")
    with pytest.raises(ValueError, match="seven"):
        approved.check_lifecycle("day")


def test_alpha_http_gate_blocks_uninvited_and_prebackup_writes(monkeypatch):
    from dataclasses import replace
    from fastapi.testclient import TestClient
    from snowfall.platform.api import APISettings, create_app
    from snowfall.platform.staging_web import attach_web_ui
    from snowfall.platform.web_access import WebAccessRepository
    from test_v293a_web import DummyGame, DummyIdentity

    env = {**staging_env(), "SNOWFALL_CLOSED_ALPHA": "1",
           "SNOWFALL_ALPHA_INVITES_SINCE": "2026-12-08T00:00:00+00:00"}
    ids = DummyIdentity()
    game = DummyGame()
    cfg = replace(APISettings("postgresql://unused/db", "web-qa-2026",
                              "https://qa.example"), standalone_login=True)
    monkeypatch.setattr(WebAccessRepository, "has_alpha_account",
                        lambda self, player: player == 42)
    app = attach_web_ui(create_app(cfg, identity=ids, game=game),
                        ids, cfg, env=env, game=game)
    with TestClient(app, base_url="https://qa.example") as client:
        assert client.get("/v1/web/config").json()["closed_alpha"] is True
        assert client.get("/v1/game/me").status_code == 401
        assert client.post("/v1/auth/demo", json={
            "code": env["SNOWFALL_WEB_DEMO_ACCESS_CODE"], "slot": 1}).status_code == 403
        token, csrf = ids.new_session(77)
        client.cookies.set("snowfall_session", token)
        assert client.get("/v1/alpha/access").json()["allowed"] is False
        assert client.get("/v1/game/me").status_code == 403
        token, csrf = ids.new_session(42)
        client.cookies.set("snowfall_session", token)
        assert client.get("/v1/alpha/access").json()["allowed"] is True
        assert client.get("/v1/game/me").status_code == 200
        assert client.post("/v1/game/ready", headers={"X-Snowfall-CSRF": csrf}).status_code == 409
        assert client.post("/v1/web/alpha/feedback", json={
            "kind": "bug", "message": "Example bug", "request_id": "feedback-request-1"}).status_code == 403
        assert client.get("/v1/staff/alpha/feedback").status_code == 403


def test_logical_backup_refuses_non_qa_databases():
    from snowfall.platform.alpha_backup import validate_dsn
    for dsn in ("", "postgresql://user@host/railway", "postgresql://user@host/production"):
        with pytest.raises(ValueError):
            validate_dsn(dsn)
    validate_dsn("postgresql://user@host/snowfall_web_qa")
