from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import text

import backend.main
from backend import settings
from backend.main import create_app


def test_missing_folder_and_file_are_created(tmp_path: Path):
    path = tmp_path / "nested" / "folder" / "accountable.db"
    with TestClient(create_app(db_path=path)) as client:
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
