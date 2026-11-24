"""A TestClient the app will answer, and reading rows straight from the database,
for checks the API doesn't expose."""

import re

from fastapi.testclient import TestClient
from sqlalchemy import select

from backend.crm.tables import ALL_TABLES, contact_events, stage_changes

# The app only answers requests addressed to this computer (backend/main.py).
LOCAL = "http://127.0.0.1"


def local_client(app, **options) -> TestClient:
    return TestClient(app, base_url=LOCAL, **options)


# Every request that changes data, with a body the API accepts. A name in braces is
# the id of the record of that kind that world() makes. test_every_write_is_listed
# fails when a route that changes data isn't here.
WRITES = [
    ("POST", "/api/organizations", {"name": "Added Co"}),
    ("PATCH", "/api/organizations/{organization}", {"industry": "Retail"}),
    ("DELETE", "/api/organizations/{organization}", None),
    ("POST", "/api/contacts", {"name": "Added Person"}),
    ("PATCH", "/api/contacts/{contact}", {"job_title": "Buyer"}),
    ("DELETE", "/api/contacts/{contact}", None),
    ("POST", "/api/deals", {"name": "Added deal", "value": 500}),
    ("PATCH", "/api/deals/{deal}", {"stage": "won"}),
    ("POST", "/api/deals/{deal}/move", {"stage": "proposal", "index": 0}),
    ("DELETE", "/api/deals/{deal}", None),
    ("POST", "/api/activities", {"description": "Called them", "deal_id": "{deal}"}),
    ("PATCH", "/api/activities/{activity}", {"description": "Edited"}),
    ("DELETE", "/api/activities/{activity}", None),
]


def world(make) -> dict[str, int]:
    """One record of each kind, linked together, for WRITES to act on."""
    organization = make.org("World Co")
    contact = make.contact("World Person", organization_id=organization["id"])
    deal = make.deal("World deal", organization_id=organization["id"], contact_id=contact["id"])
    activity = make.activity(deal_id=deal["id"], follow_up_date="2026-12-01")
    return {
        "organization": organization["id"],
        "contact": contact["id"],
        "deal": deal["id"],
        "activity": activity["id"],
    }


def fill(path: str, body: dict | None, ids: dict[str, int]) -> tuple[str, dict | None]:
    """WRITES' path and body with the braces replaced by ids."""
    path = re.sub(r"\{(\w+)\}", lambda m: str(ids[m.group(1)]), path)
    if body is not None:
        body = {k: ids[v[1:-1]] if isinstance(v, str) and re.fullmatch(r"\{\w+\}", v) else v for k, v in body.items()}
    return path, body


def snapshot(app) -> list[list[tuple]]:
    """Every row of every table, to tell whether anything changed."""
    with app.state.engine.connect() as conn:
        return [[tuple(row) for row in conn.execute(select(t).order_by(t.c.id))] for t in ALL_TABLES]


def rows(app, table, **where) -> list:
    stmt = select(table).order_by(table.c.id)
    for column, value in where.items():
        stmt = stmt.where(table.c[column] == value)
    with app.state.engine.connect() as conn:
        return conn.execute(stmt).all()


def changes_of(app, deal_id: int) -> list[tuple[str, str]]:
    return [(r.from_stage, r.to_stage) for r in rows(app, stage_changes, deal_id=deal_id)]


def events_of(app, contact_id: int) -> list:
    return rows(app, contact_events, contact_id=contact_id)


def positions(client, stage: str) -> list[str]:
    """The names in a column, top to bottom."""
    column = [d for d in client.get("/api/deals").json() if d["stage"] == stage]
    column.sort(key=lambda d: d["position"])
    assert [d["position"] for d in column] == list(range(len(column))), "positions run from 0 without gaps"
    return [d["name"] for d in column]
