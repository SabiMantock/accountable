from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

import pytest
import time_machine

from backend.crm.tables import stage_changes
from backend.tests.helpers import changes_of, events_of, positions, rows


def patch(client, deal, **body):
    response = client.patch(f"/api/deals/{deal['id']}", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def move(client, deal, stage, index=0):
    response = client.post(f"/api/deals/{deal['id']}/move", json={"stage": stage, "index": index})
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture(params=["patch", "move"])
def change_stage(request, client):
    """STAGE-2 applies the same way through PATCH and through /move."""
    if request.param == "patch":
        return lambda deal, stage, **extra: patch(client, deal, stage=stage, **extra)
    return lambda deal, stage, **extra: (
        move(client, deal, stage) if not extra else patch(client, deal, stage=stage, **extra)
    )


# STAGE-2


def test_new_stage_takes_its_usual_probability(make, change_stage):
    deal = make.deal(stage="qualified")
    assert change_stage(deal, "negotiation")["probability"] == 70
    assert change_stage(deal, "lost")["probability"] == 0


def test_probability_set_in_the_same_save_wins(client, make):
    deal = make.deal(stage="qualified")
    data = patch(client, deal, stage="negotiation", probability=55)
    assert data["probability"] == 55


def test_a_stage_change_is_recorded_with_its_time(app, make, change_stage):
    deal = make.deal(stage="proposal")
    before = datetime.now(UTC)
    change_stage(deal, "negotiation")
    [row] = rows(app, stage_changes, deal_id=deal["id"])
    assert (row.from_stage, row.to_stage) == ("proposal", "negotiation")
    assert before <= row.changed_at <= datetime.now(UTC)


@pytest.mark.parametrize("stage", ["won", "lost"])
def test_won_or_lost_sets_the_close_date_to_today(make, change_stage, stage):
    deal = make.deal(stage="negotiation", close_date="2027-03-01")
    assert change_stage(deal, stage)["close_date"] == date.today().isoformat()


def test_close_date_set_in_the_same_save_wins(client, make):
    deal = make.deal(stage="negotiation")
    assert patch(client, deal, stage="won", close_date="2026-10-01")["close_date"] == "2026-10-01"
    other = make.deal("Other", stage="negotiation", close_date="2026-12-01")
    assert patch(client, other, stage="lost", close_date=None)["close_date"] is None


def test_an_open_stage_leaves_the_close_date_alone(make, change_stage):
    deal = make.deal(stage="new", close_date="2027-01-15")
    assert change_stage(deal, "proposal")["close_date"] == "2027-01-15"


def test_patch_that_changes_stage_puts_the_deal_at_the_top_of_its_new_column(client, make):
    a = make.deal("A", stage="new")
    make.deal("B", stage="new")
    make.deal("C", stage="new")
    make.deal("X", stage="proposal")
    make.deal("Y", stage="proposal")
    assert positions(client, "new") == ["C", "B", "A"]
    patch(client, a, stage="proposal")
    assert positions(client, "proposal") == ["A", "Y", "X"]
    assert positions(client, "new") == ["C", "B"]


# STAGE-3 is the form's job; STAGE-4


def test_a_probability_set_by_hand_survives_other_edits(client, make):
    deal = make.deal(stage="qualified", probability=25)
    data = patch(client, deal, name="Renamed", value=5000, close_date="2027-02-01")
    assert data["probability"] == 25
    assert patch(client, deal, stage="proposal")["probability"] == 40


# STAGE-5


def test_moving_back_to_an_open_stage_keeps_the_close_date(make, change_stage):
    deal = make.deal(stage="negotiation")
    won = change_stage(deal, "won")
    assert change_stage(deal, "negotiation")["close_date"] == won["close_date"]


# STAGE-6


def test_contact_becomes_a_customer_when_a_deal_is_added_at_won(client, app, make):
    ana = make.contact("Ana Ruiz")
    deal = make.deal("Acme renewal", stage="won", contact_id=ana["id"])
    assert client.get(f"/api/contacts/{ana['id']}").json()["status"] == "customer"
    [event] = events_of(app, ana["id"])
    assert (event.kind, event.deal_id, event.deal_name) == ("became_customer", deal["id"], "Acme renewal")


def test_contact_becomes_a_customer_when_a_deal_is_moved_to_won(client, app, make, change_stage):
    ana = make.contact("Ana Ruiz", status="qualified")
    deal = make.deal("Acme renewal", stage="negotiation", contact_id=ana["id"])
    assert events_of(app, ana["id"]) == []
    change_stage(deal, "won")
    assert client.get(f"/api/contacts/{ana['id']}").json()["status"] == "customer"
    assert [e.deal_name for e in events_of(app, ana["id"])] == ["Acme renewal"]


def test_changing_the_main_contact_of_a_won_deal(client, app, make):
    ana = make.contact("Ana Ruiz")
    ben = make.contact("Ben Ode")
    deal = make.deal("Acme renewal", stage="won", contact_id=ana["id"])
    patch(client, deal, contact_id=ben["id"])
    assert client.get(f"/api/contacts/{ben['id']}").json()["status"] == "customer"
    assert [e.deal_id for e in events_of(app, ben["id"])] == [deal["id"]]


def test_an_existing_customer_gets_no_second_entry(client, app, make):
    ana = make.contact("Ana Ruiz", status="customer")
    make.deal("First", stage="won", contact_id=ana["id"])
    deal = make.deal("Second", stage="negotiation", contact_id=ana["id"])
    move(client, deal, "won")
    assert events_of(app, ana["id"]) == []


def test_moving_out_of_won_does_not_change_the_contact_back(client, make):
    ana = make.contact("Ana Ruiz")
    deal = make.deal("Acme renewal", stage="won", contact_id=ana["id"])
    move(client, deal, "negotiation")
    assert client.get(f"/api/contacts/{ana['id']}").json()["status"] == "customer"


def test_a_won_deal_without_a_contact_is_fine(client, make):
    deal = make.deal(stage="negotiation")
    assert move(client, deal, "won")["stage"] == "won"


# STAGE-7


def test_adding_a_deal_records_no_stage_change(app, make):
    for stage in ("new", "proposal", "won", "lost"):
        deal = make.deal(f"D {stage}", stage=stage)
        assert changes_of(app, deal["id"]) == []


def test_a_patch_to_the_same_stage_is_not_a_change(client, app, make):
    deal = make.deal(stage="proposal", probability=33, close_date="2027-01-01")
    data = patch(client, deal, stage="proposal")
    assert changes_of(app, deal["id"]) == []
    assert data["probability"] == 33 and data["close_date"] == "2027-01-01"


def test_adding_at_won_or_lost_sets_today_unless_given(make):
    assert make.deal("W", stage="won")["close_date"] == date.today().isoformat()
    assert make.deal("L", stage="lost", close_date="2026-09-09")["close_date"] == "2026-09-09"
    assert make.deal("N", stage="new")["close_date"] is None


# STAGE-10


def test_today_is_the_computers_local_date_not_utc(client, make):
    deal = make.deal(stage="negotiation")
    # 23:30 on 14 Nov in Los Angeles is already 15 Nov in UTC.
    evening = datetime(2026, 11, 14, 23, 30, tzinfo=ZoneInfo("America/Los_Angeles"))
    with time_machine.travel(evening, tick=False):
        assert datetime.now(UTC).date() == date(2026, 11, 15)
        assert move(client, deal, "won")["close_date"] == "2026-11-14"
