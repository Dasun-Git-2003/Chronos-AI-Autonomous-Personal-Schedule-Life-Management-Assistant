"""Live Google Calendar API v3 synchronization with incremental syncToken and sanitization (MongoDB)."""

from datetime import UTC, datetime, timedelta

import httpx
from pymongo.database import Database

from app.core.security import sanitize_untrusted_text
from app.database.mongo import Doc, new_id, utcnow
from app.integrations.google_oauth import get_valid_google_access_token

GCAL_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"


def _parse_google_dt(dt_obj: dict) -> tuple[datetime, bool]:
    if "dateTime" in dt_obj:
        parsed = datetime.fromisoformat(dt_obj["dateTime"].replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=UTC)
        return parsed.astimezone(UTC), False
    d_str = dt_obj["date"]
    parsed_date = datetime.fromisoformat(f"{d_str}T00:00:00+00:00")
    return parsed_date, True


def pull_google_calendar_events(db: Database, user: Doc, account: Doc) -> dict:
    """Pull primary calendar events incrementally and upsert by external_event_id."""
    access_token = get_valid_google_access_token(db, account)
    params: dict[str, str] = {"singleEvents": "true", "maxResults": "100"}
    if account.get("sync_token"):
        params["syncToken"] = account["sync_token"]
    else:
        now = datetime.now(UTC)
        params["timeMin"] = (now - timedelta(days=7)).isoformat()
        params["timeMax"] = (now + timedelta(days=60)).isoformat()

    with httpx.Client(timeout=15.0) as client:
        resp = client.get(
            GCAL_EVENTS_URL,
            headers={"Authorization": f"Bearer {access_token}"},
            params=params,
        )
        if resp.status_code == 410 and account.get("sync_token"):
            account["sync_token"] = None
            db["integration_accounts"].update_one(
                {"id": account["id"]}, {"$set": {"sync_token": None, "updated_at": utcnow()}}
            )
            return pull_google_calendar_events(db, user, account)
        if resp.status_code != 200:
            raise RuntimeError(f"Google Calendar sync failed ({resp.status_code})")
        payload = resp.json()

    items = payload.get("items", [])
    synced_count = 0
    now = utcnow()
    for item in items:
        ext_id = item.get("id")
        if not ext_id:
            continue
        if item.get("status") == "cancelled":
            db["calendar_events"].delete_one({"user_id": user.id, "external_event_id": ext_id})
            continue

        start_dt, all_day = _parse_google_dt(item.get("start", {}))
        end_dt, _ = _parse_google_dt(item.get("end", {}))
        title = sanitize_untrusted_text(item.get("summary") or "Untitled Event", max_length=240)
        desc = sanitize_untrusted_text(item.get("description"), max_length=1500)
        location = sanitize_untrusted_text(item.get("location"), max_length=240) or None

        existing = db["calendar_events"].find_one({"user_id": user.id, "external_event_id": ext_id})
        if existing:
            db["calendar_events"].update_one(
                {"id": existing["id"]},
                {
                    "$set": {
                        "title": title,
                        "description": desc,
                        "start_time": start_dt,
                        "end_time": end_dt,
                        "all_day": all_day,
                        "location": location,
                        "sync_status": "synced",
                        "updated_at": now,
                    }
                },
            )
        else:
            cid = new_id()
            db["calendar_events"].insert_one(
                {
                    "_id": cid,
                    "id": cid,
                    "user_id": user.id,
                    "title": title,
                    "description": desc,
                    "start_time": start_dt,
                    "end_time": end_dt,
                    "all_day": all_day,
                    "location": location,
                    "source": "google",
                    "external_event_id": ext_id,
                    "recurrence_rule": None,
                    "sync_status": "synced",
                    "category": None,
                    "created_at": now,
                    "updated_at": now,
                }
            )
        synced_count += 1

    if payload.get("nextSyncToken"):
        db["integration_accounts"].update_one(
            {"id": account["id"]},
            {"$set": {"sync_token": payload["nextSyncToken"], "updated_at": utcnow()}},
        )
    return {"provider": "google", "synced_count": synced_count, "status": "synced"}
