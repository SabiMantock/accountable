"""Activities, and the contact and deal timelines (ACT-3)."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import Connection, delete, select, update

from backend.auth import CurrentUser
from backend.crm import contacts as people
from backend.crm.tables import ACTIVITY_TYPES, activities, contact_events, deals, stage_changes
from backend.db import Conn, add_row, utc_now
from backend.fields import (
    NOT_SENT,
    Description,
    FieldErrors,
    OptionalDate,
    OptionalId,
    RecordId,
    When,
    could_be_an_id,
    one_of,
)
from backend.users import by, nest_who, with_who

router = APIRouter()

ActivityType = Annotated[str, one_of(ACTIVITY_TYPES, "Choose a type")]
NEEDS_FOLLOW_UP = "Add a follow-up date before marking it done"


class ActivityCreate(BaseModel):
    type: ActivityType = "note"
    contact_id: OptionalId = None
    deal_id: OptionalId = None
    description: Description
    occurred_at: When | None = None
    follow_up_date: OptionalDate = None
    done: bool = False


class ActivityPatch(BaseModel):
    """What it relates to is set when it's logged and doesn't change."""

    type: ActivityType = NOT_SENT
    description: Description = NOT_SENT
    occurred_at: When = NOT_SENT
    follow_up_date: OptionalDate = None
    done: bool = NOT_SENT


def not_found() -> HTTPException:
    return HTTPException(404, "This activity doesn't exist")


def _with_who():
    return with_who(select(activities), activities)


def get_one(conn: Connection, activity_id: int) -> dict:
    row = conn.execute(_with_who().where(activities.c.id == activity_id)).first()
    if row is None:
        raise not_found()
    return nest_who(dict(row._mapping))


def deal_exists(conn: Connection, deal_id: int) -> bool:
    if not could_be_an_id(deal_id):
        return False
    return conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first() is not None


@router.post("/activities", status_code=201)
def create_activity(body: ActivityCreate, conn: Conn, user: CurrentUser) -> dict:
    values = body.model_dump()
    if (values["contact_id"] is None) == (values["deal_id"] is None):
        raise FieldErrors({"relates_to": "Log the activity on one contact or one deal"})
    if values["contact_id"] is not None and not people.exists(conn, values["contact_id"]):
        raise FieldErrors({"contact_id": "This contact doesn't exist"})
    if values["deal_id"] is not None and not deal_exists(conn, values["deal_id"]):
        raise FieldErrors({"deal_id": "This deal doesn't exist"})
    if values["done"] and values["follow_up_date"] is None:
        raise FieldErrors({"done": NEEDS_FOLLOW_UP})
    if values["occurred_at"] is None:
        values["occurred_at"] = utc_now()
    new_id = add_row(conn, activities, **values, **by(user))
    return get_one(conn, new_id)


@router.patch("/activities/{activity_id}")
def patch_activity(activity_id: RecordId, body: ActivityPatch, conn: Conn, user: CurrentUser) -> dict:
    before = get_one(conn, activity_id)
    changes = body.model_dump(exclude_unset=True)
    follow_up_date = changes.get("follow_up_date", before["follow_up_date"])
    if follow_up_date is None:
        # Removing the follow-up date removes the follow-up too (ACT-5).
        if changes.get("done"):
            raise FieldErrors({"done": NEEDS_FOLLOW_UP})
        changes["done"] = False
    if changes:
        conn.execute(update(activities).where(activities.c.id == activity_id).values(**changes, updated_by=user.id))
    return get_one(conn, activity_id)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: RecordId, conn: Conn) -> Response:
    result = conn.execute(delete(activities).where(activities.c.id == activity_id))
    if result.rowcount == 0:
        raise not_found()
    return Response(status_code=204)


# Timelines. Newest first; at the same moment, "Became a customer" sits above
# the stage change that caused it, which sits above an activity.

_RANK = {"activity": 0, "stage_change": 1, "became_customer": 2}


def _activity_entry(row, deal: dict | None) -> dict:
    data = nest_who(dict(row._mapping))
    return {"key": f"activity-{row.id}", "kind": "activity", "at": row.occurred_at, **data, "deal": deal}


def _stage_entry(row, deal: dict | None) -> dict:
    return {
        "key": f"stage-{row.id}",
        "kind": "stage_change",
        "at": row.changed_at,
        "id": row.id,
        "from_stage": row.from_stage,
        "to_stage": row.to_stage,
        "deal": deal,
    }


def _newest_first(entries: list[dict]) -> list[dict]:
    return sorted(entries, key=lambda e: (e["at"], _RANK[e["kind"]], e["id"]), reverse=True)


def deal_entries(conn: Connection, deal_ids: dict[int, str], *, label: bool) -> list[dict]:
    """The activities and stage changes of these deals, labelled with the deal when `label`."""
    if not deal_ids:
        return []
    tag = (lambda deal_id: {"id": deal_id, "name": deal_ids[deal_id]}) if label else (lambda _id: None)
    ids = list(deal_ids)
    entries = [
        _activity_entry(row, tag(row.deal_id)) for row in conn.execute(_with_who().where(activities.c.deal_id.in_(ids)))
    ]
    entries += [
        _stage_entry(row, tag(row.deal_id))
        for row in conn.execute(select(stage_changes).where(stage_changes.c.deal_id.in_(ids)))
    ]
    return entries


@router.get("/deals/{deal_id}/timeline")
def deal_timeline(deal_id: RecordId, conn: Conn) -> list[dict]:
    name = conn.execute(select(deals.c.name).where(deals.c.id == deal_id)).scalar_one_or_none()
    if name is None:
        raise HTTPException(404, "This deal doesn't exist")
    return _newest_first(deal_entries(conn, {deal_id: name}, label=False))


@router.get("/contacts/{contact_id}/timeline")
def contact_timeline(contact_id: RecordId, conn: Conn) -> list[dict]:
    """Their own activities, their "Became a customer" entries, and the activities and
    stage changes of the deals where they're the main contact now (ACT-3)."""
    if not people.exists(conn, contact_id):
        raise HTTPException(404, "This contact doesn't exist")
    entries = [
        _activity_entry(row, None) for row in conn.execute(_with_who().where(activities.c.contact_id == contact_id))
    ]
    entries += [
        {
            "key": f"customer-{row.id}",
            "kind": "became_customer",
            "at": row.occurred_at,
            "id": row.id,
            "deal_id": row.deal_id,
            "deal_name": row.deal_name,
        }
        for row in conn.execute(select(contact_events).where(contact_events.c.contact_id == contact_id))
    ]
    their_deals = {
        row.id: row.name
        for row in conn.execute(select(deals.c.id, deals.c.name).where(deals.c.contact_id == contact_id))
    }
    entries += deal_entries(conn, their_deals, label=True)
    return _newest_first(entries)
