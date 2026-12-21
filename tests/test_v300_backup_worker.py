from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import pytest


spec = spec_from_file_location("official_backup", Path(__file__).resolve().parents[1] / "scripts/official_backup.py")
backup = module_from_spec(spec)
spec.loader.exec_module(backup)


def config():
    return {
        "RAILWAY_ENVIRONMENT_NAME": "production",
        "RAILWAY_PROJECT_ID": "example-official-project",
        "RAILWAY_ENVIRONMENT_ID": "example-official-environment",
        "SNOWFALL_BACKUP_PROJECT_ID": "example-official-project",
        "SNOWFALL_BACKUP_ENVIRONMENT_ID": "example-official-environment",
        "SNOWFALL_BACKUP_WEB_SERVICE_ID": "example-official-web",
        "SNOWFALL_BACKUP_CONFIRM": "BACKUP_OFFICIAL_ONLY",
        "PATH": "/usr/bin",
        "SNOWFALL_BACKUP_DSN": "postgresql://example:example@postgres.railway.internal:5432/snowfall_official_2026",
    }


def test_backup_scope_is_official_private_only():
    env = config()
    source, marker = backup.source_environment(env)
    assert source["PGDATABASE"] == backup.DB
    assert source["PGHOST"] == "postgres.railway.internal"
    assert marker.endswith("|snowfall-2026")
    for patch in (
        {"RAILWAY_ENVIRONMENT_NAME": "staging"},
        {"SNOWFALL_BACKUP_PROJECT_ID": "wrong-project"},
        {"SNOWFALL_BACKUP_CONFIRM": ""},
        {"SNOWFALL_BACKUP_DSN": env["SNOWFALL_BACKUP_DSN"].replace("snowfall_official_2026", "snowfall_web_qa")},
        {"SNOWFALL_BACKUP_DSN": env["SNOWFALL_BACKUP_DSN"].replace("postgres.railway.internal", "public.example")},
    ):
        with pytest.raises(ValueError):
            backup.source_environment({**env, **patch})


def test_backup_marker_fails_closed(monkeypatch):
    monkeypatch.setattr(backup, "query", lambda sql, env: "unexpected")
    with pytest.raises(ValueError, match="marker"):
        backup.verify({}, "expected")
