"""The top bar's search (SEARCH): organizations, contacts and deals by part of their name.

The names are matched in Python, on casefolded text, so "élise" finds "Élise" on SQLite and
Postgres alike, and "%" and "_" match only themselves (decision 28)."""

from collections.abc import Sequence

from fastapi import APIRouter
from sqlalchemy import Row, select

from backend.crm.tables import contacts, deals, organizations
from backend.db import Conn

router = APIRouter()

PER_GROUP = 5


def _group(rows: Sequence[Row], query: str) -> dict:
    """The matches, names that start with the query first, then A to Z ignoring case."""
    found = [row for row in rows if query in row.name.casefold()]
    found.sort(key=lambda row: (not row.name.casefold().startswith(query), row.name.casefold(), row.id))
    return {"total": len(found), "results": [dict(row._mapping) for row in found[:PER_GROUP]]}


@router.get("/search")
def search(conn: Conn, q: str = "") -> dict:
    query = q.strip().casefold()
    if not query:
        return {kind: {"total": 0, "results": []} for kind in ("organizations", "contacts", "deals")}
    organization_name = organizations.c.name.label("organization_name")
    contact_rows = conn.execute(
        select(contacts.c.id, contacts.c.name, organization_name).select_from(
            contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id)
        )
    ).all()
    return {
        "organizations": _group(
            conn.execute(select(organizations.c.id, organizations.c.name, organizations.c.industry)).all(), query
        ),
        "contacts": _group(contact_rows, query),
        "deals": _group(conn.execute(select(deals.c.id, deals.c.name, deals.c.stage, deals.c.value)).all(), query),
    }
