import pytest
from fastapi.testclient import TestClient

from backend.crm import stages
from backend.tests.helpers import changes_of, positions


def move(client, deal, stage, index):
    return client.post(f"/api/deals/{deal['id']}/move", json={"stage": stage, "index": index})


@pytest.fixture
def board(make):
    """Proposal: P1, P2, P3 (top to bottom). Negotiation: N1, N2."""
    deals = {}
    for name in ("P3", "P2", "P1"):
        deals[name] = make.deal(name, stage="proposal")
    for name in ("N2", "N1"):
        deals[name] = make.deal(name, stage="negotiation")
    return deals


def test_move_to_the_middle_of_another_column_renumbers_both(client, board):
    response = move(client, board["P1"], "negotiation", 1)
    assert response.status_code == 200
    assert response.json()["stage"] == "negotiation"
    assert positions(client, "negotiation") == ["N1", "P1", "N2"]
    assert positions(client, "proposal") == ["P2", "P3"]


def test_move_to_the_top_and_bottom(client, board):
    move(client, board["P2"], "negotiation", 0)
    assert positions(client, "negotiation") == ["P2", "N1", "N2"]
    move(client, board["P3"], "negotiation", 3)
    assert positions(client, "negotiation") == ["P2", "N1", "N2", "P3"]
    assert positions(client, "proposal") == ["P1"]


def test_move_into_an_empty_column(client, board):
    move(client, board["P2"], "won", 0)
    assert positions(client, "won") == ["P2"]


def test_reorder_in_the_same_column_writes_no_stage_change(client, app, board):
    move(client, board["P1"], "proposal", 2)
    assert positions(client, "proposal") == ["P2", "P3", "P1"]
    move(client, board["P1"], "proposal", 0)
    assert positions(client, "proposal") == ["P1", "P2", "P3"]
    assert changes_of(app, board["P1"]["id"]) == []


def test_reorder_keeps_a_probability_set_by_hand(client, make):
    deal = make.deal("Kept", stage="proposal", probability=35)
    make.deal("Other", stage="proposal")
    assert move(client, deal, "proposal", 1).json()["probability"] == 35


def test_the_index_is_clamped(client, board):
    move(client, board["P1"], "negotiation", 99)
    assert positions(client, "negotiation") == ["N1", "N2", "P1"]
    move(client, board["P2"], "negotiation", -5)
    assert positions(client, "negotiation") == ["P2", "N1", "N2", "P1"]


def test_an_unknown_stage_gives_422(client, board):
    response = move(client, board["P1"], "pending", 0)
    assert response.status_code == 422
    assert response.json()["errors"] == {"stage": "Choose a stage"}
    response = client.post(f"/api/deals/{board['P1']['id']}/move", json={"stage": "won"})
    assert response.json()["errors"] == {"index": "Choose a place in the column"}


def test_a_missing_deal_gives_404(client):
    assert client.post("/api/deals/999/move", json={"stage": "won", "index": 0}).status_code == 404


def test_a_failed_move_leaves_everything_as_it_was(app, client, board, monkeypatch):
    before = client.get("/api/deals").json()

    def broken(*_args, **_kwargs):
        raise RuntimeError("the save failed part way through")

    # Fails after the stage, the stage change and both columns have been written.
    monkeypatch.setattr(stages, "make_customer_if_won", broken)
    with TestClient(app, raise_server_exceptions=False) as failing:
        assert move(failing, board["P1"], "negotiation", 1).status_code == 500

    assert client.get("/api/deals").json() == before
    assert changes_of(app, board["P1"]["id"]) == []
