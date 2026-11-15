"""Nothing outside this computer, and no other web site, can read or change the data.

The API listens on 127.0.0.1 only. What's left is a web page in the user's own browser:
- DNS rebinding points the page's own domain at 127.0.0.1, so its requests carry that
  domain as the Host: every route refuses them.
- A cross-site request that needs no CORS preflight can only send a body as text/plain,
  form data or no type at all: no route that changes data acts on one.
- Anything else needs a preflight, and the API approves none.
"""

import json
import re

import pytest

from backend.db import make_engine
from backend.main import create_app, create_tables
from backend.tests.helpers import WRITES, fill, local_client, snapshot, world

FOREIGN_HOST = "attacker.example:8000"
OTHER_SITE = "https://attacker.example"


def every_route(app, ids: dict[str, int]) -> list[tuple[str, str]]:
    """Every method and path in the API, with real ids filled in."""
    names = {"organization_id": "organization", "contact_id": "contact", "deal_id": "deal", "activity_id": "activity"}
    routes = []
    for path, operations in app.openapi()["paths"].items():
        filled = re.sub(r"\{(\w+)\}", lambda m: str(ids[names[m.group(1)]]), path)
        routes += [(method.upper(), filled) for method in operations]
    return routes


def test_every_route_refuses_a_foreign_host(app, make):
    ids = world(make)
    before = snapshot(app)
    routes = every_route(app, ids) + [("GET", "/docs"), ("GET", "/openapi.json")]
    with local_client(app) as client:
        for method, path in routes:
            body = {"name": "Planted"} if method in ("POST", "PATCH") else None
            response = client.request(method, path, json=body, headers={"host": FOREIGN_HOST})
            assert response.status_code == 400, f"{method} {path}"
            assert "World" not in response.text
    assert snapshot(app) == before


def test_the_test_reset_route_refuses_a_foreign_host_too(tmp_path):
    path = tmp_path / "t.db"
    engine = make_engine(path)
    create_tables(engine, path)
    engine.dispose()
    with local_client(create_app(db_path=path, test_mode=True)) as client:
        client.post("/api/organizations", json={"name": "Kept"})
        response = client.post("/api/test/reset", json={"data": "empty"}, headers={"host": FOREIGN_HOST})
        assert response.status_code == 400
        assert [o["name"] for o in client.get("/api/organizations").json()] == ["Kept"]


@pytest.mark.parametrize("content_type", ["text/plain;charset=UTF-8", "application/x-www-form-urlencoded", None])
@pytest.mark.parametrize(
    ("method", "path", "body"),
    [w for w in WRITES if w[2] is not None],
    ids=[f"{m} {p}" for m, p, b in WRITES if b is not None],
)
def test_no_write_acts_on_a_body_another_site_can_send_without_asking(app, make, method, path, body, content_type):
    path, body = fill(path, body, world(make))
    before = snapshot(app)
    headers = {"origin": OTHER_SITE} | ({"content-type": content_type} if content_type else {})
    with local_client(app) as client:
        response = client.request(method, path, content=json.dumps(body).encode(), headers=headers)
    assert response.status_code == 422
    assert snapshot(app) == before


def test_no_other_site_is_allowed_to_call_the_api(app, make):
    """No CORS: a preflight from another site isn't approved, and no answer tells the
    browser another site may read it."""
    ids = world(make)
    with local_client(app) as client:
        for method, path in every_route(app, ids):
            preflight = client.options(path, headers={"origin": OTHER_SITE, "access-control-request-method": method})
            assert "access-control-allow-origin" not in preflight.headers, f"{method} {path}"
        for path in ("/api/contacts", "/api/dashboard", f"/api/contacts/{ids['contact']}"):
            answer = client.get(path, headers={"origin": OTHER_SITE})
            assert answer.status_code == 200
            assert "access-control-allow-origin" not in answer.headers
