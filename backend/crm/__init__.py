"""The CRM: organizations, contacts, deals, activities and the dashboard."""

from fastapi import APIRouter

from backend.crm import activities, contacts, dashboard, deals, organizations, stages

router = APIRouter()
for module in (stages, organizations, contacts, deals, activities, dashboard):
    router.include_router(module.router)
