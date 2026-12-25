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
    full = env.get("SNOWFALL_OFFICIAL_GAME") == "1"
    dsn,ids = verify_official(env,allow_started=full)
    cfg = APISettings.from_env(env)
    if not cfg.discord_client_id or not cfg.cookie_secure:
        raise ValueError("Official registration requires HTTPS and configured staff OAuth")
    cfg = replace(cfg,standalone_login=True,registration_gates=True,
                  registration_only=True,official_game=full,staff_discord_ids=ids)
    identities = IdentityRepository(dsn)
    store = PostgresStore(dsn,practice_root=Path.cwd())
    if full:
        from snowfall.graphics import snowverhaul
        from snowfall.platform.official_event import install_official_arcades
        snowverhaul.activate()
        install_official_arcades(store,env)
    game = SharedGame(store,cfg.season_key,official_arcade=full,staff_ids=ids)
    app = attach_web_ui(create_app(cfg,identity=identities,game=game,oauth_http=oauth_http),
                        identities,cfg,env=env,game=game)
    return app


def main():
    import uvicorn
    if os.environ.get("SNOWFALL_OFFICIAL_GAME") == "1":
        from snowfall.platform.official_event import ARCADE_FLAGS
        for flag in ARCADE_FLAGS:
            os.environ.setdefault(flag,"1")
    uvicorn.run(create_registration_app(),host="0.0.0.0",
                port=int(os.getenv("PORT","8080")),proxy_headers=False,server_header=False)


if __name__ == "__main__":
    main()
