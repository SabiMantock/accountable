"""Each request's transaction: a write waits its turn instead of failing (plan risk 10),
a read doesn't wait for a write, and a change is saved before its reply is sent."""

import asyncio
import json
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi import Request
from fastapi.routing import APIRoute
from sqlalchemy import select, update
from sqlalchemy.exc import OperationalError

from backend import main, users
from backend.auth import LOCAL_TOKEN
from backend.crm.routes import MODULES
from backend.crm.tables import organizations as organizations_table
from backend.db import get_conn
from backend.tests.helpers import WRITES, fill, local_client, positions, snapshot, world


def _transaction(app, method: str):
    """What FastAPI does for a request: start get_conn, and finish it after the route."""
    requests = get_conn(Request({"type": "http", "app": app, "method": method}))
    return next(requests), lambda: next(requests, None)


def _rename(app, org_id: int, industry: str, *, after=None, wrote=None, hold=0.0) -> None:
    if after is not None:
        after.wait(5)
    conn, finish = _transaction(app, "PATCH")
    # Every write route reads before it writes, as this does.
    conn.execute(select(organizations_table).where(organizations_table.c.id == org_id)).one()
    conn.execute(update(organizations_table).where(organizations_table.c.id == org_id).values(industry=industry))
    if wrote is not None:
        wrote.set()
    time.sleep(hold)
    finish()


def _run(*threads: threading.Thread) -> None:
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(15)


def test_a_write_waits_for_one_already_under_way(app, make):
    first, second = make.org("First"), make.org("Second")
    a_wrote = threading.Event()
    errors = []

    def guarded(*args, **kwargs):
        try:
            _rename(app, *args, **kwargs)
        except OperationalError as error:  # the failure this test is about
            errors.append(repr(error))

    _run(
        threading.Thread(target=guarded, args=(first["id"], "Retail"), kwargs={"wrote": a_wrote, "hold": 0.3}),
        threading.Thread(target=guarded, args=(second["id"], "Logistics"), kwargs={"after": a_wrote}),
    )
    assert errors == []
    industries = {o["name"]: o["industry"] for o in make.client.get("/api/organizations").json()}
    assert industries == {"First": "Retail", "Second": "Logistics"}


def test_a_read_doesnt_wait_for_a_write(app, make):
    org = make.org("First")
    a_wrote = threading.Event()
    writer = threading.Thread(target=_rename, args=(app, org["id"], "Retail"), kwargs={"wrote": a_wrote, "hold": 0.3})
    writer.start()
    a_wrote.wait(5)
    started = time.monotonic()
    conn, finish = _transaction(app, "GET")
    names = conn.execute(select(organizations_table.c.name)).scalars().all()
    finish()
    took = time.monotonic() - started
    writer.join(15)
    assert names == ["First"]
    assert took < 0.15, f"the read waited {took:.2f}s for the write, which holds on for 0.3s"


def test_moves_made_at_the_same_time_all_land_and_keep_the_column_in_order(app, make):
    """Moves rewrite whole columns, so they're where overlapping saves bite hardest."""
    names = [make.deal(f"Deal {i:02}")["name"] for i in range(12)]
    ids = {d["name"]: d["id"] for d in make.client.get("/api/deals").json()}
    with local_client(app, raise_server_exceptions=False) as client:

        def move(name: str) -> int:
            return client.post(f"/api/deals/{ids[name]}/move", json={"stage": "qualified", "index": 0}).status_code

        with ThreadPoolExecutor(len(names)) as pool:
            statuses = list(pool.map(move, names))
        assert statuses == [200] * len(names)
        assert sorted(positions(client, "qualified")) == sorted(names)
        assert positions(client, "new") == []


def test_saves_of_every_kind_at_the_same_time_all_succeed(app, make):
    org_ids = [make.org(f"Org {i}")["id"] for i in range(5)]
    contact_ids = [make.contact(f"Person {i}")["id"] for i in range(5)]
    activity_ids = [make.activity(contact_id=contact_ids[0], follow_up_date="2026-12-01")["id"] for _ in range(5)]
    with local_client(app, raise_server_exceptions=False) as client:
        calls = (
            [lambda i=i: client.post("/api/organizations", json={"name": f"New org {i}"}) for i in range(5)]
            + [lambda i=i: client.patch(f"/api/organizations/{i}", json={"industry": "Retail"}) for i in org_ids]
            + [lambda i=i: client.post("/api/deals", json={"name": f"New deal {i}", "value": 100}) for i in range(5)]
            + [lambda i=i: client.patch(f"/api/contacts/{i}", json={"status": "qualified"}) for i in contact_ids]
            + [lambda i=i: client.patch(f"/api/activities/{i}", json={"done": True}) for i in activity_ids]
        )
        with ThreadPoolExecutor(len(calls)) as pool:
            statuses = [r.status_code for r in pool.map(lambda call: call(), calls)]
    assert all(200 <= s < 300 for s in statuses), statuses


def test_every_write_is_listed(app):
    """WRITES drives the tests that cover every route that changes data, so a new one
    has to be added there."""
    as_template = lambda path: re.sub(r"\{\w+\}", "{}", path)
    routes = {
        (method.upper(), as_template(path))
        for path, operations in app.openapi()["paths"].items()
        for method in operations
        if method != "get" and path != "/api/test/reset"
    }
    assert routes == {(method, as_template(path)) for method, path, _body in WRITES}


@pytest.mark.parametrize(("method", "path", "body"), WRITES, ids=[f"{m} {p}" for m, p, _b in WRITES])
def test_a_change_is_saved_before_its_reply_is_sent(app, make, method, path, body):
    """The frontend refetches as soon as a save answers. If the commit came after the
    reply, that refetch could read the data from before the save."""
    path, body = fill(path, body, world(make))
    before = snapshot(app)
    content = json.dumps(body).encode() if body is not None else b""
    headers = [
        (b"host", b"127.0.0.1"),
        (b"authorization", f"Bearer {LOCAL_TOKEN}".encode()),
        (b"content-length", str(len(content)).encode()),
    ]
    if body is not None:
        headers.append((b"content-type", b"application/json"))
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "scheme": "http",
        "method": method,
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "root_path": "",
        "client": ("127.0.0.1", 50000),
        "server": ("127.0.0.1", 8000),
        "headers": headers,
    }
    when_replying = {}

    async def receive():
        return {"type": "http.request", "body": content, "more_body": False}

    async def send(message):
        if message["type"] == "http.response.start":
            when_replying["status"] = message["status"]
            when_replying["data"] = snapshot(app)

    asyncio.run(asyncio.wait_for(app(scope, receive, send), 10))
    assert 200 <= when_replying["status"] < 300
    after = snapshot(app)
    assert after != before, "the request changed nothing, so it proves nothing"
    assert when_replying["data"] == after


def test_every_route_that_uses_the_database_commits_before_replying():
    """A route that took get_conn without scope="function" would commit after its reply.
    Every one goes through Conn in backend/db.py."""
    routers = [users.router, *(m.router for m in MODULES), main.test_router]
    routes = [route for router in routers for route in router.routes]
    with_database = 0
    for route in routes:
        assert isinstance(route, APIRoute) and route.methods
        uses = [dep for dep in route.dependant.dependencies if dep.call is get_conn]
        assert all(dep.scope == "function" for dep in uses), f"{sorted(route.methods)} {route.path}"
        if route.methods - {"GET"}:
            assert uses, f"{sorted(route.methods)} {route.path} changes data without a transaction"
        with_database += bool(uses)
    assert with_database >= 20
