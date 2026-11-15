"""The six stages, their usual probabilities, and every stage rule (STAGE-2 to STAGE-7)."""

from fastapi import APIRouter
from sqlalchemy import Connection, select, update

from backend.crm.tables import deals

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
    rows = conn.execute(
        select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)
    )
    return [row.id for row in rows if row.id != leave_out]


def write_positions(conn: Connection, stage: str, ordered_ids: list[int]) -> None:
    """Numbers the column from 0 in the given order, touching only rows that change."""
    current = {
        row.id: row.position
        for row in conn.execute(select(deals.c.id, deals.c.position).where(deals.c.stage == stage))
    }
    for position, deal_id in enumerate(ordered_ids):
        if current.get(deal_id) != position:
            conn.execute(
                update(deals)
                .where(deals.c.id == deal_id)
                .values(position=position, updated_at=deals.c.updated_at)
            )


def renumber(conn: Connection, stage: str) -> None:
    write_positions(conn, stage, column_ids(conn, stage))


def place(conn: Connection, deal_id: int, stage: str, index: int) -> None:
    """Puts a deal already at `stage` at `index` in its column, clamped to the column's length."""
    ids = column_ids(conn, stage, leave_out=deal_id)
    index = max(0, min(index, len(ids)))
    ids.insert(index, deal_id)
    write_positions(conn, stage, ids)
