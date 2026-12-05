"""Dedicated standalone APScheduler runner process (separate from FastAPI web workers)."""

import logging
import signal
import sys
import time

from apscheduler.schedulers.background import BackgroundScheduler

from app.core.config import get_settings
from app.core.logging import configure_logging
from app.database.base import Base
from app.database.session import SessionLocal, engine
from app.scheduler.jobs import (
    run_calendar_sync_sweep,
    run_due_email_briefings,
    run_reminder_sweep,
)

logger = logging.getLogger(__name__)


def _tick_reminders() -> None:
    with SessionLocal() as db:
        run_reminder_sweep(db)


def _tick_emails() -> None:
    with SessionLocal() as db:
        run_due_email_briefings(db)


def _tick_calendar_sync() -> None:
    with SessionLocal() as db:
        run_calendar_sync_sweep(db)


def main() -> None:
    settings = get_settings()
    configure_logging(settings.LOG_LEVEL)

    if not settings.SCHEDULER_ENABLED:
        logger.info("SCHEDULER_ENABLED=false; exiting scheduler process.")
        return

    if settings.APP_ENV in ("development", "test"):
        Base.metadata.create_all(bind=engine)

    scheduler = BackgroundScheduler(timezone="UTC")
    scheduler.add_job(_tick_reminders, "interval", minutes=15, id="reminder_sweep", max_instances=1)
    scheduler.add_job(_tick_emails, "interval", minutes=5, id="email_briefing_sweep", max_instances=1)
    scheduler.add_job(_tick_calendar_sync, "interval", minutes=30, id="calendar_sync_sweep", max_instances=1)

    running = True

    def _shutdown(signum, _frame):
        nonlocal running
        logger.info("Received signal %s; shutting down Chronos scheduler gracefully...", signum)
        running = False

    signal.signal(signal.SIGINT, _shutdown)
    signal.signal(signal.SIGTERM, _shutdown)

    scheduler.start()
    logger.info("Chronos AI dedicated scheduler started.")

    # Missed-job recovery check on startup
    _tick_reminders()
    _tick_emails()

    try:
        while running:
            time.sleep(1)
    finally:
        scheduler.shutdown(wait=True)
        logger.info("Chronos AI scheduler stopped.")


if __name__ == "__main__":
    main()
    sys.exit(0)
