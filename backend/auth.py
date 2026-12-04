"""Who's signed in. Every route but health and config takes the person from the request's
token (AUTH-4), never from anything else it sends.

- In local mode, the token is the fixed local token, for the local user (AUTH-7).
- In the built app, it's a Supabase access token, checked against the project's public
  signing keys (decision 25). The local token is refused like any other (AUTH-8).
"""

import json
import urllib.request
from dataclasses import dataclass
from typing import Annotated, Any

import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy import Engine, select

from backend.crm.tables import users
from backend.db import insert_if_missing, writing
from backend.settings import StartupError

LOCAL_TOKEN = "local"
LOCAL_AUTH_ID = "local"
LOCAL_NAME = "Local user"
ALGORITHMS = ["ES256", "RS256"]


@dataclass(frozen=True)
class User:
    id: int
    name: str | None
    email: str | None


def unauthorized() -> HTTPException:
    return HTTPException(401, "Sign in to continue", headers={"WWW-Authenticate": "Bearer"})


class _KeyClient(jwt.PyJWKClient):
    """PyJWT's key client fetches the keys again once they're five minutes old, so a key
    Supabase revokes stops working within five minutes. When that fetch can't reach
    Supabase, this one goes on with the keys it fetched last: otherwise every request would
    get a 401, and the browser would sign everyone out (AUTH-5) over a short outage."""

    last: Any = None

    def fetch_data(self) -> Any:
        try:
            self.last = super().fetch_data()
        except jwt.PyJWKClientConnectionError:
            if self.last is None:
                raise
        return self.last


class SupabaseKeys:
    """A Supabase project's public signing keys, fetched at startup and again every five
    minutes. A token signed with a key it doesn't know fetches them again, at most every 30
    seconds, in case they've been rotated."""

    def __init__(self, supabase_url: str, publishable_key: str):
        self.url = supabase_url
        self.publishable_key = publishable_key
        self.issuer = f"{supabase_url}/auth/v1"
        self.client = _KeyClient(f"{self.issuer}/.well-known/jwks.json", headers={"apikey": publishable_key})

    def claims(self, token: str) -> dict[str, Any]:
        """The token's claims, if it's a signed-in user's token from this project that hasn't
        expired. Supabase's anonymous sign-ins have the same role, so they're refused by their
        own claim (decision 26)."""
        try:
            key = self.client.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                key,
                algorithms=ALGORITHMS,
                audience="authenticated",
                issuer=self.issuer,
                options={"require": ["exp", "sub", "iss", "aud"]},
            )
        except jwt.PyJWTError:
            raise unauthorized() from None
        if claims.get("role") != "authenticated" or claims.get("is_anonymous"):
            raise unauthorized()
        return claims

    def check(self) -> None:
        """The built app's startup check (DEPLOY-5): Supabase answers, lets nobody sign up
        (decision 26), and publishes the keys to check tokens with."""
        settings_url = f"{self.issuer}/settings"
        try:
            request = urllib.request.Request(settings_url, headers={"apikey": self.publishable_key})
            with urllib.request.urlopen(request, timeout=10) as response:
                sign_in_settings = json.load(response)
            self.client.get_signing_keys()
        except (OSError, ValueError, jwt.PyJWKClientConnectionError) as error:
            raise StartupError(
                f"Accountable can't reach its Supabase project at {self.url} ({error}). "
                "Check SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, and the internet connection."
            ) from None
        except jwt.PyJWTError:
            raise StartupError(
                "The Supabase project publishes no signing keys, so no sign-in could be checked. "
                "In Supabase, under Project Settings, JWT Keys, switch to the new JWT signing keys."
            ) from None
        if sign_in_settings.get("disable_signup") is not True:
            raise StartupError(
                "The Supabase project lets anyone sign up, and anyone with the publishable key could then "
                "see the team's data. In Supabase, under Authentication, Sign In / Providers, switch off "
                '"Allow new users to sign up".'
            )


def _find(engine: Engine, auth_id: str):
    with engine.connect() as conn:
        return conn.execute(select(users.c.id, users.c.name, users.c.email).where(users.c.auth_id == auth_id)).first()


def find_or_add(engine: Engine, auth_id: str, email: str | None, name: str | None) -> User:
    """The person with this sign-in, added at their first sign-in. The add is a short write of
    its own that leaves the row alone if another request has just added it (plan risk 7)."""
    row = _find(engine, auth_id)
    if row is None:
        with writing(engine) as conn:
            insert_if_missing(conn, users, "auth_id", auth_id=auth_id, email=email, name=name)
        row = _find(engine, auth_id)
        assert row is not None
    return User(id=row.id, name=row.name, email=row.email)


def _bearer_token(request: Request) -> str:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise unauthorized()
    return token.strip()


def current_user(request: Request) -> User:
    token = _bearer_token(request)
    state = request.app.state
    if state.settings.local:
        if token != LOCAL_TOKEN:
            raise unauthorized()
        return find_or_add(state.engine, LOCAL_AUTH_ID, None, LOCAL_NAME)
    claims = state.keys.claims(token)
    return find_or_add(state.engine, claims["sub"], claims.get("email"), None)


# What every route that needs the person takes. The API router depends on it as a whole,
# so no route can leave the check out.
CurrentUser = Annotated[User, Depends(current_user)]
