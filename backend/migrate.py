"""Brings a database up to the latest migration, and fills a new one with the sample data.

    uv run python -m backend.migrate    the team's database, at DATABASE_URL

Render runs it as the service starts, before uvicorn (DEPLOY-4). Local mode does the same
for its file when the backend starts (RUN-3).
"""

import sys
from datetime import date

from sqlalchemy import Connection, Engine

from backend import sample_data, settings
from backend.db import is_empty, make_engine, upgrade


def _load_sample(conn: Connection) -> None:
    sample_data.load_sample(conn, date.today())


def prepare(engine: Engine) -> bool:
    """Brings the database up to the latest migration and, if it had no tables, loads the
    sample data in the same transaction. If the load fails, the tables go too, so the next
    start still finds the database new. Returns whether it loaded the sample data."""
    is_new = is_empty(engine)
    upgrade(engine, then=_load_sample if is_new else None)
    return is_new


def main() -> int:
    url = settings.from_env().database_url
    if url is None:
        print("DATABASE_URL isn't set, so there's no database to migrate.", file=sys.stderr)
        return 1
    engine = make_engine(url)
    try:
        is_new = prepare(engine)
    finally:
        engine.dispose()
    print("The database is at the latest migration." + (" The sample data is loaded." if is_new else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
