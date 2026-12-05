"""Scheduled job handlers respecting user timezones, preferences, and idempotency."""

import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import User, UserPreference
from app.scheduler.locks import acquire_job_lock, record_job_run, release_job_lock
from app.services.email_service import (
    send_daily_briefing_for_user,
    send_evening_summary_for_user,
    send_weekly_report_for_user,
)
from app.services.reminder_service import dispatch_due_reminders, generate_due_reminders_for_user
from app.utils.dates import local_today, parse_hhmm, to_local

logger = logging.getLogger(__name__)


def _is_within_schedule_window(
    now_utc: datetime, tz_name: str, target_hhmm: str, window_minutes: int = 20
) -> bool:
    local_now = to_local(now_utc, tz_name)
    target_t = parse_hhmm(target_hhmm)
    target_dt = local_now.replace(hour=target_t.hour, minute=target_t.minute, second=0, microsecond=0)
    delta_mins = (local_now - target_dt).total_seconds() / 60.0
    # Allow catch-up window after target time (e.g. if scheduler restarted slightly after 06:00)
    return 0 <= delta_mins <= window_minutes


def run_reminder_sweep(db: Session, now_utc: datetime | None = None) -> int:
    if not acquire_job_lock(db, "reminder_sweep", ttl_seconds=120):
        return 0
    total_sent = 0
    try:
        ref = now_utc or datetime.now(timezone.utc)
        users = db.scalars(select(User).where(User.is_active.is_(True))).all()
        for user in users:
            generate_due_reminders_for_user(db, user, now_utc=ref)
            sent = dispatch_due_reminders(db, user, now_utc=ref)
            total_sent += sent
        record_job_run(db, "reminder_sweep", "completed", details=f"dispatched={total_sent}")
        return total_sent
    finally:
        release_job_lock(db, "reminder_sweep")


def run_due_email_briefings(
    db: Session,
    now_utc: datetime | None = None,
    catch_up_minutes: int = 180,
) -> dict[str, int]:
    """Check each user's local clock and send due daily, evening, or weekly emails idempotently."""
    if not acquire_job_lock(db, "email_briefings", ttl_seconds=180):
        return {"daily": 0, "evening": 0, "weekly": 0}

    counts = {"daily": 0, "evening": 0, "weekly": 0}
    try:
        ref = now_utc or datetime.now(timezone.utc)
        users = db.scalars(select(User).where(User.is_active.is_(True))).all()
        for user in users:
            pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
            if not pref:
                continue
            today = local_today(user.timezone, now_utc=ref)

            if pref.daily_email_enabled and _is_within_schedule_window(
                ref, user.timezone, pref.daily_email_time, window_minutes=catch_up_minutes
            ):
                log = send_daily_briefing_for_user(db, user, target_date=today)
                if log.delivery_status in ("sent", "mock_sent"):
                    counts["daily"] += 1

            if pref.evening_email_enabled and _is_within_schedule_window(
                ref, user.timezone, pref.evening_email_time, window_minutes=catch_up_minutes
            ):
                log = send_evening_summary_for_user(db, user, target_date=today)
                if log.delivery_status in ("sent", "mock_sent"):
                    counts["evening"] += 1

            local_dt = to_local(ref, user.timezone)
            if pref.weekly_report_enabled and local_dt.strftime("%A").lower() == "sunday":
                parts = pref.weekly_report_time.split()
                hhmm = parts[-1] if parts else "19:00"
                if _is_within_schedule_window(ref, user.timezone, hhmm, window_minutes=catch_up_minutes):
                    log = send_weekly_report_for_user(db, user, target_date=today)
                    if log.delivery_status in ("sent", "mock_sent"):
                        counts["weekly"] += 1

        record_job_run(db, "email_briefings", "completed", details=str(counts))
        return counts
    finally:
        release_job_lock(db, "email_briefings")


def run_calendar_sync_sweep(db: Session) -> int:
    if not acquire_job_lock(db, "calendar_sync", ttl_seconds=180):
        return 0
    synced = 0
    try:
        from app.integrations.google_calendar.client import sync_user_calendar

        users = db.scalars(select(User).where(User.is_active.is_(True))).all()
        for user in users:
            res = sync_user_calendar(db, user)
            synced += res.get("synced_count", 0)
        record_job_run(db, "calendar_sync", "completed", details=f"synced={synced}")
        return synced
    except Exception as exc:
        logger.warning("Calendar sync sweep skipped or failed: %s", exc)
        return 0
    finally:
        release_job_lock(db, "calendar_sync")
