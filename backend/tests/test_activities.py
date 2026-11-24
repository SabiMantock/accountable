from datetime import UTC, datetime, timedelta


def test_logged_on_a_contact_or_a_deal(make):
    ana = make.contact()
    deal = make.deal()
    on_contact = make.activity(contact_id=ana["id"])
    on_deal = make.activity(deal_id=deal["id"])
    assert on_contact["contact_id"] == ana["id"] and on_contact["deal_id"] is None
    assert on_deal["deal_id"] == deal["id"] and on_deal["contact_id"] is None


def test_both_or_neither_is_422(client, make):
    ana = make.contact()
    deal = make.deal()
    for body in ({}, {"contact_id": ana["id"], "deal_id": deal["id"]}):
        response = client.post("/api/activities", json={"description": "Hi", **body})
        assert response.status_code == 422
        assert "relates_to" in response.json()["errors"]


def test_the_contact_or_deal_must_exist(client):
    response = client.post("/api/activities", json={"description": "Hi", "contact_id": 999})
    assert response.status_code == 422
    # An id too big for the database is a missing record too, where it used to be a 500.
    for too_big in (10**20, -(10**20)):
        for field, message in {
            "contact_id": "This contact doesn't exist",
            "deal_id": "This deal doesn't exist",
        }.items():
            response = client.post("/api/activities", json={"description": "Hi", field: too_big})
            assert response.status_code == 422, (field, too_big)
            assert response.json()["errors"] == {field: message}


def test_defaults(make):
    ana = make.contact()
    before = datetime.now(UTC)
    activity = make.activity(contact_id=ana["id"])
    assert activity["type"] == "note"
    assert activity["done"] is False
    assert activity["follow_up_date"] is None
    occurred = datetime.fromisoformat(activity["occurred_at"])
    assert before - timedelta(seconds=1) <= occurred <= datetime.now(UTC) + timedelta(seconds=1)


def test_fields_are_checked(client, make):
    ana = make.contact()
    response = client.post(
        "/api/activities",
        json={"contact_id": ana["id"], "description": "  ", "type": "meeting", "occurred_at": "soon"},
    )
    assert response.status_code == 422
    assert response.json()["errors"] == {
        "description": "Enter a description",
        "type": "Choose a type",
        "occurred_at": "Enter a date and time",
    }
    long = client.post("/api/activities", json={"contact_id": ana["id"], "description": "x" * 5001})
    assert long.json()["errors"] == {"description": "Use 5,000 characters or fewer"}


def test_time_is_kept_in_utc(make):
    ana = make.contact()
    activity = make.activity(contact_id=ana["id"], occurred_at="2026-11-14T15:30:00-08:00")
    assert datetime.fromisoformat(activity["occurred_at"]) == datetime(2026, 11, 14, 23, 30, tzinfo=UTC)


def test_done_needs_a_follow_up_date(client, make):
    ana = make.contact()
    response = client.post("/api/activities", json={"contact_id": ana["id"], "description": "Hi", "done": True})
    assert response.status_code == 422
    assert response.json()["errors"] == {"done": "Add a follow-up date before marking it done"}

    plain = make.activity(contact_id=ana["id"])
    response = client.patch(f"/api/activities/{plain['id']}", json={"done": True})
    assert response.status_code == 422

    follow_up = make.activity(contact_id=ana["id"], follow_up_date="2026-11-20")
    marked = client.patch(f"/api/activities/{follow_up['id']}", json={"done": True}).json()
    assert marked["done"] is True
    unmarked = client.patch(f"/api/activities/{follow_up['id']}", json={"done": False}).json()
    assert unmarked["done"] is False


def test_removing_the_follow_up_date_clears_done(client, make):
    ana = make.contact()
    activity = make.activity(contact_id=ana["id"], follow_up_date="2026-11-20", done=True)
    assert activity["done"] is True
    data = client.patch(f"/api/activities/{activity['id']}", json={"follow_up_date": None}).json()
    assert data["follow_up_date"] is None
    assert data["done"] is False


def test_edit(client, make):
    deal = make.deal()
    activity = make.activity(deal_id=deal["id"], type="call", description="First")
    data = client.patch(
        f"/api/activities/{activity['id']}",
        json={"description": "Second", "type": "email", "follow_up_date": "2026-12-01"},
    ).json()
    assert data["description"] == "Second"
    assert data["type"] == "email"
    assert data["follow_up_date"] == "2026-12-01"
    assert data["deal_id"] == deal["id"]


def test_delete_removes_only_that_one(client, make):
    ana = make.contact()
    keep = make.activity(contact_id=ana["id"], description="Keep")
    gone = make.activity(contact_id=ana["id"], description="Gone")
    assert client.delete(f"/api/activities/{gone['id']}").status_code == 204
    assert client.patch(f"/api/activities/{gone['id']}", json={"description": "x"}).status_code == 404
    assert client.patch(f"/api/activities/{keep['id']}", json={"description": "Still here"}).status_code == 200
    assert client.delete(f"/api/activities/{gone['id']}").status_code == 404
