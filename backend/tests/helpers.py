"""Reading rows straight from the database, for checks the API doesn't expose."""

from sqlalchemy import select

from backend.crm.tables import contact_events, stage_changes


def rows(app, table, **where) -> list:
    stmt = select(table).order_by(table.c.id)
    for column, value in where.items():
        stmt = stmt.where(table.c[column] == value)
    with app.state.engine.connect() as conn:
        return conn.execute(stmt).all()


def changes_of(app, deal_id: int) -> list[tuple[str, str]]:
    return [(r.from_stage, r.to_stage) for r in rows(app, stage_changes, deal_id=deal_id)]


def events_of(app, contact_id: int) -> list:
    return rows(app, contact_events, contact_id=contact_id)


def positions(client, stage: str) -> list[str]:
    """The names in a column, top to bottom."""
    column = [d for d in client.get("/api/deals").json() if d["stage"] == stage]
    column.sort(key=lambda d: d["position"])
    assert [d["position"] for d in column] == list(range(len(column))), "positions run from 0 without gaps"
    return [d["name"] for d in column]
