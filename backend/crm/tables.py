"""The people and the six CRM tables, with their indexes. The whole schema is defined here."""

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    false,
)

from backend.db import Id, UtcDateTime, metadata, utc_now

STAGE_KEYS = ("new", "qualified", "proposal", "negotiation", "won", "lost")
STATUS_KEYS = ("lead", "qualified", "customer")
ACTIVITY_TYPES = ("note", "call", "email")


def _one_of(column: str, values: tuple[str, ...]) -> str:
    quoted = ", ".join(f"'{v}'" for v in values)
    return f"{column} IN ({quoted})"


def _timestamps() -> list[Column]:
    return [
        Column("created_at", UtcDateTime, nullable=False, default=utc_now),
        Column("updated_at", UtcDateTime, nullable=False, default=utc_now, onupdate=utc_now),
    ]


def _who() -> list[Column]:
    """Who added the record and who last changed it (USER-3)."""
    return [
        Column("created_by", Id, ForeignKey("users.id"), nullable=False, index=True),
        Column("updated_by", Id, ForeignKey("users.id"), nullable=False, index=True),
    ]


# The people who sign in, and the sample data's teammates, who don't. A row is never
# deleted, so a removed person's name stays on their records (USER-7).
users = Table(
    "users",
    metadata,
    Column("id", Id, primary_key=True),
    # The Supabase user id (the token's sub), "local" for the local user, or empty.
    Column("auth_id", String(100), unique=True),
    Column("email", String(320)),
    # Empty until the first sign-in asks for it (USER-1).
    Column("name", String(100)),
    *_timestamps(),
    sqlite_autoincrement=True,
)


organizations = Table(
    "organizations",
    metadata,
    Column("id", Id, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("website", Text),
    Column("industry", Text),
    Column("notes", Text),
    *_timestamps(),
    *_who(),
    sqlite_autoincrement=True,
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Id, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("email", Text),
    Column("phone", Text),
    Column("job_title", Text),
    Column(
        "organization_id",
        Id,
        ForeignKey("organizations.id", ondelete="SET NULL"),
        index=True,
    ),
    Column("status", String(20), nullable=False, default="lead", server_default="lead"),
    *_timestamps(),
    *_who(),
    CheckConstraint(_one_of("status", STATUS_KEYS), name="contacts_status"),
    sqlite_autoincrement=True,
)

deals = Table(
    "deals",
    metadata,
    Column("id", Id, primary_key=True),
    Column("name", String(200), nullable=False),
    Column(
        "organization_id",
        Id,
        ForeignKey("organizations.id", ondelete="SET NULL"),
        index=True,
    ),
    Column("contact_id", Id, ForeignKey("contacts.id", ondelete="SET NULL"), index=True),
    Column("stage", String(20), nullable=False),
    Column("value", Id, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date),
    Column("position", Integer, nullable=False, default=0, server_default="0"),
    *_timestamps(),
    *_who(),
    CheckConstraint(_one_of("stage", STAGE_KEYS), name="deals_stage"),
    CheckConstraint("value >= 0", name="deals_value"),
    CheckConstraint("probability >= 0 AND probability <= 100", name="deals_probability"),
    Index("ix_deals_stage_position", "stage", "position"),
    sqlite_autoincrement=True,
)

activities = Table(
    "activities",
    metadata,
    Column("id", Id, primary_key=True),
    Column("type", String(10), nullable=False, default="note"),
    Column("contact_id", Id, ForeignKey("contacts.id", ondelete="CASCADE"), index=True),
    Column("deal_id", Id, ForeignKey("deals.id", ondelete="CASCADE"), index=True),
    Column("description", Text, nullable=False),
    Column("occurred_at", UtcDateTime, nullable=False),
    Column("follow_up_date", Date, index=True),
    Column("done", Boolean, nullable=False, default=False, server_default=false()),
    *_timestamps(),
    *_who(),
    CheckConstraint(_one_of("type", ACTIVITY_TYPES), name="activities_type"),
    CheckConstraint(
        "(contact_id IS NULL AND deal_id IS NOT NULL) OR (contact_id IS NOT NULL AND deal_id IS NULL)",
        name="activities_one_parent",
    ),
    CheckConstraint("done = false OR follow_up_date IS NOT NULL", name="activities_done"),
    sqlite_autoincrement=True,
)

stage_changes = Table(
    "stage_changes",
    metadata,
    Column("id", Id, primary_key=True),
    Column("deal_id", Id, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("from_stage", String(20), nullable=False),
    Column("to_stage", String(20), nullable=False),
    Column("changed_at", UtcDateTime, nullable=False),
    sqlite_autoincrement=True,
)

contact_events = Table(
    "contact_events",
    metadata,
    Column("id", Id, primary_key=True),
    Column("contact_id", Id, ForeignKey("contacts.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("kind", String(30), nullable=False, default="became_customer"),
    Column("deal_id", Id, ForeignKey("deals.id", ondelete="SET NULL"), index=True),
    Column("deal_name", String(200), nullable=False),
    Column("occurred_at", UtcDateTime, nullable=False),
    CheckConstraint(_one_of("kind", ("became_customer",)), name="contact_events_kind"),
    sqlite_autoincrement=True,
)

# Deleting everything, children first.
ALL_TABLES = (activities, stage_changes, contact_events, deals, contacts, organizations, users)

# The records that say who added them and who last changed them.
RECORD_TABLES = (organizations, contacts, deals, activities)
