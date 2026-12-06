"""Email rendering, idempotent delivery logging, and mock/Gmail dispatch (MongoDB)."""

import hashlib
import logging
from datetime import date, datetime, timedelta
from pathlib import Path
from uuid import uuid4

from jinja2 import Environment, FileSystemLoader, select_autoescape
from pymongo import DESCENDING
from pymongo.database import Database

from app.core.config import get_settings
from app.database.mongo import Doc, ensure_utc, new_id, to_doc, utcnow
from app.services.calendar_service import find_free_slots, list_calendar_events
from app.services.planning_service import generate_daily_plan, get_daily_plan
from app.services.special_event_service import list_special_events
from app.services.task_service import get_overdue_tasks, get_upcoming_tasks
from app.utils.dates import local_day_bounds_utc, local_today, to_local

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates" / "emails"
_jinja_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)


def make_idempotency_key(email_type: str, user_id: str, scope_key: str) -> str:
    raw = f"{email_type}:{user_id}:{scope_key}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:48]


def _format_local_range(start_iso: str, end_iso: str, tz_name: str) -> str:
    s = to_local(datetime.fromisoformat(start_iso), tz_name)
    e = to_local(datetime.fromisoformat(end_iso), tz_name)
    return f"{s.strftime('%I:%M %p')} – {e.strftime('%I:%M %p')}"


def render_daily_briefing(
    db: Database,
    user: Doc,
    target_date: date | None = None,
    ai_recommendations: list[str] | None = None,
) -> tuple[str, str, str]:
    """Render (subject, html_body, text_body) for the user's daily briefing without fabricating data."""
    settings = get_settings()
    today = target_date or local_today(user.timezone)
    plan = get_daily_plan(db, user.id, today)
    if plan is None:
        plan = generate_daily_plan(db, user.id, user.timezone, today, recommendations=ai_recommendations)

    free_slots = find_free_slots(db, user.id, today, user.timezone, min_duration_minutes=15)
    overdue = get_overdue_tasks(db, user.id)
    upcoming_deadlines = get_upcoming_tasks(db, user.id, days=5)
    special_upcoming = list_special_events(db, user.id, user.timezone, within_days=30, ref_date=today)
    todays_special = [ev for ev in special_upcoming if ev.days_remaining == 0]
    future_special = [ev for ev in special_upcoming if (ev.days_remaining or 0) > 0]

    pending_tasks = list(
        db["tasks"]
        .find({"user_id": user.id, "status": {"$in": ["Pending", "Scheduled", "In Progress"]}})
        .sort([("priority_score", DESCENDING)])
    )
    high_priority = [to_doc(t) for t in pending_tasks if t.get("priority") in ("Critical", "High")][:6]

    schedule_view = [
        {
            "title": b.get("title", ""),
            "block_type": b.get("block_type", "task"),
            "local_time_range": _format_local_range(str(b["start_time"]), str(b["end_time"]), user.timezone),
        }
        for b in (plan.get("generated_schedule") or [])
    ]

    free_view = [
        {
            "local_range": _format_local_range(s.start_time.isoformat(), s.end_time.isoformat(), user.timezone),
            "duration_minutes": s.duration_minutes,
        }
        for s in free_slots[:6]
    ]

    deadlines_view = [
        {
            "title": t.title,
            "deadline_str": to_local(t.deadline, user.timezone).strftime("%b %d, %I:%M %p")
            if t.deadline
            else "",
        }
        for t in upcoming_deadlines[:6]
    ]

    formatted_date = today.strftime("%A, %B %d, %Y")
    subject = f"Your Daily Briefing — {today.strftime('%A, %b %d')} | Chronos AI"

    context = {
        "subject": subject,
        "user_name": user.full_name.split()[0] if user.full_name else user.full_name,
        "formatted_date": formatted_date,
        "timezone": user.timezone,
        "overview": {
            "scheduled_count": len(
                [b for b in (plan.get("generated_schedule") or []) if b.get("block_type") == "task"]
            ),
            "high_priority_count": len(high_priority),
            "overdue_count": len(overdue),
            "free_minutes": sum(s.duration_minutes for s in free_slots),
        },
        "todays_special_events": todays_special,
        "schedule_blocks": schedule_view,
        "high_priority_tasks": high_priority,
        "upcoming_deadlines": deadlines_view,
        "overdue_tasks": overdue[:5],
        "upcoming_special_events": future_special[:6],
        "free_slots": free_view,
        "recommendations": ai_recommendations or plan.get("ai_recommendations") or [],
        "motivational_message": "Small focused blocks compound into extraordinary progress.",
        "dashboard_url": settings.FRONTEND_URL,
    }

    html_body = _jinja_env.get_template("daily_briefing.html").render(**context)
    text_body = _jinja_env.get_template("daily_briefing.txt").render(**context)
    return subject, html_body, text_body


def render_evening_summary(db: Database, user: Doc, target_date: date | None = None) -> tuple[str, str]:
    settings = get_settings()
    today = target_date or local_today(user.timezone)
    start_utc, end_utc = local_day_bounds_utc(today, user.timezone)

    all_tasks = list(db["tasks"].find({"user_id": user.id, "parent_task_id": None}))
    completed_today = [
        to_doc(t)
        for t in all_tasks
        if t.get("status") == "Completed"
        and t.get("completed_at")
        and start_utc <= ensure_utc(t["completed_at"]) < end_utc  # type: ignore[operator]
    ]
    remaining = [
        to_doc(t) for t in all_tasks if t.get("status") in ("Pending", "Scheduled", "In Progress", "Overdue")
    ]
    total = len(completed_today) + len(remaining)
    completion_rate = round((len(completed_today) / total) * 100) if total else 100

    tomorrow = today + timedelta(days=1)
    tm_start, tm_end = local_day_bounds_utc(tomorrow, user.timezone)
    tomorrow_events = list_calendar_events(db, user.id, tm_start, tm_end)
    tomorrow_special = [
        ev
        for ev in list_special_events(db, user.id, user.timezone, within_days=2, ref_date=today)
        if ev.days_remaining == 1
    ]

    recs = []
    if remaining:
        recs.append(f"Consider rescheduling {len(remaining)} unfinished task(s) for tomorrow morning.")
    if completed_today:
        recs.append(f"Solid execution today: {len(completed_today)} task(s) completed.")

    subject = f"Evening Summary — {today.strftime('%A, %b %d')} | Chronos AI"
    html_body = _jinja_env.get_template("evening_summary.html").render(
        user_name=user.full_name.split()[0],
        formatted_date=today.strftime("%A, %B %d, %Y"),
        completion_rate=completion_rate,
        completed_tasks=completed_today,
        remaining_tasks=remaining[:8],
        tomorrow_special_events=tomorrow_special,
        tomorrow_events=tomorrow_events[:6],
        recommendations=recs,
        dashboard_url=settings.FRONTEND_URL,
    )
    return subject, html_body


def render_weekly_report(db: Database, user: Doc, target_date: date | None = None) -> tuple[str, str]:
    settings = get_settings()
    today = target_date or local_today(user.timezone)
    week_start = today - timedelta(days=6)
    all_tasks = list(db["tasks"].find({"user_id": user.id, "parent_task_id": None}))
    completed = [t for t in all_tasks if t.get("status") == "Completed"]
    incomplete = [t for t in all_tasks if t.get("status") not in ("Completed", "Cancelled")]
    total = len(completed) + len(incomplete)
    rate = round((len(completed) / total) * 100) if total else 0

    goals = [to_doc(g) for g in db["goals"].find({"user_id": user.id})]
    upcoming_special = list_special_events(db, user.id, user.timezone, within_days=14, ref_date=today)
    insights = [
        f"You completed {len(completed)} task(s) with an overall completion rate of {rate}%.",
        f"{len(upcoming_special)} special date(s) occur in the upcoming 14 days.",
    ]

    subject = f"Weekly Productivity Report — Week of {today.strftime('%b %d')} | Chronos AI"
    html_body = _jinja_env.get_template("weekly_report.html").render(
        user_name=user.full_name,
        week_range=f"{week_start.strftime('%b %d')} – {today.strftime('%b %d, %Y')}",
        stats={"completion_rate": rate, "completed_count": len(completed), "incomplete_count": len(incomplete)},
        upcoming_special_events=upcoming_special[:8],
        goals=goals[:6],
        insights=insights,
        dashboard_url=settings.FRONTEND_URL,
    )
    return subject, html_body


def send_authorized_email(
    db: Database,
    user: Doc,
    email_type: str,
    subject: str,
    html_body: str,
    text_body: str | None = None,
    idempotency_key: str | None = None,
    force: bool = False,
) -> Doc:
    """Send email strictly to the verified user's email address with idempotency protection."""
    settings = get_settings()
    recipient = user.email
    idem_key = idempotency_key or make_idempotency_key(email_type, user.id, str(uuid4()))

    if not force:
        existing = db["email_logs"].find_one({"user_id": user.id, "idempotency_key": idem_key})
        if existing and existing.get("delivery_status") in ("sent", "mock_sent"):
            return to_doc(existing)  # type: ignore[return-value]

    now = utcnow()
    eid = new_id()
    stored_idem = idem_key if not force else f"{idem_key}-{uuid4().hex[:8]}"
    doc: dict = {
        "_id": eid,
        "id": eid,
        "user_id": user.id,
        "recipient": recipient,
        "subject": subject,
        "email_type": email_type,
        "delivery_status": "queued",
        "idempotency_key": stored_idem,
        "provider_message_id": None,
        "error_message": None,
        "html_body": html_body,
        "sent_at": None,
        "created_at": now,
    }
    db["email_logs"].insert_one(doc)

    if settings.EMAIL_PROVIDER == "mock":
        doc["delivery_status"] = "mock_sent"
        doc["provider_message_id"] = f"mock-{uuid4().hex[:12]}"
        doc["sent_at"] = utcnow()
        logger.info("Mock email recorded: type=%s user=%s subject=%s", email_type, user.id, subject)
    elif settings.EMAIL_PROVIDER == "smtp":
        try:
            from app.integrations.smtp.client import send_via_smtp

            msg_id = send_via_smtp(user, recipient, subject, html_body, text_body or "")
            doc["delivery_status"] = "sent"
            doc["provider_message_id"] = msg_id
            doc["sent_at"] = utcnow()
            logger.info("SMTP email sent: type=%s user=%s msg_id=%s", email_type, user.id, msg_id)
        except Exception as exc:
            doc["delivery_status"] = "failed"
            doc["error_message"] = str(exc)[:500]
            logger.exception("SMTP email delivery failed for user=%s type=%s", user.id, email_type)
    else:
        try:
            from app.integrations.gmail.client import send_via_gmail

            msg_id = send_via_gmail(db, user, recipient, subject, html_body, text_body or "")
            doc["delivery_status"] = "sent"
            doc["provider_message_id"] = msg_id
            doc["sent_at"] = utcnow()
        except Exception as exc:
            doc["delivery_status"] = "failed"
            doc["error_message"] = str(exc)[:500]
            logger.exception("Email delivery failed for user=%s type=%s", user.id, email_type)

    db["email_logs"].update_one(
        {"id": eid},
        {
            "$set": {
                "delivery_status": doc["delivery_status"],
                "provider_message_id": doc["provider_message_id"],
                "error_message": doc["error_message"],
                "sent_at": doc["sent_at"],
            }
        },
    )
    return to_doc(doc)  # type: ignore[return-value]


def send_daily_briefing_for_user(
    db: Database,
    user: Doc,
    target_date: date | None = None,
    force: bool = False,
    ai_recommendations: list[str] | None = None,
) -> Doc:
    today = target_date or local_today(user.timezone)
    idem = make_idempotency_key("daily_briefing", user.id, today.isoformat())
    if not force:
        existing = db["email_logs"].find_one({"user_id": user.id, "idempotency_key": idem})
        if existing and existing.get("delivery_status") in ("sent", "mock_sent"):
            return to_doc(existing)  # type: ignore[return-value]

    subject, html_body, text_body = render_daily_briefing(
        db, user, target_date=today, ai_recommendations=ai_recommendations
    )
    return send_authorized_email(
        db=db,
        user=user,
        email_type="daily_briefing",
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        idempotency_key=idem,
        force=force,
    )


def send_evening_summary_for_user(
    db: Database, user: Doc, target_date: date | None = None, force: bool = False
) -> Doc:
    today = target_date or local_today(user.timezone)
    idem = make_idempotency_key("evening_summary", user.id, today.isoformat())
    subject, html_body = render_evening_summary(db, user, target_date=today)
    return send_authorized_email(
        db=db,
        user=user,
        email_type="evening_summary",
        subject=subject,
        html_body=html_body,
        idempotency_key=idem,
        force=force,
    )


def send_weekly_report_for_user(
    db: Database, user: Doc, target_date: date | None = None, force: bool = False
) -> Doc:
    today = target_date or local_today(user.timezone)
    iso_year, iso_week, _ = today.isocalendar()
    idem = make_idempotency_key("weekly_report", user.id, f"{iso_year}-W{iso_week:02d}")
    subject, html_body = render_weekly_report(db, user, target_date=today)
    return send_authorized_email(
        db=db,
        user=user,
        email_type="weekly_report",
        subject=subject,
        html_body=html_body,
        idempotency_key=idem,
        force=force,
    )
