import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
from sqlalchemy import text

import backend.main
from backend import sample_data, settings
from backend.db import current_revision, head_revision
from backend.main import create_app
from backend.tests.helpers import local_client

SCHEMA_BEFORE_SIGN_IN = (Path(__file__).parent / "schema_before_sign_in.sql").read_text()


def test_missing_folder_and_file_are_created(tmp_path: Path):
    path = tmp_path / "nested" / "folder" / "accountable.db"
    with local_client(create_app(db_path=path)) as client:
        assert client.get("/api/health").status_code == 200
    assert path.exists()


def test_foreign_keys_are_on(app, client):
    with app.state.engine.connect() as conn:
        assert conn.execute(text("PRAGMA foreign_keys")).scalar() == 1


def test_tests_never_open_the_real_database(app):
    real = settings.DEFAULT_DB.resolve()
    assert settings.db_path().resolve() != real
    assert backend.main.app.state.db_path.resolve() != real
    assert Path(app.state.db_path).resolve() != real


def test_a_new_file_is_made_at_the_latest_migration(tmp_path: Path):
    app = create_app(db_path=tmp_path / "accountable.db")
    with local_client(app) as client:
        assert client.get("/api/health").status_code == 200
        assert current_revision(app.state.engine) == head_revision()


def test_a_file_made_before_sign_in_is_brought_up_to_date_as_the_app_starts(tmp_path: Path):
    """RUN-3: npm run dev on a file from before this change keeps its data."""
    path = tmp_path / "accountable.db"
    with closing(sqlite3.connect(path)) as conn:
        conn.executescript(SCHEMA_BEFORE_SIGN_IN)
        conn.execute(
            "INSERT INTO organizations (name, created_at, updated_at) "
            "VALUES ('Kept from before', '2026-01-05 09:00:00', '2026-01-05 09:00:00')"
        )
        conn.commit()
    app = create_app(db_path=path)
    with local_client(app) as client:
        me = client.get("/api/me").json()
        assert [(o["name"], o["created_by"]) for o in client.get("/api/organizations").json()] == [
            ("Kept from before", {"id": me["id"], "name": "Local user"})
        ]
        assert current_revision(app.state.engine) == head_revision()


def test_a_missing_file_is_filled_with_sample_data(tmp_path: Path):
    path = tmp_path / "accountable.db"
    with local_client(create_app(db_path=path)) as client:
        assert len(client.get("/api/organizations").json()) == 12
        assert len(client.get("/api/deals").json()) == 40


def test_a_failed_sample_load_leaves_the_file_new_for_the_next_start(tmp_path: Path, monkeypatch):
    """RUN-3: the tables and the sample data go in together, so the next start loads it."""
    path = tmp_path / "accountable.db"

    def fail_to_load(conn, today):
        raise RuntimeError("The sample data failed to load")

    with monkeypatch.context() as patch:
        patch.setattr(sample_data, "load_sample", fail_to_load)
        with pytest.raises(RuntimeError, match="failed to load"), local_client(create_app(db_path=path)):
            pass
    assert path.exists()

    with local_client(create_app(db_path=path)) as client:
        assert len(client.get("/api/organizations").json()) == 12


def test_an_existing_file_is_not_reseeded_and_keeps_its_changes(tmp_path: Path):
    path = tmp_path / "accountable.db"
    with local_client(create_app(db_path=path)) as client:
        first = client.get("/api/organizations").json()[0]
        client.delete(f"/api/organizations/{first['id']}")
        client.post("/api/organizations", json={"name": "Added before the restart"})
    # A new app on the same file, as after a restart (RUN-4).
    with local_client(create_app(db_path=path)) as client:
        names = [o["name"] for o in client.get("/api/organizations").json()]
    assert len(names) == 12
    assert first["name"] not in names
    assert "Added before the restart" in names


def test_a_cleared_file_stays_empty(tmp_path: Path):
    path = tmp_path / "accountable.db"
    app = create_app(db_path=path)
    with local_client(app), app.state.engine.begin() as conn:
        sample_data.clear_all(conn)
    with local_client(create_app(db_path=path)) as client:
        assert client.get("/api/organizations").json() == []
        assert client.get("/api/deals").json() == []
