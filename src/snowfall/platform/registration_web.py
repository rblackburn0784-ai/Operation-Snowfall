"""Official pre-event registration entrypoint. Never starts the competition."""
from dataclasses import replace
import os
from pathlib import Path

from snowfall.db.postgres import PostgresStore
from snowfall.platform.api import APISettings, create_app
from snowfall.platform.fresh_release import verify_official
from snowfall.platform.game import SharedGame
from snowfall.platform.identity import IdentityRepository
from snowfall.platform.staging_web import attach_web_ui


def create_registration_app(env=None, *, oauth_http=None):
    env = dict(os.environ if env is None else env)
    dsn,ids = verify_official(env)
    cfg = APISettings.from_env(env)
    if not cfg.discord_client_id or not cfg.cookie_secure:
        raise ValueError("Official registration requires HTTPS and configured staff OAuth")
    cfg = replace(cfg,standalone_login=True,registration_gates=True,
                  registration_only=True,staff_discord_ids=ids)
    identities = IdentityRepository(dsn)
    game = SharedGame(PostgresStore(dsn,practice_root=Path.cwd()),cfg.season_key)
    app = attach_web_ui(create_app(cfg,identity=identities,game=game,oauth_http=oauth_http),
                        identities,cfg,env=env,game=game)
    return app


def main():
    import uvicorn
    uvicorn.run(create_registration_app(),host="0.0.0.0",
                port=int(os.getenv("PORT","8080")),proxy_headers=False,server_header=False)


if __name__ == "__main__":
    main()
