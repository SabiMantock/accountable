"""The FastAPI app."""

from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from backend import sample_data, settings
from backend.crm import router as crm_router
from backend.db import Conn, make_engine, metadata
from backend.fields import REQUIRED_MESSAGES, FieldErrors

CHECK_FIELDS = "Check the fields marked in the form"

# The only names the API answers to. A web page that points its own domain at
# 127.0.0.1 (DNS rebinding) sends that domain as the Host, and gets a 400.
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


def create_tables(engine, path: Path) -> None:
    """Creates the folder, the file and the tables if they're missing."""
    path.parent.mkdir(parents=True, exist_ok=True)
    metadata.create_all(engine)


def prepare_database(engine, path: Path) -> None:
    """A new file gets the sample data (RUN-3). A file that exists, even an empty one
    left by `npm run clear`, is left as it is."""
    is_new = not path.exists()
    create_tables(engine, path)
    if is_new:
        with engine.begin() as conn:
            sample_data.load_sample(conn, date.today())


class ResetRequest(BaseModel):
    data: Literal["sample", "empty", "large"] = "sample"


test_router = APIRouter()


@test_router.post("/test/reset", status_code=204)
def reset(body: ResetRequest, conn: Conn) -> None:
    """Test mode only: replaces everything with a known set of data."""
    sample_data.clear_all(conn)
    if body.data == "sample":
        sample_data.load_sample(conn, date.today())
    elif body.data == "large":
        sample_data.load_large(conn, date.today())


def create_app(db_path: Path | str | None = None, test_mode: bool | None = None) -> FastAPI:
    path = Path(db_path) if db_path is not None else settings.db_path()
    if test_mode is None:
        test_mode = settings.test_mode()
    engine = make_engine(path)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        prepare_database(engine, path)
        yield
        engine.dispose()

    app = FastAPI(title="Accountable", lifespan=lifespan)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=LOCAL_HOSTS)
    app.add_exception_handler(RequestValidationError, validation_errors)
    app.add_exception_handler(FieldErrors, route_field_errors)
    app.state.engine = engine
    app.state.db_path = path

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    app.include_router(crm_router, prefix="/api")
    if test_mode:
        app.include_router(test_router, prefix="/api")
    return app


app = create_app()
