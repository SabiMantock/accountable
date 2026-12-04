from backend.crm.tables import RECORD_TABLES, users
from backend.main import create_app
from backend.settings import from_env
from backend.tests.helpers import empty_database, local_client, rows, signed_in, snapshot


def empty_app(path, test_mode):
    return create_app(db_path=empty_database(path), test_mode=test_mode)


def test_reset_works_in_test_mode(tmp_path):
    with local_client(empty_app(tmp_path / "t.db", True)) as client:
        assert client.post("/api/test/reset", json={"data": "sample"}).status_code == 204
        assert len(client.get("/api/organizations").json()) == 12
        client.post("/api/organizations", json={"name": "Extra"})
        assert client.post("/api/test/reset", json={}).status_code == 204
        assert len(client.get("/api/organizations").json()) == 12
        assert client.post("/api/test/reset", json={"data": "empty"}).status_code == 204
        assert client.get("/api/deals").json() == []
        assert client.post("/api/test/reset", json={"data": "large"}).status_code == 204
        assert len(client.get("/api/organizations").json()) == 300
        assert client.post("/api/test/reset", json={"data": "huge"}).status_code == 422


def test_reset_adds_the_local_user_after_the_data_named_or_not(tmp_path):
    app = empty_app(tmp_path / "t.db", True)
    with local_client(app) as client:
        client.post("/api/test/reset", json={"data": "sample"})
        me = client.get("/api/me").json()
        assert me["name"] == "Local user"
        for table in RECORD_TABLES:
            assert me["id"] not in {r.created_by for r in rows(app, table)}, "the local user added none of it"
        # The first sign-in, as a person with no name yet sees it (USER-1).
        assert client.post("/api/test/reset", json={"data": "empty", "local_user": "unnamed"}).status_code == 204
        assert client.get("/api/me").json()["name"] is None
        assert [(p.auth_id, p.name) for p in rows(app, users)] == [("local", None)]
        assert client.post("/api/test/reset", json={"local_user": "someone"}).status_code == 422


def test_reset_needs_the_local_token(tmp_path):
    app = empty_app(tmp_path / "t.db", True)
    with local_client(app) as client:
        client.post("/api/organizations", json={"name": "Kept"})
    before = snapshot(app)
    with signed_in(app, None) as client:
        assert client.post("/api/test/reset", json={"data": "empty"}).status_code == 401
    assert snapshot(app) == before


def test_reset_is_a_404_otherwise(tmp_path):
    with local_client(empty_app(tmp_path / "t.db", False)) as client:
        assert client.post("/api/test/reset", json={"data": "empty"}).status_code == 404


def test_only_local_mode_has_test_mode(monkeypatch):
    """The reset route wipes the data, so ACCOUNTABLE_TEST_MODE set on Render by mistake
    mustn't hand it to every signed-in person."""
    monkeypatch.setenv("ACCOUNTABLE_TEST_MODE", "1")
    assert from_env().test_mode is True
    monkeypatch.delenv("ACCOUNTABLE_LOCAL")
    assert from_env().test_mode is False
