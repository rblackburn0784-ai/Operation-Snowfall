"""Release acceptance checks, exclusively on synthetic temporary data."""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from test_v293_platform import FakeGame, FakeIdentity, fake_settings
from snowfall.db.store import Store
from snowfall.ops import OperationsError, adjust_personal_score, capture_final_awards, reconcile
from snowfall.platform.api import create_app
from snowfall.platform.request_limits import MAX_API_BODY
from snowfall.services.combat import CombatEngine, CombatError, DAILY_PVP_CAP

NOW = datetime(2026, 12, 1, 12, tzinfo=timezone.utc)
SEASON = "launch-test"


class AlwaysHit:
    def random(self):
        return 0.0


@pytest.fixture
def isolated_store(tmp_path):
    store = Store(tmp_path / "launch.sqlite3")
    store.initialize()
    store.ensure_season(SEASON, NOW)
    store.register(SEASON, 101, "TestLeader", "Chicago", NOW)
    store.transition(SEASON, 900, "start", NOW, "Isolated launch test")
    return store


def test_api_request_limit_and_auth_validation_do_not_echo_secrets():
    ids, shared = FakeIdentity(), FakeGame()
    app = create_app(fake_settings(), identity=ids, game=shared)
    with TestClient(app, base_url="https://snowfall.example") as client:
        secret = "private-sentinel"
        bad = client.post("/v1/auth/underworld", json={"assertion": secret})
        assert bad.status_code == 422
        assert secret not in bad.text and "input" not in bad.text
        assert bad.headers["cache-control"] == "no-store"
        response = client.post("/v1/auth/underworld", content=b"x"*(MAX_API_BODY+1))
        assert response.status_code == 413
        assert response.headers["cache-control"] == "no-store"
        response = client.post("/v1/auth/underworld",
                               content=iter([b"x"*40000, b"x"*40000]))
        assert response.status_code == 413
        assert not shared.calls and not ids.tokens
        assert client.get("/v1/health").status_code == 200
        token, csrf = ids.new_session(101)
        client.cookies.set("snowfall_session", token)
        headers = {"X-Snowfall-CSRF": csrf, "Idempotency-Key": "launch-test-action"}
        body = {"target_player_id": "202", "style": "quick"}
        assert client.post("/v1/game/throw", json=body,
                           headers={**headers,"X-Snowfall-Player":"999"}).status_code == 409
        assert client.post("/v1/game/throw", json=body).status_code == 403
        assert not shared.calls
        assert client.post("/v1/game/throw", json=body, headers=headers).status_code == 200
        assert len(shared.calls) == 1


def test_daily_pvp_cap_saturates_and_resets_without_extra_ammo_spend(isolated_store):
    store = isolated_store
    combat = CombatEngine(store, rng=AlwaysHit())
    for i in range(20):
        user = 200+i
        store.register(SEASON,user,f"Opponent{user}","Detroit",NOW)
    for i in range(20):
        t = NOW+timedelta(minutes=21*i)
        combat.ready(SEASON,200+i,t)
        result = combat.throw(SEASON,101,200+i,"power",f"launch-hit-{i}",t)
        assert result.hit
        if combat.snapshot(SEASON,101,t).today_pvp == DAILY_PVP_CAP:
            break
    else:
        pytest.fail("Failed to reach the published PvP cap")
    t += timedelta(minutes=21)
    combat.ready(SEASON,219,t)
    before = combat.snapshot(SEASON,101,t)
    with pytest.raises(CombatError,match="cap"):
        combat.throw(SEASON,101,219,"power","launch-over-cap",t)
    after = combat.snapshot(SEASON,101,t)
    assert after.snowballs == before.snowballs
    assert after.today_pvp == DAILY_PVP_CAP
    next_day = NOW+timedelta(days=1)
    assert combat.snapshot(SEASON,101,next_day).today_pvp == 0
    combat.ready(SEASON,219,next_day)
    assert combat.throw(SEASON,101,219,"power","launch-next-day",next_day).hit
    assert reconcile(store,SEASON)["ok"]


def test_prizes_filter_all_flagged_accounts_before_limiting(isolated_store):
    store = isolated_store
    # Explicit audited staff corrections seed this ranking stress fixture.
    for i in range(30):
        user = 200+i
        store.register(SEASON,user,f"Flagged{user}","Detroit",NOW)
        adjust_personal_score(store,SEASON,900,user,1,100,"Synthetic ranking fixture",
                              f"rank-{user}",NOW)
        store.review(SEASON,900,user,"flagged","Synthetic review fixture",NOW)
    for user in (101,301,302):
        if user != 101:
            store.register(SEASON,user,f"Eligible{user}","Chicago",NOW)
        adjust_personal_score(store,SEASON,900,user,1,50,"Synthetic ranking fixture",
                              f"rank-{user}",NOW)
    assert all(r[2] not in (101,301,302) for r in CombatEngine(store).leaderboard(SEASON,23))
    closed = NOW+timedelta(days=8)
    store.transition(SEASON,900,"finalize",closed,"Isolated award test")
    rows = capture_final_awards(store,SEASON,900,closed)
    assert {r["discord_user_id"] for r in rows} == {101,301,302}
    assert all(r["status"] == "pending" for r in rows)
    assert rows == capture_final_awards(store,SEASON,900,closed)


@pytest.mark.parametrize("category", ["boss","siege"])
def test_corrupt_pve_budget_blocks_final_awards(isolated_store, category):
    store = isolated_store
    with store.connect() as con:
        con.execute("""INSERT INTO score_ledger
            (season_key,day,player_id,city,category,points,source_key,created_at_utc)
            VALUES(?,?,?,?,?,?,?,?)""",
            (SEASON,1,101,"Chicago",category,51,"synthetic-corruption",NOW.isoformat()))
    report = reconcile(store,SEASON)
    assert not report["ok"] and report["pve_over_cap"][0]["category"] == category
    closed = NOW+timedelta(days=8)
    store.transition(SEASON,900,"finalize",closed,"Isolated award test")
    with pytest.raises(OperationsError,match="reconciliation"):
        capture_final_awards(store,SEASON,900,closed)
    with store.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM prize_awards").fetchone()[0] == 0
