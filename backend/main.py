"""The FastAPI app, in local mode (npm run dev and the tests) or as the built app (Render
and npm start, DEPLOY)."""

from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from starlette.exceptions import HTTPException
from starlette.types import Scope

from backend import sample_data, settings, users
from backend.auth import LOCAL_AUTH_ID, LOCAL_NAME, SupabaseKeys, current_user
from backend.crm.routes import router as crm_router
from backend.crm.tables import users as users_table
from backend.db import Conn, add_row, current_revision, head_revision, make_engine
from backend.fields import REQUIRED_MESSAGES, FieldErrors
from backend.migrate import prepare
from backend.settings import Settings, StartupError

CHECK_FIELDS = "Check the fields marked in the form"

# The names the API answers to. A web page that points its own domain at 127.0.0.1
# (DNS rebinding) sends that domain as the Host, and gets a 400. The built app also
# answers Render's address; local mode never does (decision 30).
LOCAL_HOSTS = ["127.0.0.1", "localhost"]


def field_errors_response(errors: dict[str, str]) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": CHECK_FIELDS, "errors": errors})


def validation_errors(_request: Request, exc: RequestValidationError) -> JSONResponse:
    """Turns Pydantic's errors into one plain message per field."""
    # An id in the address that no record can have, such as one too big for the
    # database, or not a number, is a record that doesn't exist (UI-7).
    if any(error["loc"][0] == "path" for error in exc.errors()):
        return JSONResponse(status_code=404, content={"detail": "This record doesn't exist"})
    errors: dict[str, str] = {}
    for error in exc.errors():
        location = [str(part) for part in error["loc"] if part not in ("body", "query", "path")]
        field = location[0] if location else "body"
        if field in errors:
            continue
        if error["type"] == "missing":
            errors[field] = REQUIRED_MESSAGES.get(field, "Fill in this field")
        elif error["type"] in ("model_attributes_type", "dict_type", "json_invalid"):
            errors[field] = "Send the fields as a JSON object"
        elif error["type"] == "custom" or error["type"] == "invalid":
            errors[field] = error["msg"]
        else:
            errors[field] = error["msg"].removeprefix("Value error, ")
    return field_errors_response(errors)


def route_field_errors(_request: Request, exc: FieldErrors) -> JSONResponse:
    return field_errors_response(exc.errors)


class ResetRequest(BaseModel):
    data: Literal["sample", "empty", "large"] = "sample"
    # "unnamed" starts the local user with no name, for the first sign-in's tests.
    local_user: Literal["named", "unnamed"] = "named"


test_router = APIRouter()


@test_router.post("/test/reset", status_code=204)
def reset(body: ResetRequest, conn: Conn) -> None:
    """Test mode only: replaces everything, people included, with a known set of data."""
    sample_data.clear_all(conn)
    if body.data == "sample":
        sample_data.load_sample(conn, date.today())
    elif body.data == "large":
        sample_data.load_large(conn, date.today())
    name = LOCAL_NAME if body.local_user == "named" else None
    add_row(conn, users_table, auth_id=LOCAL_AUTH_ID, name=name)


class SinglePageApp(StaticFiles):
    """The built frontend (DEPLOY-1): a built file, or the app's page for any other address
    outside /api, so a link to /deals/12 opens that deal."""

    async def get_response(self, path: str, scope: Scope):
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404)
        try:
            return await super().get_response(path, scope)
        except HTTPException as error:
            if error.status_code != 404:
                raise
            return await super().get_response("index.html", scope)


def _missing_settings(config: Settings) -> list[str]:
    values = {
        "DATABASE_URL": config.database_url,
        "SUPABASE_URL": config.supabase_url,
        "SUPABASE_PUBLISHABLE_KEY": config.publishable_key,
    }
    return [name for name, value in values.items() if not value]


def start_built_app(app: FastAPI, config: Settings) -> None:
    """Checks everything the built app needs before it answers anything (DEPLOY-5, DEPLOY-6).
    It never falls back to the local file or the local user."""
    missing = _missing_settings(config)
    if missing:
        raise StartupError(
            f"Accountable can't start without {', '.join(missing)}. On Render, enter "
            f"{'it' if len(missing) == 1 else 'them'} in the service's Environment settings; "
            "on this computer, in .env."
        )
    assert config.database_url and config.supabase_url and config.publishable_key
    if not (config.frontend_dist / "index.html").exists():
        raise StartupError(f"The built frontend isn't in {config.frontend_dist}. Run npm run build first.")
    keys = SupabaseKeys(config.supabase_url, config.publishable_key)
    keys.check()
    engine = make_engine(config.database_url)
    current, latest = current_revision(engine), head_revision()
    if current != latest:
        engine.dispose()
        # An empty database is the team's before Render's first deploy, or a different one.
        next_step = (
            "It has no tables yet: Render makes them, with the sample data, the first time it deploys "
            "the main branch (decision 33). Merge this branch and let Render deploy before you run "
            "npm start. If Render has deployed already, DATABASE_URL in .env isn't the database Render uses."
            if current is None
            else "Only Render migrates the team's database, when it deploys the main branch (decision 33)."
        )
        raise StartupError(
            f"The database is at migration {current or 'none'}, but this code needs migration {latest}. {next_step}"
        )
    app.state.keys = keys
    app.state.engine = engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    config: Settings = app.state.settings
    if config.local:
        is_new = not config.db_path.exists()
        config.db_path.parent.mkdir(parents=True, exist_ok=True)
        prepare(app.state.engine, is_new)
    else:
        start_built_app(app, config)
    yield
    if app.state.engine is not None:
        app.state.engine.dispose()


def create_app(
    config: Settings | None = None, *, db_path: Path | str | None = None, test_mode: bool | None = None
) -> FastAPI:
    config = config or settings.from_env()
    if db_path is not None:
        config = replace(config, db_path=Path(db_path))
    if test_mode is not None:
        config = replace(config, test_mode=test_mode)

    app = FastAPI(title="Accountable", lifespan=lifespan)
    hosts = LOCAL_HOSTS + ([config.render_hostname] if config.render_hostname and not config.local else [])
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)
    app.exception_handler(RequestValidationError)(validation_errors)
    app.exception_handler(FieldErrors)(route_field_errors)
    app.state.settings = config
    app.state.keys = None
    # Local mode's file. The built app's database is opened once its settings are checked.
    app.state.engine = make_engine(config.db_path) if config.local else None
    app.state.db_path = config.db_path if config.local else None

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    @app.get("/api/config")
    def sign_in_config() -> dict:
        """How the browser signs in. Open to anyone: the publishable key is made to be public."""
        if config.local:
            return {"signIn": "local"}
        return {"signIn": "supabase", "supabaseUrl": config.supabase_url, "publishableKey": config.publishable_key}

    # Every other route needs a sign-in (AUTH-4).
    api = APIRouter(prefix="/api", dependencies=[Depends(current_user)])
    api.include_router(users.router)
    api.include_router(crm_router)
    if config.test_mode:
        api.include_router(test_router)
    app.include_router(api)
    if not config.local:
        app.mount("/", SinglePageApp(directory=config.frontend_dist, check_dir=False), name="frontend")
    return app


app = create_app()
