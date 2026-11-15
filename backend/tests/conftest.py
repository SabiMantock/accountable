"""A fresh database file per test, and a TestClient on it."""

import os
import tempfile
from pathlib import Path

# Point the module-level app at a throwaway file before anything imports it,
# so no test can open data/accountable.db (RUN-6).
_SESSION_DIR = Path(tempfile.mkdtemp(prefix="accountable-pytest-"))
os.environ["ACCOUNTABLE_DB"] = str(_SESSION_DIR / "module-app.db")
os.environ.pop("ACCOUNTABLE_TEST_MODE", None)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.main import create_app  # noqa: E402


@pytest.fixture
def db_path(tmp_path: Path) -> Path:
    return tmp_path / "accountable.db"


@pytest.fixture
def app(db_path: Path):
    return create_app(db_path=db_path)


@pytest.fixture
def client(app):
    with TestClient(app) as c:
        yield c
