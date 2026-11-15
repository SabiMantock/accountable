from pathlib import Path

from sqlalchemy import text

import backend.main
from backend import sample_data, settings
from backend.main import create_app
from backend.tests.helpers import local_client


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


def test_a_missing_file_is_filled_with_sample_data(tmp_path: Path):
    path = tmp_path / "accountable.db"
    with local_client(create_app(db_path=path)) as client:
        assert len(client.get("/api/organizations").json()) == 12
        assert len(client.get("/api/deals").json()) == 40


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
    with local_client(app):
        with app.state.engine.begin() as conn:
            sample_data.clear_all(conn)
    with local_client(create_app(db_path=path)) as client:
        assert client.get("/api/organizations").json() == []
        assert client.get("/api/deals").json() == []
