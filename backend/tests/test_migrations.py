"""The migrations (decision 15): a new file gets exactly the tables in tables.py, a file made
before sign-in keeps all its data (plan risk 1), and Postgres gets row level security."""

import io
import sqlite3
from datetime import date
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import inspect, select

from backend import migrate, sample_data
from backend.crm.tables import ALL_TABLES, organizations, users
from backend.db import alembic_config, current_revision, head_revision, is_empty, make_engine, metadata, upgrade
from backend.sample_data import load_sample
from backend.tests.helpers import empty_database

SCHEMA_BEFORE_SIGN_IN = (Path(__file__).parent / "schema_before_sign_in.sql").read_text()
OLD_TABLES = ("organizations", "contacts", "deals", "activities", "stage_changes", "contact_events")


def migrated(path: Path):
    engine = make_engine(path)
    upgrade(engine)
    return engine


def raw_rows(path: Path, table: str, columns: list[str]) -> list[tuple]:
    with sqlite3.connect(path) as conn:
        return conn.execute(f"SELECT {', '.join(columns)} FROM {table} ORDER BY id").fetchall()


def old_columns(path: Path, table: str) -> list[str]:
    with sqlite3.connect(path) as conn:
        return [row[1] for row in conn.execute(f"PRAGMA table_info({table})")]


def file_before_sign_in(tmp_path: Path) -> Path:
    """A file as main made it, before migrations and sign-in, filled with the sample data, with
    a few records deleted so the ids have gaps, the last organization's included."""
    sample = make_engine(empty_database(tmp_path / "sample.db"))
    with sample.begin() as conn:
        load_sample(conn, date(2026, 11, 15))
    sample.dispose()

    path = tmp_path / "before-sign-in.db"
    with sqlite3.connect(path) as conn:
        conn.executescript(SCHEMA_BEFORE_SIGN_IN)
        conn.execute("ATTACH DATABASE ? AS sample", (str(tmp_path / "sample.db"),))
        for table in OLD_TABLES:
            columns = ", ".join(old_columns(path, table))
            conn.execute(f"INSERT INTO {table} ({columns}) SELECT {columns} FROM sample.{table}")
        conn.commit()
        conn.execute("DETACH DATABASE sample")
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("DELETE FROM organizations WHERE id = (SELECT max(id) FROM organizations)")
        conn.execute("DELETE FROM contacts WHERE id = 5")
        conn.commit()
    return path


def test_a_new_file_gets_exactly_the_tables_in_tables_py(tmp_path):
    engine = migrated(tmp_path / "new.db")
    built = make_engine(tmp_path / "from-metadata.db")
    metadata.create_all(built)
    with engine.connect() as conn:
        context = MigrationContext.configure(conn, opts={"compare_type": True, "compare_server_default": True})
        assert compare_metadata(context, metadata) == []
    # What compare_metadata doesn't look at: CHECK constraints, and ids that are never reused.
    with engine.connect() as migrated_conn, built.connect() as built_conn:
        for table in ALL_TABLES:
            checks = [
                sorted(
                    (c["name"], " ".join(c["sqltext"].split())) for c in inspect(conn).get_check_constraints(table.name)
                )
                for conn in (migrated_conn, built_conn)
            ]
            assert checks[0] == checks[1], table.name
            sql = migrated_conn.exec_driver_sql(f"SELECT sql FROM sqlite_master WHERE name = '{table.name}'").scalar()
            assert "AUTOINCREMENT" in sql, table.name
    assert current_revision(engine) == head_revision()


def test_a_file_made_before_sign_in_keeps_every_row_id_and_link(tmp_path):
    path = file_before_sign_in(tmp_path)
    columns = {table: old_columns(path, table) for table in OLD_TABLES}
    before = {table: raw_rows(path, table, columns[table]) for table in OLD_TABLES}
    with sqlite3.connect(path) as conn:
        last_organization = conn.execute("SELECT seq FROM sqlite_sequence WHERE name = 'organizations'").fetchone()[0]

    engine = migrated(path)
    with engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA foreign_key_check").all() == []
        people = conn.execute(select(users)).all()
    assert [(p.auth_id, p.name) for p in people] == [("local", "Local user")]
    local_user = people[0].id

    for table in OLD_TABLES:
        assert raw_rows(path, table, columns[table]) == before[table], table
        assert len(before[table]) > 0
    for table in ("organizations", "contacts", "deals", "activities"):
        who = raw_rows(path, table, ["created_by", "updated_by"])
        assert set(who) == {(local_user, local_user)}, table

    # The deleted last organization's id isn't handed out again.
    with engine.begin() as conn:
        new_id = conn.execute(
            organizations.insert().values(name="Added after", created_by=local_user, updated_by=local_user)
        ).inserted_primary_key[0]
    assert new_id == last_organization + 1
    engine.dispose()


def test_a_file_made_before_sign_in_with_no_records_gets_no_local_user(tmp_path):
    path = tmp_path / "empty-before.db"
    with sqlite3.connect(path) as conn:
        conn.executescript(SCHEMA_BEFORE_SIGN_IN)
    engine = migrated(path)
    with engine.connect() as conn:
        assert conn.execute(select(users)).all() == []
    assert current_revision(engine) == head_revision()


def test_a_file_already_up_to_date_is_left_alone(tmp_path):
    path = empty_database(tmp_path / "current.db")
    engine = make_engine(path)
    with engine.begin() as conn:
        load_sample(conn, date(2026, 11, 15))
    engine.dispose()
    with sqlite3.connect(path) as conn:
        before = list(conn.iterdump())
    migrated(path).dispose()
    with sqlite3.connect(path) as conn:
        assert list(conn.iterdump()) == before


@pytest.fixture
def team_database(tmp_path, monkeypatch) -> Path:
    path = tmp_path / "team.db"
    monkeypatch.delenv("ACCOUNTABLE_LOCAL")
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{path}")
    return path


def test_migrate_fills_an_empty_database_once(team_database, capsys):
    """What Render runs before uvicorn (DEPLOY-4)."""
    assert migrate.main() == 0
    assert "The sample data is loaded" in capsys.readouterr().out
    engine = make_engine(team_database)
    count = lambda: {t.name: len(engine.connect().execute(select(t)).all()) for t in ALL_TABLES}
    first = count()
    assert first["organizations"] == 12 and first["users"] == 3
    assert current_revision(engine) == head_revision()

    assert migrate.main() == 0
    assert "The sample data is loaded" not in capsys.readouterr().out
    assert count() == first
    engine.dispose()


def fail_to_load(conn, today):
    raise RuntimeError("The sample data failed to load")


def test_a_failed_sample_load_leaves_the_database_new_for_the_next_deploy(team_database, monkeypatch, capsys):
    """DEPLOY-4: the tables and the sample data go in together, so the next deploy loads it."""
    with monkeypatch.context() as patch:
        patch.setattr(sample_data, "load_sample", fail_to_load)
        with pytest.raises(RuntimeError, match="failed to load"):
            migrate.main()
    assert is_empty(make_engine(team_database))

    assert migrate.main() == 0
    assert "The sample data is loaded" in capsys.readouterr().out
    engine = make_engine(team_database)
    with engine.connect() as conn:
        assert len(conn.execute(select(organizations)).all()) == 12
    engine.dispose()


def test_migrate_needs_the_database_setting(monkeypatch, capsys):
    monkeypatch.delenv("ACCOUNTABLE_LOCAL")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert migrate.main() == 1
    assert "DATABASE_URL isn't set" in capsys.readouterr().err


def test_the_migrations_render_as_postgres_sql_with_row_level_security_everywhere():
    """No test runs on Postgres (decision 37), but SQL Postgres can't compile fails here first."""
    config = alembic_config()
    config.output_buffer = io.StringIO()
    config.set_main_option("sqlalchemy.url", "postgresql+psycopg://")
    command.upgrade(config, "head", sql=True)
    sql = config.output_buffer.getvalue()
    for table in [*ALL_TABLES, "alembic_version"]:
        name = getattr(table, "name", table)
        assert f"ALTER TABLE {name} ENABLE ROW LEVEL SECURITY" in sql, name
    assert "id BIGSERIAL NOT NULL" in sql
    assert "value BIGINT NOT NULL" in sql
    assert "sqlite" not in sql.lower()
