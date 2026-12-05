"""Live Google Calendar API v3 synchronization with incremental syncToken and prompt sanitization."""

from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import sanitize_untrusted_text
from app.integrations.google_oauth import get_valid_google_access_token
from app.models import CalendarEvent, IntegrationAccount, User

GCAL_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"


def _parse_google_dt(dt_obj: dict) -> tuple[datetime, bool]:
    if "dateTime" in dt_obj:
        parsed = datetime.fromisoformat(dt_obj["dateTime"].replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc), False
    d_str = dt_obj["date"]
    parsed_date = datetime.fromisoformat(f"{d_str}T00:00:00+00:00")
    return parsed_date, True


def pull_google_calendar_events(db: Session, user: User, account: IntegrationAccount) -> dict:
    """Pull primary calendar events incrementally and upsert by external_event_id."""
    access_token = get_valid_google_access_token(db, account)
    params: dict[str, str] = {"singleEvents": "true", "maxResults": "100"}
    if account.sync_token:
        params["syncToken"] = account.sync_token
    else:
        now = datetime.now(timezone.utc)
        params["timeMin"] = (now - timedelta(days=7)).isoformat()
        params["timeMax"] = (now + timedelta(days=60)).isoformat()

    with httpx.Client(timeout=15.0) as client:
        resp = client.get(
            GCAL_EVENTS_URL,
            headers={"Authorization": f"Bearer {access_token}"},
            params=params,
        )
        if resp.status_code == 410 and account.sync_token:
            # Expired sync token: clear and re-sync window
            account.sync_token = None
            db.commit()
            return pull_google_calendar_events(db, user, account)
        if resp.status_code != 200:
            raise RuntimeError(f"Google Calendar sync failed ({resp.status_code})")
        payload = resp.json()

    items = payload.get("items", [])
    synced_count = 0
    for item in items:
        ext_id = item.get("id")
        if not ext_id:
            continue
        if item.get("status") == "cancelled":
            existing = db.scalar(
                select(CalendarEvent).where(
                    CalendarEvent.user_id == user.id,
                    CalendarEvent.external_event_id == ext_id,
                )
            )
            if existing:
                db.delete(existing)
            continue

        start_dt, all_day = _parse_google_dt(item.get("start", {}))
        end_dt, _ = _parse_google_dt(item.get("end", {}))
        title = sanitize_untrusted_text(item.get("summary") or "Untitled Event", max_length=240)
        desc = sanitize_untrusted_text(item.get("description"), max_length=1500)
        location = sanitize_untrusted_text(item.get("location"), max_length=240) or None

        existing = db.scalar(
            select(CalendarEvent).where(
                CalendarEvent.user_id == user.id,
                CalendarEvent.external_event_id == ext_id,
            )
        )
        if existing:
            existing.title = title
            existing.description = desc
            existing.start_time = start_dt
            existing.end_time = end_dt
            existing.all_day = all_day
            existing.location = location
            existing.sync_status = "synced"
        else:
            db.add(
                CalendarEvent(
                    user_id=user.id,
                    title=title,
                    description=desc,
                    start_time=start_dt,
                    end_time=end_dt,
                    all_day=all_day,
                    location=location,
                    source="google",
                    external_event_id=ext_id,
                    sync_status="synced",
                )
            )
        synced_count += 1

    if payload.get("nextSyncToken"):
        account.sync_token = payload["nextSyncToken"]
    db.commit()
    return {"provider": "google", "synced_count": synced_count, "status": "synced"}
