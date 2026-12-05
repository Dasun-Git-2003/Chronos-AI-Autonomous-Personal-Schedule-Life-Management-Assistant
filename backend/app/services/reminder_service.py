"""Reminder generation, quiet-hours enforcement, duplicate prevention, and notification dispatch."""

from datetime import date, datetime, time, timedelta, timezone
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import CalendarEvent, Notification, Reminder, SpecialEvent, Task, User, UserPreference
from app.schemas.domain import ReminderCreate, ReminderUpdate
from app.services.email_service import send_authorized_email
from app.services.special_event_service import enrich_special_event
from app.utils.dates import calculate_reminder_dates, get_zone, local_today, parse_hhmm, to_local


def is_in_quiet_hours(now_utc: datetime, tz_name: str, pref: UserPreference | None) -> bool:
    if not pref:
        return False
    local_t = to_local(now_utc, tz_name).time()
    q_start = parse_hhmm(pref.quiet_hours_start)
    q_end = parse_hhmm(pref.quiet_hours_end)
    if q_start <= q_end:
        return q_start <= local_t < q_end
    # Crosses midnight (e.g., 22:30 -> 06:00)
    return local_t >= q_start or local_t < q_end


def create_reminder(db: Session, user_id: str, payload: ReminderCreate) -> Reminder:
    occ_key = f"manual:{user_id}:{uuid4().hex[:12]}"
    rem = Reminder(
        user_id=user_id,
        title=payload.title,
        task_id=payload.task_id,
        special_event_id=payload.special_event_id,
        calendar_event_id=payload.calendar_event_id,
        reminder_time=payload.reminder_time,
        notification_channel=payload.notification_channel,
        is_urgent=payload.is_urgent,
        occurrence_key=occ_key,
        status="pending",
    )
    db.add(rem)
    db.commit()
    db.refresh(rem)
    return rem


def list_reminders(db: Session, user_id: str) -> list[Reminder]:
    return list(
        db.scalars(
            select(Reminder)
            .where(Reminder.user_id == user_id)
            .order_by(Reminder.reminder_time.asc())
        ).all()
    )


def update_reminder(db: Session, user_id: str, reminder_id: str, payload: ReminderUpdate) -> Reminder:
    rem = db.scalar(
        select(Reminder).where(Reminder.id == reminder_id, Reminder.user_id == user_id)
    )
    if not rem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(rem, k, v)
    db.commit()
    db.refresh(rem)
    return rem


def delete_reminder(db: Session, user_id: str, reminder_id: str) -> None:
    rem = db.scalar(
        select(Reminder).where(Reminder.id == reminder_id, Reminder.user_id == user_id)
    )
    if not rem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found")
    db.delete(rem)
    db.commit()


def generate_due_reminders_for_user(
    db: Session,
    user: User,
    reference_date: date | None = None,
    now_utc: datetime | None = None,
) -> list[Reminder]:
    """
    Scan special events, deadlines, overdue tasks, and upcoming meetings to create
    idempotent due reminders without duplicates.
    """
    ref_now = now_utc or datetime.now(timezone.utc)
    today = reference_date or local_today(user.timezone, now_utc=ref_now)
    zone = get_zone(user.timezone)
    created: list[Reminder] = []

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
        exists = db.scalar(
            select(Reminder).where(
                Reminder.user_id == user.id,
                Reminder.occurrence_key == occurrence_key,
            )
        )
        if exists:
            return
        rem = Reminder(
            user_id=user.id,
            task_id=task_id,
            special_event_id=special_event_id,
            calendar_event_id=calendar_event_id,
            title=title,
            reminder_time=rem_time,
            notification_channel=channel,
            status="pending",
            occurrence_key=occurrence_key,
            is_urgent=is_urgent,
        )
        db.add(rem)
        db.flush()
        created.append(rem)

    # 1. Special events (birthdays, anniversaries)
    special_events = db.scalars(
        select(SpecialEvent).where(
            SpecialEvent.user_id == user.id,
            SpecialEvent.notification_enabled.is_(True),
        )
    ).all()
    for ev in special_events:
        enriched = enrich_special_event(ev, user.timezone, ref_date=today)
        if not enriched.next_occurrence:
            continue
        for days_before, rem_date in calculate_reminder_dates(
            enriched.next_occurrence, ev.reminder_days
        ):
            if rem_date == today:
                occ_key = f"special:{ev.id}:{enriched.next_occurrence.isoformat()}:{days_before}d"
                label = (
                    f"Today is {ev.title}!"
                    if days_before == 0
                    else f"{ev.title} is in {days_before} day(s)"
                )
                rem_dt = datetime.combine(today, time(8, 0), tzinfo=zone).astimezone(timezone.utc)
                _ensure_reminder(
                    occurrence_key=occ_key,
                    title=label,
                    rem_time=rem_dt,
                    channel="in_app",
                    special_event_id=ev.id,
                    is_urgent=(days_before <= 1),
                )

    # 2. Task deadlines within 24h & overdue tasks
    tasks = db.scalars(
        select(Task).where(
            Task.user_id == user.id,
            Task.status.in_(["Pending", "Scheduled", "In Progress", "Overdue"]),
        )
    ).all()
    for t in tasks:
        if t.status == "Overdue":
            _ensure_reminder(
                occurrence_key=f"task-overdue:{t.id}:{today.isoformat()}",
                title=f"Overdue task: {t.title}",
                rem_time=ref_now,
                channel="in_app",
                task_id=t.id,
                is_urgent=True,
            )
        elif t.deadline:
            dl = t.deadline if t.deadline.tzinfo else t.deadline.replace(tzinfo=timezone.utc)
            if ref_now <= dl <= ref_now + timedelta(hours=24):
                _ensure_reminder(
                    occurrence_key=f"task-deadline:{t.id}:{today.isoformat()}",
                    title=f"Upcoming deadline: {t.title}",
                    rem_time=ref_now,
                    channel="in_app",
                    task_id=t.id,
                    is_urgent=(dl <= ref_now + timedelta(hours=4)),
                )

    # 3. Upcoming calendar events in next 60 minutes
    cal_events = db.scalars(
        select(CalendarEvent).where(
            CalendarEvent.user_id == user.id,
            CalendarEvent.start_time >= ref_now,
            CalendarEvent.start_time <= ref_now + timedelta(minutes=60),
        )
    ).all()
    for ce in cal_events:
        _ensure_reminder(
            occurrence_key=f"cal-upcoming:{ce.id}:{today.isoformat()}",
            title=f"Upcoming meeting: {ce.title}",
            rem_time=ref_now,
            channel="in_app",
            calendar_event_id=ce.id,
            is_urgent=True,
        )

    db.commit()
    return created


def dispatch_due_reminders(db: Session, user: User, now_utc: datetime | None = None) -> int:
    """Deliver pending reminders due on or before now_utc, respecting quiet hours."""
    ref_now = now_utc or datetime.now(timezone.utc)
    pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    quiet = is_in_quiet_hours(ref_now, user.timezone, pref)

    pending = db.scalars(
        select(Reminder).where(
            Reminder.user_id == user.id,
            Reminder.status.in_(["pending", "retry"]),
            Reminder.reminder_time <= ref_now,
        )
    ).all()

    sent_count = 0
    for rem in pending:
        if quiet and not rem.is_urgent:
            continue
        try:
            if rem.notification_channel == "email":
                send_authorized_email(
                    db=db,
                    user=user,
                    email_type="reminder",
                    subject=f"Reminder: {rem.title} | Chronos AI",
                    html_body=f"<p>{rem.title}</p>",
                    idempotency_key=f"rem-email:{rem.occurrence_key}",
                )
            elif rem.notification_channel == "telegram":
                from app.integrations.telegram.client import send_telegram_message

                send_telegram_message(f"Chronos AI Reminder: {rem.title}")

            # Always record in-app notification for visibility
            db.add(
                Notification(
                    user_id=user.id,
                    title=rem.title,
                    message=f"Scheduled reminder ({rem.notification_channel})",
                    notification_type="reminder",
                    priority="high" if rem.is_urgent else "normal",
                )
            )
            rem.status = "sent"
            rem.sent_at = ref_now
            sent_count += 1
        except Exception as exc:
            rem.retry_count += 1
            rem.status = "failed" if rem.retry_count >= 3 else "retry"
            rem.error_message = str(exc)[:300]

    db.commit()
    return sent_count
