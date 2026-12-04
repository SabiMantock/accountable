"""The backend's share of PERF-1: with the large set, each answer takes under 200 ms."""

import time
from datetime import date

import pytest
from sqlalchemy import func, select

from backend.crm.tables import activities, deals
from backend.db import make_engine
from backend.main import create_app
from backend.sample_data import load_large
from backend.tests.helpers import empty_database, local_client

LIMIT_SECONDS = 0.2


@pytest.fixture(scope="module")
def large(tmp_path_factory):
    path = empty_database(tmp_path_factory.mktemp("speed") / "large.db")
    engine = make_engine(path)
    with engine.begin() as conn:
        load_large(conn, date.today())
        busiest_deal = conn.execute(
            select(activities.c.deal_id)
            .where(activities.c.deal_id.is_not(None))
            .group_by(activities.c.deal_id)
            .order_by(func.count().desc())
            .limit(1)
        ).scalar_one()
        busiest_contact = conn.execute(
            select(deals.c.contact_id)
            .where(deals.c.contact_id.is_not(None))
            .group_by(deals.c.contact_id)
            .order_by(func.count().desc())
            .limit(1)
        ).scalar_one()
    engine.dispose()
    with local_client(create_app(db_path=path)) as client:
        yield client, busiest_deal, busiest_contact


def timed(client, path: str) -> float:
    client.get(path)  # warm up
    start = time.perf_counter()
    response = client.get(path)
    elapsed = time.perf_counter() - start
    assert response.status_code == 200
    return elapsed


def test_the_large_set_is_loaded(large):
    client, _deal, _contact = large
    assert len(client.get("/api/organizations").json()) == 300
    assert len(client.get("/api/contacts").json()) == 300
    assert len(client.get("/api/deals").json()) == 300


@pytest.mark.parametrize("path", ["/api/organizations", "/api/contacts", "/api/deals", "/api/dashboard"])
def test_lists_and_dashboard(large, path):
    client, _deal, _contact = large
    assert timed(client, path) < LIMIT_SECONDS


@pytest.mark.parametrize("q", ["a", "north", "zzz-no-match"])
def test_search(large, q):
    """The top bar's search reads every name on each key (SEARCH, decision 28)."""
    client, _deal, _contact = large
    assert timed(client, f"/api/search?q={q}") < LIMIT_SECONDS


def test_timelines_and_record_pages(large):
    client, deal_id, contact_id = large
    for path in (
        f"/api/deals/{deal_id}/timeline",
        f"/api/contacts/{contact_id}/timeline",
        f"/api/deals/{deal_id}",
        f"/api/contacts/{contact_id}",
    ):
        assert timed(client, path) < LIMIT_SECONDS, path
