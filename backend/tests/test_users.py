"""People and their names (USER-1, USER-6, USER-7, DEPLOY-7)."""

import itertools
import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import func, select

from backend import auth
from backend.crm.tables import users
from backend.main import create_app
from backend.tests.helpers import rows, signed_in, token


def people(app) -> list:
    return rows(app, users)


def test_a_first_sign_in_adds_the_person_with_their_email_and_no_name(built):
    """Nothing is set up in Accountable for them beforehand (DEPLOY-7)."""
    app = create_app(built)
    with signed_in(app, token("new-person", "nina@team.example")) as client:
        assert people(app) == []
        me = client.get("/api/me").json()
        assert me == {"id": me["id"], "name": None, "email": "nina@team.example"}
        client.get("/api/organizations")
        client.get("/api/me")
    assert [(p.auth_id, p.email, p.name) for p in people(app)] == [("new-person", "nina@team.example", None)]


def test_two_first_requests_at_once_add_the_person_once(built, monkeypatch):
    """Plan risk 7: both find no row, and both try to add one."""
    app = create_app(built)
    both_looked = threading.Barrier(2, timeout=5)
    calls = itertools.count()
    real_find = auth._find

    def find_then_wait(engine, auth_id):
        row = real_find(engine, auth_id)
        if next(calls) < 2:
            both_looked.wait()  # neither adds the row until both have looked for it
        return row

    monkeypatch.setattr(auth, "_find", find_then_wait)
    with signed_in(app, token("new-person"), raise_server_exceptions=False) as client, ThreadPoolExecutor(2) as pool:
        replies = list(pool.map(lambda _: client.get("/api/me"), range(2)))
    assert [r.status_code for r in replies] == [200, 200]
    assert replies[0].json()["id"] == replies[1].json()["id"]
    with app.state.engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(users)).scalar_one() == 1


def test_the_name_is_trimmed_and_kept_for_the_next_sign_in(built):
    app = create_app(built)
    with signed_in(app, token("person-a")) as client:
        reply = client.patch("/api/me", json={"name": "  Ana Ruiz  "})
        assert reply.status_code == 200
        assert reply.json()["name"] == "Ana Ruiz"
    # Another browser: the same person, with a token of its own.
    with signed_in(app, token("person-a", expires_in=1800)) as other_browser:
        assert other_browser.get("/api/me").json()["name"] == "Ana Ruiz"


@pytest.mark.parametrize(
    ("body", "message"),
    [
        ({"name": ""}, "Enter your name"),
        ({"name": "   "}, "Enter your name"),
        ({}, "Enter your name"),
        ({"name": None}, "Enter your name"),
        ({"name": 12}, "Enter your name"),
        ({"name": "x" * 101}, "Use 100 characters or fewer"),
    ],
)
def test_a_name_is_required_and_up_to_100_characters(client, body, message):
    before = client.get("/api/me").json()
    reply = client.patch("/api/me", json=body)
    assert reply.status_code == 422
    assert reply.json()["errors"] == {"name": message}
    assert client.get("/api/me").json() == before


def test_a_100_character_name_is_kept(client):
    assert client.patch("/api/me", json={"name": "x" * 100}).json()["name"] == "x" * 100


def test_the_local_user_starts_with_a_name(client):
    """So local mode never asks for one (USER-1)."""
    assert client.get("/api/me").json()["name"] == "Local user"


def test_no_route_deletes_a_person_and_their_name_stays_on_their_records(built):
    """Someone removed in Supabase gets no new token, and their records still name them (USER-7)."""
    app = create_app(built)
    with signed_in(app, token("person-a")) as ana:
        ana.patch("/api/me", json={"name": "Ana Ruiz"})
        kept = ana.post("/api/organizations", json={"name": "Kept"}).json()
        gone = ana.post("/api/organizations", json={"name": "Gone"}).json()
    with signed_in(app, token("person-b")) as ben:
        assert ben.delete(f"/api/organizations/{gone['id']}").status_code == 204
        assert ben.get(f"/api/organizations/{kept['id']}").json()["created_by"]["name"] == "Ana Ruiz"
    assert "Ana Ruiz" in [p.name for p in people(app)]
    for path, operations in app.openapi()["paths"].items():
        assert not (path.startswith("/api/me") and "delete" in operations)
