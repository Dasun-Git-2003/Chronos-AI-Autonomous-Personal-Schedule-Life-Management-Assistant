"""Special event management, countdown calculation, and birthday/anniversary queries (MongoDB)."""

from datetime import date

from fastapi import HTTPException, status
from pymongo.database import Database

from app.database.mongo import Doc, ensure_utc, new_id, to_doc, utcnow
from app.schemas.special_event import SpecialEventCreate, SpecialEventOut, SpecialEventUpdate
from app.utils.dates import (
    calculate_age,
    calculate_anniversary_year,
    calculate_next_occurrence,
    local_today,
)


def enrich_special_event(
    event: Doc | dict,
    tz_name: str = "Asia/Colombo",
    ref_date: date | None = None,
) -> SpecialEventOut:
    today = ref_date or local_today(tz_name)
    next_occ = calculate_next_occurrence(
        event["event_date"],
        recurrence_rule=event.get("recurrence_rule", "yearly"),
        leap_day_policy=event.get("leap_day_policy", "feb28"),
        reference_date=today,
        tz_name=tz_name,
    )
    days_remaining = (next_occ - today).days

    turning_age = None
    anniversary_year = None
    etype = event.get("event_type", "birthday")
    if etype == "birthday":
        turning_age = calculate_age(
            event.get("original_year"),
            event["event_date"],
            next_occ,
            leap_day_policy=event.get("leap_day_policy", "feb28"),
        )
    elif "anniversary" in etype.lower():
        anniversary_year = calculate_anniversary_year(
            event.get("original_year"),
            event["event_date"],
            next_occ,
        )

    return SpecialEventOut(
        id=event["id"],
        user_id=event["user_id"],
        contact_id=event.get("contact_id"),
        title=event["title"],
        event_type=etype,
        person_name=event.get("person_name"),
        relationship=event.get("relationship"),
        event_date=event["event_date"],
        original_year=event.get("original_year"),
        recurrence_rule=event.get("recurrence_rule", "yearly"),
        reminder_days=event.get("reminder_days") or [30, 14, 7, 3, 1, 0],
        leap_day_policy=event.get("leap_day_policy", "feb28"),
        notes=event.get("notes"),
        notification_enabled=bool(event.get("notification_enabled", True)),
        next_occurrence=next_occ,
        days_remaining=days_remaining,
        turning_age=turning_age,
        anniversary_year=anniversary_year,
        created_at=ensure_utc(event["created_at"]) or utcnow(),
        updated_at=ensure_utc(event["updated_at"]) or utcnow(),
    )


def create_special_event(
    db: Database, user_id: str, tz_name: str, payload: SpecialEventCreate
) -> SpecialEventOut:
    now = utcnow()
    eid = new_id()
    doc = {
        "_id": eid,
        "id": eid,
        "user_id": user_id,
        **payload.model_dump(),
        "created_at": now,
        "updated_at": now,
    }
    db["special_events"].insert_one(doc)
    return enrich_special_event(doc, tz_name)


def list_special_events(
    db: Database,
    user_id: str,
    tz_name: str,
    event_type: str | None = None,
    within_days: int | None = None,
    ref_date: date | None = None,
) -> list[SpecialEventOut]:
    query: dict = {"user_id": user_id}
    if event_type:
        query["event_type"] = event_type
    events = list(db["special_events"].find(query))
    enriched = [enrich_special_event(e, tz_name, ref_date=ref_date) for e in events]
    if within_days is not None:
        enriched = [
            e for e in enriched if e.days_remaining is not None and 0 <= e.days_remaining <= within_days
        ]
    enriched.sort(key=lambda e: (e.days_remaining if e.days_remaining is not None else 9999))
    return enriched


def get_special_event(db: Database, user_id: str, event_id: str, tz_name: str) -> SpecialEventOut:
    ev = to_doc(db["special_events"].find_one({"id": event_id, "user_id": user_id}))
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Special event not found")
    return enrich_special_event(ev, tz_name)


def update_special_event(
    db: Database, user_id: str, event_id: str, tz_name: str, payload: SpecialEventUpdate
) -> SpecialEventOut:
    ev = db["special_events"].find_one({"id": event_id, "user_id": user_id})
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Special event not found")
    updates = payload.model_dump(exclude_unset=True)
    updates["updated_at"] = utcnow()
    db["special_events"].update_one({"id": event_id, "user_id": user_id}, {"$set": updates})
    return get_special_event(db, user_id, event_id, tz_name)


def delete_special_event(db: Database, user_id: str, event_id: str) -> None:
    res = db["special_events"].delete_one({"id": event_id, "user_id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Special event not found")
