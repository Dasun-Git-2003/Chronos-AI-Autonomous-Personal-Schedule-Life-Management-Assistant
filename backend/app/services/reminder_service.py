"""Reminder generation, quiet-hours enforcement, duplicate prevention, and dispatch (MongoDB)."""

from datetime import date, datetime, time, timedelta
from uuid import uuid4

from fastapi import HTTPException, status
from pymongo import ASCENDING
from pymongo.database import Database

from app.database.mongo import Doc, ensure_utc, new_id, to_doc, to_docs, utcnow
from app.services.email_service import send_authorized_email
from app.services.special_event_service import enrich_special_event
from app.utils.dates import calculate_reminder_dates, get_zone, local_today, parse_hhmm, to_local


def is_in_quiet_hours(now_utc: datetime, tz_name: str, pref: dict | Doc | None) -> bool:
    if not pref:
        return False
    local_t = to_local(now_utc, tz_name).time()
    q_start = parse_hhmm(pref["quiet_hours_start"])
    q_end = parse_hhmm(pref["quiet_hours_end"])
    if q_start <= q_end:
        return q_start <= local_t < q_end
    return local_t >= q_start or local_t < q_end


def create_reminder(db: Database, user_id: str, payload) -> Doc:
    now = utcnow()
    rid = new_id()
    doc = {
        "_id": rid,
        "id": rid,
        "user_id": user_id,
        "title": payload.title,
        "task_id": payload.task_id,
        "special_event_id": payload.special_event_id,
        "calendar_event_id": payload.calendar_event_id,
        "reminder_time": ensure_utc(payload.reminder_time),
        "notification_channel": payload.notification_channel,
        "is_urgent": payload.is_urgent,
        "occurrence_key": f"manual:{user_id}:{uuid4().hex[:12]}",
        "status": "pending",
        "sent_at": None,
        "retry_count": 0,
        "error_message": None,
        "created_at": now,
    }
    db["reminders"].insert_one(doc)
    return to_doc(doc)  # type: ignore[return-value]


def list_reminders(db: Database, user_id: str) -> list[Doc]:
    return to_docs(list(db["reminders"].find({"user_id": user_id}).sort([("reminder_time", ASCENDING)])))


def update_reminder(db: Database, user_id: str, reminder_id: str, payload) -> Doc:
    rem = db["reminders"].find_one({"id": reminder_id, "user_id": user_id})
    if not rem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found")
    updates = payload.model_dump(exclude_unset=True)
    if "reminder_time" in updates:
        updates["reminder_time"] = ensure_utc(updates["reminder_time"])
    db["reminders"].update_one({"id": reminder_id, "user_id": user_id}, {"$set": updates})
    return to_doc(db["reminders"].find_one({"id": reminder_id, "user_id": user_id}))  # type: ignore[return-value]


def delete_reminder(db: Database, user_id: str, reminder_id: str) -> None:
    res = db["reminders"].delete_one({"id": reminder_id, "user_id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found")


def generate_due_reminders_for_user(
    db: Database,
    user: Doc,
    reference_date: date | None = None,
    now_utc: datetime | None = None,
) -> list[Doc]:
    """Scan special events, deadlines, overdue tasks, and upcoming meetings idempotently."""
    ref_now = now_utc or utcnow()
    today = reference_date or local_today(user.timezone, now_utc=ref_now)
    zone = get_zone(user.timezone)
    created: list[Doc] = []

    def _ensure_reminder(
        occurrence_key: str,
        title: str,
        rem_time: datetime,
        channel: str = "in_app",
        task_id: str | None = None,
        special_event_id: str | None = None,
        calendar_event_id: str | None = None,
        is_urgent: bool = False,
    ) -> None:
        exists = db["reminders"].find_one({"user_id": user.id, "occurrence_key": occurrence_key})
        if exists:
            return
        rid = new_id()
        doc = {
            "_id": rid,
            "id": rid,
            "user_id": user.id,
            "task_id": task_id,
            "special_event_id": special_event_id,
            "calendar_event_id": calendar_event_id,
            "title": title,
            "reminder_time": ensure_utc(rem_time),
            "notification_channel": channel,
            "status": "pending",
            "occurrence_key": occurrence_key,
            "is_urgent": is_urgent,
            "sent_at": None,
            "retry_count": 0,
            "error_message": None,
            "created_at": utcnow(),
        }
        db["reminders"].insert_one(doc)
        created.append(to_doc(doc))  # type: ignore[arg-type]

    # 1. Special events
    for ev in db["special_events"].find({"user_id": user.id, "notification_enabled": True}):
        enriched = enrich_special_event(ev, user.timezone, ref_date=today)
        if not enriched.next_occurrence:
            continue
        for days_before, rem_date in calculate_reminder_dates(
            enriched.next_occurrence, ev.get("reminder_days")
        ):
            if rem_date == today:
                occ_key = f"special:{ev['id']}:{enriched.next_occurrence.isoformat()}:{days_before}d"
                label = (
                    f"Today is {ev['title']}!"
                    if days_before == 0
                    else f"{ev['title']} is in {days_before} day(s)"
                )
                rem_dt = datetime.combine(today, time(8, 0), tzinfo=zone).astimezone(ref_now.tzinfo or zone)
                _ensure_reminder(
                    occurrence_key=occ_key,
                    title=label,
                    rem_time=rem_dt,
                    channel="in_app",
                    special_event_id=ev["id"],
                    is_urgent=(days_before <= 1),
                )

    # 2. Task deadlines within 24h & overdue tasks
    for t in db["tasks"].find(
        {"user_id": user.id, "status": {"$in": ["Pending", "Scheduled", "In Progress", "Overdue"]}}
    ):
        if t.get("status") == "Overdue":
            _ensure_reminder(
                occurrence_key=f"task-overdue:{t['id']}:{today.isoformat()}",
                title=f"Overdue task: {t['title']}",
                rem_time=ref_now,
                channel="in_app",
                task_id=t["id"],
                is_urgent=True,
            )
        elif t.get("deadline"):
            dl = ensure_utc(t["deadline"])
            if dl and ref_now <= dl <= ref_now + timedelta(hours=24):
                _ensure_reminder(
                    occurrence_key=f"task-deadline:{t['id']}:{today.isoformat()}",
                    title=f"Upcoming deadline: {t['title']}",
                    rem_time=ref_now,
                    channel="in_app",
                    task_id=t["id"],
                    is_urgent=(dl <= ref_now + timedelta(hours=4)),
                )

    # 3. Upcoming calendar events in next 60 minutes
    for ce in db["calendar_events"].find(
        {
            "user_id": user.id,
            "start_time": {"$gte": ref_now, "$lte": ref_now + timedelta(minutes=60)},
        }
    ):
        _ensure_reminder(
            occurrence_key=f"cal-upcoming:{ce['id']}:{today.isoformat()}",
            title=f"Upcoming meeting: {ce['title']}",
            rem_time=ref_now,
            channel="in_app",
            calendar_event_id=ce["id"],
            is_urgent=True,
        )

    return created


def dispatch_due_reminders(db: Database, user: Doc, now_utc: datetime | None = None) -> int:
    """Deliver pending reminders due on or before now_utc, respecting quiet hours."""
    ref_now = now_utc or utcnow()
    pref = db["user_preferences"].find_one({"user_id": user.id})
    quiet = is_in_quiet_hours(ref_now, user.timezone, pref)

    pending = list(
        db["reminders"].find(
            {
                "user_id": user.id,
                "status": {"$in": ["pending", "retry"]},
                "reminder_time": {"$lte": ref_now},
            }
        )
    )

    sent_count = 0
    for rem in pending:
        if quiet and not rem.get("is_urgent"):
            continue
        try:
            channel = rem.get("notification_channel", "in_app")
            if channel == "email":
                send_authorized_email(
                    db=db,
                    user=user,
                    email_type="reminder",
                    subject=f"Reminder: {rem['title']} | Chronos AI",
                    html_body=f"<p>{rem['title']}</p>",
                    idempotency_key=f"rem-email:{rem['occurrence_key']}",
                )
            elif channel == "telegram":
                from app.integrations.telegram.client import send_telegram_message

                send_telegram_message(f"Chronos AI Reminder: {rem['title']}")

            nid = new_id()
            db["notifications"].insert_one(
                {
                    "_id": nid,
                    "id": nid,
                    "user_id": user.id,
                    "title": rem["title"],
                    "message": f"Scheduled reminder ({channel})",
                    "notification_type": "reminder",
                    "priority": "high" if rem.get("is_urgent") else "normal",
                    "is_read": False,
                    "created_at": ref_now,
                }
            )
            db["reminders"].update_one(
                {"id": rem["id"]},
                {"$set": {"status": "sent", "sent_at": ref_now}},
            )
            sent_count += 1
        except Exception as exc:
            retry_count = int(rem.get("retry_count", 0)) + 1
            new_status = "failed" if retry_count >= 3 else "retry"
            db["reminders"].update_one(
                {"id": rem["id"]},
                {
                    "$set": {
                        "retry_count": retry_count,
                        "status": new_status,
                        "error_message": str(exc)[:300],
                    }
                },
            )

    return sent_count
