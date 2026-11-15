"""The six stages, their usual probabilities, and every stage rule (STAGE-2 to STAGE-7)."""

from fastapi import APIRouter

STAGES = [
    {"key": "new", "name": "New", "probability": 5, "open": True},
    {"key": "qualified", "name": "Qualified", "probability": 20, "open": True},
    {"key": "proposal", "name": "Proposal", "probability": 40, "open": True},
    {"key": "negotiation", "name": "Negotiation", "probability": 70, "open": True},
    {"key": "won", "name": "Won", "probability": 100, "open": False},
    {"key": "lost", "name": "Lost", "probability": 0, "open": False},
]
STAGE_ORDER = [s["key"] for s in STAGES]
STAGE_NAMES = {s["key"]: s["name"] for s in STAGES}
USUAL_PROBABILITY = {s["key"]: s["probability"] for s in STAGES}
OPEN_STAGES = tuple(s["key"] for s in STAGES if s["open"])
CLOSED_STAGES = ("won", "lost")

router = APIRouter()


@router.get("/stages")
def list_stages() -> list[dict]:
    return STAGES
