"""The engine, the shared MetaData and the per-request connection.

SQLite-specific settings live here and nowhere else, so the move to Postgres
later only touches this file.
"""

from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Connection, DateTime, Engine, MetaData, Table, TypeDecorator, create_engine, event, insert

metadata = MetaData()

# The largest whole number the database holds (SQLite's INTEGER, and Postgres's bigint
# later). A bigger one fails in the driver, so it's refused before it gets there.
MAX_INTEGER = 2**63 - 1


class UtcDateTime(TypeDecorator):
    """Stores times as UTC and hands back timezone-aware datetimes."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect):
        if value is None:
            return None
        return value.replace(tzinfo=UTC)


def utc_now() -> datetime:
    return datetime.now(UTC)


def add_row(conn: Connection, table: Table, **values) -> int:
    """Adds a row and returns its id."""
    return conn.execute(insert(table).values(**values).returning(table.c.id)).scalar_one()


def make_engine(path: Path) -> Engine:
    engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"timeout": 5, "check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_conn, _record):
        # Let SQLAlchemy, not the sqlite3 module, decide when transactions begin.
        dbapi_conn.isolation_level = None
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.execute("PRAGMA busy_timeout = 5000")
        cursor.execute("PRAGMA journal_mode = WAL")
        cursor.close()

    @event.listens_for(engine, "begin")
    def _on_begin(conn):
        # A transaction that will write takes the write lock as it starts. Taken later,
        # after a read, SQLite fails it with "database is locked" when another write is
        # under way, instead of waiting for it as the busy timeout allows.
        conn.exec_driver_sql("BEGIN IMMEDIATE" if conn.get_execution_options().get("writes") else "BEGIN")

    return engine


READ_METHODS = ("GET", "HEAD", "OPTIONS")


def get_conn(request: Request) -> Iterator[Connection]:
    """FastAPI dependency: one connection and one transaction per request. A request
    that can change data waits for a write already under way; a read never waits."""
    with request.app.state.engine.connect() as conn:
        conn.execution_options(writes=request.method not in READ_METHODS)
        with conn.begin():
            yield conn


# What every route takes. It commits when the route returns, before the reply is
# sent: FastAPI's default scope would commit after the reply, so a request made as
# soon as a save answers could read the data from before it.
Conn = Annotated[Connection, Depends(get_conn, scope="function")]
