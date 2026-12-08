"""Production preparation: recovery rehearsals on disposable synthetic data only."""
from datetime import datetime, timezone

import pytest

from snowfall.db.store import DB_VERSION, Store
from snowfall.ops import (
    OperationsError, backup_sqlite, check_backup, reconcile, restore_sqlite,
)

NOW = datetime(2026, 12, 1, 12, tzinfo=timezone.utc)
SEASON = "recovery-rehearsal"


def snapshot(store):
    with store.connect() as con:
        return {
            "version": con.execute("PRAGMA user_version").fetchone()[0],
            "players": [tuple(row) for row in con.execute(
                "SELECT * FROM players ORDER BY id")],
            "ledger": [tuple(row) for row in con.execute(
                "SELECT * FROM score_ledger ORDER BY id")],
            "resources": [tuple(row) for row in con.execute(
                "SELECT * FROM player_resources ORDER BY discord_user_id")],
            "integrity": con.execute("PRAGMA integrity_check").fetchone()[0],
        }


@pytest.fixture
def synthetic_store(tmp_path):
    store = Store(tmp_path / "synthetic.sqlite3")
    store.initialize()
    store.ensure_season(SEASON, NOW)
    store.register(SEASON, 101, "Synthetic Player", "Chicago", NOW)
    return store


def test_restore_isolated_snapshot_preserves_game_records(synthetic_store, tmp_path):
    original = synthetic_store
    expected = snapshot(original)
    backup = backup_sqlite(original.path, tmp_path / "backups")
    check_backup(backup)
    destination = tmp_path / "restored.sqlite3"
    restore_sqlite(backup, destination, confirmation="RESTORE")
    restored = Store(destination)
    assert snapshot(restored) == expected == snapshot(original)
    assert expected["version"] == DB_VERSION
    assert expected["integrity"] == "ok"
    assert len(expected["players"]) == 1
    assert reconcile(restored, SEASON)["ok"]


def test_corrupt_backup_and_unconfirmed_restore_fail_closed(synthetic_store, tmp_path):
    backup = backup_sqlite(synthetic_store.path, tmp_path / "backups")
    destination = tmp_path / "restored.sqlite3"
    before = snapshot(synthetic_store)
    with pytest.raises(OperationsError, match="Restore refused"):
        restore_sqlite(backup, destination, confirmation="")
    with backup.open("ab") as stream:
        stream.write(b"synthetic-corruption")
    with pytest.raises(OperationsError, match="checksum"):
        restore_sqlite(backup, destination, confirmation="RESTORE")
    assert not destination.exists()
    assert snapshot(synthetic_store) == before
