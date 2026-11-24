"""Every figure, chart series and list on the dashboard, in one response (DASH-2 to DASH-9).

Definitions the spec leaves room for:
- "Upcoming" follow-ups are every open follow-up after today. "Next 7 days" is
  tomorrow to today + 7, and "Later" is after that.
- Funnel: a deal reached a stage if its current stage, or any stage in its
  history, is that stage or a later one, in the order New to Won. Lost doesn't
  count, so a lost deal counts up to the furthest open stage it reached, and a
  deal that went straight to Lost counts for New only. A deal once won counts
  for Won even if it was reopened. "Carried on" is left out when the stage
  before it is $0.
- The charts' months come from the close dates of won and lost deals, over the
  12 months ending with the current one.
- Recent activity is activities and stage changes timed at or before now.
"""

from datetime import date, datetime, timedelta

from fastapi import APIRouter
from sqlalchemy import Connection, select

from backend.crm.stages import OPEN_STAGES
from backend.crm.tables import activities, contacts, deals, stage_changes
from backend.db import Conn, utc_now

router = APIRouter()

FUNNEL_STAGES = ["new", "qualified", "proposal", "negotiation", "won"]
RECENT_COUNT = 10


def add_months(day: date, months: int) -> date:
    """The 1st of the month `months` after the month of `day`."""
    years, month_index = divmod(day.month - 1 + months, 12)
    return date(day.year + years, month_index + 1, 1)


def _months(all_deals, today: date) -> list[dict]:
    first = add_months(today, -11)
    months = []
    for i in range(12):
        start = add_months(first, i)
        end = add_months(start, 1)
        in_month = [d for d in all_deals if d.close_date is not None and start <= d.close_date < end]
        won = [d for d in in_month if d.stage == "won"]
        months.append(
            {
                "month": start.strftime("%Y-%m"),
                "won_value": sum(d.value for d in won),
                "won_count": len(won),
                "lost_count": sum(1 for d in in_month if d.stage == "lost"),
            }
        )
    return months


def _funnel(conn: Connection, all_deals) -> list[dict]:
    seen: dict[int, set[str]] = {d.id: {d.stage} for d in all_deals}
    for change in conn.execute(select(stage_changes.c.deal_id, stage_changes.c.from_stage, stage_changes.c.to_stage)):
        seen[change.deal_id].update((change.from_stage, change.to_stage))
    furthest = {
        deal_id: max((FUNNEL_STAGES.index(s) for s in stages if s in FUNNEL_STAGES), default=0)
        for deal_id, stages in seen.items()
    }
    rows: list[dict] = []
    for i, stage in enumerate(FUNNEL_STAGES):
        reached = [d for d in all_deals if furthest[d.id] >= i]
        value = sum(d.value for d in reached)
        previous = rows[-1]["value"] if rows else 0
        rows.append(
            {
                "stage": stage,
                "count": len(reached),
                "value": value,
                "carried_on": round(value / previous * 100) if i > 0 and previous > 0 else None,
            }
        )
    return rows


def follow_up_group(follow_up_date: date, today: date) -> str:
    if follow_up_date < today:
        return "overdue"
    if follow_up_date == today:
        return "today"
    if follow_up_date <= today + timedelta(days=7):
        return "next_7_days"
    return "later"


def _follow_ups(conn: Connection, today: date) -> list[dict]:
    rows = conn.execute(
        select(
            activities.c.id,
            activities.c.type,
            activities.c.description,
            activities.c.follow_up_date,
            activities.c.contact_id,
            activities.c.deal_id,
            contacts.c.name.label("contact_name"),
            deals.c.name.label("deal_name"),
        )
        .outerjoin(contacts, contacts.c.id == activities.c.contact_id)
        .outerjoin(deals, deals.c.id == activities.c.deal_id)
        .where(activities.c.follow_up_date.is_not(None), activities.c.done.is_(False))
        .order_by(activities.c.follow_up_date, activities.c.id)
    )
    items = []
    for row in rows:
        group = follow_up_group(row.follow_up_date, today)
        items.append(
            {
                "id": row.id,
                "type": row.type,
                "description": row.description,
                "follow_up_date": row.follow_up_date,
                "group": group,
                "days_overdue": (today - row.follow_up_date).days if group == "overdue" else 0,
                "contact": {"id": row.contact_id, "name": row.contact_name} if row.contact_id else None,
                "deal": {"id": row.deal_id, "name": row.deal_name} if row.deal_id else None,
            }
        )
    return items


def _recent(conn: Connection, now: datetime) -> list[dict]:
    entries: list[dict] = []
    for row in conn.execute(
        select(
            activities.c.id,
            activities.c.type,
            activities.c.description,
            activities.c.occurred_at,
            activities.c.contact_id,
            activities.c.deal_id,
            contacts.c.name.label("contact_name"),
            deals.c.name.label("deal_name"),
        )
        .outerjoin(contacts, contacts.c.id == activities.c.contact_id)
        .outerjoin(deals, deals.c.id == activities.c.deal_id)
        .where(activities.c.occurred_at <= now)
        .order_by(activities.c.occurred_at.desc(), activities.c.id.desc())
        .limit(RECENT_COUNT)
    ):
        entries.append(
            {
                "key": f"activity-{row.id}",
                "kind": "activity",
                "id": row.id,
                "at": row.occurred_at,
                "type": row.type,
                "description": row.description,
                "contact": {"id": row.contact_id, "name": row.contact_name} if row.contact_id else None,
                "deal": {"id": row.deal_id, "name": row.deal_name} if row.deal_id else None,
            }
        )
    for row in conn.execute(
        select(
            stage_changes.c.id,
            stage_changes.c.from_stage,
            stage_changes.c.to_stage,
            stage_changes.c.changed_at,
            stage_changes.c.deal_id,
            deals.c.name.label("deal_name"),
        )
        .join(deals, deals.c.id == stage_changes.c.deal_id)
        .where(stage_changes.c.changed_at <= now)
        .order_by(stage_changes.c.changed_at.desc(), stage_changes.c.id.desc())
        .limit(RECENT_COUNT)
    ):
        entries.append(
            {
                "key": f"stage-{row.id}",
                "kind": "stage_change",
                "id": row.id,
                "at": row.changed_at,
                "from_stage": row.from_stage,
                "to_stage": row.to_stage,
                "contact": None,
                "deal": {"id": row.deal_id, "name": row.deal_name},
            }
        )
    rank = {"activity": 0, "stage_change": 1}
    entries.sort(key=lambda e: (e["at"], rank[e["kind"]], e["id"]), reverse=True)
    return entries[:RECENT_COUNT]


def build_dashboard(conn: Connection, today: date, now: datetime) -> dict:
    all_deals = conn.execute(
        select(deals.c.id, deals.c.stage, deals.c.value, deals.c.probability, deals.c.close_date)
    ).all()
    open_deals = [d for d in all_deals if d.stage in OPEN_STAGES]
    months = _months(all_deals, today)
    follow_ups = _follow_ups(conn, today)

    def count(group: str) -> int:
        return sum(1 for f in follow_ups if f["group"] == group)

    return {
        "today": today,
        "open": {
            "count": len(open_deals),
            "value": sum(d.value for d in open_deals),
            # Added up first, rounded only for display (STAGE-9).
            "expected": sum(d.value * d.probability for d in open_deals) / 100,
            "late": sum(1 for d in open_deals if d.close_date is not None and d.close_date < today),
        },
        "won_this_month": {
            "month": months[-1]["month"],
            "count": months[-1]["won_count"],
            "value": months[-1]["won_value"],
        },
        "won_last_month": {
            "month": months[-2]["month"],
            "count": months[-2]["won_count"],
            "value": months[-2]["won_value"],
        },
        "follow_up_counts": {
            "overdue": count("overdue"),
            "today": count("today"),
            "next_7_days": count("next_7_days"),
            "later": count("later"),
            "upcoming": count("next_7_days") + count("later"),
            "open": len(follow_ups),
        },
        "months": months,
        "funnel": _funnel(conn, all_deals),
        "follow_ups": follow_ups,
        "recent": _recent(conn, now),
    }


@router.get("/dashboard")
def dashboard(conn: Conn) -> dict:
    return build_dashboard(conn, date.today(), utc_now())
