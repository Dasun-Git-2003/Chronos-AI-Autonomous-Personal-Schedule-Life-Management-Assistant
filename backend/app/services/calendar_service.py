"""Calendar event CRUD, overlap conflict detection, and deterministic free-slot calculation (MongoDB)."""

from datetime import UTC, date, datetime, time, timedelta

from fastapi import HTTPException, status
from pymongo import ASCENDING
from pymongo.database import Database

from app.database.mongo import Doc, ensure_utc, new_id, to_doc, to_docs, utcnow
from app.schemas.domain import CalendarEventCreate, CalendarEventUpdate, FreeSlotOut
from app.utils.dates import get_zone, local_day_bounds_utc, parse_hhmm


def create_calendar_event(db: Database, user_id: str, payload: CalendarEventCreate) -> Doc:
    if payload.end_time <= payload.start_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Event end_time must be after start_time",
        )
    now = utcnow()
    cid = new_id()
    data = payload.model_dump()
    data["start_time"] = ensure_utc(data["start_time"])
    data["end_time"] = ensure_utc(data["end_time"])
    doc = {
        "_id": cid,
        "id": cid,
        "user_id": user_id,
        "source": "internal",
        "external_event_id": None,
        "sync_status": "local",
        **data,
        "created_at": now,
        "updated_at": now,
    }
    db["calendar_events"].insert_one(doc)
    return to_doc(doc)  # type: ignore[return-value]


def list_calendar_events(
    db: Database,
    user_id: str,
    start_dt: datetime | None = None,
    end_dt: datetime | None = None,
) -> list[Doc]:
    query: dict = {"user_id": user_id}
    if start_dt:
        query["end_time"] = {"$gte": ensure_utc(start_dt)}
    if end_dt:
        query["start_time"] = {"$lte": ensure_utc(end_dt)}
    docs = list(db["calendar_events"].find(query).sort([("start_time", ASCENDING)]))
    return to_docs(docs)


def update_calendar_event(
    db: Database, user_id: str, event_id: str, payload: CalendarEventUpdate
) -> Doc:
    ev = db["calendar_events"].find_one({"id": event_id, "user_id": user_id})
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar event not found")
    updates = payload.model_dump(exclude_unset=True)
    if "start_time" in updates:
        updates["start_time"] = ensure_utc(updates["start_time"])
    if "end_time" in updates:
        updates["end_time"] = ensure_utc(updates["end_time"])
    merged_s = ensure_utc(updates.get("start_time", ev["start_time"]))
    merged_e = ensure_utc(updates.get("end_time", ev["end_time"]))
    if merged_s and merged_e and merged_e <= merged_s:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="end_time must follow start_time")
    updates["updated_at"] = utcnow()
    db["calendar_events"].update_one({"id": event_id, "user_id": user_id}, {"$set": updates})
    return to_doc(db["calendar_events"].find_one({"id": event_id, "user_id": user_id}))  # type: ignore[return-value]


def delete_calendar_event(db: Database, user_id: str, event_id: str) -> None:
    res = db["calendar_events"].delete_one({"id": event_id, "user_id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar event not found")


def detect_conflicts(events: list[tuple[datetime, datetime, str]]) -> list[dict[str, str]]:
    """Detect overlapping intervals in a list of (start, end, title)."""
    normalized = sorted(
        [
            (
                s if s.tzinfo else s.replace(tzinfo=UTC),
                e if e.tzinfo else e.replace(tzinfo=UTC),
                title,
            )
            for s, e, title in events
        ],
        key=lambda x: x[0],
    )
    conflicts: list[dict[str, str]] = []
    for i in range(1, len(normalized)):
        prev_s, prev_e, prev_t = normalized[i - 1]
        cur_s, cur_e, cur_t = normalized[i]
        if cur_s < prev_e:
            conflicts.append(
                {
                    "first": prev_t,
                    "second": cur_t,
                    "overlap_start": cur_s.isoformat(),
                    "overlap_end": min(prev_e, cur_e).isoformat(),
                }
            )
    return conflicts


def find_free_slots(
    db: Database,
    user_id: str,
    target_date: date,
    tz_name: str,
    min_duration_minutes: int = 15,
    respect_working_hours: bool = False,
) -> list[FreeSlotOut]:
    """Deterministically compute open time slots on target_date."""
    pref = db["user_preferences"].find_one({"user_id": user_id})
    wake_t = parse_hhmm(pref["wake_up_time"]) if pref else time(6, 0)
    sleep_t = parse_hhmm(pref["sleep_time"]) if pref else time(22, 30)
    if respect_working_hours and pref:
        wake_t = parse_hhmm(pref["working_hours_start"])
        sleep_t = parse_hhmm(pref["working_hours_end"])

    zone = get_zone(tz_name)
    window_start = datetime.combine(target_date, wake_t, tzinfo=zone).astimezone(UTC)
    window_end = datetime.combine(target_date, sleep_t, tzinfo=zone).astimezone(UTC)
    if window_end <= window_start:
        window_end += timedelta(days=1)

    day_start_utc, day_end_utc = local_day_bounds_utc(target_date, tz_name)
    events = list_calendar_events(db, user_id, day_start_utc, day_end_utc)

    busy: list[tuple[datetime, datetime]] = []
    for ev in events:
        if ev.get("all_day"):
            continue
        s = ensure_utc(ev["start_time"])
        e = ensure_utc(ev["end_time"])
        if not s or not e:
            continue
        clamped_s = max(s, window_start)
        clamped_e = min(e, window_end)
        if clamped_e > clamped_s:
            busy.append((clamped_s, clamped_e))

    busy.sort(key=lambda x: x[0])
    merged: list[tuple[datetime, datetime]] = []
    for s, e in busy:
        if not merged or s > merged[-1][1]:
            merged.append((s, e))
        else:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))

    free_slots: list[FreeSlotOut] = []
    cursor = window_start
    for s, e in merged:
        if s > cursor:
            mins = int((s - cursor).total_seconds() // 60)
            if mins >= min_duration_minutes:
                free_slots.append(FreeSlotOut(start_time=cursor, end_time=s, duration_minutes=mins))
        cursor = max(cursor, e)

    if window_end > cursor:
        mins = int((window_end - cursor).total_seconds() // 60)
        if mins >= min_duration_minutes:
            free_slots.append(FreeSlotOut(start_time=cursor, end_time=window_end, duration_minutes=mins))

    return free_slots
