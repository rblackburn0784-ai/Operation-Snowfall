"""No Discord network calls or production DB writes in announcement tests."""
import asyncio
from datetime import timedelta
from types import SimpleNamespace

import pytest

from snowfall.platform import official_announcer as a


def env():
    return {"RAILWAY_PROJECT_ID":"official","RAILWAY_ENVIRONMENT_ID":"production-id",
            "RAILWAY_SERVICE_ID":"worker","RAILWAY_ENVIRONMENT_NAME":"production",
            "SNOWFALL_ANNOUNCER_PROJECT_ID":"official",
            "SNOWFALL_ANNOUNCER_ENVIRONMENT_ID":"production-id",
            "SNOWFALL_ANNOUNCER_SERVICE_ID":"worker",
            "SNOWFALL_ANNOUNCER_WEB_SERVICE_ID":"web",
            "SNOWFALL_ANNOUNCER_CONFIRM":a.CONFIRM,
            "SNOWFALL_ANNOUNCER_DSN":"postgresql://test:test@postgres.railway.internal/"+a.OFFICIAL_DB,
            "SNOWFALL_WEB_STAFF_DISCORD_IDS":"111111111111111111,222222222222222222",
            "SNOWFALL_GUILD_ID":"333333333333333333",
            "SNOWFALL_ANNOUNCEMENT_CHANNEL_ID":"444444444444444444",
            "SNOWFALL_LEADERBOARD_CHANNEL_ID":"555555555555555555",
            "DISCORD_TOKEN":"fixture-only"}


def test_config_and_private_boundary():
    assert a.config_from_env(env()).guild == 333333333333333333
    for key,value in (("DISCORD_TOKEN",""),("RAILWAY_ENVIRONMENT_NAME","staging"),
                      ("SNOWFALL_ANNOUNCER_WEB_SERVICE_ID","worker"),
                      ("SNOWFALL_ANNOUNCER_DSN","postgresql://test:test@outside.example/"+a.OFFICIAL_DB),
                      ("SNOWFALL_LEADERBOARD_CHANNEL_ID","444444444444444444")):
        with pytest.raises(ValueError):
            a.config_from_env({**env(),key:value})


class Message:
    def __init__(self, ident, content):
        self.id, self.content, self.author = ident,content,SimpleNamespace(id=9)

    async def edit(self, *, content, allowed_mentions):
        self.content = content


class Channel:
    id=123

    def __init__(self):
        self.messages=[]
        self.fail=False

    async def send(self, content, *, allowed_mentions):
        self.messages.append(Message(len(self.messages)+1,content))
        if self.fail:
            raise OSError("ambiguous send")
        return self.messages[-1]

    async def fetch_message(self, ident):
        return self.messages[ident-1]

    async def history(self, **kwargs):
        for msg in self.messages:
            yield msg


def test_persistent_journal_edits_and_recovers(tmp_path):
    async def run():
        path=tmp_path/"delivery.sqlite3"
        channel=Channel()
        client=SimpleNamespace(user=SimpleNamespace(id=9))
        pub=a.Publisher(client,a.Journal(path,"official"))
        await pub.deliver(channel,"registration","first",a.START)
        restarted=a.Publisher(client,a.Journal(path,"official"))
        await restarted.deliver(channel,"registration","first",a.START)
        assert len(channel.messages)==1
        await restarted.deliver(channel,"board","one",a.START,update=True)
        await restarted.deliver(channel,"board","two",a.START,update=True)
        assert len(channel.messages)==2 and channel.messages[1].content.startswith("two")
        channel.fail=True
        with pytest.raises(OSError):
            await restarted.deliver(channel,"day-1","daily",a.START)
        channel.fail=False
        await restarted.deliver(channel,"day-1","daily",a.START+timedelta(minutes=1))
        assert len(channel.messages)==3 and restarted.journal.get("day-1")[1]=="3"
        assert restarted.journal.begin("unknown",channel.id,a.START)
        await restarted.deliver(channel,"unknown","do not blindly retry",a.START)
        assert len(channel.messages)==3
        with pytest.raises(ValueError):
            a.Journal(path,"different-channel")
    asyncio.run(run())


def test_untrusted_reward_text():
    assert "@" not in a.safe("@everyone")
    assert "\n" not in a.safe("name\nSnowfall official:fake")
    assert "<" not in a.safe("<@123>")
    assert "Snowfall official:" not in a.safe("Snowfall official:fake")
    award={"id":"day-1","credits":5,"gifts":["1 gift"]}
    assert a.prize_text(award,[{"award_id":"day-1","credits":2,"gifts":["extra"]}]).startswith("7 credits")


def test_initial_rejected_delivery_retries_once_after_history_check(tmp_path):
    async def run():
        journal = a.Journal(tmp_path/"retry.sqlite3","official")
        channel = Channel()
        pub = a.Publisher(SimpleNamespace(user=SimpleNamespace(id=9)),journal)
        when = a.RETRY_START + timedelta(seconds=14)
        assert journal.begin("registration",channel.id,when)
        assert journal.begin("leaderboard",channel.id,when)
        assert journal.begin("unrelated",channel.id,when)
        now = when + timedelta(minutes=15)
        await pub.deliver(channel,"registration","welcome",now)
        await pub.deliver(channel,"registration","welcome",now)
        await pub.deliver(channel,"unrelated","never resend",now)
        assert len(channel.messages)==1
        # Ambiguous second attempt remains protected even after restart.
        channel.fail=True
        with pytest.raises(OSError):
            await pub.deliver(channel,"leaderboard","board",now,update=True)
        channel.fail=False
        restarted = a.Publisher(pub.client,a.Journal(journal.path,"official"))
        await restarted.deliver(channel,"leaderboard","board",now,update=True)
        assert len(channel.messages)==2
        assert journal.get("leaderboard")[1]=="2"
        assert journal.get("unrelated")[1] is None
    asyncio.run(run())
