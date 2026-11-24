import re

from sqlalchemy import func, insert, select

from backend.crm.tables import activities, contact_events, contacts, deals, stage_changes
from backend.db import utc_now
from backend.tests.helpers import snapshot, world


def count(app, table, **where) -> int:
    stmt = select(func.count()).select_from(table)
    for column, value in where.items():
        stmt = stmt.where(table.c[column] == value)
    with app.state.engine.connect() as conn:
        return conn.execute(stmt).scalar_one()


def add_row(app, table, **values) -> None:
    with app.state.engine.begin() as conn:
        conn.execute(insert(table).values(**values))


def test_organization_delete_impact_and_delete(client, make, app):
    org = make.org("Northwind Traders")
    for name in ("Ana Ruiz", "Ben Ode", "Cy Lam"):
        make.contact(name, organization_id=org["id"])
    make.deal("One", organization_id=org["id"])
    make.deal("Two", organization_id=org["id"], stage="won")

    assert client.get(f"/api/organizations/{org['id']}/delete-impact").json() == {"contacts": 3, "deals": 2}
    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404

    # Its contacts and deals stay, without the organization.
    assert count(app, contacts) == 3
    assert count(app, deals) == 2
    assert all(c["organization_id"] is None for c in client.get("/api/contacts").json())
    assert all(d["organization_name"] is None for d in client.get("/api/deals").json())


def test_organization_with_nothing_linked(client, make):
    org = make.org()
    assert client.get(f"/api/organizations/{org['id']}/delete-impact").json() == {"contacts": 0, "deals": 0}


def test_contact_delete_impact_and_delete(client, make, app):
    ana = make.contact("Ana Ruiz")
    deal_one = make.deal("One", contact_id=ana["id"])
    make.deal("Two", contact_id=ana["id"])
    for i in range(5):
        make.activity(contact_id=ana["id"], description=f"Note {i}")
    on_deal = make.activity(deal_id=deal_one["id"], description="On the deal")
    add_row(app, contact_events, contact_id=ana["id"], deal_id=deal_one["id"], deal_name="One", occurred_at=utc_now())

    assert client.get(f"/api/contacts/{ana['id']}/delete-impact").json() == {"deals": 2, "activities": 5}
    assert client.delete(f"/api/contacts/{ana['id']}").status_code == 204

    # Their deals stay without a contact; their activities and events are gone;
    # the activities logged on their deals stay with the deals.
    assert count(app, deals) == 2
    assert all(d["contact_id"] is None for d in client.get("/api/deals").json())
    assert count(app, activities, contact_id=ana["id"]) == 0
    assert count(app, contact_events) == 0
    assert count(app, activities, id=on_deal["id"]) == 1


def test_deal_delete_impact_and_delete(client, make, app):
    ana = make.contact("Ana Ruiz", status="customer")
    deal = make.deal("Acme renewal", contact_id=ana["id"], stage="won")
    other = make.deal("Other deal")
    for i in range(4):
        make.activity(deal_id=deal["id"], description=f"Note {i}")
    make.activity(deal_id=other["id"], description="Stays")
    add_row(app, stage_changes, deal_id=deal["id"], from_stage="negotiation", to_stage="won", changed_at=utc_now())
    add_row(
        app, contact_events, contact_id=ana["id"], deal_id=deal["id"], deal_name="Acme renewal", occurred_at=utc_now()
    )

    assert client.get(f"/api/deals/{deal['id']}/delete-impact").json() == {"activities": 4}
    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204

    assert count(app, activities, deal_id=deal["id"]) == 0
    assert count(app, activities) == 1
    assert count(app, stage_changes) == 0
    # The contact stays a customer, and the entry keeps the deal's name.
    assert client.get(f"/api/contacts/{ana['id']}").json()["status"] == "customer"
    with app.state.engine.connect() as conn:
        event = conn.execute(select(contact_events)).one()
    assert event.deal_id is None and event.deal_name == "Acme renewal"


def test_deleting_a_deal_renumbers_its_column(client, make):
    bottom = make.deal("Bottom", stage="proposal")
    middle = make.deal("Middle", stage="proposal")
    top = make.deal("Top", stage="proposal")
    client.delete(f"/api/deals/{middle['id']}")
    positions = {d["id"]: d["position"] for d in client.get("/api/deals").json()}
    assert positions == {top["id"]: 0, bottom["id"]: 1}


def test_deleting_an_activity_removes_only_that_one(client, make, app):
    ana = make.contact()
    first = make.activity(contact_id=ana["id"], description="First")
    make.activity(contact_id=ana["id"], description="Second")
    assert client.delete(f"/api/activities/{first['id']}").status_code == 204
    assert count(app, activities) == 1
    assert count(app, contacts) == 1


def test_missing_records_are_404(client):
    for path in ("/api/contacts/999/delete-impact", "/api/deals/999/delete-impact", "/api/deals/999"):
        assert client.get(path).status_code == 404
    assert client.delete("/api/contacts/999").status_code == 404
    assert client.delete("/api/deals/999").status_code == 404


def test_an_id_no_record_can_have_is_404_on_every_route(app, client, make):
    """Such as /deals/99999999999999999999, too big for the database: the record doesn't
    exist (UI-7), where it used to be a 500."""
    world(make)
    before = snapshot(app)
    routes = [
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        if "{" in path
        for method in operations
    ]
    assert len(routes) == 17
    for bad_id in ("99999999999999999999", "-99999999999999999999", "0", "abc"):
        for method, path in routes:
            filled = re.sub(r"\{\w+\}", bad_id, path)
            body = {"stage": "won", "index": 0} if method == "POST" else {} if method == "PATCH" else None
            response = client.request(method, filled, json=body)
            assert response.status_code == 404, f"{method} {filled}: {response.status_code}"
    assert snapshot(app) == before
