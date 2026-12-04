"""Settings read from the environment.

ACCOUNTABLE_LOCAL         "1" is local mode: the SQLite file and the local user (RUN-7).
                          Off, the backend is the built app, on Supabase (DEPLOY).
ACCOUNTABLE_DB            local mode's SQLite file (default data/accountable.db)
ACCOUNTABLE_TEST_MODE     "1" mounts the test-only reset route, in local mode only
DATABASE_URL              the built app's database
SUPABASE_URL              the built app's Supabase project
SUPABASE_PUBLISHABLE_KEY  the key the browser signs in with
RENDER_EXTERNAL_HOSTNAME  set by Render: the host name the built app answers
"""

import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "data" / "accountable.db"
FRONTEND_DIST = ROOT / "frontend" / "dist"


class StartupError(Exception):
    """The built app can't start. The message says why (DEPLOY-5, DEPLOY-6)."""


@dataclass(frozen=True)
class Settings:
    local: bool
    db_path: Path
    test_mode: bool
    database_url: str | None = None
    supabase_url: str | None = None
    publishable_key: str | None = None
    render_hostname: str | None = None
    frontend_dist: Path = FRONTEND_DIST


def db_path() -> Path:
    return Path(os.environ.get("ACCOUNTABLE_DB") or DEFAULT_DB)


def test_mode() -> bool:
    return os.environ.get("ACCOUNTABLE_TEST_MODE") == "1"


def local_mode() -> bool:
    return os.environ.get("ACCOUNTABLE_LOCAL") == "1"


def _env(name: str) -> str | None:
    return os.environ.get(name, "").strip() or None


def from_env() -> Settings:
    """Local mode ignores the database and Supabase settings, even when they're set (RUN-7)."""
    if local_mode():
        return Settings(local=True, db_path=db_path(), test_mode=test_mode())
    return Settings(
        local=False,
        db_path=db_path(),
        # The reset route wipes the data, so the built app never has it, whatever is set.
        test_mode=False,
        database_url=_env("DATABASE_URL"),
        supabase_url=(_env("SUPABASE_URL") or "").rstrip("/") or None,
        publishable_key=_env("SUPABASE_PUBLISHABLE_KEY"),
        render_hostname=_env("RENDER_EXTERNAL_HOSTNAME"),
    )
