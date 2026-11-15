"""Organizations: models, queries and routes."""

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import Connection, delete, func, insert, select, update

from backend.crm.stages import OPEN_STAGES
from backend.crm.tables import contacts, deals, organizations
from backend.db import get_conn
from backend.fields import LongText, Name, ShortText, Website

router = APIRouter(prefix="/organizations")


class OrganizationCreate(BaseModel):
    name: Name
    website: Website = None
    industry: ShortText = None
    notes: LongText = None


class OrganizationPatch(BaseModel):
    name: Name = None  # type: ignore[assignment]  # only checked when sent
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
            func.sum(deals.c.value).label("value"),
        )
        .where(deals.c.organization_id.is_not(None), deals.c.stage.in_(OPEN_STAGES))
        .group_by(deals.c.organization_id)
        .subquery()
    )
    return (
        select(
            organizations,
            func.coalesce(contact_counts.c.n, 0).label("contact_count"),
            func.coalesce(open_deals.c.n, 0).label("open_deal_count"),
            func.coalesce(open_deals.c.value, 0).label("open_value"),
        )
        .outerjoin(contact_counts, contact_counts.c.organization_id == organizations.c.id)
        .outerjoin(open_deals, open_deals.c.organization_id == organizations.c.id)
    )


def exists(conn: Connection, organization_id: int) -> bool:
    found = conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id))
    return found.first() is not None


def get_one(conn: Connection, organization_id: int) -> dict:
    row = conn.execute(_with_counts().where(organizations.c.id == organization_id)).first()
    if row is None:
        raise HTTPException(404, "This organization doesn't exist")
    result = dict(row._mapping)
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
def list_organizations(conn: Connection = Depends(get_conn)) -> list[dict]:
    rows = conn.execute(_with_counts().order_by(func.lower(organizations.c.name), organizations.c.id))
    return [dict(r._mapping) for r in rows]


@router.post("", status_code=201)
def create_organization(body: OrganizationCreate, conn: Connection = Depends(get_conn)) -> dict:
    new_id = conn.execute(insert(organizations).values(**body.model_dump())).inserted_primary_key[0]
    return get_one(conn, new_id)


@router.get("/{organization_id}")
def read_organization(organization_id: int, conn: Connection = Depends(get_conn)) -> dict:
    return get_one(conn, organization_id)


@router.patch("/{organization_id}")
def patch_organization(
    organization_id: int, body: OrganizationPatch, conn: Connection = Depends(get_conn)
) -> dict:
    if not exists(conn, organization_id):
        raise HTTPException(404, "This organization doesn't exist")
    changes = body.model_dump(exclude_unset=True)
    if changes:
        conn.execute(update(organizations).where(organizations.c.id == organization_id).values(**changes))
    return get_one(conn, organization_id)


@router.get("/{organization_id}/delete-impact")
def organization_delete_impact(organization_id: int, conn: Connection = Depends(get_conn)) -> dict:
    if not exists(conn, organization_id):
        raise HTTPException(404, "This organization doesn't exist")
    count = lambda table: conn.execute(  # noqa: E731
        select(func.count()).select_from(table).where(table.c.organization_id == organization_id)
    ).scalar_one()
    return {"contacts": count(contacts), "deals": count(deals)}


@router.delete("/{organization_id}", status_code=204)
def delete_organization(organization_id: int, conn: Connection = Depends(get_conn)) -> Response:
    """Its contacts and deals stay, without the organization (the foreign keys set null)."""
    result = conn.execute(delete(organizations).where(organizations.c.id == organization_id))
    if result.rowcount == 0:
        raise HTTPException(404, "This organization doesn't exist")
    return Response(status_code=204)
