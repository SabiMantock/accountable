"""A fresh database file per test, a TestClient on it signed in as the local user, and no
way out to the internet."""

import os
import socket
import tempfile
import urllib.request
from pathlib import Path

# Local mode, and a throwaway file for the module-level app, before anything imports it, so
# no test can open data/accountable.db or reach Supabase, whatever .env or the shell says
# (RUN-6, RUN-7).
_SESSION_DIR = Path(tempfile.mkdtemp(prefix="accountable-pytest-"))
os.environ["ACCOUNTABLE_DB"] = str(_SESSION_DIR / "module-app.db")
os.environ["ACCOUNTABLE_LOCAL"] = "1"
os.environ.pop("ACCOUNTABLE_TEST_MODE", None)
for _name in ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "RENDER_EXTERNAL_HOSTNAME"):
    os.environ.pop(_name, None)

import pytest
from fastapi.testclient import TestClient

from backend.main import create_app
from backend.tests.helpers import Supabase, built_settings, empty_database, local_client

# PERF-4: a unit test that takes a second or more here would be far slower on CI's machine.
# CI itself doesn't apply the limit.
LIMIT_SECONDS = 1.0
_setup_time = pytest.StashKey[float]()


@pytest.hookimpl(wrapper=True)
def pytest_runtest_makereport(item: pytest.Item, call: pytest.CallInfo):
    report = yield
    if report.when == "setup":
        item.stash[_setup_time] = call.duration
    elif report.when == "call" and report.passed and not os.environ.get("CI"):
        took = item.stash.get(_setup_time, 0.0) + call.duration
        if took >= LIMIT_SECONDS:
            report.outcome = "failed"
            report.longrepr = f"Took {took:.2f}s. Every unit test has to run in under {LIMIT_SECONDS:.0f}s (PERF-4)."
    return report


LOCAL_NAMES = ("127.0.0.1", "::1", "localhost")


@pytest.fixture(autouse=True)
def no_internet(monkeypatch):
    """Nothing a test runs can reach Supabase or anywhere else off this computer: no HTTP
    through urllib, which the backend and PyJWT use, no name lookups and no connections."""

    def refuse(_opener, request, *_args, **_kwargs):
        raise AssertionError(f"A test tried to reach {getattr(request, 'full_url', request)}")

    real_getaddrinfo = socket.getaddrinfo
    real_connect = socket.socket.connect

    def look_up_locally(host, *args, **kwargs):
        if host not in LOCAL_NAMES:
            raise AssertionError(f"A test tried to look up {host}")
        return real_getaddrinfo(host, *args, **kwargs)

    def connect_locally(self, address):
        if self.family in (socket.AF_INET, socket.AF_INET6) and address[0] not in LOCAL_NAMES:
            raise AssertionError(f"A test tried to connect to {address}")
        return real_connect(self, address)

    monkeypatch.setattr(urllib.request.OpenerDirector, "open", refuse)
    monkeypatch.setattr(socket, "getaddrinfo", look_up_locally)
    monkeypatch.setattr(socket.socket, "connect", connect_locally)


@pytest.fixture
def db_path(tmp_path: Path) -> Path:
    return tmp_path / "accountable.db"


@pytest.fixture
def app(db_path: Path):
    """An app on an empty database. The file exists before startup, so it isn't seeded."""
    empty_database(db_path)
    return create_app(db_path=db_path)


@pytest.fixture
def client(app):
    with local_client(app) as c:
        yield c


@pytest.fixture
def supabase(monkeypatch) -> Supabase:
    """A stand-in for the team's Supabase project, in place of the internet."""
    stand_in = Supabase()
    monkeypatch.setattr(
        urllib.request.OpenerDirector, "open", lambda _opener, request, *_a, **_k: stand_in.answer(request)
    )
    return stand_in


@pytest.fixture
def built(tmp_path: Path, supabase: Supabase):
    """The built app's settings, on a database at the latest migration, with a built
    frontend and the stand-in Supabase. Change them with dataclasses.replace."""
    return built_settings(tmp_path)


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
