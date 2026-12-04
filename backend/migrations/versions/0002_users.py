"""People, and who added and last changed each record (USER-3).

Records that already exist are given to the local user, whose row is added only when there
are records to give it. On Postgres, row level security goes on for every table (decision 34).

On SQLite, making the new columns required rebuilds each table. The caller turns foreign keys
off first, so dropping the old table doesn't delete or unlink the rows that point to it, and
checks them afterwards (upgrade in backend/db.py).

Revision ID: 0002
Revises: 0001
"""

from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

Id = sa.BigInteger().with_variant(sa.Integer(), "sqlite")

RECORD_TABLES = ("organizations", "contacts", "deals", "activities")
OTHER_TABLES = ("stage_changes", "contact_events", "users", "alembic_version")


def _sqlite_sequences() -> dict[str, int]:
    """The last id each table handed out, kept by AUTOINCREMENT so ids are never reused. A
    rebuilt table only remembers its highest id, so a deleted last row's id would come back."""
    rows = op.get_bind().execute(sa.text("SELECT name, seq FROM sqlite_sequence")).all()
    return {name: seq for name, seq in rows if name in RECORD_TABLES}


def _restore_sqlite_sequences(sequences: dict[str, int]) -> None:
    for name, seq in sequences.items():
        op.execute(sa.text("DELETE FROM sqlite_sequence WHERE name = :name").bindparams(name=name))
        op.execute(
            sa.text("INSERT INTO sqlite_sequence (name, seq) VALUES (:name, :seq)").bindparams(name=name, seq=seq)
        )


def upgrade() -> None:
    context = op.get_context()
    dialect = context.dialect.name
    sequences = _sqlite_sequences() if dialect == "sqlite" and not context.as_sql else {}

    users = op.create_table(
        "users",
        sa.Column("id", Id, primary_key=True),
        sa.Column("auth_id", sa.String(100), unique=True),
        sa.Column("email", sa.String(320)),
        sa.Column("name", sa.String(100)),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sqlite_autoincrement=True,
    )

    now = datetime.now(UTC).replace(tzinfo=None)
    records = [
        sa.table(name, sa.column("id"), sa.column("created_by"), sa.column("updated_by")) for name in RECORD_TABLES
    ]
    any_records = sa.or_(*[sa.exists().select_from(table) for table in records])
    op.execute(
        sa.insert(users).from_select(
            ["auth_id", "name", "created_at", "updated_at"],
            sa.select(
                sa.literal("local"),
                sa.literal("Local user"),
                sa.literal(now, sa.DateTime()),
                sa.literal(now, sa.DateTime()),
            ).where(any_records),
        )
    )
    local_user = sa.select(users.c.id).where(users.c.auth_id == "local").scalar_subquery()

    for table in records:
        name = table.name
        with op.batch_alter_table(name) as batch:
            batch.add_column(sa.Column("created_by", Id))
            batch.add_column(sa.Column("updated_by", Id))
        op.execute(table.update().values(created_by=local_user, updated_by=local_user))
        with op.batch_alter_table(name, table_kwargs={"sqlite_autoincrement": True}) as batch:
            for column in ("created_by", "updated_by"):
                batch.alter_column(column, existing_type=Id, nullable=False)
                batch.create_foreign_key(f"{name}_{column}_fkey", "users", [column], ["id"])
                batch.create_index(f"ix_{name}_{column}", [column])

    if sequences:
        _restore_sqlite_sequences(sequences)

    if dialect == "postgresql":
        # Supabase's Data API, open to anyone with the publishable key, then finds no rows.
        # The backend connects as the tables' owner, which row level security doesn't limit.
        for name in (*RECORD_TABLES, *OTHER_TABLES):
            op.execute(f"ALTER TABLE {name} ENABLE ROW LEVEL SECURITY")
