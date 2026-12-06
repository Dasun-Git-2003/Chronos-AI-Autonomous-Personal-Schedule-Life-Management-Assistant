"""Google Calendar integration (mock mode + live Google Calendar API v3, MongoDB)."""

from datetime import timedelta

from pymongo.database import Database

from app.core.config import get_settings
from app.database.mongo import Doc, new_id, to_doc, utcnow


def sync_user_calendar(db: Database, user: Doc) -> dict:
    """Synchronize calendar events for user (respects CALENDAR_PROVIDER=mock|google)."""
    settings = get_settings()
    if settings.CALENDAR_PROVIDER == "mock":
        existing = db["calendar_events"].find_one({"user_id": user.id, "source": "google_mock"})
        if not existing:
            now = utcnow().replace(minute=0, second=0, microsecond=0)
            start_dt = now + timedelta(hours=2)
            cid = new_id()
            db["calendar_events"].insert_one(
                {
                    "_id": cid,
                    "id": cid,
                    "user_id": user.id,
                    "title": "Weekly Engineering Sync (Mock Google Calendar)",
                    "description": "Synced from mock Google Calendar provider.",
                    "start_time": start_dt,
                    "end_time": start_dt + timedelta(minutes=45),
                    "all_day": False,
                    "location": None,
                    "source": "google_mock",
                    "external_event_id": f"mock-gcal-{user.id[:8]}",
                    "recurrence_rule": None,
                    "sync_status": "synced",
                    "category": "Work",
                    "created_at": now,
                    "updated_at": now,
                }
            )
            return {"provider": "mock", "synced_count": 1}
        return {"provider": "mock", "synced_count": 0}

    account = to_doc(
        db["integration_accounts"].find_one(
            {"user_id": user.id, "provider": "google", "connection_status": "connected"}
        )
    )
    if not account:
        return {"provider": "google", "synced_count": 0, "status": "disconnected"}

    from app.integrations.google_calendar.live_sync import pull_google_calendar_events

    return pull_google_calendar_events(db, user, account)
