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
