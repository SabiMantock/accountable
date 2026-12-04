"""A TestClient the app will answer, a database at the latest migration, a stand-in for
Supabase with a signing key made for the tests, and reading rows straight from the database,
for checks the API doesn't expose."""

import io
import json
import re
import shutil
import tempfile
import time
import urllib.error
import urllib.request
from email.message import Message
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm
from sqlalchemy import select

from backend.auth import LOCAL_TOKEN
from backend.crm.tables import ALL_TABLES, contact_events, stage_changes
from backend.db import make_engine, upgrade
from backend.settings import Settings

# The app only answers requests addressed to this computer (backend/main.py).
LOCAL = "http://127.0.0.1"


def local_client(app, **options) -> TestClient:
    """A client signed in as the local user, as npm run dev's browser is."""
    return TestClient(app, base_url=LOCAL, headers={"Authorization": f"Bearer {LOCAL_TOKEN}"}, **options)


_TEMPLATE = Path(tempfile.mkdtemp(prefix="accountable-template-")) / "empty.db"


def empty_database(path: Path) -> Path:
    """A copy of a database brought up to the latest migration, with no rows. Migrating once
    and copying keeps each test quick."""
    if not _TEMPLATE.exists():
        engine = make_engine(_TEMPLATE)
        upgrade(engine)
        engine.dispose()
    shutil.copyfile(_TEMPLATE, path)
    return path


# A stand-in for the team's Supabase project: its public signing keys and its sign-in
# settings, served in place of the internet, and tokens signed with a key made for the tests.

SUPABASE_URL = "https://team-project.supabase.co"
PUBLISHABLE_KEY = "sb_publishable_stand_in"
RENDER_HOST = "accountable-team.onrender.com"
KEY_ID = "stand-in-key"
SIGNING_KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())


def public_jwk(private_key: ec.EllipticCurvePrivateKey, key_id: str) -> dict:
    jwk = ECAlgorithm.to_jwk(private_key.public_key(), as_dict=True)
    return {**jwk, "kid": key_id, "alg": "ES256", "use": "sig"}


class Supabase:
    """Answers what the backend asks Supabase, and counts what it asked."""

    def __init__(self):
        self.keys = [public_jwk(SIGNING_KEY, KEY_ID)]
        self.signups_off = True
        self.reachable = True
        self.fetches: list[str] = []

    def answer(self, request: urllib.request.Request):
        url = request.full_url
        assert url.startswith(SUPABASE_URL), f"A test tried to reach {url}"
        if not self.reachable:
            raise urllib.error.URLError("the stand-in is down")
        if request.get_header("Apikey") != PUBLISHABLE_KEY:
            raise urllib.error.HTTPError(url, 401, "No API key found in request", Message(), None)
        path = url.removeprefix(SUPABASE_URL)
        self.fetches.append(path)
        answers = {
            "/auth/v1/.well-known/jwks.json": {"keys": self.keys},
            "/auth/v1/settings": {"disable_signup": self.signups_off, "external": {"email": True}},
        }
        return io.BytesIO(json.dumps(answers[path]).encode())


def token(
    sub: str = "person-a",
    email: str | None = "ana@team.example",
    *,
    key: ec.EllipticCurvePrivateKey = SIGNING_KEY,
    key_id: str = KEY_ID,
    issuer: str = f"{SUPABASE_URL}/auth/v1",
    audience: str = "authenticated",
    role: str = "authenticated",
    is_anonymous: bool = False,
    expires_in: int = 3600,
) -> str:
    """A Supabase access token, as its sign-in hands one to the browser."""
    now = int(time.time())
    claims = {
        "sub": sub,
        "aud": audience,
        "role": role,
        "is_anonymous": is_anonymous,
        "iss": issuer,
        "iat": now,
        "exp": now + expires_in,
    }
    if email is not None:
        claims["email"] = email
    return jwt.encode(claims, key, algorithm="ES256", headers={"kid": key_id})


def built_settings(folder: Path) -> Settings:
    """The built app's settings: a database at the latest migration, a built frontend, and
    the stand-in Supabase."""
    dist = folder / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text('<!doctype html><title>Accountable</title><div id="root"></div>')
    (dist / "assets" / "app.js").write_text("console.log('the app');")
    return Settings(
        local=False,
        db_path=folder / "local-file.db",
        test_mode=False,
        database_url=f"sqlite:///{empty_database(folder / 'team.db')}",
        supabase_url=SUPABASE_URL,
        publishable_key=PUBLISHABLE_KEY,
        render_hostname=RENDER_HOST,
        frontend_dist=dist,
    )


def signed_in(app, bearer: str | None, **options) -> TestClient:
    """A client that sends `bearer` as its token, or none."""
    headers = {"Authorization": f"Bearer {bearer}"} if bearer is not None else {}
    return TestClient(app, base_url=LOCAL, headers=headers, **options)


def every_route(app, ids: dict[str, int]) -> list[tuple[str, str]]:
    """Every method and path in the API, with real ids filled in."""
    names = {"organization_id": "organization", "contact_id": "contact", "deal_id": "deal", "activity_id": "activity"}
    routes = []
    for path, operations in app.openapi()["paths"].items():
        filled = re.sub(r"\{(\w+)\}", lambda m: str(ids[names[m.group(1)]]), path)
        routes += [(method.upper(), filled) for method in operations]
    return routes


# Every request that changes data, with a body the API accepts. A name in braces is
# the id of the record of that kind that world() makes. test_every_write_is_listed
# fails when a route that changes data isn't here.
WRITES = [
    ("POST", "/api/organizations", {"name": "Added Co"}),
    ("PATCH", "/api/organizations/{organization}", {"industry": "Retail"}),
    ("DELETE", "/api/organizations/{organization}", None),
    ("POST", "/api/contacts", {"name": "Added Person"}),
    ("PATCH", "/api/contacts/{contact}", {"job_title": "Buyer"}),
    ("DELETE", "/api/contacts/{contact}", None),
    ("POST", "/api/deals", {"name": "Added deal", "value": 500}),
    ("PATCH", "/api/deals/{deal}", {"stage": "won"}),
    ("POST", "/api/deals/{deal}/move", {"stage": "proposal", "index": 0}),
    ("DELETE", "/api/deals/{deal}", None),
    ("POST", "/api/activities", {"description": "Called them", "deal_id": "{deal}"}),
    ("PATCH", "/api/activities/{activity}", {"description": "Edited"}),
    ("DELETE", "/api/activities/{activity}", None),
    ("PATCH", "/api/me", {"name": "Renamed Person"}),
]


def world(make) -> dict[str, int]:
    """One record of each kind, linked together, for WRITES to act on."""
    organization = make.org("World Co")
    contact = make.contact("World Person", organization_id=organization["id"])
    deal = make.deal("World deal", organization_id=organization["id"], contact_id=contact["id"])
    activity = make.activity(deal_id=deal["id"], follow_up_date="2026-12-01")
    return {
        "organization": organization["id"],
        "contact": contact["id"],
        "deal": deal["id"],
        "activity": activity["id"],
    }


def fill(path: str, body: dict | None, ids: dict[str, int]) -> tuple[str, dict | None]:
    """WRITES' path and body with the braces replaced by ids."""
    path = re.sub(r"\{(\w+)\}", lambda m: str(ids[m.group(1)]), path)
    if body is not None:
        body = {k: ids[v[1:-1]] if isinstance(v, str) and re.fullmatch(r"\{\w+\}", v) else v for k, v in body.items()}
    return path, body


def snapshot(app) -> list[list[tuple]]:
    """Every row of every table, people included, to tell whether anything changed."""
    with app.state.engine.connect() as conn:
        return [[tuple(row) for row in conn.execute(select(t).order_by(t.c.id))] for t in ALL_TABLES]


def rows(app, table, **where) -> list:
    stmt = select(table).order_by(table.c.id)
    for column, value in where.items():
        stmt = stmt.where(table.c[column] == value)
    with app.state.engine.connect() as conn:
        return conn.execute(stmt).all()


def changes_of(app, deal_id: int) -> list[tuple[str, str]]:
    return [(r.from_stage, r.to_stage) for r in rows(app, stage_changes, deal_id=deal_id)]


def events_of(app, contact_id: int) -> list:
    return rows(app, contact_events, contact_id=contact_id)


def positions(client, stage: str) -> list[str]:
    """The names in a column, top to bottom."""
    column = [d for d in client.get("/api/deals").json() if d["stage"] == stage]
    column.sort(key=lambda d: d["position"])
    assert [d["position"] for d in column] == list(range(len(column))), "positions run from 0 without gaps"
    return [d["name"] for d in column]
