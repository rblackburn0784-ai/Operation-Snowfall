"""QA-only host-invited web accounts with opaque 256-bit credentials."""
from datetime import datetime, timedelta, timezone
import re
import secrets
from snowfall.platform.identity import IdentityError, digest

INVITE = re.compile(r"sf-invite-[0-9a-f]{64}")
KEY = re.compile(r"sf-key-[0-9a-f]{64}")


def allows_gameplay(links, web_access=False, *, standalone=False):
    allowed = {"underworld", "discord"} if standalone else {"underworld"}
    return bool((standalone and web_access) or any(link["provider"] in allowed for link in links))


class WebAccessRepository:
    def __init__(self, identities, season, *, alpha_since=None):
        self.identities = identities
        self.season = season
        self.alpha_since = alpha_since

    def provision(self):
        # Called only after protected QA bootstrap has verified its database marker.
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                cur.execute("""CREATE TABLE IF NOT EXISTS snowfall_web_invites (
                    token_hash TEXT PRIMARY KEY, season_key TEXT NOT NULL,
                    issued_by TEXT NOT NULL, issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    expires_at TIMESTAMPTZ NOT NULL, redeemed_at TIMESTAMPTZ,
                    player_id BIGINT REFERENCES snowfall_identity_principals(player_id))""")
                cur.execute("""CREATE TABLE IF NOT EXISTS snowfall_web_credentials (
                    key_hash TEXT PRIMARY KEY, season_key TEXT NOT NULL,
                    player_id BIGINT NOT NULL UNIQUE REFERENCES snowfall_identity_principals(player_id),
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")

    def issue(self, actor):
        token = "sf-invite-" + secrets.token_hex(32)
        expiry = datetime.now(timezone.utc) + timedelta(days=7)
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                if self.alpha_since is not None:
                    cur.execute("""SELECT COUNT(*) FROM snowfall_web_invites WHERE season_key=%s
                        AND issued_at >= %s AND (redeemed_at IS NOT NULL OR expires_at>now())""",
                        (self.season, self.alpha_since))
                    if cur.fetchone()[0] >= 8:
                        raise IdentityError("Closed alpha private invitation limit reached")
                cur.execute("""SELECT COUNT(*) FROM snowfall_web_invites WHERE season_key=%s
                    AND redeemed_at IS NULL AND expires_at>now()""", (self.season,))
                if cur.fetchone()[0] >= 200:
                    raise IdentityError("Outstanding invitation limit reached")
                cur.execute("""INSERT INTO snowfall_web_invites
                    (token_hash,season_key,issued_by,expires_at) VALUES(%s,%s,%s,%s)""",
                    (digest(token), self.season, str(actor), expiry))
        return token, expiry

    def delete_unused(self, reference):
        """Invalidate exactly one active unredeemed invitation in this season."""
        if not re.fullmatch(r"[0-9a-f]{16}", reference):
            raise IdentityError("Invalid invitation reference")
        with self.identities._connect() as con:
            with con.cursor() as cur:
                # Serialize with both signup paths; reject ambiguous references.
                self.identities._lock(cur)
                cur.execute("""SELECT token_hash FROM snowfall_web_invites
                    WHERE season_key=%s AND LEFT(token_hash,16)=%s FOR UPDATE""",
                    (self.season, reference))
                matches = cur.fetchall()
                if len(matches) != 1:
                    raise IdentityError("Invitation is missing or ambiguous")
                cur.execute("""DELETE FROM snowfall_web_invites
                    WHERE season_key=%s AND token_hash=%s AND redeemed_at IS NULL
                    AND player_id IS NULL AND expires_at>now()
                    RETURNING token_hash""", (self.season, matches[0][0]))
                if cur.fetchone() is None:
                    raise IdentityError("Only unused, unexpired invitations can be deleted")

    def redeem(self, invite, key):
        if not INVITE.fullmatch(invite) or not KEY.fullmatch(key):
            raise IdentityError("Invalid or expired invitation")
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                cur.execute("""SELECT player_id FROM snowfall_web_invites WHERE token_hash=%s
                    AND season_key=%s AND redeemed_at IS NULL AND expires_at>now() FOR UPDATE""",
                    (digest(invite), self.season))
                if cur.fetchone() is None:
                    raise IdentityError("Invalid or expired invitation")
                if self.alpha_since is not None:
                    cur.execute("""SELECT 1 FROM snowfall_web_invites WHERE token_hash=%s
                        AND issued_at >= %s""", (digest(invite), self.alpha_since))
                    if cur.fetchone() is None:
                        raise IdentityError("Invitation predates the closed alpha")
                cur.execute("SELECT 1 FROM snowfall_web_credentials WHERE key_hash=%s", (digest(key),))
                if cur.fetchone():
                    raise IdentityError("Access key already registered; sign in instead")
                cur.execute("SELECT nextval('snowfall_identity_player_seq')")
                player = cur.fetchone()[0]
                cur.execute("INSERT INTO snowfall_identity_principals(player_id) VALUES(%s)", (player,))
                cur.execute("""INSERT INTO snowfall_web_credentials(key_hash,season_key,player_id)
                    VALUES(%s,%s,%s)""", (digest(key), self.season, player))
                cur.execute("""UPDATE snowfall_web_invites SET redeemed_at=now(),player_id=%s
                    WHERE token_hash=%s""", (player, digest(invite)))
                return player

    def authenticate(self, key):
        if not KEY.fullmatch(key):
            raise IdentityError("Invalid private access key")
        with self.identities._connect() as con:
            row = con.execute("""SELECT player_id FROM snowfall_web_credentials
                WHERE key_hash=%s AND season_key=%s""", (digest(key), self.season)).fetchone()
        if not row:
            raise IdentityError("Invalid private access key")
        return row[0]

    def has_account(self, player):
        with self.identities._connect() as con:
            return bool(con.execute("""SELECT 1 FROM snowfall_web_credentials
                WHERE player_id=%s AND season_key=%s""", (player, self.season)).fetchone())

    def has_alpha_account(self, player):
        if self.alpha_since is None:
            return False
        with self.identities._connect() as con:
            return bool(con.execute("""SELECT 1 FROM snowfall_web_invites i
                JOIN snowfall_web_credentials c ON c.player_id=i.player_id
                AND c.season_key=i.season_key
                WHERE i.player_id=%s AND i.season_key=%s AND i.issued_at >= %s
                AND i.redeemed_at IS NOT NULL""",
                (player, self.season, self.alpha_since)).fetchone())
