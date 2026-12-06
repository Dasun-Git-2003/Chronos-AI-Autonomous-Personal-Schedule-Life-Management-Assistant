"""Version 1 API router aggregation."""

from fastapi import APIRouter

from app.api.v1 import (
    admin,
    analytics,
    assistant,
    auth,
    calendar,
    contacts,
    emails,
    goals,
    health,
    memories,
    plans,
    reminders,
    settings,
    special_events,
    tasks,
)

api_v1_router = APIRouter(prefix="/api/v1")

api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(tasks.router)
api_v1_router.include_router(calendar.router)
api_v1_router.include_router(plans.router)
api_v1_router.include_router(special_events.router)
api_v1_router.include_router(contacts.router)
api_v1_router.include_router(goals.router)
api_v1_router.include_router(analytics.router)
api_v1_router.include_router(reminders.router)
api_v1_router.include_router(emails.router)
api_v1_router.include_router(assistant.router)
api_v1_router.include_router(memories.router)
api_v1_router.include_router(settings.router)
api_v1_router.include_router(admin.router)
