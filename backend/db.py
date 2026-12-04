"""The engine, the shared MetaData, the per-request connection and the migrations.

SQL that only one database understands, SQLite's pragmas and Postgres's advisory lock,
lives here and in the migrations, and nowhere else.
"""

from collections.abc import Callable, Generator, Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from fastapi import Depends, Request
from sqlalchemy import (
    BigInteger,
    Connection,
    DateTime,
    Engine,
    Integer,
    MetaData,
    Table,
    TypeDecorator,
    create_engine,
    event,
    insert,
    inspect,
)
from sqlalchemy.dialects import postgresql, sqlite

metadata = MetaData()

# The largest whole number the database holds: SQLite's INTEGER and Postgres's BIGINT.
# A bigger one fails in the driver, so it's refused before it gets there.
MAX_INTEGER = 2**63 - 1

# Ids, links and deal values. Postgres's INTEGER stops at 2,147,483,647, below the deal
# value limit, so they're BIGINT there. SQLite needs INTEGER for an id that counts up.
Id = BigInteger().with_variant(Integer(), "sqlite")

MIGRATIONS = Path(__file__).resolve().parent / "migrations"

# The one advisory lock every write takes on Postgres, so writes take turns (decision 31).
WRITE_LOCK = 7_291_044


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


def insert_if_missing(conn: Connection, table: Table, key: str, **values) -> None:
    """Adds a row unless one with the same `key` is already there, even one another
    request is adding at this moment."""
    dialect_insert = postgresql.insert if conn.dialect.name == "postgresql" else sqlite.insert
    conn.execute(dialect_insert(table).values(**values).on_conflict_do_nothing(index_elements=[key]))


def _sqlite_engine(url: str) -> Engine:
    engine = create_engine(url, connect_args={"timeout": 5, "check_same_thread": False})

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


def _postgres_engine(url: str) -> Engine:
    # Supabase's connection string reads as psycopg2 to SQLAlchemy; the driver is psycopg 3.
    url = url.replace("postgresql://", "postgresql+psycopg://", 1).replace("postgres://", "postgresql+psycopg://", 1)
    engine = create_engine(url, pool_size=3, max_overflow=2, pool_pre_ping=True, pool_recycle=300)

    @event.listens_for(engine, "begin")
    def _on_begin(conn):
        # Writes take turns, as they do on SQLite, waiting up to 5 seconds (decision 31).
        if conn.get_execution_options().get("writes"):
            conn.exec_driver_sql("SET LOCAL lock_timeout = '5s'")
            conn.exec_driver_sql(f"SELECT pg_advisory_xact_lock({WRITE_LOCK})")

    return engine


def make_engine(target: Path | str) -> Engine:
    """An engine for a SQLite file, given its path, or for a database URL."""
    url = f"sqlite:///{target}" if isinstance(target, Path) else target
    return _sqlite_engine(url) if url.startswith("sqlite") else _postgres_engine(url)


READ_METHODS = ("GET", "HEAD", "OPTIONS")


def get_conn(request: Request) -> Iterator[Connection]:
    """FastAPI dependency: one connection and one transaction per request. A request
    that can change data waits for a write already under way; a read never waits."""
    with request.app.state.engine.connect() as conn:
        conn.execution_options(writes=request.method not in READ_METHODS)
        with conn.begin():
            yield conn


@contextmanager
def writing(engine: Engine) -> Generator[Connection]:
    """A transaction outside any request that will write, so it waits its turn too."""
    with engine.connect() as conn:
        conn.execution_options(writes=True)
        with conn.begin():
            yield conn


# What every route takes. It commits when the route returns, before the reply is
# sent: FastAPI's default scope would commit after the reply, so a request made as
# soon as a save answers could read the data from before it.
Conn = Annotated[Connection, Depends(get_conn, scope="function")]


# Migrations (data-and-api.md). Alembic is set up here in code, so there's no alembic.ini.


def alembic_config(conn: Connection | None = None) -> Config:
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    config.attributes["connection"] = conn
    return config


def head_revision() -> str:
    head = ScriptDirectory.from_config(alembic_config()).get_current_head()
    assert head is not None
    return head


def current_revision(engine: Engine) -> str | None:
    with engine.connect() as conn:
        return MigrationContext.configure(conn).get_current_revision()


def is_empty(engine: Engine) -> bool:
    """Whether the database has no tables at all."""
    with engine.connect() as conn:
        return not inspect(conn).get_table_names()


def _sqlite_foreign_keys(conn: Connection, state: str) -> None:
    # The pragma only takes effect outside a transaction, so it goes straight to the driver.
    cursor = conn.connection.cursor()
    cursor.execute(f"PRAGMA foreign_keys = {state}")
    cursor.close()


def upgrade(engine: Engine, then: Callable[[Connection], None] | None = None) -> None:
    """Brings the database up to the latest migration, then runs `then`, if given, in the same
    transaction. A file made before migrations existed is recognised by its tables and
    counts as 0001 (decision 15)."""
    with engine.connect() as conn:
        on_sqlite = conn.dialect.name == "sqlite"
        if on_sqlite:
            # Rebuilding a table drops the old one, and with foreign keys on that deletes
            # or unlinks the rows that point to it (plan risk 1).
            _sqlite_foreign_keys(conn, "OFF")
        try:
            conn.execution_options(writes=True)
            with conn.begin():
                config = alembic_config(conn)
                existing = inspect(conn).get_table_names()
                if "alembic_version" not in existing and "organizations" in existing:
                    command.stamp(config, "0001")
                command.upgrade(config, "head")
                if then:
                    then(conn)
                if on_sqlite:
                    broken = conn.exec_driver_sql("PRAGMA foreign_key_check").all()
                    if broken:
                        raise RuntimeError(f"The migration left links to rows that don't exist: {broken}")
        finally:
            if on_sqlite:
                _sqlite_foreign_keys(conn, "ON")
