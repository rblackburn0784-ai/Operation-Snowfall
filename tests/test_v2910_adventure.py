"""Adventure state, puzzles, isolation, reset and API validation."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from snowfall.db.store import Store
from snowfall.platform.adventure import adventure_action, adventure_view
from snowfall.platform.qa_lifecycle import apply_qa_lifecycle, CONFIRMATIONS, QA_SEASON

NOW = datetime(2026, 11, 27, 12, tzinfo=timezone.utc)


@pytest.fixture
def game(tmp_path):
    store = Store(tmp_path / "qa.sqlite3")
    store.initialize()
    store.ensure_season(QA_SEASON, NOW)
    for player, name in ((101, "Detective"), (102, "Courier")):
        store.register(QA_SEASON, player, name, "Chicago", NOW)
    store.transition(QA_SEASON, 900, "start", NOW, "QA test")
    return SimpleNamespace(store=store, season=QA_SEASON)


def view(game, user=101, now=NOW):
    return adventure_view(game.store, game.season, user, now)


def move(game, a, action, target, user=101, now=NOW, request=None):
    return adventure_action(game.store, game.season, user, now, day=a["day"],
                            epoch=a["epoch"], revision=a["revision"], action=action,
                            target=target, request=request or "test-" + str(a["revision"]))


def test_complete_adventure_and_persistence(game):
    a = view(game)
    assert a["scene"]["key"] == "office" and not a["evidence"]
    assert "Square-heeled" not in str(a)
    with pytest.raises(ValueError, match="not available"):
        move(game, a, "inspect", "parcel")
    with pytest.raises(ValueError, match="not available"):
        move(game, a, "use", "brass_key")
    a = move(game, a, "inspect", "drawer")
    assert len(a["inventory"]) == 1 and view(game) == a
    a = move(game, a, "inspect", "window")
    a = move(game, a, "inspect", "courier")
    assert not any(c["key"] == "report" for c in a["dialogue"]["choices"])
    a = move(game, a, "choose", "receipt")
    a = move(game, a, "choose", "leave")
    a = move(game, a, "inspect", "door")
    a = move(game, a, "use", "brass_key")
    a = move(game, a, "inspect", "door")
    assert a["scene"]["key"] == "alley"
    a = move(game, a, "inspect", "parcel")
    assert len(a["evidence"]) == 3
    a = move(game, a, "inspect", "return")
    a = move(game, a, "inspect", "courier")
    a = move(game, a, "choose", "report")
    assert a["complete"] and a["souvenir"] == "Winter Dispatch Detective"
    assert view(game)["complete"]
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "inspect", "stall")
    assert a["complete"] and len(a["city"]["discoveries"]) == 1
    assert view(game, 102)["inventory"] == []
    with game.store.connect() as con:
        for table in ("score_ledger", "prize_awards"):
            assert con.execute("SELECT COUNT(*) FROM " + table).fetchone()[0] == 0


def test_replay_and_stale_tab_and_player(game):
    a = view(game)
    b = move(game, a, "inspect", "drawer")
    retry = move(game, a, "inspect", "drawer")
    assert retry["repeated"] and retry["revision"] == b["revision"]
    with pytest.raises(ValueError, match="already used"):
        move(game, a, "inspect", "window")
    with pytest.raises(ValueError, match="another tab"):
        move(game, a, "inspect", "window", request="different")
    with pytest.raises(ValueError, match="reset"):
        move(game, a, "inspect", "drawer", user=102)
    with pytest.raises(ValueError, match="day changed"):
        move(game, b, "inspect", "window", now=NOW + timedelta(days=1))
    assert view(game, now=NOW + timedelta(days=1))["inventory"] == b["inventory"]


def test_qa_reset_invalidates_old_epoch(game):
    a = view(game)
    move(game, a, "inspect", "drawer")
    apply_qa_lifecycle(game, actor_id=900, action="reset",
                       confirmation=CONFIRMATIONS["reset"], reason="QA adventure reset",
                       request_id="adventure-reset-001", now=NOW)
    b = view(game)
    assert b["epoch"] != a["epoch"] and not b["inventory"]
    with pytest.raises(ValueError, match="reset"):
        move(game, a, "inspect", "drawer")


def test_api_identity_csrf_and_validation():
    from fastapi.testclient import TestClient
    from snowfall.platform.api import create_app
    from test_v293_platform import FakeIdentity, fake_settings
    from unittest.mock import Mock

    ids = FakeIdentity()
    game = Mock()
    game.adventure_action.return_value = {"message": "Found"}
    app = create_app(fake_settings(), identity=ids, game=game)
    path = "/v1/game/adventure/action"
    body = {"day": 1, "epoch": "a" * 32, "revision": 0, "action": "inspect", "target": "drawer"}
    with TestClient(app, base_url="https://snowfall.example") as client:
        assert client.post(path, json=body).status_code == 401
        token, csrf = ids.new_session(101)
        client.cookies.set("snowfall_session", token)
        assert client.post(path, json=body).status_code == 403
        headers = {"X-Snowfall-CSRF": csrf, "Idempotency-Key": "adventure-action-123"}
        assert client.post(path, json={**body, "action": "complete"}, headers=headers).status_code == 422
        assert client.post(path, json=body, headers=headers).status_code == 200
        assert game.adventure_action.call_args.args == (101,)
        assert game.adventure_action.call_args.kwargs["target"] == "drawer"


def test_city_daily_unlocks_and_server_rejects_locked_travel(game):
    a = view(game)
    a = move(game, a, "travel", "city")
    assert a["scene"]["key"] == "city"
    locations = {x["key"]: x for x in a["city"]["locations"]}
    assert {k for k, v in locations.items() if v["status"] == "open"} == {"office", "hotel", "market"}
    assert "archive" not in locations
    assert locations["alley"]["reason"] == "Find a way inside"
    for target in ("archive", "alley", "station", "not_a_location"):
        with pytest.raises(ValueError, match="not available"):
            move(game, a, "travel", target)
    for day, key in ((2, "station"), (3, "ice_house"), (4, "post_office"),
                     (5, "press_room"), (6, "telegraph"), (7, "square")):
        date = NOW + timedelta(days=day - 1)
        a = view(game, now=date)
        assert next(x for x in a["city"]["locations"] if x["key"] == key)["status"] == "open"
        a = move(game, a, "travel", key, now=date)
        assert a["scene"]["key"] == key
        a = move(game, a, "travel", "city", now=date)
    assert a["city"]["visited"] == 7


def test_secret_discovery_dialogue_and_unique_souvenirs(game):
    a = move(game, view(game), "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "inspect", "stall")
    a = move(game, a, "inspect", "stall")
    assert len(a["city"]["discoveries"]) == 1
    assert view(game)["city"]["discoveries"] == a["city"]["discoveries"]
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "hotel")
    assert "hatch" not in {h["key"] for h in a["scene"]["hotspots"]}
    with pytest.raises(ValueError, match="not available"):
        move(game, a, "inspect", "hatch")
    a = move(game, a, "inspect", "directory")
    a = move(game, a, "inspect", "concierge")
    a = move(game, a, "choose", "card")
    a = move(game, a, "choose", "archive")
    a = move(game, a, "choose", "leave")
    a = move(game, a, "inspect", "hatch")
    assert any(x["key"] == "archive" for x in a["city"]["locations"])
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "archive")
    a = move(game, a, "inspect", "cabinet")
    assert len(a["city"]["discoveries"]) == 3
    other = view(game, 102)
    assert other["city"]["discoveries"] == []
    assert not any(x["key"] == "archive" for x in other["city"]["locations"])
    apply_qa_lifecycle(game, actor_id=900, action="reset",
                       confirmation=CONFIRMATIONS["reset"], reason="QA city reset",
                       request_id="city-reset-test-001", now=NOW)
    assert not view(game)["city"]["discoveries"]
    assert not any(x["key"] == "archive" for x in view(game)["city"]["locations"])


def test_city_rewind_and_previous_save_upgrade(game):
    import json
    a = move(game, view(game), "inspect", "drawer")
    # Simulate the exact earlier persisted save format.
    with game.store.connect() as con:
        state = json.loads(con.execute("SELECT state_json FROM web_adventure_progress "
                                       "WHERE player_id=101").fetchone()[0])
        state.pop("visited")
        state.pop("discoveries")
        con.execute("UPDATE web_adventure_progress SET state_json=? WHERE player_id=101",
                    (json.dumps(state),))
    restored = view(game)
    assert restored["epoch"] == a["epoch"] and restored["revision"] == a["revision"]
    assert restored["inventory"] == a["inventory"]
    later = NOW + timedelta(days=1)
    a = move(game, view(game, now=later), "travel", "city", now=later)
    a = move(game, a, "travel", "station", now=later)
    assert view(game, now=NOW)["scene"]["key"] == "city"
    a = view(game)
    with pytest.raises(ValueError, match="not available"):
        move(game, a, "inspect", "ticket")
    with pytest.raises(ValueError, match="not available"):
        move(game, a, "travel", "station")
    a = move(game, a, "travel", "office")
    assert a["inventory"][0]["key"] == "brass_key"


@pytest.mark.parametrize("day", range(1, 8))
def test_all_seven_cases_share_canonical_records(game, day):
    from snowfall.platform.adventure_cases import CONTENT
    from snowfall.services.mysteries import CASES, MysteryEngine

    date = NOW + timedelta(days=day - 1)
    case = CASES[day - 1]
    location, _, _, _, _, answer, _ = CONTENT[day - 1]
    a = view(game, now=date)
    assert a["investigation"]["location"] == location
    assert not a["investigation"]["active"]
    assert a["investigation"]["conclusion"] is None
    assert all(h["text"] is None for h in a["investigation"]["clues"])
    assert all(h["statement"] is None for h in a["investigation"]["suspects"])
    if location != "office":
        with pytest.raises(ValueError, match="location"):
            move(game, a, "case_open", "today", now=date)
        a = move(game, a, "travel", "city", now=date)
        a = move(game, a, "travel", location, now=date)

    def step(state, action, target):
        return move(game, state, action, target, now=date)

    a = step(a, "case_open", "today")
    assert a["investigation"]["active"]
    keys = [x[0] for x in case.leads]
    with pytest.raises(ValueError, match="puzzle"):
        step(a, "case_search", keys[2])
    with pytest.raises(ValueError, match="Finish"):
        step(a, "case_accuse", case.culprit)
    a = step(a, "case_search", "distraction")
    assert a["investigation"]["red_herring"]
    a = step(a, "case_search", keys[0])
    a = step(a, "case_search", keys[1])
    a = step(a, "case_puzzle", "option_" + chr(97 + (answer + 1) % 3))
    assert not a["investigation"]["puzzle"]["solved"]
    a = step(a, "case_puzzle", "option_" + chr(97 + answer))
    a = step(a, "case_search", keys[2])
    for suspect, _ in case.suspects:
        a = step(a, "case_interview", suspect)
    a = step(a, "case_proof", keys[0])
    a = step(a, "case_proof", keys[1])
    assert a["investigation"]["ready"]
    a = step(a, "case_accuse", case.culprit)
    assert a["investigation"]["attempts"] == 0
    assert not a["investigation"]["solved"]
    a = step(a, "case_proof", keys[0])
    a = step(a, "case_proof", keys[2])
    a = step(a, "case_close", "today")
    a = step(a, "case_open", "today")
    assert a["investigation"]["ready"]
    wrong = next(key for key, _ in case.suspects if key != case.culprit)
    engine = MysteryEngine(game.store)
    assert engine.accuse(game.season, 101, wrong, "discord-wrong", date).attempts_used == 1
    a = view(game, now=date)
    assert a["investigation"]["attempts"] == 1
    assert next(x for x in a["investigation"]["suspects"] if x["key"] == wrong)["ruled_out"]
    prior = a
    a = step(a, "case_accuse", case.culprit)
    assert a["investigation"]["solved"] and a["investigation"]["attempts"] == 2
    assert step(prior, "case_accuse", case.culprit)["repeated"]
    snapshot = engine.snapshot(game.season, 101, date)
    assert snapshot.solved and snapshot.guesses == 2 and all(c.found for c in snapshot.clues)
    other = view(game, 102, now=date)["investigation"]
    assert not other["solved"] and not any(x["found"] for x in other["clues"])
    with game.store.connect() as con:
        for table in ("score_ledger", "prize_awards"):
            assert con.execute("SELECT COUNT(*) FROM " + table).fetchone()[0] == 0


def test_case_day_isolation_and_discord_solved_review(game):
    from snowfall.services.mysteries import MysteryEngine

    a = move(game, view(game), "case_open", "today")
    a = move(game, a, "case_interview", "courier")
    engine = MysteryEngine(game.store)
    engine.investigate(game.season, 101, "window", "discord-clue-1", NOW)
    engine.investigate(game.season, 101, "door", "discord-clue-2", NOW)
    engine.accuse(game.season, 101, "bellhop", "discord-correct", NOW)
    assert view(game)["investigation"]["solved"]
    later = NOW + timedelta(days=1)
    b = view(game, now=later)
    assert not b["investigation"]["active"]
    assert not b["investigation"]["solved"]
    with pytest.raises(ValueError, match="Open"):
        move(game, b, "case_search", "tracks", now=later)
    assert view(game)["investigation"]["suspects"][0]["statement"]
    apply_qa_lifecycle(game, actor_id=900, action="reset",
                       confirmation=CONFIRMATIONS["reset"], reason="QA case reset",
                       request_id="case-reset-test-001", now=NOW)
    assert not view(game)["investigation"]["solved"]
    assert not view(game)["investigation"]["suspects"][0]["statement"]


@pytest.mark.parametrize("day", range(1, 8))
@pytest.mark.parametrize("approach", ("help", "investigate", "prank"))
def test_all_encounter_branches_share_one_canonical_outcome(game, day, approach):
    from snowfall.platform.adventure_encounters import CONTENT
    from snowfall.services.winter_fun import WinterFunEngine, ENCOUNTER_CHOICES

    date = NOW + timedelta(days=day - 1)
    location, _, _, _, routes = CONTENT[day - 1]
    branch = routes[approach]
    a = view(game, now=date)
    assert a["encounter"]["location"] == location
    assert a["encounter"]["stage"] == "search"
    assert not a["encounter"]["approaches"]
    assert all(h["text"] is None for h in a["encounter"]["objects"])
    assert branch[3] not in str(a["encounter"])
    with pytest.raises(ValueError, match="location"):
        move(game, a, "encounter_open", "today", now=date)

    def step(state, action, target):
        return move(game, state, action, target, now=date)

    a = step(a, "travel", "city")
    a = step(a, "travel", location)
    a = step(a, "encounter_open", "today")
    assert a["encounter"]["active"] and not a["investigation"]["active"]
    with pytest.raises(ValueError, match="both leads"):
        step(a, "encounter_choose", approach)
    a = step(a, "encounter_search", "first")
    a = step(a, "encounter_search", "second")
    assert a["encounter"]["stage"] == "approach"
    assert len(a["encounter"]["approaches"]) == 3
    a = step(a, "encounter_choose", approach)
    assert a["encounter"]["stage"] == "task"
    assert not a["encounter"]["resolutions"]
    with pytest.raises(ValueError, match="Inspect"):
        step(a, "encounter_finish", "option_a")
    a = step(a, "encounter_search", "task")
    assert branch[3] in str(a["encounter"]["observations"])
    a = step(a, "encounter_finish", "option_" + chr(97 + (1 - branch[5])))
    assert a["encounter"]["souvenir"] is None
    a = step(a, "encounter_close", "today")
    a = step(a, "encounter_open", "today")
    assert len(a["encounter"]["resolutions"]) == 2
    prior = a
    a = step(a, "encounter_finish", "option_" + chr(97 + branch[5]))
    assert a["encounter"]["stage"] == "complete"
    assert a["encounter"]["choice"] == approach
    assert a["encounter"]["souvenir"].endswith(ENCOUNTER_CHOICES[approach][1])
    assert a["encounter"]["outcome"] == branch[6]
    assert step(prior, "encounter_finish", "option_" + chr(97 + branch[5]))["repeated"]
    assert not a["encounter"]["resolutions"] and not a["encounter"]["objects"]
    engine = WinterFunEngine(game.store)
    assert engine.shop(game.season, 101, date).encounter.souvenir == a["encounter"]["souvenir"]
    retry = engine.encounter(game.season, 101, "discord-other-approach", date, "help")
    assert retry.repeated and retry.choice == approach
    with pytest.raises(ValueError, match="already been completed"):
        step(a, "encounter_choose", "prank")
    assert view(game, 102, now=date)["encounter"]["souvenir"] is None
    with game.store.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM encounter_events").fetchone()[0] == 1
        for table in ("score_ledger", "prize_awards"):
            assert con.execute("SELECT COUNT(*) FROM " + table).fetchone()[0] == 0


def test_encounter_reconsider_day_scope_and_reset(game):
    from snowfall.services.winter_fun import WinterFunEngine

    a = move(game, view(game), "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "encounter_open", "today")
    for action, target in (("encounter_search", "first"), ("encounter_search", "second"),
                           ("encounter_choose", "help"), ("encounter_search", "task"),
                           ("encounter_reconsider", "today"), ("encounter_choose", "investigate")):
        a = move(game, a, action, target)
    assert not a["encounter"]["resolutions"] and len(a["encounter"]["observations"]) == 2
    later = NOW + timedelta(days=1)
    assert not view(game, now=later)["encounter"]["active"]
    with pytest.raises(ValueError, match="day changed"):
        move(game, a, "encounter_search", "task", now=later)
    engine = WinterFunEngine(game.store)
    result = engine.encounter(game.season, 101, "discord-completed", NOW, "prank")
    a = view(game)
    assert a["encounter"]["stage"] == "complete"
    assert a["encounter"]["souvenir"] == result.souvenir
    assert a["encounter"]["choice"] == "prank"
    apply_qa_lifecycle(game, actor_id=900, action="reset",
                       confirmation=CONFIRMATIONS["reset"], reason="QA encounter reset",
                       request_id="encounter-reset-test-001", now=NOW)
    fresh = view(game)
    assert fresh["epoch"] != a["epoch"]
    assert fresh["encounter"]["stage"] == "search"
    assert not fresh["encounter"]["observations"] and not fresh["encounter"]["souvenir"]


@pytest.mark.parametrize("key,room,reward", [
    ("cipher", "cipher_room", "medal"),
    ("safe", "safe_room", "emblem"),
    ("lantern", "lantern_room", "charm"),
])
def test_city_trail_gates_keypad_persistence_and_secret_room(game, key, room, reward):
    from snowfall.platform.adventure_trails import TRAILS

    rule = TRAILS[key]
    date = NOW + timedelta(days=rule["day"] - 1)
    a = view(game, now=date)
    assert room not in {x["key"] for x in a["city"]["locations"]}
    trail = next(t for t in a["trails"]["trails"] if t["key"] == key)
    assert not trail["found"] and not trail["ready"] and not trail["solved"]
    assert "answer" not in trail
    for clue in rule["clues"].values():
        assert clue[4] not in str(a["trails"])
    if rule["day"] > 1:
        early = view(game)
        assert key not in {t["key"] for t in early["trails"]["trails"]}
        with pytest.raises(ValueError, match="not available today"):
            move(game, early, "trail_search", key + "_" + next(iter(rule["clues"])))

    def step(state, action, target):
        return move(game, state, action, target, now=date)

    def travel(state, target):
        if state["scene"]["key"] != "city":
            state = step(state, "travel", "city")
        return step(state, "travel", target)

    a = step(a, "travel", "city")
    with pytest.raises(ValueError, match="not available"):
        step(a, "travel", room)
    a = step(a, "travel", rule["lock"])
    with pytest.raises(ValueError, match="Recover all"):
        step(a, "trail_input", key + "_" + rule["answer"][0])
    for clue, (location, _, _, _, text) in rule["clues"].items():
        a = travel(a, location)
        assert any(x["key"] == key + "_" + clue for x in a["trails"]["objects"])
        a = step(a, "trail_search", key + "_" + clue)
        a = step(a, "trail_search", key + "_" + clue)
        assert text in str(a["trails"])
    a = travel(a, rule["lock"])
    lock = next(entry for entry in a["trails"]["locks"] if entry["key"] == key)
    assert lock["ready"] and len(lock["keys"]) == len(rule["keys"])
    assert "answer" not in lock
    with pytest.raises(ValueError, match="complete combination"):
        step(a, "trail_submit", key)
    wrong = next(k for k in rule["keys"] if k != rule["answer"][0])
    for token in (wrong, *rule["answer"][1:]):
        a = step(a, "trail_input", key + "_" + token)
    a = step(a, "trail_submit", key)
    lock = next(entry for entry in a["trails"]["locks"] if entry["key"] == key)
    assert lock["attempts"] == 1 and lock["buffer"] == []
    assert room not in {x["key"] for x in a["city"]["locations"]}
    a = step(a, "trail_input", key + "_" + rule["answer"][0])
    assert next(entry for entry in view(game, now=date)["trails"]["locks"] if entry["key"] == key)["buffer"] == [rule["keys"][rule["answer"][0]]]
    a = step(a, "trail_clear", key)
    for token in rule["answer"]:
        a = step(a, "trail_input", key + "_" + token)
    with pytest.raises(ValueError, match="Invalid keypad"):
        step(a, "trail_input", key + "_" + rule["answer"][0])
    prior = a
    a = step(a, "trail_submit", key)
    assert step(prior, "trail_submit", key)["repeated"]
    assert next(t for t in a["trails"]["trails"] if t["key"] == key)["solved"]
    assert room in {x["key"] for x in a["city"]["locations"]}
    assert room not in {x["key"] for x in view(game, 102, now=date)["city"]["locations"]}
    a = travel(a, room)
    a = step(a, "inspect", reward)
    a = step(a, "inspect", reward)
    assert len(a["city"]["discoveries"]) == 1
    assert len(view(game, now=date)["city"]["discoveries"]) == 1
    with game.store.connect() as con:
        for table in ("score_ledger", "prize_awards"):
            assert con.execute("SELECT COUNT(*) FROM " + table).fetchone()[0] == 0


def test_trail_wrong_location_and_reset(game):
    a = view(game)
    with pytest.raises(ValueError, match="not available here"):
        move(game, a, "trail_search", "cipher_market")
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "encounter_open", "today")
    with pytest.raises(ValueError, match="Return to the city"):
        move(game, a, "trail_search", "cipher_market")
    a = move(game, a, "encounter_close", "today")
    a = move(game, a, "trail_search", "cipher_market")
    assert a["trails"]["trails"][0]["found"]
    apply_qa_lifecycle(game, actor_id=900, action="reset",
                       confirmation=CONFIRMATIONS["reset"], reason="QA trail reset",
                       request_id="trail-reset-test-001", now=NOW)
    fresh = view(game)
    assert fresh["epoch"] != a["epoch"]
    assert not fresh["trails"]["trails"][0]["found"]
    assert not fresh["trails"]["trails"][0]["solved"]


def test_casebook_canonical_daily_history_and_earned_only_showcase(game):
    from snowfall.services.mysteries import MysteryEngine, CASES
    from snowfall.services.winter_fun import WinterFunEngine

    a = view(game)
    book = a["casebook"]
    assert len(book["days"]) == 7
    assert book["days"][1] == {"day": 2, "status": "upcoming"}
    assert not book["collectibles"]
    assert book["progress"]["collectibles"] == {"done": 0, "total": 39}
    assert CASES[0].conclusion not in str(book)
    assert CASES[0].secret_title not in str(book)
    assert "Cipher Chamber" not in str(book) and "Frost Cipher medal" not in str(book)
    a = move(game, a, "case_open", "today")
    a = move(game, a, "case_interview", "courier")
    a = move(game, a, "case_search", "window")
    a = move(game, a, "case_close", "today")
    engine = MysteryEngine(game.store)
    engine.investigate(game.season, 101, "door", "book-discord-clue", NOW)
    engine.accuse(game.season, 101, "bellhop", "book-discord-guess", NOW)
    WinterFunEngine(game.store).encounter(game.season, 101, "book-discord-encounter", NOW, "help")
    secret = engine.secret(game.season, 101, "listen", "book-discord-secret", NOW)
    a = view(game)
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "inspect", "stall")
    a = move(game, a, "inspect", "stall")
    a = move(game, a, "trail_search", "cipher_market")
    later = NOW + timedelta(days=1)
    book = view(game, now=later)["casebook"]
    day = book["days"][0]
    assert day["status"] == "past"
    assert day["mystery"]["status"] == "solved" and len(day["mystery"]["evidence"]) == 2
    assert len(day["mystery"]["interviews"]) == 1
    assert day["mystery"]["conclusion"] == CASES[0].conclusion
    assert day["encounter"]["status"] == "completed" and day["encounter"]["outcome"] is None
    assert day["secret"]["souvenir"] == secret.souvenir
    assert {item["category"] for item in book["collectibles"]} == {"city", "encounter", "secret"}
    assert book["progress"]["collectibles"]["done"] == 3
    assert book["progress"]["mysteries"]["done"] == 1
    assert book["progress"]["encounters"]["done"] == 1
    assert len(book["trails"][0]["found"]) == 1
    assert len({item["key"] for item in book["collectibles"]}) == 3
    assert not view(game, 102, now=later)["casebook"]["collectibles"]
    assert not view(game, 102, now=later)["casebook"]["days"][0]["mystery"]["evidence"]
    with game.store.connect() as con:
        for table in ("score_ledger", "prize_awards"):
            assert con.execute("SELECT COUNT(*) FROM " + table).fetchone()[0] == 0
    apply_qa_lifecycle(game, actor_id=900, action="reset",
                       confirmation=CONFIRMATIONS["reset"], reason="QA casebook reset",
                       request_id="casebook-reset-test-001", now=later)
    fresh = view(game, now=later)["casebook"]
    assert not fresh["collectibles"] and fresh["progress"]["mysteries"]["done"] == 0
    assert not fresh["trails"][0]["found"]


def test_casebook_available_after_closure_without_web_save(game):
    from snowfall.platform.adventure import adventure_and_casebook
    from snowfall.services.mysteries import MysteryEngine
    from snowfall.services.winter_fun import WinterFunEngine

    engine = MysteryEngine(game.store)
    engine.investigate(game.season, 101, "window", "archived-clue-one", NOW)
    engine.investigate(game.season, 101, "door", "archived-clue-two", NOW)
    engine.accuse(game.season, 101, "bellhop", "archived-guess", NOW)
    WinterFunEngine(game.store).encounter(game.season, 101, "archived-encounter", NOW, "help")
    closed = NOW + timedelta(days=8)
    adventure, book = adventure_and_casebook(game.store, game.season, 101, closed)
    assert adventure is None and book["day"] is None
    assert book["days"][0]["status"] == "past"
    assert book["days"][0]["mystery"]["status"] == "solved"
    assert book["progress"]["encounters"]["done"] == 1
    assert book["progress"]["locations"]["done"] == 0
    assert len(book["collectibles"]) == 1
    with game.store.connect() as con:
        assert con.execute("SELECT COUNT(*) FROM web_adventure_progress").fetchone()[0] == 0
    from snowfall.platform.player_activities import activities_view
    result = activities_view(game.store, game.season, 101, closed)
    assert result["adventure"] is None and result["casebook"] == book


def test_casebook_rewind_hides_later_daily_files(game):
    from snowfall.services.winter_fun import WinterFunEngine

    date = NOW + timedelta(days=1)
    WinterFunEngine(game.store).encounter(game.season, 101, "later-encounter", date, "help")
    assert view(game, now=date)["casebook"]["progress"]["encounters"]["done"] == 1
    earlier = view(game)["casebook"]
    assert earlier["days"][1] == {"day": 2, "status": "upcoming"}
    assert not earlier["collectibles"]
    assert view(game, now=date)["casebook"]["progress"]["encounters"]["done"] == 1


def test_npc_introductions_topics_replay_and_player_isolation(game):
    a = view(game)
    assert not a["npcs"]["people"]
    with pytest.raises(ValueError, match="not available"):
        move(game, a, "npc_talk", "porter")
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    assert {p["character"]["key"] for p in a["npcs"]["people"]} == {"market_trader", "florist"}
    b = move(game, a, "npc_talk", "market_trader")
    assert b["npcs"]["met_count"] == 1
    assert b["npcs"]["conversation"]["character"]["key"] == "market_trader"
    assert view(game) == b
    replay = move(game, a, "npc_talk", "market_trader")
    assert replay["repeated"] and replay["npcs"]["met_count"] == 1
    with pytest.raises(ValueError, match="not available"):
        move(game, b, "npc_choose", "invented")
    b = move(game, b, "npc_choose", "local")
    assert "stalls" in b["npcs"]["conversation"]["text"]
    b = move(game, b, "npc_choose", "local")
    assert next(p for p in b["npcs"]["people"] if p["character"]["key"] == "market_trader")["topics_heard"] == 1
    b = move(game, b, "npc_choose", "leave")
    b = move(game, b, "npc_talk", "market_trader")
    assert "again" in b["npcs"]["conversation"]["text"]
    b = move(game, b, "travel", "city")
    assert not b["npcs"]["conversation"]
    assert view(game,102)["npcs"]["met_count"] == 0
    tomorrow = NOW + timedelta(days=1)
    c = view(game, now=tomorrow)
    c = move(game,c,"travel","station",now=tomorrow)
    c = move(game,c,"npc_talk","porter",now=tomorrow)
    c = move(game,c,"npc_choose","day",now=tomorrow)
    assert "Another cold day" in c["npcs"]["conversation"]["text"]
    assert c["npcs"]["met_count"] == 2
    assert view(game)["npcs"]["met_count"] == 1
    with game.store.connect() as con:
        for table in ("score_ledger","prize_awards","cosmetic_unlocks"):
            assert con.execute("SELECT COUNT(*) FROM "+table).fetchone()[0] == 0


def test_npc_scene_placement_is_local_and_bounded(game):
    from snowfall.platform.adventure_npcs import PEOPLE, PLACEMENTS

    assert set(PLACEMENTS) == set(PEOPLE)
    for x, y in PLACEMENTS.values():
        assert 12 <= x <= 88 and 15 <= y <= 85
    a = view(game)
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    assert {p["character"]["key"] for p in a["npcs"]["people"]} == {"market_trader", "florist"}
    for p in a["npcs"]["people"]:
        x, y = PLACEMENTS[p["character"]["key"]]
        assert p["placement"] == {"x": x, "y": y}
    a = move(game, a, "npc_talk", "florist")
    assert a["npcs"]["conversation"]["character"]["key"] == "florist"
    a = move(game, a, "travel", "city")
    assert not a["npcs"]["people"] and a["npcs"]["met_count"] == 1


def test_npc_relationship_progress_is_unique_private_and_day_scoped(game):
    from snowfall.platform.adventure_npcs import PEOPLE, PERSONALITIES

    assert set(PEOPLE) == set(PERSONALITIES)
    a = view(game)
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    assert a["npcs"]["reputation"]["level"] == "New in town"
    a = move(game, a, "npc_talk", "market_trader")
    assert a["npcs"]["conversation"]["relationship"]["level"] == "Acquaintance"
    a = move(game, a, "npc_choose", "personal")
    assert a["npcs"]["conversation"]["text"] == PERSONALITIES["market_trader"][2]
    a = move(game, a, "npc_choose", "personal")
    assert a["npcs"]["conversation"]["relationship"]["topics"] == 1
    for topic in ("local", "day"):
        a = move(game, a, "npc_choose", topic)
    assert a["npcs"]["conversation"]["relationship"]["level"] == "Familiar face"
    assert a["npcs"]["reputation"]["level"] == "Friendly newcomer"
    assert view(game, 102)["npcs"]["reputation"]["known"] == 0
    tomorrow = NOW + timedelta(days=1)
    b = view(game, now=tomorrow)
    b = move(game, b, "npc_talk", "market_trader", now=tomorrow)
    for topic in ("personal", "local", "day"):
        b = move(game, b, "npc_choose", topic, now=tomorrow)
    assert b["npcs"]["conversation"]["relationship"] == {
        "level": "Trusted friend", "days_met": 2, "topics": 6}
    assert b["npcs"]["reputation"]["trusted"] == 1
    b = move(game, b, "npc_choose", "leave", now=tomorrow)
    b = move(game, b, "npc_talk", "market_trader", now=tomorrow)
    assert "my friend" in b["npcs"]["conversation"]["text"]
    assert view(game)["npcs"]["journal"][0]["relationship"]["level"] == "Familiar face"
    with game.store.connect() as con:
        for table in ("score_ledger", "prize_awards", "cosmetic_unlocks"):
            assert con.execute("SELECT COUNT(*) FROM " + table).fetchone()[0] == 0


def test_npc_favour_location_relationship_reward_and_rewind(game):
    from snowfall.platform.adventure_npc_quests import QUESTS
    from snowfall.platform.adventure_npcs import PEOPLE
    from snowfall.platform.adventure_city import LOCATIONS

    assert set(QUESTS) == set(PEOPLE)
    assert len({q[3] for q in QUESTS.values()}) == 12
    assert all(LOCATIONS[q[1]][0] <= PEOPLE[key][1] for key, q in QUESTS.items())
    a = view(game)
    assert not a["npcs"]["quests"]
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "npc_talk", "market_trader")
    with pytest.raises(ValueError, match="Get to know"):
        move(game, a, "npc_choose", "quest_accept")
    for topic in ("local", "personal"):
        a = move(game, a, "npc_choose", topic)
    assert any(c["key"] == "quest_accept" for c in a["npcs"]["conversation"]["choices"])
    a = move(game, a, "npc_choose", "quest_accept")
    with pytest.raises(ValueError, match="already been accepted"):
        move(game, a, "npc_choose", "quest_accept")
    with pytest.raises(ValueError, match="Complete the favour"):
        move(game, a, "npc_choose", "quest_finish")
    a = move(game, a, "npc_choose", "leave")
    with pytest.raises(ValueError, match="destination"):
        move(game, a, "npc_quest_task", "market_trader")
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "hotel")
    assert a["npcs"]["quests"][0]["can_work"]
    tomorrow = NOW + timedelta(days=1)
    a = view(game, now=tomorrow)
    a = move(game, a, "npc_quest_task", "market_trader", now=tomorrow)
    assert a["npcs"]["quests"][0]["status"] == "ready"
    with pytest.raises(ValueError, match="not ready"):
        move(game, a, "npc_quest_task", "market_trader", now=tomorrow)
    a = move(game, a, "travel", "city", now=tomorrow)
    a = move(game, a, "travel", "market", now=tomorrow)
    a = move(game, a, "npc_talk", "market_trader", now=tomorrow)
    before = a
    a = move(game, a, "npc_choose", "quest_finish", now=tomorrow)
    assert a["npcs"]["quests"][0]["status"] == "completed"
    assert [c["key"] for c in a["casebook"]["collectibles"]] == ["npc_quest:market_trader"]
    replay = move(game, before, "npc_choose", "quest_finish", now=tomorrow)
    assert replay["repeated"] and len(replay["casebook"]["collectibles"]) == 1
    with pytest.raises(ValueError, match="Complete the favour"):
        move(game, a, "npc_choose", "quest_finish", now=tomorrow)
    assert not view(game, 102, now=tomorrow)["casebook"]["collectibles"]
    assert not view(game)["casebook"]["collectibles"]
    assert view(game)["npcs"]["quests"][0]["status"] == "active"
    assert len(view(game, now=tomorrow)["casebook"]["collectibles"]) == 1
    with game.store.connect() as con:
        for table in ("score_ledger", "prize_awards", "cosmetic_unlocks"):
            assert con.execute("SELECT COUNT(*) FROM " + table).fetchone()[0] == 0


def test_v2913c1_quest_art_registry_and_state_gating(game):
    from snowfall.platform.adventure_quest_art import ROOT, INTERFACE, quest_art
    from snowfall.platform.adventure_npc_quests import QUESTS
    urls = {quest_art(category, key) for category in ("collectibles", "objects", "outcomes") for key in QUESTS}
    urls.update(quest_art("interface", key) for key in INTERFACE)
    assert len(urls) == 42
    assert all(url.startswith(ROOT) and url.endswith(".webp") for url in urls)
    assert quest_art("objects", "../private") is None
    assert quest_art("interface", "unknown") is None
    a = view(game)
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    trader = next(p for p in a["npcs"]["people"] if p["character"]["key"] == "market_trader")
    assert trader.get("quest_marker_image") is None
    a = move(game, a, "npc_talk", "market_trader")
    for topic in ("local", "personal"):
        a = move(game, a, "npc_choose", topic)
    trader = next(p for p in a["npcs"]["people"] if p["character"]["key"] == "market_trader")
    assert trader["quest_marker_image"] == quest_art("interface", "available")
    a = move(game, a, "npc_choose", "quest_accept")
    row = a["npcs"]["quests"][0]
    assert row["object_image"] == quest_art("objects", "market_trader")
    assert "outcome_image" not in row and "reward_image" not in row
    a = move(game, a, "npc_choose", "leave")
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "hotel")
    a = move(game, a, "npc_quest_task", "market_trader")
    assert a["npcs"]["quests"][0]["outcome_image"] == quest_art("outcomes", "market_trader")
    assert "reward_image" not in a["npcs"]["quests"][0]
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "npc_talk", "market_trader")
    a = move(game, a, "npc_choose", "quest_finish")
    assert a["npcs"]["conversation"]["quest_reward"] == quest_art("collectibles", "market_trader")
    assert a["casebook"]["collectibles"][0]["image"] == quest_art("collectibles", "market_trader")


def test_v2913d_schedule_clock_and_public_location_gates(game):
    from snowfall.platform.adventure_npc_schedule import event_period, npc_location, PERIODS, can_offer
    from snowfall.platform.adventure_npcs import PEOPLE, npc_view
    from snowfall.platform.adventure_city import LOCATIONS, available
    from snowfall.db.store import Season

    for day in range(1, 8):
        for period in PERIODS:
            state = {"scene": "market", "flags": [], "items": []}
            for key, (_, opens, *_) in PEOPLE.items():
                location = npc_location(key, state, day, period)
                if day < opens:
                    assert location is None
                else:
                    assert location and available(location, state, day)
                    assert not LOCATIONS[location][4]
                    if day == 7:
                        assert can_offer(key, state, day, period)
            for scene in {p[0] for p in PEOPLE.values()}:
                state["scene"] = scene
                people = npc_view(state, day, period)["people"]
                anchors = [(p["placement"]["x"], p["placement"]["y"]) for p in people]
                assert len(anchors) == len(set(anchors))
    season = Season(QA_SEASON, NOW, NOW, None, 0, None)
    for hours, expected in ((0, "morning"), (7.99, "morning"), (8, "afternoon"),
                            (16, "evening"), (24, "morning"), (176, "afternoon")):
        assert event_period(season, NOW + timedelta(hours=hours), min(7, int(hours // 24)+1)) == expected
    paused = Season(QA_SEASON, NOW, NOW, NOW + timedelta(hours=9), 0, None)
    assert event_period(paused, NOW + timedelta(hours=22), 1) == "afternoon"
    resumed = Season(QA_SEASON, NOW, NOW, None, 10*3600, None)
    assert event_period(resumed, NOW + timedelta(hours=19), 1) == "afternoon"


def test_v2913d_moving_giver_and_stale_dialogue(game):
    a = view(game)
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "npc_talk", "market_trader")
    for topic in ("local", "personal"):
        a = move(game, a, "npc_choose", topic)
    a = move(game, a, "npc_choose", "quest_accept")
    afternoon = NOW + timedelta(hours=8)
    b = view(game, now=afternoon)
    assert b["npcs"]["period"] == "afternoon"
    assert b["npcs"]["conversation"] is None
    assert not any(p["character"]["key"] == "market_trader" for p in b["npcs"]["people"])
    assert b["npcs"]["quests"][0]["return_location_key"] == "hotel"
    assert b["casebook"]["npc_quests"][0]["return_location_key"] == "hotel"
    with pytest.raises(ValueError, match="not available"):
        move(game, a, "npc_choose", "personal", now=afternoon)
    with pytest.raises(ValueError, match="not available"):
        move(game, b, "npc_talk", "market_trader", now=afternoon)
    b = move(game, b, "travel", "city", now=afternoon)
    b = move(game, b, "travel", "hotel", now=afternoon)
    b = move(game, b, "npc_quest_task", "market_trader", now=afternoon)
    b = move(game, b, "npc_talk", "market_trader", now=afternoon)
    b = move(game, b, "npc_choose", "day", now=afternoon)
    assert "deliveries and errands" in b["npcs"]["conversation"]["text"]
    assert b["npcs"]["conversation"]["relationship"]["topics"] == 3
    b = move(game, b, "npc_choose", "quest_finish", now=afternoon)
    assert b["npcs"]["quests"][0]["status"] == "completed"
    assert len(b["casebook"]["collectibles"]) == 1
    evening = NOW + timedelta(hours=16)
    c = view(game, now=evening)
    assert c["npcs"]["period"] == "evening"
    assert c["npcs"]["quests"][0]["return_location_key"] == "market"
    assert c["npcs"]["conversation"] is None
    assert not view(game, 102, now=afternoon)["npcs"]["quests"]


def test_v2913d_away_offer_rejected_until_home(game):
    afternoon = NOW + timedelta(hours=8)
    a = view(game, now=afternoon)
    a = move(game, a, "travel", "city", now=afternoon)
    a = move(game, a, "travel", "hotel", now=afternoon)
    a = move(game, a, "npc_talk", "florist", now=afternoon)
    for topic in ("local", "personal"):
        a = move(game, a, "npc_choose", topic, now=afternoon)
    assert not any(c["key"] == "quest_accept" for c in a["npcs"]["conversation"]["choices"])
    with pytest.raises(ValueError, match="home routine"):
        move(game, a, "npc_choose", "quest_accept", now=afternoon)
    evening = NOW + timedelta(hours=16)
    a = view(game, now=evening)
    a = move(game, a, "travel", "city", now=evening)
    a = move(game, a, "travel", "market", now=evening)
    a = move(game, a, "npc_talk", "florist", now=evening)
    assert any(c["key"] == "quest_accept" for c in a["npcs"]["conversation"]["choices"])
    a = move(game, a, "npc_choose", "quest_accept", now=evening)
    assert a["npcs"]["quests"][0]["status"] == "active"


def test_v2913e_rumours_gated_private_and_day_scoped(game):
    from snowfall.platform.adventure_rumours import RUMOURS, can_hear
    from snowfall.platform.adventure_npcs import PEOPLE
    from snowfall.platform.adventure_city import LOCATIONS

    assert set(RUMOURS) == set(PEOPLE)
    for key, (opens, required, location, *_rest) in RUMOURS.items():
        assert opens >= PEOPLE[key][1]
        assert LOCATIONS[location][0] <= opens and not LOCATIONS[location][4]
        assert not can_hear({"flags": []}, key, opens, "Stranger")
        assert can_hear({"flags": []}, key, opens, "Trusted friend")
    a = view(game)
    assert not a["npcs"]["rumours"] and not a["casebook"]["rumours"]
    assert RUMOURS["market_trader"][5] not in str(a)
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    with pytest.raises(ValueError, match="Hear the rumour"):
        move(game, a, "npc_rumour_search", "market_trader")
    a = move(game, a, "npc_talk", "market_trader")
    assert not any(c["key"] == "rumour" for c in a["npcs"]["conversation"]["choices"])
    with pytest.raises(ValueError, match="not ready"):
        move(game, a, "npc_choose", "rumour")
    for topic in ("local", "personal"):
        a = move(game, a, "npc_choose", topic)
    a = move(game, a, "npc_choose", "rumour")
    assert a["npcs"]["rumours"][0]["lead"] == RUMOURS["market_trader"][4]
    assert RUMOURS["market_trader"][5] not in str(a)
    assert a["npcs"]["conversation"]["relationship"]["topics"] == 2
    a = move(game, a, "npc_choose", "rumour")
    assert len(a["npcs"]["rumours"]) == 1
    with pytest.raises(ValueError, match="End the current"):
        move(game, a, "npc_rumour_search", "market_trader")
    a = move(game, a, "npc_choose", "leave")
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "hotel")
    with pytest.raises(ValueError, match="Visit the rumour"):
        move(game, a, "npc_rumour_search", "market_trader")
    tomorrow = NOW + timedelta(days=1)
    a = view(game, now=tomorrow)
    a = move(game, a, "travel", "city", now=tomorrow)
    a = move(game, a, "travel", "market", now=tomorrow)
    before = a
    a = move(game, a, "npc_rumour_search", "market_trader", now=tomorrow)
    assert a["npcs"]["rumours"][0]["found"]
    assert a["casebook"]["rumours"][0]["discovery"] == RUMOURS["market_trader"][5]
    replay = move(game, before, "npc_rumour_search", "market_trader", now=tomorrow)
    assert replay["repeated"] and len(replay["npcs"]["rumours"]) == 1
    with pytest.raises(ValueError, match="already been discovered"):
        move(game, a, "npc_rumour_search", "market_trader", now=tomorrow)
    assert not view(game)["npcs"]["rumours"][0]["found"]
    assert not view(game, 102, now=tomorrow)["npcs"]["rumours"]
    assert a["casebook"]["progress"]["collectibles"]["done"] == 0
    with game.store.connect() as con:
        for table in ("score_ledger", "prize_awards", "cosmetic_unlocks"):
            assert con.execute("SELECT COUNT(*) FROM " + table).fetchone()[0] == 0


def test_v2913e_confidential_lead_requires_trust_or_completed_favour():
    from snowfall.platform.adventure_rumours import can_hear
    state = {"flags": []}
    assert not can_hear(state, "concierge", 1, "Familiar face")
    assert can_hear(state, "concierge", 2, "Trusted friend")
    state["npc_quests"] = {"concierge": {"accepted": 1, "worked": 1, "completed": 2}}
    assert not can_hear(state, "concierge", 1, "Familiar face")
    assert can_hear(state, "concierge", 2, "Familiar face")


def test_v2913g_all_favours_and_rumours_reachable_across_event():
    from snowfall.platform.adventure_npcs import PEOPLE, present, npc_action, npc_view
    from snowfall.platform.adventure_npc_schedule import PERIODS, npc_location, can_offer
    from snowfall.platform.adventure_npc_quests import QUESTS, quest_collectibles
    from snowfall.platform.adventure_rumours import RUMOURS, rumours_view
    from snowfall.platform.adventure_quest_art import quest_art, INTERFACE
    from snowfall.platform.adventure_art import HOTSPOT_LAYOUTS

    state = {"scene":"market", "flags":[], "items":[]}
    for key, (_,day,*_) in PEOPLE.items():
        period = next(p for p in PERIODS if can_offer(key,state,day,p))
        state["scene"] = npc_location(key,state,day,period)
        npc_action(state,day,"npc_talk",key,period)
        for topic in ("local","personal"):
            npc_action(state,day,"npc_choose",topic,period)
        npc_action(state,day,"npc_choose","quest_accept",period)
        npc_action(state,day,"npc_choose","leave",period)
        state["scene"] = QUESTS[key][1]
        npc_action(state,day,"npc_quest_task",key,period)
        period = "afternoon"
        state["scene"] = npc_location(key,state,day,period)
        npc_action(state,day,"npc_talk",key,period)
        npc_action(state,day,"npc_choose","quest_finish",period)
        npc_action(state,day,"npc_choose","rumour",period)
        npc_action(state,day,"npc_choose","leave",period)
        state["scene"] = RUMOURS[key][2]
        npc_action(state,day,"npc_rumour_search",key,period)
    assert len(quest_collectibles(state,7)) == 12
    assert len(rumours_view(state,7)) == 12
    assert all(r["found"] for r in rumours_view(state,7))
    assert len(quest_collectibles(state,1)) == 4
    assert len(rumours_view(state,1)) == 4
    npc_view(state,1)
    assert state["message"] == "Explore the city and speak to its residents."
    urls = {quest_art(category,key) for category in ("objects","outcomes","collectibles") for key in PEOPLE}
    urls.update(quest_art("interface",key) for key in INTERFACE)
    assert None not in urls and len(urls) == 42
    for period in PERIODS:
        for scene in {p[0] for p in PEOPLE.values()}:
            state["scene"] = scene
            rows = npc_view(state,7,period)["people"]
            assert len(rows) == len(present(scene,state,7,period))
            points = [(p["placement"]["x"],p["placement"]["y"]) for p in rows]
            assert len(points) == len(set(points))
            for x,y in points:
                assert 12 <= x <= 88 and 15 <= y <= 85
                assert all(((x-a)**2+((y-b)*.72)**2)**.5 >= 10
                           for a,b in HOTSPOT_LAYOUTS.get("scene:"+scene,{}).values())


def test_v2914c_personal_milestones_are_private_derived_and_non_scoring(game):
    a = view(game)
    m = a["casebook"]["milestones"]
    assert m["total"] == 21 and m["hidden_remaining"] == 2
    assert len(m["items"]) == 19
    assert not any(row["key"].startswith("hidden_") for row in m["items"])
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "npc_talk", "market_trader")
    for topic in ("local", "personal"):
        a = move(game, a, "npc_choose", topic)
    a = move(game, a, "npc_choose", "quest_accept")
    a = move(game, a, "npc_choose", "leave")
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "hotel")
    a = move(game, a, "npc_quest_task", "market_trader")
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "npc_talk", "market_trader")
    a = move(game, a, "npc_choose", "quest_finish")
    a = move(game, a, "npc_choose", "rumour")
    a = move(game, a, "npc_choose", "leave")
    a = move(game, a, "npc_rumour_search", "market_trader")
    rows = {r["key"]: r for r in a["casebook"]["milestones"]["items"]}
    assert all(rows[k]["unlocked"] for k in ("first_contact","first_favour","first_story"))
    assert rows["all_favours"]["progress"] == 1
    assert view(game)["casebook"]["milestones"] == a["casebook"]["milestones"]
    other = {r["key"]: r for r in view(game,102)["casebook"]["milestones"]["items"]}
    assert not other["first_contact"]["unlocked"]
    assert not other["first_favour"]["unlocked"]
    with game.store.connect() as con:
        for table in ("score_ledger","prize_awards","cosmetic_unlocks"):
            assert con.execute("SELECT COUNT(*) FROM "+table).fetchone()[0] == 0


def test_v2914d_chronicle_is_private_and_day_scoped(game):
    a = view(game)
    assert [r["day"] for r in a["casebook"]["chronicle"]] == [1]
    assert a["casebook"]["chronicle"][0]["points"] == 0
    a = move(game, a, "travel", "city")
    a = move(game, a, "travel", "market")
    a = move(game, a, "npc_talk", "market_trader")
    for topic in ("local", "personal"):
        a = move(game, a, "npc_choose", topic)
    a = move(game, a, "npc_choose", "rumour")
    a = move(game, a, "npc_choose", "leave")
    a = move(game, a, "npc_rumour_search", "market_trader")
    assert a["casebook"]["chronicle"][0]["stories"] == 1
    assert view(game, 102)["casebook"]["chronicle"][0]["stories"] == 0
    later = view(game, now=NOW + timedelta(days=1))
    assert [r["day"] for r in later["casebook"]["chronicle"]] == [1, 2]
    assert later["casebook"]["chronicle"][1]["stories"] == 0
    assert len(view(game)["casebook"]["chronicle"]) == 1
