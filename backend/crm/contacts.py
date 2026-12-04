"""Contacts: models, queries and routes."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import Connection, delete, func, select, update

from backend.auth import CurrentUser
from backend.crm import organizations as orgs
from backend.crm.tables import STATUS_KEYS, activities, contacts, deals, organizations
from backend.db import Conn, add_row
from backend.fields import NOT_SENT, Email, FieldErrors, Name, OptionalId, RecordId, ShortText, could_be_an_id, one_of
from backend.users import by, nest_who, with_who

router = APIRouter(prefix="/contacts")

Status = Annotated[str, one_of(STATUS_KEYS, "Choose a status")]


class ContactCreate(BaseModel):
    name: Name
    email: Email = None
    phone: ShortText = None
    job_title: ShortText = None
    organization_id: OptionalId = None
    status: Status = "lead"


class ContactPatch(BaseModel):
    name: Name = NOT_SENT
    email: Email = None
    phone: ShortText = None
    job_title: ShortText = None
    organization_id: OptionalId = None
    status: Status = NOT_SENT


def exists(conn: Connection, contact_id: int) -> bool:
    if not could_be_an_id(contact_id):
        return False
    return conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first() is not None


def check_organization(conn: Connection, changes: dict) -> None:
    organization_id = changes.get("organization_id")
    if organization_id is not None and not orgs.exists(conn, organization_id):
        raise FieldErrors({"organization_id": "Choose an organization from the list"})


def _listing():
    listing = select(contacts, organizations.c.name.label("organization_name")).outerjoin(
        organizations, organizations.c.id == contacts.c.organization_id
    )
    return with_who(listing, contacts)


def get_one(conn: Connection, contact_id: int) -> dict:
    row = conn.execute(_listing().where(contacts.c.id == contact_id)).first()
    if row is None:
        raise HTTPException(404, "This contact doesn't exist")
    result = nest_who(dict(row._mapping))
    result["organization"] = (
        {"id": result["organization_id"], "name": result["organization_name"]}
        if result["organization_id"] is not None
        else None
    )
    result["deals"] = [
        dict(r._mapping)
        for r in conn.execute(
            select(
                deals.c.id,
                deals.c.name,
                deals.c.stage,
                deals.c.value,
                deals.c.probability,
                deals.c.close_date,
                deals.c.organization_id,
                organizations.c.name.label("organization_name"),
            )
            .outerjoin(organizations, organizations.c.id == deals.c.organization_id)
            .where(deals.c.contact_id == contact_id)
            .order_by(func.lower(deals.c.name), deals.c.id)
        )
    ]
    return result


@router.get("")
def list_contacts(conn: Conn) -> list[dict]:
    rows = conn.execute(_listing().order_by(func.lower(contacts.c.name), contacts.c.id))
    return [nest_who(dict(r._mapping)) for r in rows]


@router.post("", status_code=201)
def create_contact(body: ContactCreate, conn: Conn, user: CurrentUser) -> dict:
    values = body.model_dump()
    check_organization(conn, values)
    new_id = add_row(conn, contacts, **values, **by(user))
    return get_one(conn, new_id)


@router.get("/{contact_id}")
def read_contact(contact_id: RecordId, conn: Conn) -> dict:
    return get_one(conn, contact_id)


@router.patch("/{contact_id}")
def patch_contact(contact_id: RecordId, body: ContactPatch, conn: Conn, user: CurrentUser) -> dict:
    if not exists(conn, contact_id):
        raise HTTPException(404, "This contact doesn't exist")
    changes = body.model_dump(exclude_unset=True)
    check_organization(conn, changes)
    if changes:
        conn.execute(update(contacts).where(contacts.c.id == contact_id).values(**changes, updated_by=user.id))
    return get_one(conn, contact_id)


@router.get("/{contact_id}/delete-impact")
def contact_delete_impact(contact_id: RecordId, conn: Conn) -> dict:
    if not exists(conn, contact_id):
        raise HTTPException(404, "This contact doesn't exist")
    count = lambda table: conn.execute(
        select(func.count()).select_from(table).where(table.c.contact_id == contact_id)
    ).scalar_one()
    return {"deals": count(deals), "activities": count(activities)}


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: RecordId, conn: Conn) -> Response:
    """Their deals stay without a contact. Their own activities and events go with them."""
    result = conn.execute(delete(contacts).where(contacts.c.id == contact_id))
    if result.rowcount == 0:
        raise HTTPException(404, "This contact doesn't exist")
    return Response(status_code=204)
