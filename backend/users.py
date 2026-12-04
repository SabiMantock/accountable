"""People: the signed-in person (/api/me), their name, and the names shown beside each record
for who added it and who last changed it (USER-3, USER-4)."""

from typing import Annotated, Any

from fastapi import APIRouter
from pydantic import BaseModel, Field, PlainValidator
from sqlalchemy import Select, Table, update

from backend.auth import CurrentUser, User
from backend.crm.tables import users
from backend.db import Conn
from backend.fields import field_error

PERSON_NAME_MAX = 100

router = APIRouter()


def _person_name(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise field_error("Enter your name")
    value = value.strip()
    if len(value) > PERSON_NAME_MAX:
        raise field_error(f"Use {PERSON_NAME_MAX} characters or fewer")
    return value


PersonName = Annotated[str, PlainValidator(_person_name, json_schema_input_type=str)]


class NameChange(BaseModel):
    # Checked even when it isn't sent, so a missing name reads "Enter your name" too.
    name: PersonName = Field(default=None, validate_default=True)


@router.get("/me")
def read_me(user: CurrentUser) -> dict:
    """The signed-in person, added at their first sign-in (USER-1)."""
    return {"id": user.id, "name": user.name, "email": user.email}


@router.patch("/me")
def change_name(body: NameChange, user: CurrentUser, conn: Conn) -> dict:
    conn.execute(update(users).where(users.c.id == user.id).values(name=body.name))
    return {"id": user.id, "name": body.name, "email": user.email}


# Who added and who last changed a record, by their name as it is now.

_added_by = users.alias("added_by")
_changed_by = users.alias("changed_by")


def with_who(statement: Select, table: Table) -> Select:
    """Adds the names of who added and who last changed each row of `table`."""
    return (
        statement.add_columns(_added_by.c.name.label("created_by_name"), _changed_by.c.name.label("updated_by_name"))
        .join(_added_by, _added_by.c.id == table.c.created_by)
        .join(_changed_by, _changed_by.c.id == table.c.updated_by)
    )


def nest_who(record: dict) -> dict:
    """created_by and updated_by as {id, name}, from a row selected with with_who."""
    for field in ("created_by", "updated_by"):
        record[field] = {"id": record[field], "name": record.pop(f"{field}_name")}
    return record


def by(user: User) -> dict[str, int]:
    """The values that say this person added a record."""
    return {"created_by": user.id, "updated_by": user.id}
