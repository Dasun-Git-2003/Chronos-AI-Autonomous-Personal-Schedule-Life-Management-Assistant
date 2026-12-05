"""Google Calendar integration (mock mode + live Google Calendar API v3)."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import CalendarEvent, IntegrationAccount, User


def sync_user_calendar(db: Session, user: User) -> dict:
    """Synchronize calendar events for user (respects CALENDAR_PROVIDER=mock|google)."""
    settings = get_settings()
    if settings.CALENDAR_PROVIDER == "mock":
        # Seed one deterministic mock synced meeting if none exist from google_mock
        existing = db.scalar(
            select(CalendarEvent).where(
                CalendarEvent.user_id == user.id,
                CalendarEvent.source == "google_mock",
            )
        )
        if not existing:
            now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
            start_dt = now + timedelta(hours=2)
            db.add(
                CalendarEvent(
                    user_id=user.id,
                    title="Weekly Engineering Sync (Mock Google Calendar)",
                    description="Synced from mock Google Calendar provider.",
                    start_time=start_dt,
                    end_time=start_dt + timedelta(minutes=45),
                    source="google_mock",
                    external_event_id=f"mock-gcal-{user.id[:8]}",
                    sync_status="synced",
                    category="Work",
                )
            )
            db.commit()
            return {"provider": "mock", "synced_count": 1}
        return {"provider": "mock", "synced_count": 0}

    # Live Google Calendar sync (Phase 3)
    account = db.scalar(
        select(IntegrationAccount).where(
            IntegrationAccount.user_id == user.id,
            IntegrationAccount.provider == "google",
            IntegrationAccount.connection_status == "connected",
        )
    )
    if not account:
        return {"provider": "google", "synced_count": 0, "status": "disconnected"}

    from app.integrations.google_calendar.live_sync import pull_google_calendar_events

    return pull_google_calendar_events(db, user, account)
