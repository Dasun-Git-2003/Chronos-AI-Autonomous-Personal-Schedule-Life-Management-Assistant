"""Special event management, countdown calculation, and birthday/anniversary queries."""

from datetime import date

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import SpecialEvent
from app.schemas.special_event import SpecialEventCreate, SpecialEventOut, SpecialEventUpdate
from app.utils.dates import (
    calculate_age,
    calculate_anniversary_year,
    calculate_next_occurrence,
    local_today,
)


def enrich_special_event(
    event: SpecialEvent,
    tz_name: str = "Asia/Colombo",
    ref_date: date | None = None,
) -> SpecialEventOut:
    today = ref_date or local_today(tz_name)
    next_occ = calculate_next_occurrence(
        event.event_date,
        recurrence_rule=event.recurrence_rule,
        leap_day_policy=event.leap_day_policy,
        reference_date=today,
        tz_name=tz_name,
    )
    days_remaining = (next_occ - today).days

    turning_age = None
    anniversary_year = None
    if event.event_type == "birthday":
        turning_age = calculate_age(
            event.original_year,
            event.event_date,
            next_occ,
            leap_day_policy=event.leap_day_policy,
        )
    elif "anniversary" in event.event_type.lower():
        anniversary_year = calculate_anniversary_year(
            event.original_year,
            event.event_date,
            next_occ,
        )

    return SpecialEventOut(
        id=event.id,
        user_id=event.user_id,
        contact_id=event.contact_id,
        title=event.title,
        event_type=event.event_type,
        person_name=event.person_name,
        relationship=event.relationship,
        event_date=event.event_date,
        original_year=event.original_year,
        recurrence_rule=event.recurrence_rule,
        reminder_days=event.reminder_days or [30, 14, 7, 3, 1, 0],
        leap_day_policy=event.leap_day_policy,
        notes=event.notes,
        notification_enabled=event.notification_enabled,
        next_occurrence=next_occ,
        days_remaining=days_remaining,
        turning_age=turning_age,
        anniversary_year=anniversary_year,
        created_at=event.created_at,
        updated_at=event.updated_at,
    )


def create_special_event(
    db: Session, user_id: str, tz_name: str, payload: SpecialEventCreate
) -> SpecialEventOut:
    ev = SpecialEvent(user_id=user_id, **payload.model_dump())
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return enrich_special_event(ev, tz_name)


def list_special_events(
    db: Session,
    user_id: str,
    tz_name: str,
    event_type: str | None = None,
    within_days: int | None = None,
    ref_date: date | None = None,
) -> list[SpecialEventOut]:
    stmt = select(SpecialEvent).where(SpecialEvent.user_id == user_id)
    if event_type:
        stmt = stmt.where(SpecialEvent.event_type == event_type)
    events = db.scalars(stmt).all()
    enriched = [enrich_special_event(e, tz_name, ref_date=ref_date) for e in events]
    if within_days is not None:
        enriched = [
            e for e in enriched if e.days_remaining is not None and 0 <= e.days_remaining <= within_days
        ]
    enriched.sort(key=lambda e: (e.days_remaining if e.days_remaining is not None else 9999))
    return enriched


def get_special_event(db: Session, user_id: str, event_id: str, tz_name: str) -> SpecialEventOut:
    ev = db.scalar(
        select(SpecialEvent).where(SpecialEvent.id == event_id, SpecialEvent.user_id == user_id)
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Special event not found")
    return enrich_special_event(ev, tz_name)


def update_special_event(
    db: Session, user_id: str, event_id: str, tz_name: str, payload: SpecialEventUpdate
) -> SpecialEventOut:
    ev = db.scalar(
        select(SpecialEvent).where(SpecialEvent.id == event_id, SpecialEvent.user_id == user_id)
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Special event not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(ev, field, value)
    db.commit()
    db.refresh(ev)
    return enrich_special_event(ev, tz_name)


def delete_special_event(db: Session, user_id: str, event_id: str) -> None:
    ev = db.scalar(
        select(SpecialEvent).where(SpecialEvent.id == event_id, SpecialEvent.user_id == user_id)
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Special event not found")
    db.delete(ev)
    db.commit()
