"""The built app, as Render and npm start run it (DEPLOY-1, DEPLOY-5, DEPLOY-6, RUN-7), against
the stand-in Supabase and a SQLite file standing in for the team's database."""

from dataclasses import replace

import pytest
from alembic import command
from fastapi.testclient import TestClient

from backend.db import alembic_config, head_revision, make_engine
from backend.main import create_app
from backend.settings import StartupError
from backend.tests.helpers import PUBLISHABLE_KEY, RENDER_HOST, SUPABASE_URL, local_client, signed_in, token


def starting(config) -> None:
    with TestClient(create_app(config)):
        pass


@pytest.mark.parametrize(
    ("missing", "named"),
    [
        ({"database_url": None}, "DATABASE_URL"),
        ({"supabase_url": None}, "SUPABASE_URL"),
        ({"publishable_key": None}, "SUPABASE_PUBLISHABLE_KEY"),
        (
            {"database_url": None, "supabase_url": None, "publishable_key": None},
            "DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY",
        ),
    ],
)
def test_it_wont_start_without_each_setting(built, missing, named):
    with pytest.raises(StartupError, match=f"can't start without {named}\\."):
        starting(replace(built, **missing))
    assert not built.db_path.exists(), "it fell back to the local file"


def test_it_wont_start_when_supabase_cant_be_reached(built, supabase):
    supabase.reachable = False
    with pytest.raises(StartupError, match=f"can't reach its Supabase project at {SUPABASE_URL}"):
        starting(built)


def test_it_wont_start_with_the_wrong_publishable_key(built):
    with pytest.raises(StartupError, match="can't reach its Supabase project.*SUPABASE_PUBLISHABLE_KEY"):
        starting(replace(built, publishable_key="sb_publishable_wrong"))


def test_it_wont_start_when_no_signing_keys_are_published(built, supabase):
    supabase.keys = []
    with pytest.raises(StartupError, match="publishes no signing keys"):
        starting(built)


def test_it_wont_start_while_anyone_can_sign_up(built, supabase):
    """Decision 26: the publishable key is in every browser, so sign-ups would open the data."""
    supabase.signups_off = False
    with pytest.raises(StartupError, match="lets anyone sign up"):
        starting(built)


def test_it_wont_start_on_a_database_behind_the_code(built, tmp_path):
    """npm start never migrates the team's data (DEPLOY-6, decision 33)."""
    behind = tmp_path / "behind.db"
    engine = make_engine(behind)
    with engine.begin() as conn:
        command.upgrade(alembic_config(conn), "0001")
    engine.dispose()
    latest = head_revision()
    with pytest.raises(StartupError, match=f"at migration 0001, but this code needs migration {latest}"):
        starting(replace(built, database_url=f"sqlite:///{behind}"))
    with pytest.raises(StartupError, match=f"at migration none, but this code needs migration {latest}") as empty:
        starting(replace(built, database_url=f"sqlite:///{tmp_path / 'empty.db'}"))
    # Before Render's first deploy the team's database has no tables, and the message says
    # what to do about it.
    assert "Merge this branch and let Render deploy before you run npm start" in str(empty.value)


def test_it_works_on_the_teams_database_and_never_opens_the_local_file(built):
    app = create_app(built)
    with signed_in(app, token()) as client:
        added = client.post("/api/organizations", json={"name": "Northwind"})
        assert added.status_code == 201
        assert [o["name"] for o in client.get("/api/organizations").json()] == ["Northwind"]
    assert not built.db_path.exists()
    assert str(app.state.engine.url) == built.database_url


def test_config_gives_the_browser_the_supabase_url_and_publishable_key(built):
    with signed_in(create_app(built), None) as client:
        assert client.get("/api/config").json() == {
            "signIn": "supabase",
            "supabaseUrl": SUPABASE_URL,
            "publishableKey": PUBLISHABLE_KEY,
        }


def test_it_serves_the_built_frontend(built):
    """DEPLOY-1: a link to /deals/12 opens the app, which then shows that deal."""
    page = (built.frontend_dist / "index.html").read_text()
    with signed_in(create_app(built), None) as client:
        for path in ("/", "/deals/12", "/organizations", "/no/such/page"):
            reply = client.get(path)
            assert reply.status_code == 200, path
            assert reply.text == page, path
            assert reply.headers["content-type"].startswith("text/html")
        built_file = client.get("/assets/app.js")
        assert built_file.text == "console.log('the app');"
        assert "javascript" in built_file.headers["content-type"]
        for path in ("/api/unknown", "/api", "/api/deals/12/nothing"):
            reply = client.get(path)
            assert reply.status_code in (401, 404), path
            assert reply.headers["content-type"] == "application/json", path
        assert client.get("/api/unknown", headers={"Authorization": f"Bearer {token()}"}).status_code == 404


def test_it_answers_renders_host_name_and_127_0_0_1_only(built):
    app = create_app(built)
    for base_url in (f"https://{RENDER_HOST}", "http://127.0.0.1:8080", "http://localhost:8080"):
        with TestClient(app, base_url=base_url) as client:
            assert client.get("/api/health").status_code == 200, base_url
    with TestClient(app, base_url="https://accountable.attacker.example") as client:
        assert client.get("/api/health").status_code == 400


def test_local_mode_ignores_the_three_settings_when_theyre_set(monkeypatch, tmp_path, supabase):
    """RUN-7: npm run dev and the tests use the local file and the local user, even when .env
    holds the team's settings."""
    team = tmp_path / "team.db"
    local_file = tmp_path / "local.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(local_file))
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{team}")
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE_KEY)
    monkeypatch.setenv("RENDER_EXTERNAL_HOSTNAME", RENDER_HOST)
    app = create_app()
    with local_client(app) as client:
        assert client.get("/api/config").json() == {"signIn": "local"}
        assert client.get("/api/me").json()["name"] == "Local user"
        assert client.get("/api/organizations").status_code == 200
        with signed_in(app, token()) as supabase_user:
            assert supabase_user.get("/api/me").status_code == 401
    assert local_file.exists()
    assert not team.exists()
    assert supabase.fetches == []
    with TestClient(app, base_url=f"https://{RENDER_HOST}") as client:
        assert client.get("/api/health").status_code == 400


@pytest.mark.parametrize("scheme", ["postgresql", "postgres"])
def test_supabases_connection_string_uses_psycopg(scheme):
    """As Supabase's dashboard gives it. Nothing connects until the first query."""
    engine = make_engine(f"{scheme}://postgres.ref:secret@aws-0-eu-west-2.pooler.supabase.com:6543/postgres")
    assert engine.url.drivername == "postgresql+psycopg"
    assert engine.url.database == "postgres"
    engine.dispose()
