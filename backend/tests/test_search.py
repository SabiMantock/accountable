"""The top bar's search (SEARCH-2, SEARCH-3, SEARCH-4)."""

import pytest


@pytest.fixture
def named(make):
    """Records whose names test the matching rules."""

    def add(kind: str, *names: str, **fields) -> None:
        for name in names:
            getattr(make, kind)(name, **fields)

    return add


def found(client, q: str, kind: str = "organizations") -> list[str]:
    reply = client.get("/api/search", params={"q": q})
    assert reply.status_code == 200
    return [result["name"] for result in reply.json()[kind]["results"]]


def test_part_of_a_name_anywhere_in_any_case(client, named):
    named("org", "Northwind Traders", "Old North Bank", "Southbound")
    assert found(client, "north") == ["Northwind Traders", "Old North Bank"]
    assert found(client, "NORTH") == ["Northwind Traders", "Old North Bank"]
    assert found(client, "bank") == ["Old North Bank"]


def test_accented_capitals_match_their_small_letters(client, named):
    named("contact", "Élise Durand", "Elise Moreau", "Zoë Ölander")
    assert found(client, "élise", "contacts") == ["Élise Durand"]
    assert found(client, "ÉLISE", "contacts") == ["Élise Durand"]
    assert found(client, "ölander", "contacts") == ["Zoë Ölander"]


def test_percent_and_underscore_match_only_themselves(client, named):
    named("deal", "50% off renewal", "500 seats", "Spring_promo", "Spring promo")
    assert found(client, "50%", "deals") == ["50% off renewal"]
    assert found(client, "g_p", "deals") == ["Spring_promo"]
    assert found(client, "%", "deals") == ["50% off renewal"]


def test_spaces_at_either_end_are_ignored_but_not_inside(client, named):
    named("org", "Northwind Traders", "North wind Ltd")
    assert found(client, "  northwind  ") == ["Northwind Traders"]
    assert found(client, "north wind") == ["North wind Ltd"]


def test_names_that_start_with_it_come_first_then_a_to_z_ignoring_case(client, named):
    named("org", "Zeta acme", "Bravo Acme", "acme beta", "Acme Alpha", "ACME")
    assert found(client, "acme") == ["ACME", "Acme Alpha", "acme beta", "Bravo Acme", "Zeta acme"]


def test_up_to_5_in_each_group_with_its_total(client, named):
    named("contact", *(f"Contact {n:02}" for n in range(12)))
    named("org", "Contact Lenses Inc")
    reply = client.get("/api/search", params={"q": "contact"}).json()
    assert reply["contacts"]["total"] == 12
    assert [r["name"] for r in reply["contacts"]["results"]] == [f"Contact {n:02}" for n in range(5)]
    assert reply["organizations"] == {
        "total": 1,
        "results": [{"id": reply["organizations"]["results"][0]["id"], "name": "Contact Lenses Inc", "industry": None}],
    }
    assert reply["deals"] == {"total": 0, "results": []}


def test_each_result_has_its_detail(client, make):
    org = make.org("Acme Corp", industry="Retail")
    make.contact("Acme Buyer", organization_id=org["id"])
    make.contact("Acme Freelancer")
    make.deal("Acme renewal", value=12000, stage="proposal")
    reply = client.get("/api/search", params={"q": "acme"}).json()
    assert reply["organizations"]["results"] == [{"id": org["id"], "name": "Acme Corp", "industry": "Retail"}]
    assert [(r["name"], r["organization_name"]) for r in reply["contacts"]["results"]] == [
        ("Acme Buyer", "Acme Corp"),
        ("Acme Freelancer", None),
    ]
    [deal] = reply["deals"]["results"]
    assert (deal["name"], deal["stage"], deal["value"]) == ("Acme renewal", "proposal", 12000)
    assert set(deal) == {"id", "name", "stage", "value"}


@pytest.mark.parametrize("q", ["", "   "])
def test_an_empty_query_finds_nothing(client, make, q):
    make.org("Northwind Traders")
    reply = client.get("/api/search", params={"q": q}).json()
    assert reply == {kind: {"total": 0, "results": []} for kind in ("organizations", "contacts", "deals")}


def test_no_query_at_all_finds_nothing(client, make):
    make.org("Northwind Traders")
    assert client.get("/api/search").json()["organizations"] == {"total": 0, "results": []}
