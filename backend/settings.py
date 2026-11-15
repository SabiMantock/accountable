"""Settings read from the environment.

ACCOUNTABLE_DB          path to the SQLite file (default data/accountable.db)
ACCOUNTABLE_TEST_MODE   "1" mounts the test-only reset route
"""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "data" / "accountable.db"


def db_path() -> Path:
    return Path(os.environ.get("ACCOUNTABLE_DB") or DEFAULT_DB)


def test_mode() -> bool:
    return os.environ.get("ACCOUNTABLE_TEST_MODE") == "1"
