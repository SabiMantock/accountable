import re
from datetime import UTC, date, datetime, timedelta
from itertools import pairwise
from pathlib import Path

import pytest
from sqlalchemy import select

from backend.crm.dashboard import add_months, build_dashboard
from backend.crm.stages import OPEN_STAGES, USUAL_PROBABILITY
from backend.crm.tables import ALL_TABLES
from backend.db import make_engine
from backend.sample_data import TEAMMATES, load_sample
from backend.tests.helpers import empty_database

TODAYS = [
    date(2026, 11, 15),
    date(2026, 11, 1),  # the 1st of a month
    date(2027, 1, 1),  # 1 January
    date(2026, 12, 31),  # the last day of a month
    date(2026, 3, 31),
    date(2028, 2, 29),
]


def loaded(path: Path, today: date):
    engine = make_engine(empty_database(path))
    with engine.begin() as conn:
        load_sample(conn, today)
    return engine


@pytest.fixture(params=TODAYS, ids=str)
def sample(request, tmp_path):
    today = request.param
    engine = loaded(tmp_path / "sample.db", today)
    with engine.connect() as conn:
        tables = {t.name: conn.execute(select(t)).all() for t in ALL_TABLES}
        tables["dashboard"] = build_dashboard(conn, today, datetime.now(UTC))
    engine.dispose()
    return today, tables


def test_three_teammates_added_and_last_changed_every_record(sample):
    """Sample people nobody signs in as, so every record names a teammate (USER-3)."""
    _today, tables = sample
    people = tables["users"]
    assert [(p.name, p.email, p.auth_id) for p in people] == [(name, email, None) for name, email in TEAMMATES]
    team = {p.id for p in people}
    for name in ("organizations", "contacts", "deals", "activities"):
        records = tables[name]
        assert {r.created_by for r in records} == team, f"each teammate added some {name}"
        assert all(r.updated_by == r.created_by for r in records), name


def test_organizations(sample):
    _today, t = sample
    orgs = t["organizations"]
    assert len(orgs) == 12
    assert {o.industry for o in orgs} == {
        "Software",
        "Manufacturing",
        "Healthcare",
        "Retail",
        "Logistics",
        "Financial services",
        "Education",
        "Hospitality",
    }
    assert all(re.fullmatch(r"https://[a-z]+\.example", o.website) for o in orgs)
    assert 5 <= sum(1 for o in orgs if o.notes) <= 7


def test_contacts(sample):
    _today, t = sample
    people = t["contacts"]
    assert len(people) == 36
    statuses = [c.status for c in people]
    assert (statuses.count("lead"), statuses.count("qualified"), statuses.count("customer")) == (14, 10, 12)
    assert sum(1 for c in people if c.organization_id is None) == 2
    assert all(c.email.endswith(".example") for c in people)
    assert all(re.search(r"555-01\d\d$", c.phone) for c in people)


def test_deals(sample):
    today, t = sample
    all_deals = t["deals"]
    assert len(all_deals) == 40
    open_deals = [d for d in all_deals if d.stage in OPEN_STAGES]
    assert len(open_deals) == 21
    by_stage = [
        sum(1 for d in all_deals if d.stage == s)
        for s in ("new", "qualified", "proposal", "negotiation", "won", "lost")
    ]
    assert by_stage == [6, 6, 5, 4, 13, 6]

    late = [d for d in open_deals if d.close_date and d.close_date < today]
    assert len(late) == 4
    in_time = [d for d in open_deals if d.close_date and d.close_date >= today]
    assert all(today < d.close_date <= today + timedelta(days=123) for d in in_time)

    won = [d for d in all_deals if d.stage == "won"]
    first_of_window = add_months(today, -11)
    assert all(first_of_window <= d.close_date <= today for d in won)
    this_month = [d for d in won if d.close_date >= today.replace(day=1)]
    assert len(this_month) == 2

    assert min(d.value for d in all_deals) == 2000
    assert max(d.value for d in all_deals) == 120000
    assert sum(1 for d in open_deals if d.contact_id is None) == 1
    assert sum(1 for d in all_deals if d.probability != USUAL_PROBABILITY[d.stage]) == 2


def test_card_positions_run_from_0_in_each_column(sample):
    _today, t = sample
    for stage in ("new", "qualified", "proposal", "negotiation", "won", "lost"):
        positions = sorted(d.position for d in t["deals"] if d.stage == stage)
        assert positions == list(range(len(positions)))


def test_every_history_is_in_date_order_and_ends_at_the_current_stage(sample):
    _today, t = sample
    for deal in t["deals"]:
        history = sorted((c for c in t["stage_changes"] if c.deal_id == deal.id), key=lambda c: c.id)
        if deal.stage == "new":
            assert history == []
            continue
        assert history, deal.name
        assert history[0].from_stage == "new"
        for before, after in pairwise(history):
            assert after.from_stage == before.to_stage
            assert after.changed_at > before.changed_at
        assert history[-1].to_stage == deal.stage
        assert history[0].changed_at > deal.created_at


def test_every_won_deals_contact_is_a_customer_with_an_entry(sample):
    _today, t = sample
    people = {c.id: c for c in t["contacts"]}
    events = t["contact_events"]
    for deal in (d for d in t["deals"] if d.stage == "won"):
        assert people[deal.contact_id].status == "customer"
        mine = [e for e in events if e.contact_id == deal.contact_id]
        assert len(mine) == 1
        assert mine[0].deal_name in {d.name for d in t["deals"] if d.stage == "won" and d.contact_id == deal.contact_id}
    assert len(events) == 12


def test_activities_and_follow_ups(sample):
    today, t = sample
    acts = t["activities"]
    assert len(acts) == 120
    assert all(a.occurred_at <= datetime.combine(today, datetime.min.time()).astimezone(UTC) for a in acts)
    assert all(a.occurred_at.date() >= today - timedelta(days=182) for a in acts)
    open_ones = [a for a in acts if a.follow_up_date and not a.done]
    assert len(open_ones) == 12
    assert sum(1 for a in open_ones if a.follow_up_date < today) == 3
    assert sum(1 for a in open_ones if a.follow_up_date == today) == 2
    assert sum(1 for a in open_ones if today < a.follow_up_date <= today + timedelta(days=21)) == 7
    assert sum(1 for a in acts if a.done) >= 3
    assert all(a.follow_up_date < today for a in acts if a.done)
    assert sum(1 for a in acts if a.contact_id) > 20 and sum(1 for a in acts if a.deal_id) > 20


def test_dashboard_figures_on_the_sample(sample):
    _today, t = sample
    dashboard = t["dashboard"]
    assert dashboard["open"]["count"] == 21 and dashboard["open"]["late"] == 4
    assert dashboard["won_this_month"]["count"] == 2
    assert dashboard["follow_up_counts"]["overdue"] == 3 and dashboard["follow_up_counts"]["today"] == 2
    assert [f["count"] for f in dashboard["funnel"]] == [40, 32, 25, 18, 13]
    assert sum(m["won_count"] for m in dashboard["months"]) == 13
    assert sum(m["lost_count"] for m in dashboard["months"]) == 6


def test_the_same_day_gives_the_same_data(tmp_path):
    def dump(path):
        engine = loaded(path, date(2026, 11, 15))
        with engine.connect() as conn:
            result = {t.name: [tuple(r) for r in conn.execute(select(t).order_by(t.c.id))] for t in ALL_TABLES}
        engine.dispose()
        return result

    # Every row, timestamps included, is the same.
    assert dump(tmp_path / "one.db") == dump(tmp_path / "two.db")
