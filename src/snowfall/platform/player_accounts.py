"""RC1 invited username/password accounts in the isolated QA database.

All credentials are salted PBKDF2-HMAC-SHA256 hashes. Recovery requests are
not proof of ownership: staff verify identity independently before reset.
No plaintext password or invitation token is retained. Session issuance and
reset are serialized with the existing identity transaction lock.
"""
from datetime import datetime, timedelta, timezone
from hashlib import pbkdf2_hmac
import re
import secrets

from snowfall.platform.identity import IdentityError, digest
from snowfall.platform.web_access import INVITE

USERNAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{2,31}")
ITERATIONS = 600_000
DUMMY_SALT = "0" * 32


def username_key(name):
    if not isinstance(name, str) or not USERNAME.fullmatch(name):
        raise IdentityError("Username must be 3–32 letters, numbers, dots, underscores or hyphens")
    return name.lower()


def password_hash(password, salt):
    return pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt),
                       ITERATIONS).hex()


def new_password(password):
    if not isinstance(password, str) or not 12 <= len(password) <= 128:
        raise IdentityError("Choose a password of 12–128 characters")
    salt = secrets.token_hex(16)
    return salt, password_hash(password, salt)


def staff_identity(links, allowed):
    return any(link["provider"] == "discord" and link["subject"] in allowed
               for link in links)


class PlayerAccounts:
    def __init__(self, identities, season, *, since=None):
        self.identities = identities
        self.season = season
        self.since = since

    def provision(self):
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                cur.execute("""CREATE TABLE IF NOT EXISTS snowfall_password_accounts (
                    player_id BIGINT PRIMARY KEY REFERENCES snowfall_identity_principals(player_id),
                    season_key TEXT NOT NULL, username TEXT NOT NULL, username_key TEXT NOT NULL UNIQUE,
                    salt TEXT NOT NULL, password_hash TEXT NOT NULL,
                    must_change BOOLEAN NOT NULL DEFAULT FALSE, temporary_until TIMESTAMPTZ,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
                cur.execute("""CREATE TABLE IF NOT EXISTS snowfall_password_requests (
                    player_id BIGINT PRIMARY KEY REFERENCES snowfall_password_accounts(player_id),
                    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    resolved_at TIMESTAMPTZ, resolved_by TEXT)""")

    def has_account(self, player):
        with self.identities._connect() as con:
            return bool(con.execute("""SELECT 1 FROM snowfall_password_accounts
                WHERE player_id=%s AND season_key=%s AND NOT must_change""",
                (player,self.season)).fetchone())

    def _session(self, cur, player):
        token = secrets.token_urlsafe(36)
        csrf = digest("snowfall-csrf:" + token)
        cur.execute("""INSERT INTO snowfall_identity_sessions
            (token_hash,csrf_hash,player_id,expires_at) VALUES(%s,%s,%s,%s)""",
            (digest(token),digest(csrf),player,datetime.now(timezone.utc)+timedelta(hours=12)))
        return player, token, csrf

    def register(self, invite, username, password):
        name = username_key(username)
        if not INVITE.fullmatch(invite):
            raise IdentityError("Invalid or expired invitation")
        salt, hashed = new_password(password)
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                cur.execute("""SELECT issued_at FROM snowfall_web_invites WHERE token_hash=%s
                    AND season_key=%s AND redeemed_at IS NULL AND expires_at>now() FOR UPDATE""",
                    (digest(invite),self.season))
                row = cur.fetchone()
                if not row or (self.since is not None and row[0] < self.since):
                    raise IdentityError("Invalid or expired invitation")
                cur.execute("SELECT 1 FROM snowfall_password_accounts WHERE username_key=%s",(name,))
                if cur.fetchone():
                    raise IdentityError("Username unavailable")
                cur.execute("SELECT nextval('snowfall_identity_player_seq')")
                player = cur.fetchone()[0]
                cur.execute("INSERT INTO snowfall_identity_principals(player_id) VALUES(%s)",(player,))
                cur.execute("""INSERT INTO snowfall_password_accounts
                    (player_id,season_key,username,username_key,salt,password_hash)
                    VALUES(%s,%s,%s,%s,%s,%s)""",(player,self.season,username,name,salt,hashed))
                cur.execute("""UPDATE snowfall_web_invites SET redeemed_at=now(),player_id=%s
                    WHERE token_hash=%s""",(player,digest(invite)))
                return self._session(cur,player)

    def login(self, username, password, replacement=None):
        name = username_key(username)
        if not isinstance(password,str) or not 1 <= len(password) <= 128:
            raise IdentityError("Invalid username or password")
        # Hash outside the shared lock; check the hash again under lock so a
        # concurrent reset cannot resurrect an old session.
        with self.identities._connect() as con:
            row = con.execute("""SELECT player_id,salt,password_hash FROM snowfall_password_accounts
                WHERE season_key=%s AND username_key=%s""",(self.season,name)).fetchone()
        candidate = password_hash(password,row[1] if row else DUMMY_SALT)
        if not row or not secrets.compare_digest(candidate,row[2]):
            raise IdentityError("Invalid username or password")
        next_hash = new_password(replacement) if replacement is not None else None
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                cur.execute("""SELECT password_hash,must_change,temporary_until FROM snowfall_password_accounts
                    WHERE player_id=%s AND season_key=%s FOR UPDATE""",(row[0],self.season))
                current = cur.fetchone()
                if not current or not secrets.compare_digest(current[0],candidate):
                    raise IdentityError("Invalid username or password")
                if current[1]:
                    if current[2] is None or current[2] <= datetime.now(timezone.utc):
                        raise IdentityError("Temporary password expired; request another reset")
                    if replacement is None:
                        return None
                    if secrets.compare_digest(password.encode("utf-8"),replacement.encode("utf-8")):
                        raise IdentityError("Choose a different password")
                    cur.execute("""UPDATE snowfall_password_accounts SET salt=%s,password_hash=%s,
                        must_change=FALSE,temporary_until=NULL WHERE player_id=%s""",
                        (*next_hash,row[0]))
                    cur.execute("DELETE FROM snowfall_identity_sessions WHERE player_id=%s",(row[0],))
                elif replacement is not None:
                    raise IdentityError("No temporary password change required")
                return self._session(cur,row[0])

    def request_reset(self, username):
        try:
            name = username_key(username)
        except IdentityError:
            return
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                cur.execute("""INSERT INTO snowfall_password_requests(player_id)
                    SELECT player_id FROM snowfall_password_accounts WHERE season_key=%s AND username_key=%s
                    ON CONFLICT(player_id) DO UPDATE SET requested_at=now(),resolved_at=NULL,resolved_by=NULL
                    WHERE snowfall_password_requests.resolved_at IS NOT NULL
                    AND snowfall_password_requests.requested_at < now()-interval '10 minutes'""",
                    (self.season,name))

    def pending(self):
        with self.identities._connect() as con:
            rows = con.execute("""SELECT a.username,r.requested_at FROM snowfall_password_requests r
                JOIN snowfall_password_accounts a USING(player_id)
                WHERE a.season_key=%s AND r.resolved_at IS NULL
                ORDER BY r.requested_at LIMIT 200""",(self.season,)).fetchall()
        return [{"username":r[0],"requested_at":r[1].isoformat()} for r in rows]

    def reset(self, username, actor, *, manual=False):
        name = username_key(username)
        temporary = secrets.token_urlsafe(24)
        salt, hashed = new_password(temporary)
        with self.identities._connect() as con:
            with con.cursor() as cur:
                self.identities._lock(cur)
                if manual:
                    cur.execute("""SELECT player_id FROM snowfall_password_accounts
                        WHERE season_key=%s AND username_key=%s FOR UPDATE""",(self.season,name))
                else:
                    cur.execute("""SELECT a.player_id FROM snowfall_password_accounts a
                        JOIN snowfall_password_requests r USING(player_id)
                        WHERE a.season_key=%s AND a.username_key=%s AND r.resolved_at IS NULL
                        FOR UPDATE OF a,r""",(self.season,name))
                row = cur.fetchone()
                if not row:
                    raise IdentityError("Player password account not found" if manual else "No pending recovery request")
                cur.execute("""UPDATE snowfall_password_accounts SET salt=%s,password_hash=%s,
                    must_change=TRUE,temporary_until=now()+interval '24 hours' WHERE player_id=%s""",
                    (salt,hashed,row[0]))
                cur.execute("DELETE FROM snowfall_identity_sessions WHERE player_id=%s",(row[0],))
                if manual:
                    # Record the staff action even when the player did not request recovery.
                    cur.execute("""INSERT INTO snowfall_password_requests(player_id,requested_at,resolved_at,resolved_by)
                        VALUES(%s,now(),now(),%s) ON CONFLICT(player_id) DO UPDATE SET
                        requested_at=CASE WHEN snowfall_password_requests.resolved_at IS NULL
                                          THEN snowfall_password_requests.requested_at ELSE now() END,
                        resolved_at=now(),resolved_by=EXCLUDED.resolved_by""",(row[0],str(actor)))
                else:
                    cur.execute("""UPDATE snowfall_password_requests SET resolved_at=now(),resolved_by=%s
                        WHERE player_id=%s""",(str(actor),row[0]))
        return temporary
