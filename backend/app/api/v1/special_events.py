"""Special Events (birthdays, anniversaries, milestones) REST endpoints (MongoDB)."""

from fastapi import APIRouter, Depends, Query, Response, status
from pymongo.database import Database

from app.api.deps import get_current_user
from app.database.mongo import Doc
from app.database.session import get_db
from app.schemas.special_event import SpecialEventCreate, SpecialEventOut, SpecialEventUpdate
from app.services import special_event_service

router = APIRouter(prefix="/special-events", tags=["Special Events"])


@router.get("", response_model=list[SpecialEventOut])
def list_special_events(
    event_type: str | None = None,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return special_event_service.list_special_events(
        db, current_user.id, current_user.timezone, event_type=event_type
    )


@router.post("", response_model=SpecialEventOut, status_code=status.HTTP_201_CREATED)
def create_special_event(
    payload: SpecialEventCreate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return special_event_service.create_special_event(db, current_user.id, current_user.timezone, payload)


@router.get("/upcoming", response_model=list[SpecialEventOut])
def upcoming_special_events(
    days: int = Query(default=30, ge=0, le=366),
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return special_event_service.list_special_events(
        db, current_user.id, current_user.timezone, within_days=days
    )


@router.get("/birthdays", response_model=list[SpecialEventOut])
def upcoming_birthdays(
    days: int = Query(default=365, ge=0, le=366),
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return special_event_service.list_special_events(
        db, current_user.id, current_user.timezone, event_type="birthday", within_days=days
    )


@router.get("/anniversaries", response_model=list[SpecialEventOut])
def upcoming_anniversaries(
    days: int = Query(default=365, ge=0, le=366),
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    all_events = special_event_service.list_special_events(
        db, current_user.id, current_user.timezone, within_days=days
    )
    return [e for e in all_events if "anniversary" in e.event_type.lower()]


@router.get("/{event_id}", response_model=SpecialEventOut)
def get_special_event(
    event_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return special_event_service.get_special_event(db, current_user.id, event_id, current_user.timezone)


@router.patch("/{event_id}", response_model=SpecialEventOut)
def update_special_event(
    event_id: str,
    payload: SpecialEventUpdate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return special_event_service.update_special_event(
        db, current_user.id, event_id, current_user.timezone, payload
    )


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_special_event(
    event_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    special_event_service.delete_special_event(db, current_user.id, event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
