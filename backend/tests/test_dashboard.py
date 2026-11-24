from datetime import date, datetime, time
from zoneinfo import ZoneInfo

import pytest
import time_machine

TODAY = date(2026, 11, 15)


def travel(day: date, hour: int = 12, minute: int = 0):
    return time_machine.travel(datetime.combine(day, time(hour, minute), tzinfo=ZoneInfo("UTC")), tick=False)


@pytest.fixture
def today():
    with travel(TODAY):
        yield TODAY


def dash(client) -> dict:
    response = client.get("/api/dashboard")
    assert response.status_code == 200
    return response.json()


def move(client, deal, stage):
    assert client.post(f"/api/deals/{deal['id']}/move", json={"stage": stage, "index": 0}).status_code == 200


def test_empty_database_gives_zeros_and_empty_lists(client, today):
    data = dash(client)
    assert data["open"] == {"count": 0, "value": 0, "expected": 0, "late": 0}
    assert data["won_this_month"] == {"month": "2026-11", "count": 0, "value": 0}
    assert data["won_last_month"] == {"month": "2026-10", "count": 0, "value": 0}
    assert data["follow_up_counts"] == {
        "overdue": 0,
        "today": 0,
        "next_7_days": 0,
        "later": 0,
        "upcoming": 0,
        "open": 0,
    }
    assert len(data["months"]) == 12
    assert all(m["won_value"] == 0 and m["won_count"] == 0 and m["lost_count"] == 0 for m in data["months"])
    assert [(f["stage"], f["count"], f["value"], f["carried_on"]) for f in data["funnel"]] == [
        ("new", 0, 0, None),
        ("qualified", 0, 0, None),
        ("proposal", 0, 0, None),
        ("negotiation", 0, 0, None),
        ("won", 0, 0, None),
    ]
    assert data["follow_ups"] == [] and data["recent"] == []


def test_open_pipeline_expected_revenue_and_late(client, make, today):
    make.deal("A", value=1001, stage="new", close_date="2026-11-14")  # late
    make.deal("B", value=1001, stage="new", close_date="2026-11-15")  # due today: not late
    make.deal("C", value=1001, stage="new")  # no date: never late
    make.deal("D", value=10000, stage="negotiation", probability=55, close_date="2026-10-01")  # late
    make.deal("Won", value=50000, stage="won", close_date="2026-01-01")
    make.deal("Lost", value=7000, stage="lost", close_date="2026-01-01")
    data = dash(client)
    assert data["open"]["count"] == 4
    assert data["open"]["value"] == 13003
    # 3 x 1001 x 5% = 150.15, added up before rounding, plus 5,500.
    assert data["open"]["expected"] == pytest.approx(5650.15)
    assert data["open"]["late"] == 2


def test_won_this_month_and_last_month(client, make, today):
    make.deal("This 1", value=24000, stage="won", close_date="2026-11-01")
    make.deal("This 2", value=34000, stage="won", close_date="2026-11-15")
    make.deal("Last", value=36000, stage="won", close_date="2026-10-31")
    make.deal("Future", value=99000, stage="won", close_date="2026-12-01")
    make.deal("Lost this month", value=5000, stage="lost", close_date="2026-11-03")
    data = dash(client)
    assert data["won_this_month"] == {"month": "2026-11", "count": 2, "value": 58000}
    assert data["won_last_month"] == {"month": "2026-10", "count": 1, "value": 36000}


def test_the_charts_cover_12_months_ending_with_this_one(client, make, today):
    make.deal("Too old", value=1000, stage="won", close_date="2025-11-30")
    make.deal("First month", value=2000, stage="won", close_date="2025-12-01")
    make.deal("May 1", value=3000, stage="won", close_date="2026-05-06")
    make.deal("May 2", value=4000, stage="won", close_date="2026-05-28")
    make.deal("May lost", value=4000, stage="lost", close_date="2026-05-10")
    make.deal("Lost no date", value=4000, stage="lost", close_date=None)
    data = dash(client)
    months = {m["month"]: m for m in data["months"]}
    assert [m["month"] for m in data["months"]] == [
        "2025-12",
        "2026-01",
        "2026-02",
        "2026-03",
        "2026-04",
        "2026-05",
        "2026-06",
        "2026-07",
        "2026-08",
        "2026-09",
        "2026-10",
        "2026-11",
    ]
    assert months["2025-12"] == {"month": "2025-12", "won_value": 2000, "won_count": 1, "lost_count": 0}
    assert months["2026-05"] == {"month": "2026-05", "won_value": 7000, "won_count": 2, "lost_count": 1}
    assert sum(m["won_value"] for m in data["months"]) == 9000


def test_the_months_run_across_1_january(client, make):
    with travel(date(2027, 1, 1), 9):
        make.deal("New year", value=5000, stage="won", close_date="2027-01-01")
        make.deal("Last Feb", value=6000, stage="won", close_date="2026-02-01")
        make.deal("Last Jan", value=7000, stage="won", close_date="2026-01-31")
        data = dash(client)
    assert data["months"][0]["month"] == "2026-02"
    assert data["months"][-1]["month"] == "2027-01"
    assert data["months"][-1]["won_value"] == 5000
    assert data["months"][0]["won_value"] == 6000
    assert data["won_this_month"]["value"] == 5000
    assert data["won_last_month"]["month"] == "2026-12"


def test_funnel_reached_rule(client, make, today):
    skipped = make.deal("Skipped", value=1000)  # New -> Proposal, skipping Qualified
    move(client, skipped, "proposal")
    make.deal("Mid pipeline", value=2000, stage="negotiation")  # added straight into Negotiation
    lost_late = make.deal("Lost at qualified", value=4000)
    move(client, lost_late, "qualified")
    move(client, lost_late, "lost")
    straight_lost = make.deal("Straight to lost", value=8000)
    move(client, straight_lost, "lost")
    make.deal("Added as lost", value=16000, stage="lost")
    reopened = make.deal("Reopened", value=32000)
    move(client, reopened, "won")
    move(client, reopened, "negotiation")

    funnel = {f["stage"]: f for f in dash(client)["funnel"]}
    assert funnel["new"]["count"] == 6 and funnel["new"]["value"] == 63000
    assert funnel["qualified"]["value"] == 1000 + 2000 + 4000 + 32000
    assert funnel["proposal"]["value"] == 1000 + 2000 + 32000
    assert funnel["negotiation"]["value"] == 2000 + 32000
    assert funnel["won"]["count"] == 1 and funnel["won"]["value"] == 32000
    assert funnel["new"]["carried_on"] is None
    assert funnel["qualified"]["carried_on"] == round(39000 / 63000 * 100)
    assert funnel["won"]["carried_on"] == round(32000 / 34000 * 100)


def test_carried_on_is_hidden_after_a_0_stage(client, make, today):
    make.deal("Free", value=0, stage="proposal")
    funnel = {f["stage"]: f for f in dash(client)["funnel"]}
    assert funnel["new"]["count"] == 1 and funnel["new"]["value"] == 0
    assert funnel["qualified"]["carried_on"] is None
    assert funnel["proposal"]["carried_on"] is None


def test_follow_up_groups(client, make, today):
    ana = make.contact("Ana Ruiz")
    deal = make.deal("Acme renewal")
    cases = {
        "Three days late": "2026-11-12",
        "Yesterday": "2026-11-14",
        "Today": "2026-11-15",
        "Tomorrow": "2026-11-16",
        "In seven days": "2026-11-22",
        "In eight days": "2026-11-23",
    }
    for i, (text, due) in enumerate(cases.items()):
        make.activity(
            description=text, follow_up_date=due, **({"contact_id": ana["id"]} if i % 2 else {"deal_id": deal["id"]})
        )
    make.activity(description="Done already", contact_id=ana["id"], follow_up_date="2026-11-10", done=True)
    make.activity(description="No follow-up", contact_id=ana["id"])

    data = dash(client)
    groups = {f["description"]: (f["group"], f["days_overdue"]) for f in data["follow_ups"]}
    assert groups == {
        "Three days late": ("overdue", 3),
        "Yesterday": ("overdue", 1),
        "Today": ("today", 0),
        "Tomorrow": ("next_7_days", 0),
        "In seven days": ("next_7_days", 0),
        "In eight days": ("later", 0),
    }
    assert data["follow_ups"][0]["description"] == "Three days late"
    assert data["follow_up_counts"] == {
        "overdue": 2,
        "today": 1,
        "next_7_days": 2,
        "later": 1,
        "upcoming": 3,
        "open": 6,
    }
    first = data["follow_ups"][0]
    assert first["deal"] == {"id": deal["id"], "name": "Acme renewal"} and first["contact"] is None
    second = data["follow_ups"][1]
    assert second["contact"] == {"id": ana["id"], "name": "Ana Ruiz"}


def test_recent_activity_is_the_10_latest_that_have_happened(client, make, today):
    ana = make.contact("Ana Ruiz")
    for hour in range(1, 12):
        make.activity(
            contact_id=ana["id"], description=f"At {hour:02d}:00", occurred_at=f"2026-11-15T{hour:02d}:00:00Z"
        )
    make.activity(contact_id=ana["id"], description="In the future", occurred_at="2026-11-15T18:00:00Z")
    deal = make.deal("Acme renewal")
    move(client, deal, "proposal")  # at 12:00, the travel time

    recent = dash(client)["recent"]
    assert len(recent) == 10
    assert recent[0]["kind"] == "stage_change"
    assert recent[0]["from_stage"] == "new" and recent[0]["to_stage"] == "proposal"
    assert recent[0]["deal"] == {"id": deal["id"], "name": "Acme renewal"}
    assert [e["description"] for e in recent[1:]] == [f"At {h:02d}:00" for h in range(11, 2, -1)]
    assert recent[1]["contact"] == {"id": ana["id"], "name": "Ana Ruiz"}
    assert all(e.get("description") != "In the future" for e in recent)
