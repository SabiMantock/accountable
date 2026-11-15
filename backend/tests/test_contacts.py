def test_starts_as_lead(make):
    assert make.contact("Ana Ruiz")["status"] == "lead"


def test_status_must_be_one_of_three(client, make):
    for status in ("lead", "qualified", "customer"):
        assert make.contact(f"C {status}", status=status)["status"] == status
    response = client.post("/api/contacts", json={"name": "X", "status": "vip"})
    assert response.status_code == 422
    assert response.json()["errors"] == {"status": "Choose a status"}


def test_email_rule(client, make):
    assert make.contact("A", email=" ana@northwind.example ")["email"] == "ana@northwind.example"
    assert make.contact("B", email="")["email"] is None
    for bad in ("ana", "ana@", "ana@northwind", "@northwind.example", "ana @x.example", "ana@x.example."):
        response = client.post("/api/contacts", json={"name": "X", "email": bad})
        assert response.status_code == 422, bad
        assert response.json()["errors"] == {"email": "Enter an email address like name@example.com"}


def test_organization_link(client, make):
    org = make.org("Northwind Traders")
    contact = make.contact("Ana Ruiz", organization_id=org["id"])
    assert contact["organization"] == {"id": org["id"], "name": "Northwind Traders"}

    response = client.post("/api/contacts", json={"name": "X", "organization_id": 999})
    assert response.status_code == 422
    assert response.json()["errors"] == {"organization_id": "Choose an organization from the list"}

    # An id too big for the database is a missing record too, where it used to be a 500.
    for too_big in (10**20, -(10**20)):
        for response in (
            client.post("/api/contacts", json={"name": "X", "organization_id": too_big}),
            client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": too_big}),
        ):
            assert response.status_code == 422, too_big
            assert response.json()["errors"] == {"organization_id": "Choose an organization from the list"}

    cleared = client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": None}).json()
    assert cleared["organization"] is None


def test_list_includes_the_organization_name(client, make):
    org = make.org("Northwind Traders")
    make.contact("Ana Ruiz", organization_id=org["id"])
    make.contact("Ben Ode")
    listed = {c["name"]: c for c in client.get("/api/contacts").json()}
    assert listed["Ana Ruiz"]["organization_name"] == "Northwind Traders"
    assert listed["Ben Ode"]["organization_name"] is None


def test_get_one_includes_their_deals(client, make):
    ana = make.contact("Ana Ruiz")
    deal = make.deal("Acme renewal", contact_id=ana["id"])
    make.deal("Someone else's deal")
    data = client.get(f"/api/contacts/{ana['id']}").json()
    assert [d["id"] for d in data["deals"]] == [deal["id"]]


def test_patch_and_404(client, make):
    ana = make.contact("Ana Ruiz", phone="555-0100")
    data = client.patch(f"/api/contacts/{ana['id']}", json={"job_title": "Buyer"}).json()
    assert data["job_title"] == "Buyer" and data["phone"] == "555-0100"
    assert client.get("/api/contacts/999").status_code == 404
