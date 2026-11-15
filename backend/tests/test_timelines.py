from datetime import UTC, datetime, timedelta


def at(minutes_ago: int) -> str:
    return (datetime.now(UTC) - timedelta(minutes=minutes_ago)).isoformat()


def timeline(client, kind: str, record_id: int) -> list[dict]:
    response = client.get(f"/api/{kind}/{record_id}/timeline")
    assert response.status_code == 200, response.text
    return response.json()


def test_newest_first(client, make):
    ana = make.contact()
    make.activity(contact_id=ana["id"], description="Oldest", occurred_at=at(60))
    make.activity(contact_id=ana["id"], description="Newest", occurred_at=at(1))
    make.activity(contact_id=ana["id"], description="Middle", occurred_at=at(30))
    assert [e["description"] for e in timeline(client, "contacts", ana["id"])] == ["Newest", "Middle", "Oldest"]


def test_a_deals_timeline_has_its_activities_and_stage_changes(client, make):
    deal = make.deal("Acme renewal", stage="proposal")
    make.activity(deal_id=deal["id"], type="call", description="Called", occurred_at=at(10))
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "negotiation", "index": 0})
    other = make.deal("Other")
    make.activity(deal_id=other["id"], description="Not this one")

    entries = timeline(client, "deals", deal["id"])
    assert [e["kind"] for e in entries] == ["stage_change", "activity"]
    assert entries[0]["from_stage"] == "proposal" and entries[0]["to_stage"] == "negotiation"
    assert entries[1]["type"] == "call" and entries[1]["description"] == "Called"
    assert all(e["deal"] is None for e in entries)


def test_a_contacts_timeline_has_their_own_entries_and_their_deals(client, make):
    ana = make.contact("Ana Ruiz")
    deal = make.deal("Acme renewal", stage="negotiation", contact_id=ana["id"])
    make.activity(contact_id=ana["id"], description="Own note", occurred_at=at(120))
    make.activity(deal_id=deal["id"], description="Deal call", occurred_at=at(60))
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won", "index": 0})
    someone_else = make.deal("Someone else's")
    make.activity(deal_id=someone_else["id"], description="Not theirs")

    entries = timeline(client, "contacts", ana["id"])
    assert [e["kind"] for e in entries] == ["became_customer", "stage_change", "activity", "activity"]
    became, moved, deal_call, own = entries
    assert became["deal_name"] == "Acme renewal" and became["deal_id"] == deal["id"]
    assert (moved["from_stage"], moved["to_stage"]) == ("negotiation", "won")
    assert moved["deal"] == {"id": deal["id"], "name": "Acme renewal"}
    assert deal_call["description"] == "Deal call"
    assert deal_call["deal"] == {"id": deal["id"], "name": "Acme renewal"}
    assert own["description"] == "Own note" and own["deal"] is None


def test_changing_a_deals_main_contact_moves_its_entries(client, make):
    ana = make.contact("Ana Ruiz")
    ben = make.contact("Ben Ode")
    deal = make.deal("Acme renewal", contact_id=ana["id"])
    make.activity(deal_id=deal["id"], description="Deal call")
    assert [e["description"] for e in timeline(client, "contacts", ana["id"])] == ["Deal call"]

    client.patch(f"/api/deals/{deal['id']}", json={"contact_id": ben["id"]})
    assert timeline(client, "contacts", ana["id"]) == []
    assert [e["description"] for e in timeline(client, "contacts", ben["id"])] == ["Deal call"]


def test_became_a_customer_still_names_a_deal_after_its_deleted(client, make):
    ana = make.contact("Ana Ruiz")
    deal = make.deal("Acme renewal", stage="won", contact_id=ana["id"])
    client.delete(f"/api/deals/{deal['id']}")
    [entry] = timeline(client, "contacts", ana["id"])
    assert entry["kind"] == "became_customer"
    assert entry["deal_name"] == "Acme renewal" and entry["deal_id"] is None


def test_missing_records_are_404(client):
    assert client.get("/api/contacts/999/timeline").status_code == 404
    assert client.get("/api/deals/999/timeline").status_code == 404
