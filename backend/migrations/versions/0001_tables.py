"""The six CRM tables, as they were before sign-in.

A file made before migrations existed already has them, and is stamped at this
revision rather than running it (upgrade in backend/db.py).

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

# BIGINT on Postgres, INTEGER on SQLite, where an id that counts up must be INTEGER.
Id = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "organizations",
        sa.Column("id", Id, primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("website", sa.Text()),
        sa.Column("industry", sa.Text()),
        sa.Column("notes", sa.Text()),
        *_timestamps(),
        sqlite_autoincrement=True,
    )
    op.create_table(
        "contacts",
        sa.Column("id", Id, primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("email", sa.Text()),
        sa.Column("phone", sa.Text()),
        sa.Column("job_title", sa.Text()),
        sa.Column("organization_id", Id, sa.ForeignKey("organizations.id", ondelete="SET NULL")),
        sa.Column("status", sa.String(20), nullable=False, server_default="lead"),
        *_timestamps(),
        sa.CheckConstraint("status IN ('lead', 'qualified', 'customer')", name="contacts_status"),
        sqlite_autoincrement=True,
    )
    op.create_table(
        "deals",
        sa.Column("id", Id, primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("organization_id", Id, sa.ForeignKey("organizations.id", ondelete="SET NULL")),
        sa.Column("contact_id", Id, sa.ForeignKey("contacts.id", ondelete="SET NULL")),
        sa.Column("stage", sa.String(20), nullable=False),
        sa.Column("value", Id, nullable=False),
        sa.Column("probability", sa.Integer(), nullable=False),
        sa.Column("close_date", sa.Date()),
        sa.Column("position", sa.Integer(), nullable=False, server_default="0"),
        *_timestamps(),
        sa.CheckConstraint(
            "stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')", name="deals_stage"
        ),
        sa.CheckConstraint("value >= 0", name="deals_value"),
        sa.CheckConstraint("probability >= 0 AND probability <= 100", name="deals_probability"),
        sqlite_autoincrement=True,
    )
    op.create_table(
        "activities",
        sa.Column("id", Id, primary_key=True),
        sa.Column("type", sa.String(10), nullable=False),
        sa.Column("contact_id", Id, sa.ForeignKey("contacts.id", ondelete="CASCADE")),
        sa.Column("deal_id", Id, sa.ForeignKey("deals.id", ondelete="CASCADE")),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(), nullable=False),
        sa.Column("follow_up_date", sa.Date()),
        sa.Column("done", sa.Boolean(), nullable=False, server_default=sa.false()),
        *_timestamps(),
        sa.CheckConstraint("type IN ('note', 'call', 'email')", name="activities_type"),
        sa.CheckConstraint(
            "(contact_id IS NULL AND deal_id IS NOT NULL) OR (contact_id IS NOT NULL AND deal_id IS NULL)",
            name="activities_one_parent",
        ),
        sa.CheckConstraint("done = false OR follow_up_date IS NOT NULL", name="activities_done"),
        sqlite_autoincrement=True,
    )
    op.create_table(
        "stage_changes",
        sa.Column("id", Id, primary_key=True),
        sa.Column("deal_id", Id, sa.ForeignKey("deals.id", ondelete="CASCADE"), nullable=False),
        sa.Column("from_stage", sa.String(20), nullable=False),
        sa.Column("to_stage", sa.String(20), nullable=False),
        sa.Column("changed_at", sa.DateTime(), nullable=False),
        sqlite_autoincrement=True,
    )
    op.create_table(
        "contact_events",
        sa.Column("id", Id, primary_key=True),
        sa.Column("contact_id", Id, sa.ForeignKey("contacts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(30), nullable=False),
        sa.Column("deal_id", Id, sa.ForeignKey("deals.id", ondelete="SET NULL")),
        sa.Column("deal_name", sa.String(200), nullable=False),
        sa.Column("occurred_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("kind IN ('became_customer')", name="contact_events_kind"),
        sqlite_autoincrement=True,
    )
    for table, columns in [
        ("contacts", ["organization_id"]),
        ("deals", ["organization_id"]),
        ("deals", ["contact_id"]),
        ("activities", ["contact_id"]),
        ("activities", ["deal_id"]),
        ("activities", ["follow_up_date"]),
        ("stage_changes", ["deal_id"]),
        ("contact_events", ["contact_id"]),
        ("contact_events", ["deal_id"]),
    ]:
        op.create_index(f"ix_{table}_{columns[0]}", table, columns)
    op.create_index("ix_deals_stage_position", "deals", ["stage", "position"])
