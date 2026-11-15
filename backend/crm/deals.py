"""Deals: models, queries and routes, with /move."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, PlainValidator
from pydantic_core import PydanticCustomError
from sqlalchemy import Connection, delete, func, select

from backend.crm import contacts as people
from backend.crm import organizations as orgs
from backend.crm import stages
from backend.crm.tables import STAGE_KEYS, activities, contacts, deals, organizations
from backend.db import get_conn
from backend.fields import FieldErrors, Money, Name, OptionalDate, OptionalId, Probability, one_of

router = APIRouter(prefix="/deals")

Stage = Annotated[str, one_of(STAGE_KEYS, "Choose a stage")]


class DealCreate(BaseModel):
    name: Name
    stage: Stage = "new"
    value: Money
    probability: Probability | None = None
    close_date: OptionalDate = None
    organization_id: OptionalId = None
    contact_id: OptionalId = None


class DealPatch(BaseModel):
    """Only the fields sent are changed. A field that isn't sent isn't checked."""

    name: Name = None  # type: ignore[assignment]
    stage: Stage = None  # type: ignore[assignment]
    value: Money = None  # type: ignore[assignment]
    probability: Probability = None  # type: ignore[assignment]
    close_date: OptionalDate = None
    organization_id: OptionalId = None
    contact_id: OptionalId = None


def _index(value) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise PydanticCustomError("invalid", "Choose a place in the column")
    return max(0, value)


def not_found() -> HTTPException:
    return HTTPException(404, "This deal doesn't exist")


def check_links(conn: Connection, changes: dict) -> None:
    errors = {}
    organization_id = changes.get("organization_id")
    if organization_id is not None and not orgs.exists(conn, organization_id):
        errors["organization_id"] = "Choose an organization from the list"
    contact_id = changes.get("contact_id")
    if contact_id is not None and not people.exists(conn, contact_id):
        errors["contact_id"] = "Choose a contact from the list"
    if errors:
        raise FieldErrors(errors)


def _listing():
    return (
        select(
            deals,
            organizations.c.name.label("organization_name"),
            contacts.c.name.label("contact_name"),
        )
        .outerjoin(organizations, organizations.c.id == deals.c.organization_id)
        .outerjoin(contacts, contacts.c.id == deals.c.contact_id)
    )


def current(conn: Connection, deal_id: int) -> dict:
    row = conn.execute(select(deals).where(deals.c.id == deal_id)).first()
    if row is None:
        raise not_found()
    return dict(row._mapping)


def get_one(conn: Connection, deal_id: int) -> dict:
    row = conn.execute(_listing().where(deals.c.id == deal_id)).first()
    if row is None:
        raise not_found()
    result = dict(row._mapping)
    result["organization"] = (
        {"id": result["organization_id"], "name": result["organization_name"]}
        if result["organization_id"] is not None
        else None
    )
    result["contact"] = None
    if result["contact_id"] is not None:
        contact = conn.execute(
            select(contacts.c.id, contacts.c.name, contacts.c.status, contacts.c.email, contacts.c.phone)
            .where(contacts.c.id == result["contact_id"])
        ).first()
        result["contact"] = dict(contact._mapping)
    return result


def list_all(conn: Connection) -> list[dict]:
    rows = conn.execute(_listing().order_by(deals.c.stage, deals.c.position, deals.c.id))
    return [dict(r._mapping) for r in rows]


@router.get("")
def list_deals(conn: Connection = Depends(get_conn)) -> list[dict]:
    return list_all(conn)


@router.post("", status_code=201)
def create_deal(body: DealCreate, conn: Connection = Depends(get_conn)) -> dict:
    changes = body.model_dump(exclude_unset=True)
    check_links(conn, changes)
    new_id = stages.save_deal(conn, changes)
    return get_one(conn, new_id)


@router.get("/{deal_id}")
def read_deal(deal_id: int, conn: Connection = Depends(get_conn)) -> dict:
    return get_one(conn, deal_id)


@router.patch("/{deal_id}")
def patch_deal(deal_id: int, body: DealPatch, conn: Connection = Depends(get_conn)) -> dict:
    """A change of stage here applies STAGE-2 and puts the card at the top of its new column."""
    current(conn, deal_id)
    changes = body.model_dump(exclude_unset=True)
    check_links(conn, changes)
    stages.save_deal(conn, changes, deal_id=deal_id)
    return get_one(conn, deal_id)


class MoveRequest(BaseModel):
    stage: Stage
    index: Annotated[int, PlainValidator(_index, json_schema_input_type=int)]


@router.post("/{deal_id}/move")
def move_deal(deal_id: int, body: MoveRequest, conn: Connection = Depends(get_conn)) -> dict:
    """Moves a card on the board: `index` is its place in the target column, 0 at the top."""
    current(conn, deal_id)
    stages.save_deal(conn, {"stage": body.stage}, deal_id=deal_id, index=body.index)
    return get_one(conn, deal_id)


@router.get("/{deal_id}/delete-impact")
def deal_delete_impact(deal_id: int, conn: Connection = Depends(get_conn)) -> dict:
    current(conn, deal_id)
    count = conn.execute(
        select(func.count()).select_from(activities).where(activities.c.deal_id == deal_id)
    ).scalar_one()
    return {"activities": count}


@router.delete("/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Connection = Depends(get_conn)) -> Response:
    """Its activities and stage changes go with it. Its main contact stays a customer."""
    before = current(conn, deal_id)
    conn.execute(delete(deals).where(deals.c.id == deal_id))
    stages.renumber(conn, before["stage"])
    return Response(status_code=204)
