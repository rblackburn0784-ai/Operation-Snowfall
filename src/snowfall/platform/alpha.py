"""Closed-alpha policy and private feedback, isolated QA only."""
from dataclasses import dataclass
from datetime import datetime, timezone
import re


@dataclass(frozen=True)
class AlphaPolicy:
    enabled: bool = False
    since: datetime | None = None
    discord_ids: frozenset = frozenset()
    backup_reference: str = ""

    @classmethod
    def from_env(cls, env):
        if env.get("SNOWFALL_CLOSED_ALPHA") != "1":
            return cls()
        from snowfall.platform.staging import require_staging
        require_staging(env)
        raw = env.get("SNOWFALL_ALPHA_INVITES_SINCE", "")
        try:
            since = datetime.fromisoformat(raw)
            if since.tzinfo is None:
                raise ValueError()
            since = since.astimezone(timezone.utc)
        except ValueError:
            raise ValueError("Alpha requires an explicit invitation cutoff timestamp") from None
        ids = frozenset(x.strip() for x in env.get("SNOWFALL_ALPHA_DISCORD_IDS", "").split(",") if x.strip())
        if len(ids) > 8 or any(not re.fullmatch(r"[0-9]{15,25}", x) for x in ids):
            raise ValueError("Invalid alpha Discord invitation list")
        reference = env.get("SNOWFALL_ALPHA_BACKUP_REFERENCE", "").strip()
        if reference and not re.fullmatch(r"[A-Za-z0-9_.:-]{8,128}", reference):
            raise ValueError("Invalid alpha backup reference")
        return cls(True, since, ids, reference)

    def allows_discord(self, links, staff_ids):
        return any(x["provider"] == "discord" and
                   x["subject"] in (self.discord_ids | staff_ids) for x in links)

    def check_lifecycle(self, action):
        if not self.enabled:
            return
        if action not in ("restart", "reset"):
            raise ValueError("Alpha runs seven normal days; day skipping and extension disabled")
        if not self.backup_reference:
            raise ValueError("Verified backup reference required before alpha restart or reset")


class AlphaFeedback:
    def __init__(self, identities, season):
        if season != "web-qa-2026":
            raise ValueError("Feedback is isolated QA only")
        self.identities = identities
        self.season = season

    def provision(self):
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                cur.execute("""CREATE TABLE IF NOT EXISTS snowfall_alpha_feedback (
                    season_key TEXT NOT NULL, player_id BIGINT NOT NULL,
                    request_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('bug','feedback')),
                    message TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    PRIMARY KEY(season_key,player_id,request_id))""")

    def submit(self, player, kind, message, request_id):
        message = message.strip()
        if kind not in ("bug", "feedback") or not 5 <= len(message) <= 1500:
            raise ValueError("Invalid feedback")
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                cur.execute("""SELECT kind,message FROM snowfall_alpha_feedback
                    WHERE season_key=%s AND player_id=%s AND request_id=%s""",
                    (self.season, player, request_id))
                prior = cur.fetchone()
                if prior:
                    if tuple(prior) != (kind, message):
                        raise ValueError("Feedback request already used")
                    return
                cur.execute("""SELECT COUNT(*) FROM snowfall_alpha_feedback
                    WHERE season_key=%s AND player_id=%s
                    AND created_at > now() - interval '1 hour'""", (self.season, player))
                if cur.fetchone()[0] >= 10:
                    raise ValueError("Feedback limit reached; try again later")
                cur.execute("""INSERT INTO snowfall_alpha_feedback
                    (season_key,player_id,request_id,kind,message) VALUES(%s,%s,%s,%s,%s)""",
                    (self.season, player, request_id, kind, message))

    def summary(self, since):
        with self.identities._connect() as con:
            counts = con.execute("""SELECT COUNT(*), COUNT(*) FILTER (WHERE kind='bug'),
                COUNT(DISTINCT player_id) FROM snowfall_alpha_feedback
                WHERE season_key=%s AND created_at >= %s""", (self.season, since)).fetchone()
            rows = con.execute("""SELECT player_id,kind,message,created_at FROM snowfall_alpha_feedback
                WHERE season_key=%s AND created_at >= %s ORDER BY created_at DESC LIMIT 100""",
                (self.season, since)).fetchall()
        return {"total": counts[0], "bugs": counts[1], "reporters": counts[2],
                "reports": [{"player_id": str(r[0]), "kind": r[1], "message": r[2],
                             "created_at": r[3].isoformat()} for r in rows]}
