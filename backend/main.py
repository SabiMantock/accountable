"""The FastAPI app."""

from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, FastAPI
from pydantic import BaseModel
from sqlalchemy import Connection

from backend import sample_data, settings
from backend.crm import router as crm_router
from backend.db import get_conn, make_engine, metadata


def prepare_database(engine, path: Path) -> None:
    """Creates the folder, the file and the tables if they're missing."""
    path.parent.mkdir(parents=True, exist_ok=True)
    metadata.create_all(engine)


class ResetRequest(BaseModel):
    data: Literal["sample", "empty", "large"] = "sample"


test_router = APIRouter()


@test_router.post("/test/reset", status_code=204)
def reset(body: ResetRequest, conn: Connection = Depends(get_conn)) -> None:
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
