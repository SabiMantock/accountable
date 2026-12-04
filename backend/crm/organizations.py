"""Organizations: models, queries and routes."""

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import Connection, cast, delete, func, select, update

from backend.auth import CurrentUser
from backend.crm.stages import OPEN_STAGES
from backend.crm.tables import contacts, deals, organizations
from backend.db import Conn, Id, add_row
from backend.fields import NOT_SENT, LongText, Name, RecordId, ShortText, Website, could_be_an_id
from backend.users import by, nest_who, with_who

router = APIRouter(prefix="/organizations")


class OrganizationCreate(BaseModel):
    name: Name
    website: Website = None
    industry: ShortText = None
    notes: LongText = None


class OrganizationPatch(BaseModel):
    name: Name = NOT_SENT
    website: Website = None
    industry: ShortText = None
    notes: LongText = None


def _with_counts():
    contact_counts = (
        select(contacts.c.organization_id, func.count().label("n"))
        .where(contacts.c.organization_id.is_not(None))
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    open_deals = (
        select(
            deals.c.organization_id,
            func.count().label("n"),
            # Postgres adds up BIGINTs as a decimal; this keeps it a whole number on both.
            cast(func.sum(deals.c.value), Id).label("value"),
        )
        .where(deals.c.organization_id.is_not(None), deals.c.stage.in_(OPEN_STAGES))
        .group_by(deals.c.organization_id)
        .subquery()
    )
    listing = (
        select(
            organizations,
            func.coalesce(contact_counts.c.n, 0).label("contact_count"),
            func.coalesce(open_deals.c.n, 0).label("open_deal_count"),
            func.coalesce(open_deals.c.value, 0).label("open_value"),
        )
        .outerjoin(contact_counts, contact_counts.c.organization_id == organizations.c.id)
        .outerjoin(open_deals, open_deals.c.organization_id == organizations.c.id)
    )
    return with_who(listing, organizations)


def exists(conn: Connection, organization_id: int) -> bool:
    if not could_be_an_id(organization_id):
        return False
    found = conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id))
    return found.first() is not None


def get_one(conn: Connection, organization_id: int) -> dict:
    row = conn.execute(_with_counts().where(organizations.c.id == organization_id)).first()
    if row is None:
        raise HTTPException(404, "This organization doesn't exist")
    result = nest_who(dict(row._mapping))
    result["contacts"] = [
        dict(r._mapping)
        for r in conn.execute(
            select(
                contacts.c.id,
                contacts.c.name,
                contacts.c.status,
                contacts.c.job_title,
                contacts.c.email,
            )
            .where(contacts.c.organization_id == organization_id)
            .order_by(func.lower(contacts.c.name), contacts.c.id)
        )
    ]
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
            )
            .where(deals.c.organization_id == organization_id)
            .order_by(func.lower(deals.c.name), deals.c.id)
        )
    ]
    return result


@router.get("")
def list_organizations(conn: Conn) -> list[dict]:
    rows = conn.execute(_with_counts().order_by(func.lower(organizations.c.name), organizations.c.id))
    return [nest_who(dict(r._mapping)) for r in rows]


@router.post("", status_code=201)
def create_organization(body: OrganizationCreate, conn: Conn, user: CurrentUser) -> dict:
    new_id = add_row(conn, organizations, **body.model_dump(), **by(user))
    return get_one(conn, new_id)


@router.get("/{organization_id}")
def read_organization(organization_id: RecordId, conn: Conn) -> dict:
    return get_one(conn, organization_id)


@router.patch("/{organization_id}")
def patch_organization(organization_id: RecordId, body: OrganizationPatch, conn: Conn, user: CurrentUser) -> dict:
    if not exists(conn, organization_id):
        raise HTTPException(404, "This organization doesn't exist")
    changes = body.model_dump(exclude_unset=True)
    if changes:
        conn.execute(
            update(organizations).where(organizations.c.id == organization_id).values(**changes, updated_by=user.id)
        )
    return get_one(conn, organization_id)


@router.get("/{organization_id}/delete-impact")
def organization_delete_impact(organization_id: RecordId, conn: Conn) -> dict:
    if not exists(conn, organization_id):
        raise HTTPException(404, "This organization doesn't exist")
    count = lambda table: conn.execute(
        select(func.count()).select_from(table).where(table.c.organization_id == organization_id)
    ).scalar_one()
    return {"contacts": count(contacts), "deals": count(deals)}


@router.delete("/{organization_id}", status_code=204)
def delete_organization(organization_id: RecordId, conn: Conn) -> Response:
    """Its contacts and deals stay, without the organization (the foreign keys set null)."""
    result = conn.execute(delete(organizations).where(organizations.c.id == organization_id))
    if result.rowcount == 0:
        raise HTTPException(404, "This organization doesn't exist")
    return Response(status_code=204)
