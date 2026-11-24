"""`npm run seed` and `npm run clear`, run as the real command."""

import os
import subprocess
import sys
import threading
from pathlib import Path

import pytest
from fastapi import Request
from sqlalchemy import func, insert, select

from backend.crm.tables import ALL_TABLES, organizations
from backend.db import get_conn, make_engine
from backend.settings import ROOT
from backend.tests.helpers import local_client


def run_cli(db: Path, command: str, answer: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, "-m", "backend.cli", command],
        check=False,
        input=answer,
        capture_output=True,
        text=True,
        cwd=ROOT,
        env={**os.environ, "ACCOUNTABLE_DB": str(db)},
        timeout=60,
    )


def counts(db: Path) -> dict[str, int]:
    engine = make_engine(db)
    with engine.connect() as conn:
        result = {t.name: conn.execute(select(func.count()).select_from(t)).scalar_one() for t in ALL_TABLES}
    engine.dispose()
    return result


def names(db: Path) -> set[str]:
    engine = make_engine(db)
    with engine.connect() as conn:
        result = set(conn.execute(select(organizations.c.name)).scalars())
    engine.dispose()
    return result


@pytest.fixture
def db(client, db_path) -> Path:
    """The test database, empty, with one organization of the user's own."""
    client.post("/api/organizations", json={"name": "My own customer"})
    return db_path


@pytest.mark.parametrize("command", ["seed", "clear"])
@pytest.mark.parametrize("answer", ["no\n", "\n", "y\n", ""])
def test_any_answer_but_yes_changes_nothing(db, command, answer):
    before = counts(db)
    result = run_cli(db, command, answer)
    assert result.returncode == 0
    assert "Type yes to go ahead" in result.stdout
    assert "Cancelled. Nothing was changed." in result.stdout
    assert counts(db) == before
    assert names(db) == {"My own customer"}


def test_each_says_what_it_will_do(db):
    assert "replaces all of Accountable's data with fresh sample data" in run_cli(db, "seed", "no\n").stdout
    assert "deletes all of Accountable's data" in run_cli(db, "clear", "no\n").stdout


def test_seed_with_yes_replaces_everything(db):
    result = run_cli(db, "seed", "yes\n")
    assert result.returncode == 0, result.stderr
    assert "The sample data is loaded" in result.stdout
    assert "My own customer" not in names(db)
    assert counts(db)["organizations"] == 12 and counts(db)["deals"] == 40


def test_clear_with_yes_empties_every_table(db):
    run_cli(db, "seed", "yes\n")
    result = run_cli(db, "clear", "yes\n")
    assert result.returncode == 0, result.stderr
    assert "All the data is deleted" in result.stdout
    assert set(counts(db).values()) == {0}


def test_both_work_with_the_app_running(app, db, client):
    # Hold a read transaction open on the app's engine while the command runs.
    with app.state.engine.connect() as held:
        held.begin()
        held.execute(select(func.count()).select_from(organizations)).scalar_one()
        result = run_cli(db, "seed", "yes\n")
        assert result.returncode == 0, result.stderr
    # The running app sees the new data on its next request.
    assert len(client.get("/api/organizations").json()) == 12
    result = run_cli(db, "clear", "yes\n")
    assert result.returncode == 0, result.stderr
    assert client.get("/api/organizations").json() == []


def test_seed_waits_for_a_save_the_app_is_making(app, db):
    """Plan risk 10: the command waits its turn instead of failing with "database is locked"."""
    saving = get_conn(Request({"type": "http", "app": app, "method": "POST"}))
    conn = next(saving)
    conn.execute(insert(organizations).values(name="Saved just before"))
    threading.Timer(1.0, lambda: next(saving, None)).start()  # the save finishes a second in
    result = run_cli(db, "seed", "yes\n")
    assert result.returncode == 0, result.stderr
    assert counts(db)["organizations"] == 12


def test_the_app_saves_while_seed_is_running(app, db):
    """And the other way round: an edit made during a seed waits for it instead of
    failing. Edits read before they write, which is where "database is locked" came
    from. Once the seed has replaced everything, the record is gone: a 404, not a 500."""
    with local_client(app, raise_server_exceptions=False) as client:
        own = client.get("/api/organizations").json()[0]["id"]
        seed = subprocess.Popen(
            [sys.executable, "-m", "backend.cli", "seed"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            cwd=ROOT,
            env={**os.environ, "ACCOUNTABLE_DB": str(db)},
        )
        assert seed.stdin and seed.stderr
        seed.stdin.write("yes\n")
        seed.stdin.close()
        statuses = []
        while seed.poll() is None:
            statuses.append(
                client.patch(f"/api/organizations/{own}", json={"industry": f"Edit {len(statuses)}"}).status_code
            )
        assert seed.wait(60) == 0, seed.stderr.read()
    assert 500 not in statuses
    assert set(statuses) == {200, 404}, "the edits ran before, during and after the seed"
