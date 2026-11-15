from backend.db import make_engine
from backend.main import create_app, create_tables
from backend.tests.helpers import local_client


def empty_app(path, test_mode):
    engine = make_engine(path)
    create_tables(engine, path)
    engine.dispose()
    return create_app(db_path=path, test_mode=test_mode)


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


def test_reset_is_a_404_otherwise(tmp_path):
    with local_client(empty_app(tmp_path / "t.db", False)) as client:
        assert client.post("/api/test/reset", json={"data": "empty"}).status_code == 404
