"""Brings a database up to the latest migration, and fills a new one with the sample data.

    uv run python -m backend.migrate    the team's database, at DATABASE_URL

Render runs it as the service starts, before uvicorn (DEPLOY-4). Local mode does the same
for its file when the backend starts (RUN-3).
"""

import sys
from datetime import date

from sqlalchemy import Engine

from backend import sample_data, settings
from backend.db import is_empty, make_engine, upgrade, writing


def prepare(engine: Engine, is_new: bool) -> None:
    upgrade(engine)
    if is_new:
        with writing(engine) as conn:
            sample_data.load_sample(conn, date.today())


def main() -> int:
    url = settings.from_env().database_url
    if url is None:
        print("DATABASE_URL isn't set, so there's no database to migrate.", file=sys.stderr)
        return 1
    engine = make_engine(url)
    try:
        is_new = is_empty(engine)
        prepare(engine, is_new)
    finally:
        engine.dispose()
    print("The database is at the latest migration." + (" The sample data is loaded." if is_new else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
