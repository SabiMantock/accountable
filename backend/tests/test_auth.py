"""Signing in (AUTH-4, AUTH-8): every route but health and config refuses a request without a
valid sign-in, changes nothing, and takes the person only from the token."""

import jwt.api_jwk
import jwt.jwk_set_cache
import jwt.jwks_client
import pytest

from backend.main import create_app
from backend.tests.conftest import Factories
from backend.tests.helpers import (
    OTHER_KEY,
    SIGNING_KEY,
    every_route,
    local_client,
    public_jwk,
    signed_in,
    snapshot,
    token,
    world,
)

OPEN_ROUTES = {("GET", "/api/health"), ("GET", "/api/config")}
BODY = {"name": "Planted", "value": 1, "description": "Planted", "stage": "won", "index": 0}

# Tokens no built app accepts, and the local token, which only local mode accepts (AUTH-8).
REFUSED_BY_THE_BUILT_APP = {
    "no token": None,
    "not a token": "not-a-token",
    "expired": token(expires_in=-60),
    "signed with another key": token(key=OTHER_KEY),
    "from another Supabase project": token(issuer="https://other-project.supabase.co/auth/v1"),
    "for another audience": token(audience="somewhere-else"),
    "with the anon role": token(role="anon"),
    # Supabase's anonymous sign-ins have the authenticated role too, marked only by this claim.
    "from an anonymous sign-in": token(is_anonymous=True),
    "the local token": "local",
}
REFUSED_IN_LOCAL_MODE = {
    "no token": None,
    "not a token": "not-a-token",
    "a Supabase token": token(),
    "almost the local token": "Local",
}


def assert_refused(app, ids, bearer):
    before = snapshot(app)
    with signed_in(app, bearer) as client:
        for method, path in every_route(app, ids):
            if (method, path) in OPEN_ROUTES:
                continue
            response = client.request(method, path, json=BODY if method in ("POST", "PATCH") else None)
            assert response.status_code == 401, f"{method} {path}"
            assert response.json() == {"detail": "Sign in to continue"}
    assert snapshot(app) == before


@pytest.mark.parametrize("bearer", REFUSED_BY_THE_BUILT_APP.values(), ids=REFUSED_BY_THE_BUILT_APP.keys())
def test_the_built_app_refuses_every_route_without_a_valid_sign_in(built, bearer):
    app = create_app(built)
    with signed_in(app, token()) as client:
        ids = world(Factories(client))
    assert_refused(app, ids, bearer)


@pytest.mark.parametrize("bearer", REFUSED_IN_LOCAL_MODE.values(), ids=REFUSED_IN_LOCAL_MODE.keys())
def test_local_mode_refuses_every_route_without_the_local_token(app, make, bearer):
    assert_refused(app, world(make), bearer)


def test_only_a_bearer_token_counts(app):
    with local_client(app) as client:
        response = client.get("/api/organizations", headers={"Authorization": "Basic bG9jYWw6bG9jYWw="})
        assert response.status_code == 401
        assert response.headers["www-authenticate"] == "Bearer"


def test_health_and_config_are_open(app, built):
    for each in (app, create_app(built)):
        with signed_in(each, None) as client:
            assert client.get("/api/health").status_code == 200
            assert client.get("/api/config").status_code == 200


def test_the_person_is_the_one_in_the_token(built):
    app = create_app(built)
    with signed_in(app, token("person-b", "ben@team.example")) as ben:
        ben_id = ben.get("/api/me").json()["id"]
    with signed_in(app, token("person-a", "ana@team.example")) as ana:
        me = ana.get("/api/me").json()
        assert me["email"] == "ana@team.example" and me["id"] != ben_id
        # Nothing else the request sends can say who it's from.
        sent = ana.post(
            "/api/organizations",
            json={"name": "Northwind", "created_by": ben_id, "updated_by": ben_id},
            headers={"X-User-Id": str(ben_id), "X-Forwarded-User": "ben@team.example"},
        ).json()
    assert sent["created_by"]["id"] == me["id"]
    assert sent["updated_by"]["id"] == me["id"]


def test_the_keys_are_fetched_once_and_then_reused(built, supabase):
    with signed_in(create_app(built), token()) as client:
        for path in ("/api/me", "/api/organizations", "/api/deals"):
            assert client.get(path).status_code == 200
    assert supabase.fetches.count("/auth/v1/.well-known/jwks.json") == 1


class Clock:
    """PyJWT's own clock for how long ago it last fetched the keys, moved on by hand."""

    def __init__(self):
        self.now = 1000.0

    def monotonic(self) -> float:
        return self.now


def test_the_keys_are_fetched_again_every_five_minutes_and_kept_while_supabase_is_down(built, supabase, monkeypatch):
    """A key Supabase revokes stops working at the next fetch. A fetch that can't reach
    Supabase keeps the keys it had, so a short outage doesn't sign everyone out (AUTH-5 is
    for a sign-in that has ended)."""
    clock = Clock()
    for module in (jwt.jwks_client, jwt.jwk_set_cache, jwt.api_jwk):
        monkeypatch.setattr(module, "time", clock)
    fetches = lambda: supabase.fetches.count("/auth/v1/.well-known/jwks.json")
    with signed_in(create_app(built), token()) as client:
        assert client.get("/api/me").status_code == 200
        clock.now += 299
        assert client.get("/api/me").status_code == 200
        assert fetches() == 1, "kept for five minutes"

        supabase.reachable = False
        clock.now += 2
        for path in ("/api/me", "/api/organizations", "/api/me"):
            assert client.get(path).status_code == 200, path

        supabase.reachable = True
        clock.now += 301
        supabase.keys = [public_jwk(OTHER_KEY, "after-revoking")]
        assert client.get("/api/me").status_code == 401
        assert fetches() == 2


def test_an_unknown_key_id_fetches_the_keys_again_once(built, supabase, monkeypatch):
    """At most once every 30 seconds, so tokens with made-up key ids can't flood Supabase."""
    clock = Clock()
    monkeypatch.setattr(jwt.jwks_client, "time", clock)
    fetches = lambda: supabase.fetches.count("/auth/v1/.well-known/jwks.json")
    bearing = lambda bearer: {"Authorization": f"Bearer {bearer}"}
    unknown = bearing(token(key_id="not-published"))
    with signed_in(create_app(built), None) as client:
        assert fetches() == 1, "at startup"
        assert client.get("/api/me", headers=unknown).status_code == 401
        assert fetches() == 1, "within 30 seconds of the last fetch"

        clock.now += 31
        assert client.get("/api/me", headers=unknown).status_code == 401
        assert fetches() == 2

        # A key Supabase rotated in after the last fetch works once it's fetched, and is kept.
        clock.now += 31
        supabase.keys.append(public_jwk(SIGNING_KEY, "rotated-in"))
        rotated = bearing(token(key_id="rotated-in"))
        assert client.get("/api/me", headers=rotated).status_code == 200
        assert client.get("/api/organizations", headers=rotated).status_code == 200
        assert fetches() == 3


def test_local_mode_takes_the_local_token_as_the_local_user(client):
    me = client.get("/api/me").json()
    assert me["name"] == "Local user" and me["email"] is None
    added = client.post("/api/organizations", json={"name": "Northwind"}).json()
    assert added["created_by"] == {"id": me["id"], "name": "Local user"}
