"""Calendar event CRUD, overlap conflict detection, and deterministic free-slot calculation."""

from datetime import date, datetime, time, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import CalendarEvent, UserPreference
from app.schemas.domain import CalendarEventCreate, CalendarEventUpdate, FreeSlotOut
from app.utils.dates import get_zone, local_day_bounds_utc, parse_hhmm


def create_calendar_event(db: Session, user_id: str, payload: CalendarEventCreate) -> CalendarEvent:
    if payload.end_time <= payload.start_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Event end_time must be after start_time",
        )
    ev = CalendarEvent(user_id=user_id, source="internal", sync_status="local", **payload.model_dump())
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return ev


def list_calendar_events(
    db: Session,
    user_id: str,
    start_dt: datetime | None = None,
    end_dt: datetime | None = None,
) -> list[CalendarEvent]:
    stmt = select(CalendarEvent).where(CalendarEvent.user_id == user_id)
    if start_dt:
        stmt = stmt.where(CalendarEvent.end_time >= start_dt)
    if end_dt:
        stmt = stmt.where(CalendarEvent.start_time <= end_dt)
    stmt = stmt.order_by(CalendarEvent.start_time.asc())
    return list(db.scalars(stmt).all())


def update_calendar_event(
    db: Session, user_id: str, event_id: str, payload: CalendarEventUpdate
) -> CalendarEvent:
    ev = db.scalar(
        select(CalendarEvent).where(CalendarEvent.id == event_id, CalendarEvent.user_id == user_id)
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar event not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(ev, k, v)
    if ev.end_time <= ev.start_time:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="end_time must follow start_time")
    db.commit()
    db.refresh(ev)
    return ev


def delete_calendar_event(db: Session, user_id: str, event_id: str) -> None:
    ev = db.scalar(
        select(CalendarEvent).where(CalendarEvent.id == event_id, CalendarEvent.user_id == user_id)
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar event not found")
    db.delete(ev)
    db.commit()


def detect_conflicts(
    events: list[tuple[datetime, datetime, str]],
) -> list[dict[str, str]]:
    """Detect overlapping intervals in a list of (start, end, title)."""
    normalized = sorted(
        [
            (
                s if s.tzinfo else s.replace(tzinfo=timezone.utc),
                e if e.tzinfo else e.replace(tzinfo=timezone.utc),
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
    db: Session,
    user_id: str,
    target_date: date,
    tz_name: str,
    min_duration_minutes: int = 15,
    respect_working_hours: bool = False,
) -> list[FreeSlotOut]:
    """Deterministically compute open time slots on target_date."""
    pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user_id))
    wake_t = parse_hhmm(pref.wake_up_time) if pref else time(6, 0)
    sleep_t = parse_hhmm(pref.sleep_time) if pref else time(22, 30)
    if respect_working_hours and pref:
        wake_t = parse_hhmm(pref.working_hours_start)
        sleep_t = parse_hhmm(pref.working_hours_end)

    zone = get_zone(tz_name)
    window_start = datetime.combine(target_date, wake_t, tzinfo=zone).astimezone(timezone.utc)
    window_end = datetime.combine(target_date, sleep_t, tzinfo=zone).astimezone(timezone.utc)
    if window_end <= window_start:
        window_end += timedelta(days=1)

    day_start_utc, day_end_utc = local_day_bounds_utc(target_date, tz_name)
    events = list_calendar_events(db, user_id, day_start_utc, day_end_utc)

    busy: list[tuple[datetime, datetime]] = []
    for ev in events:
        if ev.all_day:
            continue
        s = ev.start_time if ev.start_time.tzinfo else ev.start_time.replace(tzinfo=timezone.utc)
        e = ev.end_time if ev.end_time.tzinfo else ev.end_time.replace(tzinfo=timezone.utc)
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
