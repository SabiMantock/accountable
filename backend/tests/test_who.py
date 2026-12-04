"""Who added each record and who last changed it (USER-3, USER-4, USER-6)."""

import pytest
from sqlalchemy import Row, select

from backend.crm.tables import RECORD_TABLES, contacts, deals
from backend.main import create_app
from backend.tests.conftest import Factories
from backend.tests.helpers import WRITES, fill, signed_in, token, world

ANA, BEN = token("person-a"), token("person-b")


def as_(client, bearer: str) -> None:
    client.headers["Authorization"] = f"Bearer {bearer}"


def records(app) -> dict[tuple[str, int], Row]:
    with app.state.engine.connect() as conn:
        return {(table.name, row.id): row for table in RECORD_TABLES for row in conn.execute(select(table))}


@pytest.fixture
def team(built):
    """Ana and Ben, signed in to the built app, with one client that sends either's token."""
    app = create_app(built)
    with signed_in(app, BEN) as client:
        ben = client.get("/api/me").json()["id"]
        as_(client, ANA)
        ana = client.get("/api/me").json()["id"]
        yield app, client, ana, ben


def anas_records(client) -> dict[str, int]:
    """Ana's world, with other cards in the columns a move renumbers."""
    make = Factories(client)
    for stage, count in (("new", 2), ("proposal", 2), ("won", 1)):
        for i in range(count):
            make.deal(f"{stage} card {i}", stage=stage)
    return world(make)


@pytest.mark.parametrize(("method", "path", "body"), WRITES, ids=[f"{m} {p}" for m, p, _b in WRITES])
def test_every_write_names_who_made_it_on_exactly_the_rows_it_changed(team, method, path, body):
    app, client, ana, ben = team
    path, body = fill(path, body, anas_records(client))
    before = records(app)

    as_(client, BEN)
    # Nothing in the body can say who made the change.
    sent = {**body, "created_by": ana, "updated_by": ana} if body is not None else None
    reply = client.request(method, path, json=sent)
    assert 200 <= reply.status_code < 300, reply.text

    after = records(app)
    changed = []
    for key, row in after.items():
        if key not in before:
            assert (row.created_by, row.updated_by) == (ben, ben), key
            changed.append(key)
            continue
        old = before[key]
        assert row.created_by == old.created_by == ana, key
        if row.updated_at != old.updated_at:
            assert row.updated_by == ben, key
            changed.append(key)
        else:
            assert row.updated_by == old.updated_by == ana, f"{key} changed by nobody"
    if method == "PATCH" and path.startswith("/api/deals"):
        # The deal went to Won, so its main contact became a customer through Ben's save.
        customer = next(r for (table, _id), r in after.items() if table == "contacts" and r.status == "customer")
        assert ("contacts", customer.id) in changed
    if method in ("POST", "PATCH") and path != "/api/me":
        assert changed, "the write changed no record, so it proves nothing"


def test_renumbered_cards_keep_who_changed_them_and_when(team):
    app, client, _ana, ben = team
    ids = anas_records(client)
    before = records(app)
    as_(client, BEN)
    client.post(f"/api/deals/{ids['deal']}/move", json={"stage": "proposal", "index": 0})
    after = records(app)
    renumbered = [
        key
        for key, row in after.items()
        if key[0] == "deals" and key[1] != ids["deal"] and row.position != before[key].position
    ]
    assert len(renumbered) == 4, "both Proposal cards moved down, and both New cards moved up"
    for key in renumbered:
        assert (after[key].updated_at, after[key].updated_by) == (before[key].updated_at, before[key].updated_by)
    assert after[("deals", ids["deal"])].updated_by == ben


def test_replies_and_timelines_name_who_added_and_changed_each_record(team):
    _app, client, ana, ben = team
    client.patch("/api/me", json={"name": "Ana Ruiz"})
    ids = world(Factories(client))
    as_(client, BEN)
    client.patch("/api/me", json={"name": "Ben Ode"})
    client.patch(f"/api/contacts/{ids['contact']}", json={"job_title": "Buyer"})

    anas = {"id": ana, "name": "Ana Ruiz"}
    bens = {"id": ben, "name": "Ben Ode"}
    replies = {
        "organization": [
            client.get(f"/api/organizations/{ids['organization']}").json(),
            *client.get("/api/organizations").json(),
        ],
        "contact": [client.get(f"/api/contacts/{ids['contact']}").json(), *client.get("/api/contacts").json()],
        "deal": [client.get(f"/api/deals/{ids['deal']}").json(), *client.get("/api/deals").json()],
        "activity": [
            client.patch(f"/api/activities/{ids['activity']}", json={}).json(),
            *[e for e in client.get(f"/api/deals/{ids['deal']}/timeline").json() if e["kind"] == "activity"],
            *[e for e in client.get(f"/api/contacts/{ids['contact']}/timeline").json() if e["kind"] == "activity"],
        ],
    }
    for kind, seen in replies.items():
        assert len(seen) >= 2, kind
        for record in seen:
            assert record["created_by"] == anas, kind
            assert record["updated_by"] == (bens if kind == "contact" else anas), kind

    # A new name shows everywhere at once (USER-6).
    as_(client, ANA)
    client.patch("/api/me", json={"name": "Ana Ruiz-Lopez"})
    assert client.get(f"/api/deals/{ids['deal']}").json()["created_by"]["name"] == "Ana Ruiz-Lopez"
    timeline = client.get(f"/api/deals/{ids['deal']}/timeline").json()
    assert [e["created_by"]["name"] for e in timeline if e["kind"] == "activity"] == ["Ana Ruiz-Lopez"]


def test_a_contact_made_a_customer_names_whoever_won_the_deal(team):
    app, client, ana, ben = team
    make = Factories(client)
    person = make.contact("Lea Park")
    deal = make.deal("Lea's deal", contact_id=person["id"])
    as_(client, BEN)
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won", "index": 0})
    with app.state.engine.connect() as conn:
        row = conn.execute(select(contacts).where(contacts.c.id == person["id"])).one()
        won = conn.execute(select(deals).where(deals.c.id == deal["id"])).one()
    assert (row.status, row.created_by, row.updated_by) == ("customer", ana, ben)
    assert (won.created_by, won.updated_by) == (ana, ben)
