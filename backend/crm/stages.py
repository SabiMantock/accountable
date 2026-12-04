"""The six stages, their usual probabilities, and every stage rule (STAGE-2 to STAGE-7)."""

from datetime import date

from fastapi import APIRouter
from sqlalchemy import Connection, insert, select, update

from backend.crm.tables import contact_events, contacts, deals, stage_changes
from backend.db import add_row, utc_now

STAGES = [
    {"key": "new", "name": "New", "probability": 5, "open": True},
    {"key": "qualified", "name": "Qualified", "probability": 20, "open": True},
    {"key": "proposal", "name": "Proposal", "probability": 40, "open": True},
    {"key": "negotiation", "name": "Negotiation", "probability": 70, "open": True},
    {"key": "won", "name": "Won", "probability": 100, "open": False},
    {"key": "lost", "name": "Lost", "probability": 0, "open": False},
]
STAGE_ORDER = [s["key"] for s in STAGES]
STAGE_NAMES = {s["key"]: s["name"] for s in STAGES}
USUAL_PROBABILITY = {s["key"]: s["probability"] for s in STAGES}
OPEN_STAGES = tuple(s["key"] for s in STAGES if s["open"])
CLOSED_STAGES = ("won", "lost")

router = APIRouter()


@router.get("/stages")
def list_stages() -> list[dict]:
    return STAGES


# Card order. `position` numbers each column's cards from 0 at the top.


def column_ids(conn: Connection, stage: str, *, leave_out: int | None = None) -> list[int]:
    rows = conn.execute(select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id))
    return [row.id for row in rows if row.id != leave_out]


def write_positions(conn: Connection, stage: str, ordered_ids: list[int]) -> None:
    """Numbers the column from 0 in the given order, touching only rows that change. A card
    that only moves up or down keeps who last changed it and when."""
    current = {
        row.id: row.position for row in conn.execute(select(deals.c.id, deals.c.position).where(deals.c.stage == stage))
    }
    for position, deal_id in enumerate(ordered_ids):
        if current.get(deal_id) != position:
            conn.execute(
                update(deals).where(deals.c.id == deal_id).values(position=position, updated_at=deals.c.updated_at)
            )


def renumber(conn: Connection, stage: str) -> None:
    write_positions(conn, stage, column_ids(conn, stage))


def place(conn: Connection, deal_id: int, stage: str, index: int) -> None:
    """Puts a deal already at `stage` at `index` in its column, clamped to the column's length."""
    ids = column_ids(conn, stage, leave_out=deal_id)
    index = max(0, min(index, len(ids)))
    ids.insert(index, deal_id)
    write_positions(conn, stage, ids)


# The stage rules. Every create, edit and move of a deal goes through save_deal.


def save_deal(
    conn: Connection, changes: dict, user_id: int, *, deal_id: int | None = None, index: int | None = None
) -> int:
    """Adds a deal (deal_id None) or applies `changes`, the fields sent in this save by `user_id`.

    - A stage change takes the new stage's usual probability, unless this save sets one.
    - It records "Moved from X to Y" with the time.
    - Won or Lost sets the close date to today, unless this save sets it.
    - The card goes to `index` in its column, or to the top when no index is given.
    - Adding a deal records no stage change (STAGE-7).
    - A save at Won makes the main contact a customer (STAGE-6).
    - Whoever saves a change is the deal's last changer, and the contact's if they become a
      customer (USER-3).
    """
    now = utc_now()
    today = date.today()  # the computer's own date (STAGE-10)

    if deal_id is None:
        stage = changes.get("stage") or "new"
        values = {**changes, "stage": stage, "position": 0, "created_by": user_id, "updated_by": user_id}
        if values.get("probability") is None:
            values["probability"] = USUAL_PROBABILITY[stage]
        if "close_date" not in changes and stage in CLOSED_STAGES:
            values["close_date"] = today
        deal_id = add_row(conn, deals, **values)
        place(conn, deal_id, stage, index or 0)
    else:
        before = conn.execute(select(deals).where(deals.c.id == deal_id)).one()
        stage = changes.get("stage", before.stage)
        moved = stage != before.stage
        values = dict(changes)
        if moved:
            if "probability" not in changes:
                values["probability"] = USUAL_PROBABILITY[stage]
            if "close_date" not in changes and stage in CLOSED_STAGES:
                values["close_date"] = today
            conn.execute(
                insert(stage_changes).values(deal_id=deal_id, from_stage=before.stage, to_stage=stage, changed_at=now)
            )
        if values:
            conn.execute(update(deals).where(deals.c.id == deal_id).values(**values, updated_by=user_id))
        if moved:
            place(conn, deal_id, stage, index or 0)
            renumber(conn, before.stage)
        elif index is not None:
            place(conn, deal_id, stage, index)

    make_customer_if_won(conn, deal_id, now, user_id)
    return deal_id


def make_customer_if_won(conn: Connection, deal_id: int, now, user_id: int) -> None:
    deal = conn.execute(select(deals.c.name, deals.c.stage, deals.c.contact_id).where(deals.c.id == deal_id)).one()
    if deal.stage != "won" or deal.contact_id is None:
        return
    status = conn.execute(select(contacts.c.status).where(contacts.c.id == deal.contact_id)).scalar_one()
    if status == "customer":
        return
    conn.execute(update(contacts).where(contacts.c.id == deal.contact_id).values(status="customer", updated_by=user_id))
    conn.execute(
        insert(contact_events).values(
            contact_id=deal.contact_id,
            kind="became_customer",
            deal_id=deal_id,
            deal_name=deal.name,
            occurred_at=now,
        )
    )
