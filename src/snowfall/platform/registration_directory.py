"""Official staff-only registration directory; never returns credentials or bearer tokens."""


def directory(identities, season, staff_ids, actor):
    with identities._connect() as con:
        con.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        rows = con.execute("""SELECT COALESCE(a.player_id,p.discord_user_id),a.username,
            p.mr_username,p.city,p.joined_at_utc,a.must_change,
            EXISTS(SELECT 1 FROM snowfall_identity_links l
                WHERE l.player_id=COALESCE(a.player_id,p.discord_user_id)
                AND l.provider='discord' AND l.subject=ANY(%s))
            FROM (SELECT * FROM snowfall_password_accounts WHERE season_key=%s) a
            FULL OUTER JOIN (SELECT * FROM players WHERE season_key=%s) p
            ON a.player_id=p.discord_user_id
            ORDER BY COALESCE(p.mr_username,a.username),COALESCE(a.player_id,p.discord_user_id)""",
            (list(staff_ids),season,season)).fetchall()
        codes = con.execute("""SELECT LEFT(i.token_hash,16),i.issued_by,i.issued_at,
            i.expires_at,i.redeemed_at,i.player_id,a.username,p.mr_username,p.city,
            CASE WHEN i.redeemed_at IS NOT NULL THEN 'used'
                 WHEN i.expires_at<=now() THEN 'expired' ELSE 'unused' END
            FROM snowfall_web_invites i
            LEFT JOIN snowfall_password_accounts a ON a.player_id=i.player_id AND a.season_key=i.season_key
            LEFT JOIN players p ON p.discord_user_id=i.player_id AND p.season_key=i.season_key
            WHERE i.season_key=%s ORDER BY i.issued_at DESC,i.token_hash""",(season,)).fetchall()
    references = {r[5]:r[0] for r in codes if r[4] is not None and r[5] is not None}
    players = [{"username":r[1],"character":r[2],"city":r[3],"joined_at":r[4],
                "recovery_required":bool(r[5]),"kind":"Staff" if r[6] else "Player",
                "reference":references.get(r[0])} for r in rows]
    invitations = [{"reference":r[0],"issuer":"You" if r[1]==actor else "Other organiser",
                    "issued_at":r[2],"expires_at":r[3],"redeemed_at":r[4],
                    "username":r[6],"character":r[7],"city":r[8],"status":r[9]} for r in codes]
    summary = {"registered":sum(p["character"] is not None for p in players),
               "accounts":sum(p["username"] is not None for p in players)}
    summary.update({status:sum(i["status"]==status for i in invitations)
                    for status in ("used","unused","expired")})
    return {"scope":"OFFICIAL_STAFF_DIRECTORY","players":players,"invitations":invitations,
            "summary":summary}
