"""The CRM's routes: organizations, contacts, deals, activities, the dashboard and search."""

from fastapi import APIRouter

from backend.crm import activities, contacts, dashboard, deals, organizations, search, stages

MODULES = (stages, organizations, contacts, deals, activities, dashboard, search)

router = APIRouter()
for module in MODULES:
    router.include_router(module.router)
