def test_name_and_value_are_required(client):
    response = client.post("/api/deals", json={})
    assert response.status_code == 422
    assert response.json()["errors"] == {"name": "Enter a name", "value": "Enter a value"}


def test_stage_must_be_one_of_six(client):
    for stage in (None, "", "pending"):
        response = client.post("/api/deals", json={"name": "X", "value": 1, "stage": stage})
        assert response.status_code == 422, stage
        assert response.json()["errors"] == {"stage": "Choose a stage"}


def test_value_is_a_whole_number_of_0_or_more(client, make):
    assert make.deal("Zero", value=0)["value"] == 0
    assert make.deal("Whole float", value=48000.0)["value"] == 48000
    cases = {
        -1: "Enter a value of $0 or more",
        12.5: "Enter a whole number of dollars",
        "48000": "Enter a whole number of dollars",
        True: "Enter a whole number of dollars",
    }
    for value, message in cases.items():
        response = client.post("/api/deals", json={"name": "X", "value": value})
        assert response.status_code == 422, value
        assert response.json()["errors"] == {"value": message}


def test_value_is_at_most_what_a_browser_holds_exactly(client, make):
    """$9,007,199,254,740,991, the largest whole number a browser holds exactly. A value
    too big for the database used to be a 500."""
    deal = make.deal("Biggest", value=2**53 - 1)
    assert deal["value"] == 2**53 - 1
    for value in (2**53, 10**20, 1e20):
        for response in (
            client.post("/api/deals", json={"name": "X", "value": value}),
            client.patch(f"/api/deals/{deal['id']}", json={"value": value}),
        ):
            assert response.status_code == 422, value
            assert response.json()["errors"] == {"value": "Enter a value of $9,007,199,254,740,991 or less"}


def test_a_link_too_big_for_the_database_is_a_missing_record(client, make):
    """It used to be a 500."""
    deal = make.deal()
    for too_big in (10**20, -(10**20)):
        cases = {
            "organization_id": "Choose an organization from the list",
            "contact_id": "Choose a contact from the list",
        }
        for field, message in cases.items():
            for response in (
                client.post("/api/deals", json={"name": "X", "value": 1, field: too_big}),
                client.patch(f"/api/deals/{deal['id']}", json={field: too_big}),
            ):
                assert response.status_code == 422, (field, too_big)
                assert response.json()["errors"] == {field: message}


def test_probability_is_0_to_100(client, make):
    assert make.deal("Low", probability=0)["probability"] == 0
    assert make.deal("High", probability=100)["probability"] == 100
    for probability in (-1, 101, 50.5):
        response = client.post("/api/deals", json={"name": "X", "value": 1, "probability": probability})
        assert response.status_code == 422, probability
        assert response.json()["errors"] == {"probability": "Enter a whole number from 0 to 100"}


def test_starts_at_new_with_its_probability(make):
    deal = make.deal("Fresh")
    assert deal["stage"] == "new"
    assert deal["probability"] == 5


def test_starting_probability_comes_from_the_stage_unless_given(make):
    expected = {"new": 5, "qualified": 20, "proposal": 40, "negotiation": 70, "won": 100, "lost": 0}
    for stage, probability in expected.items():
        assert make.deal(f"D {stage}", stage=stage)["probability"] == probability
    assert make.deal("Set", stage="proposal", probability=35)["probability"] == 35


def test_a_new_deal_goes_to_the_top_of_its_column(client, make):
    first = make.deal("First", stage="proposal")
    second = make.deal("Second", stage="proposal")
    third = make.deal("Third", stage="proposal")
    elsewhere = make.deal("Elsewhere", stage="new")
    listed = {d["id"]: d for d in client.get("/api/deals").json()}
    assert [listed[d["id"]]["position"] for d in (third, second, first)] == [0, 1, 2]
    assert listed[elsewhere["id"]]["position"] == 0


def test_list_includes_names_and_positions(client, make):
    org = make.org("Northwind Traders")
    ana = make.contact("Ana Ruiz")
    make.deal("Linked", organization_id=org["id"], contact_id=ana["id"])
    make.deal("Bare")
    listed = {d["name"]: d for d in client.get("/api/deals").json()}
    assert listed["Linked"]["organization_name"] == "Northwind Traders"
    assert listed["Linked"]["contact_name"] == "Ana Ruiz"
    assert listed["Bare"]["organization_name"] is None
    assert listed["Bare"]["contact_name"] is None
    assert "position" in listed["Bare"]


def test_links_must_exist(client):
    response = client.post("/api/deals", json={"name": "X", "value": 1, "organization_id": 98, "contact_id": 99})
    assert response.status_code == 422
    assert response.json()["errors"] == {
        "organization_id": "Choose an organization from the list",
        "contact_id": "Choose a contact from the list",
    }


def test_get_one_includes_organization_and_contact(client, make):
    org = make.org("Northwind Traders")
    ana = make.contact("Ana Ruiz", email="ana@northwind.example")
    deal = make.deal("Linked", organization_id=org["id"], contact_id=ana["id"], close_date="2026-12-01")
    data = client.get(f"/api/deals/{deal['id']}").json()
    assert data["organization"] == {"id": org["id"], "name": "Northwind Traders"}
    assert data["contact"]["name"] == "Ana Ruiz"
    assert data["close_date"] == "2026-12-01"


def test_bad_close_date_and_404(client, make):
    response = client.post("/api/deals", json={"name": "X", "value": 1, "close_date": "14/11/2026"})
    assert response.status_code == 422
    assert response.json()["errors"] == {"close_date": "Enter a date"}
    assert client.get("/api/deals/999").status_code == 404
