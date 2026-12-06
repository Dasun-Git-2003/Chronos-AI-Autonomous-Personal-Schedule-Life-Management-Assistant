"""Calendar CRUD, free slots, and external sync endpoints (MongoDB)."""

from datetime import date, datetime

from fastapi import APIRouter, Depends, Query, Response, status
from pymongo.database import Database

from app.api.deps import get_current_user
from app.database.mongo import Doc
from app.database.session import get_db
from app.schemas.domain import (
    CalendarEventCreate,
    CalendarEventOut,
    CalendarEventUpdate,
    FreeSlotOut,
)
from app.services import calendar_service
from app.utils.dates import local_today

router = APIRouter(prefix="/calendar", tags=["Calendar"])


@router.get("/events", response_model=list[CalendarEventOut])
def list_events(
    start: datetime | None = None,
    end: datetime | None = None,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return calendar_service.list_calendar_events(db, current_user.id, start, end)


@router.post("/events", response_model=CalendarEventOut, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: CalendarEventCreate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return calendar_service.create_calendar_event(db, current_user.id, payload)


@router.patch("/events/{event_id}", response_model=CalendarEventOut)
def update_event(
    event_id: str,
    payload: CalendarEventUpdate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return calendar_service.update_calendar_event(db, current_user.id, event_id, payload)


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    calendar_service.delete_calendar_event(db, current_user.id, event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/free-slots", response_model=list[FreeSlotOut])
def get_free_slots(
    target_date: date | None = Query(default=None, alias="date"),
    min_duration: int = Query(default=30, ge=5, le=480),
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    day = target_date or local_today(current_user.timezone)
    return calendar_service.find_free_slots(
        db, current_user.id, day, current_user.timezone, min_duration_minutes=min_duration
    )


@router.post("/sync")
def sync_calendar(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    from app.integrations.google_calendar.client import sync_user_calendar

    return sync_user_calendar(db, current_user)
