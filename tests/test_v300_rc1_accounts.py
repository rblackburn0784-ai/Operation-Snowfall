from snowfall.platform.player_accounts import new_password, password_hash, username_key, staff_identity
from snowfall.platform.identity import IdentityError
import pytest


def test_rc1_salted_password_and_case_insensitive_username():
    a, ah = new_password("a long test password")
    b, bh = new_password("a long test password")
    assert a != b and ah != bh
    assert password_hash("a long test password",a) == ah
    assert password_hash("incorrect password",a) != ah
    assert username_key("Test.Player") == "test.player"
    with pytest.raises(IdentityError):
        new_password("short")
    with pytest.raises(IdentityError):
        username_key("bad name")


def test_rc1_staff_requires_verified_discord_subject():
    allowed = frozenset({"111111111111111111","222222222222222222"})
    assert staff_identity([{"provider":"discord","subject":"111111111111111111"}],allowed)
    assert not staff_identity([{"provider":"discord","subject":"333333333333333333"}],allowed)
    assert not staff_identity([{"provider":"underworld","subject":"111111111111111111"}],allowed)
