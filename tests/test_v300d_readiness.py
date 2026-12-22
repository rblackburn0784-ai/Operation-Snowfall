from datetime import datetime, timezone

from snowfall.platform.official_readiness import backup_age


def test_backup_reference_is_timestamp_not_restore_proof():
    now = datetime(2026,12,22,18,0,tzinfo=timezone.utc)
    assert backup_age("official-20261222T160840157649Z",now)==111
    assert backup_age("ci-synthetic-only",now) is None
    assert backup_age("official-20261223T160840157649Z",now) is None
    assert backup_age("official-20260230T160840157649Z",now) is None
