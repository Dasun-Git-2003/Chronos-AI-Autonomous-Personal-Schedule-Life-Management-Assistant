"""Validated tool functions shared by Chronos AI specialized agents (MongoDB)."""

from datetime import UTC, date, datetime
from typing import Any

from pymongo.database import Database

from app.database.mongo import Doc, ensure_utc
from app.schemas.domain import CalendarEventCreate, CalendarEventUpdate
from app.schemas.special_event import SpecialEventCreate, SpecialEventUpdate
from app.schemas.task import TaskCreate, TaskUpdate
from app.services import calendar_service, special_event_service, task_service
from app.utils.dates import (
    calculate_age,
    calculate_anniversary_year,
    calculate_next_occurrence,
)

# ---------------- Calendar Tools ----------------

def get_calendar_events(
    db: Database, user_id: str, start: datetime | None = None, end: datetime | None = None
) -> list[dict[str, Any]]:
    events = calendar_service.list_calendar_events(db, user_id, start, end)
    return [
        {
            "id": e["id"],
            "title": e["title"],
            "start_time": ensure_utc(e["start_time"]).isoformat(),  # type: ignore[union-attr]
            "end_time": ensure_utc(e["end_time"]).isoformat(),  # type: ignore[union-attr]
            "all_day": e.get("all_day", False),
            "source": e.get("source", "internal"),
        }
        for e in events
    ]


def get_event_details(db: Database, user_id: str, event_id: str) -> dict[str, Any] | None:
    ev = db["calendar_events"].find_one({"id": event_id, "user_id": user_id})
    if not ev:
        return None
    return {
        "id": ev["id"],
        "title": ev["title"],
        "description": ev.get("description"),
        "start_time": ensure_utc(ev["start_time"]).isoformat(),  # type: ignore[union-attr]
        "end_time": ensure_utc(ev["end_time"]).isoformat(),  # type: ignore[union-attr]
        "location": ev.get("location"),
        "source": ev.get("source", "internal"),
    }


def find_available_slots(
    db: Database, user_id: str, target_date: date, tz_name: str, min_duration: int = 30
) -> list[dict[str, Any]]:
    slots = calendar_service.find_free_slots(db, user_id, target_date, tz_name, min_duration)
    return [
        {
            "start_time": s.start_time.isoformat(),
            "end_time": s.end_time.isoformat(),
            "duration_minutes": s.duration_minutes,
        }
        for s in slots
    ]


def detect_calendar_conflicts(db: Database, user_id: str) -> list[dict[str, str]]:
    events = calendar_service.list_calendar_events(db, user_id)
    return calendar_service.detect_conflicts(
        [(e["start_time"], e["end_time"], e["title"]) for e in events if not e.get("all_day")]
    )


def create_calendar_event(db: Database, user_id: str, **kwargs) -> dict[str, Any]:
    payload = CalendarEventCreate(**kwargs)
    ev = calendar_service.create_calendar_event(db, user_id, payload)
    return {"id": ev["id"], "title": ev["title"], "start_time": ensure_utc(ev["start_time"]).isoformat()}  # type: ignore[union-attr]


def update_calendar_event(db: Database, user_id: str, event_id: str, **kwargs) -> dict[str, Any]:
    payload = CalendarEventUpdate(**kwargs)
    ev = calendar_service.update_calendar_event(db, user_id, event_id, payload)
    return {"id": ev["id"], "title": ev["title"], "start_time": ensure_utc(ev["start_time"]).isoformat()}  # type: ignore[union-attr]


def delete_calendar_event(db: Database, user_id: str, event_id: str) -> dict[str, Any]:
    calendar_service.delete_calendar_event(db, user_id, event_id)
    return {"deleted": True, "event_id": event_id}


def synchronize_calendar(db: Database, user: Doc) -> dict[str, Any]:
    from app.integrations.google_calendar.client import sync_user_calendar

    return sync_user_calendar(db, user)


# ---------------- Task Tools ----------------

def create_task(db: Database, user_id: str, **kwargs) -> dict[str, Any]:
    payload = TaskCreate(**kwargs)
    out = task_service.create_task(db, user_id, payload)
    return out.model_dump(mode="json")


def get_tasks(db: Database, user_id: str, status: str | None = None) -> list[dict[str, Any]]:
    return [t.model_dump(mode="json") for t in task_service.list_tasks(db, user_id, status_filter=status)]


def get_pending_tasks(db: Database, user_id: str) -> list[dict[str, Any]]:
    return [
        t.model_dump(mode="json")
        for t in task_service.list_tasks(db, user_id)
        if t.status in ("Pending", "Scheduled", "In Progress")
    ]


def get_overdue_tasks(db: Database, user_id: str) -> list[dict[str, Any]]:
    return [t.model_dump(mode="json") for t in task_service.get_overdue_tasks(db, user_id)]


def update_task(db: Database, user_id: str, task_id: str, **kwargs) -> dict[str, Any]:
    payload = TaskUpdate(**kwargs)
    return task_service.update_task(db, user_id, task_id, payload).model_dump(mode="json")


def delete_task(db: Database, user_id: str, task_id: str) -> dict[str, Any]:
    task_service.delete_task(db, user_id, task_id)
    return {"deleted": True, "task_id": task_id}


def complete_task(
    db: Database, user_id: str, task_id: str, actual_duration_minutes: int | None = None
) -> dict[str, Any]:
    return task_service.complete_task(db, user_id, task_id, actual_duration_minutes).model_dump(mode="json")


def create_subtask(
    db: Database, user_id: str, parent_task_id: str, title: str, estimated_duration_minutes: int = 30
) -> dict[str, Any]:
    payload = TaskCreate(
        title=title,
        parent_task_id=parent_task_id,
        estimated_duration_minutes=estimated_duration_minutes,
    )
    return task_service.create_task(db, user_id, payload).model_dump(mode="json")


def get_task_dependencies(db: Database, user_id: str, task_id: str) -> list[str]:
    t = db["tasks"].find_one({"id": task_id, "user_id": user_id})
    if not t:
        return []
    return [d["depends_on_task_id"] for d in db["task_dependencies"].find({"task_id": task_id})]


# ---------------- Special Dates Tools ----------------

def create_special_event(db: Database, user_id: str, tz_name: str, **kwargs) -> dict[str, Any]:
    payload = SpecialEventCreate(**kwargs)
    return special_event_service.create_special_event(db, user_id, tz_name, payload).model_dump(mode="json")


def update_special_event(
    db: Database, user_id: str, event_id: str, tz_name: str, **kwargs
) -> dict[str, Any]:
    payload = SpecialEventUpdate(**kwargs)
    return special_event_service.update_special_event(
        db, user_id, event_id, tz_name, payload
    ).model_dump(mode="json")


def delete_special_event(db: Database, user_id: str, event_id: str) -> dict[str, Any]:
    special_event_service.delete_special_event(db, user_id, event_id)
    return {"deleted": True, "event_id": event_id}


def get_upcoming_birthdays(
    db: Database, user_id: str, tz_name: str, days: int = 30
) -> list[dict[str, Any]]:
    return [
        e.model_dump(mode="json")
        for e in special_event_service.list_special_events(
            db, user_id, tz_name, event_type="birthday", within_days=days
        )
    ]


def get_upcoming_anniversaries(
    db: Database, user_id: str, tz_name: str, days: int = 30
) -> list[dict[str, Any]]:
    events = special_event_service.list_special_events(db, user_id, tz_name, within_days=days)
    return [e.model_dump(mode="json") for e in events if "anniversary" in e.event_type.lower()]


def get_upcoming_special_events(
    db: Database, user_id: str, tz_name: str, days: int = 30
) -> list[dict[str, Any]]:
    return [
        e.model_dump(mode="json")
        for e in special_event_service.list_special_events(db, user_id, tz_name, within_days=days)
    ]


def get_due_reminders(db: Database, user_id: str) -> list[dict[str, Any]]:
    now = datetime.now(UTC)
    rems = db["reminders"].find(
        {
            "user_id": user_id,
            "status": {"$in": ["pending", "retry"]},
            "reminder_time": {"$lte": now},
        }
    )
    return [
        {
            "id": r["id"],
            "title": r["title"],
            "reminder_time": ensure_utc(r["reminder_time"]).isoformat(),  # type: ignore[union-attr]
            "channel": r.get("notification_channel", "in_app"),
        }
        for r in rems
    ]


TOOL_REGISTRY = {
    "get_calendar_events": get_calendar_events,
    "get_event_details": get_event_details,
    "find_available_slots": find_available_slots,
    "detect_calendar_conflicts": detect_calendar_conflicts,
    "create_calendar_event": create_calendar_event,
    "update_calendar_event": update_calendar_event,
    "delete_calendar_event": delete_calendar_event,
    "synchronize_calendar": synchronize_calendar,
    "create_task": create_task,
    "get_tasks": get_tasks,
    "get_pending_tasks": get_pending_tasks,
    "get_overdue_tasks": get_overdue_tasks,
    "update_task": update_task,
    "delete_task": delete_task,
    "complete_task": complete_task,
    "create_subtask": create_subtask,
    "get_task_dependencies": get_task_dependencies,
    "create_special_event": create_special_event,
    "update_special_event": update_special_event,
    "delete_special_event": delete_special_event,
    "get_upcoming_birthdays": get_upcoming_birthdays,
    "get_upcoming_anniversaries": get_upcoming_anniversaries,
    "get_upcoming_special_events": get_upcoming_special_events,
    "calculate_next_occurrence": calculate_next_occurrence,
    "calculate_age": calculate_age,
    "calculate_anniversary_year": calculate_anniversary_year,
    "get_due_reminders": get_due_reminders,
}
