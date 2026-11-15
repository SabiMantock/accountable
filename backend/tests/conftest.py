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

from backend.db import make_engine  # noqa: E402
from backend.main import create_app, create_tables  # noqa: E402
from backend.tests.helpers import local_client  # noqa: E402


@pytest.fixture
def db_path(tmp_path: Path) -> Path:
    return tmp_path / "accountable.db"


@pytest.fixture
def app(db_path: Path):
    """An app on an empty database. The file exists before startup, so it isn't seeded."""
    engine = make_engine(db_path)
    create_tables(engine, db_path)
    engine.dispose()
    return create_app(db_path=db_path)


@pytest.fixture
def client(app):
    with local_client(app) as c:
        yield c


class Factories:
    """Small helpers that add records through the API and return them."""

    def __init__(self, client: TestClient):
        self.client = client

    def _post(self, path: str, body: dict) -> dict:
        response = self.client.post(path, json=body)
        assert response.status_code == 201, response.text
        return response.json()

    def org(self, name: str = "Northwind Traders", **fields) -> dict:
        return self._post("/api/organizations", {"name": name, **fields})

    def contact(self, name: str = "Ana Ruiz", **fields) -> dict:
        return self._post("/api/contacts", {"name": name, **fields})

    def deal(self, name: str = "Acme renewal", value: int = 10000, **fields) -> dict:
        return self._post("/api/deals", {"name": name, "value": value, **fields})

    def activity(self, description: str = "Called about the quote", **fields) -> dict:
        return self._post("/api/activities", {"description": description, **fields})


@pytest.fixture
def make(client) -> Factories:
    return Factories(client)
