"""The CRM: organizations, contacts, deals, activities and the dashboard."""

from fastapi import APIRouter

from backend.crm import stages

router = APIRouter()
router.include_router(stages.router)
