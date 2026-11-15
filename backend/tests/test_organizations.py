def test_add_with_a_name_only(client):
    response = client.post("/api/organizations", json={"name": "Northwind Traders"})
    assert response.status_code == 201
    org = response.json()
    assert org["name"] == "Northwind Traders"
    assert org["website"] is None and org["industry"] is None and org["notes"] is None
    assert org["contact_count"] == 0 and org["open_deal_count"] == 0 and org["open_value"] == 0


def test_text_is_trimmed_and_blank_is_stored_as_null(make):
    org = make.org("  Northwind Traders  ", industry="  Retail ", notes="   ", website="")
    assert org["name"] == "Northwind Traders"
    assert org["industry"] == "Retail"
    assert org["notes"] is None
    assert org["website"] is None


def test_website_without_a_scheme_gets_https(make):
    assert make.org("A", website="northwind.com")["website"] == "https://northwind.com"
    assert make.org("B", website="http://northwind.com")["website"] == "http://northwind.com"
    assert make.org("C", website="HTTPS://northwind.com/about")["website"] == "HTTPS://northwind.com/about"


def test_bad_website_is_refused(client):
    response = client.post("/api/organizations", json={"name": "A", "website": "not a website"})
    assert response.status_code == 422
    assert response.json()["errors"] == {"website": "Enter a website like northwind.com"}


def test_name_is_required(client):
    for body in ({}, {"name": ""}, {"name": "   "}, {"name": None}):
        response = client.post("/api/organizations", json=body)
        assert response.status_code == 422, body
        assert response.json()["errors"] == {"name": "Enter a name"}


def test_length_limits_give_a_message_per_field(client):
    response = client.post("/api/organizations", json={"name": "x" * 201, "notes": "y" * 5001})
    assert response.status_code == 422
    assert response.json()["errors"] == {
        "name": "Use 200 characters or fewer",
        "notes": "Use 5,000 characters or fewer",
    }
    assert client.post("/api/organizations", json={"name": "x" * 200, "notes": "y" * 5000}).status_code == 201


def test_list_has_contact_count_open_deal_count_and_open_value(client, make):
    org = make.org("Northwind Traders")
    other = make.org("Acme Robotics")
    make.contact("Ana Ruiz", organization_id=org["id"])
    make.contact("Ben Ode", organization_id=org["id"])
    make.deal("Open one", value=10000, organization_id=org["id"])
    make.deal("Open two", value=5000, stage="proposal", organization_id=org["id"])
    make.deal("Won one", value=99000, stage="won", organization_id=org["id"])
    make.deal("Lost one", value=7000, stage="lost", organization_id=org["id"])

    listed = {o["name"]: o for o in client.get("/api/organizations").json()}
    assert listed["Northwind Traders"]["contact_count"] == 2
    assert listed["Northwind Traders"]["open_deal_count"] == 2
    assert listed["Northwind Traders"]["open_value"] == 15000
    assert listed["Acme Robotics"]["contact_count"] == 0
    assert other["open_value"] == 0


def test_get_one_includes_its_contacts_and_deals(client, make):
    org = make.org()
    ana = make.contact("Ana Ruiz", organization_id=org["id"], job_title="Buyer", email="ana@northwind.example")
    deal = make.deal("Warehouse scanners", value=32000, organization_id=org["id"], close_date="2026-12-18")
    make.contact("Somebody else")

    data = client.get(f"/api/organizations/{org['id']}").json()
    assert [c["id"] for c in data["contacts"]] == [ana["id"]]
    assert data["contacts"][0] == {
        "id": ana["id"],
        "name": "Ana Ruiz",
        "status": "lead",
        "job_title": "Buyer",
        "email": "ana@northwind.example",
    }
    assert [d["id"] for d in data["deals"]] == [deal["id"]]
    assert data["deals"][0]["close_date"] == "2026-12-18"
    assert data["open_deal_count"] == 1 and data["open_value"] == 32000


def test_patch_changes_only_the_fields_sent(client, make):
    org = make.org("Northwind Traders", industry="Retail", notes="Keep")
    response = client.patch(f"/api/organizations/{org['id']}", json={"industry": "Wholesale"})
    assert response.status_code == 200
    data = response.json()
    assert data["industry"] == "Wholesale"
    assert data["name"] == "Northwind Traders"
    assert data["notes"] == "Keep"


def test_patch_can_clear_an_optional_field_but_not_the_name(client, make):
    org = make.org("Northwind Traders", industry="Retail")
    assert client.patch(f"/api/organizations/{org['id']}", json={"industry": None}).json()["industry"] is None
    response = client.patch(f"/api/organizations/{org['id']}", json={"name": " "})
    assert response.status_code == 422
    assert response.json()["errors"] == {"name": "Enter a name"}


def test_missing_organization_is_404(client):
    assert client.get("/api/organizations/999").status_code == 404
    assert client.patch("/api/organizations/999", json={"name": "X"}).status_code == 404
    assert client.get("/api/organizations/999/delete-impact").status_code == 404
    assert client.delete("/api/organizations/999").status_code == 404
