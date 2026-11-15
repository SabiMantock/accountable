"""Sample data, the large set for the speed tests, and clearing everything.

The seed and clear commands, startup and the test reset route all use these.
"""

from datetime import date

from sqlalchemy import Connection, delete

from backend.crm.tables import ALL_TABLES


def clear_all(conn: Connection) -> None:
    for table in ALL_TABLES:
        conn.execute(delete(table))


def load_sample(conn: Connection, today: date) -> None:
    """Filled in by phase 4."""


def load_large(conn: Connection, today: date) -> None:
    """Filled in by phase 4."""
