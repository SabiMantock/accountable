"""Activities, and the contact and deal timelines (ACT-3)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import Connection, delete, insert, select, update

from backend.crm import contacts as people
from backend.crm.tables import ACTIVITY_TYPES, activities, deals
from backend.db import get_conn, utc_now
from backend.fields import Description, FieldErrors, OptionalDate, OptionalId, When, one_of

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

    type: ActivityType = None  # type: ignore[assignment]
    description: Description = None  # type: ignore[assignment]
    occurred_at: When = None  # type: ignore[assignment]
    follow_up_date: OptionalDate = None
    done: bool = None  # type: ignore[assignment]


def not_found() -> HTTPException:
    return HTTPException(404, "This activity doesn't exist")


def get_one(conn: Connection, activity_id: int) -> dict:
    row = conn.execute(select(activities).where(activities.c.id == activity_id)).first()
    if row is None:
        raise not_found()
    return dict(row._mapping)


def deal_exists(conn: Connection, deal_id: int) -> bool:
    return conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first() is not None


@router.post("/activities", status_code=201)
def create_activity(body: ActivityCreate, conn: Connection = Depends(get_conn)) -> dict:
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
    new_id = conn.execute(insert(activities).values(**values)).inserted_primary_key[0]
    return get_one(conn, new_id)


@router.patch("/activities/{activity_id}")
def patch_activity(activity_id: int, body: ActivityPatch, conn: Connection = Depends(get_conn)) -> dict:
    before = get_one(conn, activity_id)
    changes = body.model_dump(exclude_unset=True)
    follow_up_date = changes.get("follow_up_date", before["follow_up_date"])
    if follow_up_date is None:
        # Removing the follow-up date removes the follow-up too (ACT-5).
        if changes.get("done"):
            raise FieldErrors({"done": NEEDS_FOLLOW_UP})
        changes["done"] = False
    if changes:
        conn.execute(update(activities).where(activities.c.id == activity_id).values(**changes))
    return get_one(conn, activity_id)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Connection = Depends(get_conn)) -> Response:
    result = conn.execute(delete(activities).where(activities.c.id == activity_id))
    if result.rowcount == 0:
        raise not_found()
    return Response(status_code=204)
