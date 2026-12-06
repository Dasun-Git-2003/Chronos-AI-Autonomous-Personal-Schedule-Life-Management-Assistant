"""User settings, preferences, integrations, data export, and account deletion endpoints (MongoDB)."""

import secrets
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.database import Database

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.database.mongo import Doc, ensure_utc, to_doc, utcnow
from app.database.session import get_db
from app.schemas.auth import (
    IntegrationStatusOut,
    SettingsOut,
    SettingsUpdate,
    UserOut,
    UserPreferenceOut,
)
from app.services.auth_service import ensure_user_defaults

router = APIRouter(tags=["Settings & Integrations"])


@router.get("/settings", response_model=SettingsOut)
def get_settings_endpoint(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    ensure_user_defaults(db, current_user)
    pref = to_doc(db["user_preferences"].find_one({"user_id": current_user.id}))
    return SettingsOut(
        user=UserOut.model_validate(current_user),
        preferences=UserPreferenceOut.model_validate(pref),
    )


@router.patch("/settings", response_model=SettingsOut)
def update_settings_endpoint(
    payload: SettingsUpdate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    ensure_user_defaults(db, current_user)
    data = payload.model_dump(exclude_unset=True)
    user_updates: dict = {}

    if "full_name" in data:
        user_updates["full_name"] = data.pop("full_name")
    if "timezone" in data:
        tz = data.pop("timezone")
        try:
            ZoneInfo(tz)
        except ZoneInfoNotFoundError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid timezone") from exc
        user_updates["timezone"] = tz

    now = utcnow()
    if user_updates:
        user_updates["updated_at"] = now
        db["users"].update_one({"id": current_user.id}, {"$set": user_updates})
        current_user.update(user_updates)

    if data:
        data["updated_at"] = now
        db["user_preferences"].update_one({"user_id": current_user.id}, {"$set": data})

    fresh_user = to_doc(db["users"].find_one({"id": current_user.id}))
    fresh_pref = to_doc(db["user_preferences"].find_one({"user_id": current_user.id}))
    return SettingsOut(
        user=UserOut.model_validate(fresh_user),
        preferences=UserPreferenceOut.model_validate(fresh_pref),
    )


@router.get("/integrations", response_model=list[IntegrationStatusOut])
def list_integrations(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    settings = get_settings()
    accounts = list(db["integration_accounts"].find({"user_id": current_user.id}))
    statuses = [
        IntegrationStatusOut(
            provider=acc["provider"],
            connection_status=acc["connection_status"],
            granted_scopes=[s for s in acc.get("granted_scopes", "").split() if s],
            external_email=acc.get("external_email"),
            token_expiry=ensure_utc(acc.get("token_expiry")),
        )
        for acc in accounts
    ]
    if not statuses:
        statuses.append(
            IntegrationStatusOut(
                provider="google",
                connection_status="disconnected",
                granted_scopes=[],
                external_email=None,
                token_expiry=None,
            )
        )
    smtp_connected = bool(
        settings.EMAIL_PROVIDER == "smtp" and settings.SMTP_USERNAME and settings.SMTP_PASSWORD
    )
    statuses.append(
        IntegrationStatusOut(
            provider="smtp",
            connection_status="connected" if smtp_connected else "disconnected",
            granted_scopes=["smtp.send"] if smtp_connected else [],
            external_email=settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME or None,
            token_expiry=None,
        )
    )
    return statuses


@router.post("/integrations/google/connect")
def connect_google_integration(
    include_calendar_write: bool = False,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    from app.api.v1.auth import _OAUTH_STATE_STORE
    from app.integrations.google_oauth import (
        BASE_SCOPES,
        build_google_authorize_url,
        generate_pkce_pair,
        store_google_tokens,
    )

    settings = get_settings()
    if not settings.GOOGLE_CLIENT_ID:
        acc = store_google_tokens(
            db=db,
            user=current_user,
            access_token="mock-access-token",
            refresh_token="mock-refresh-token",
            expires_in=3600,
            scopes=" ".join(BASE_SCOPES),
            external_email=current_user.email,
        )
        return {
            "mode": "mock",
            "connection_status": acc.connection_status,
            "authorization_url": None,
        }

    state = secrets.token_urlsafe(32)
    verifier, challenge = generate_pkce_pair()
    _OAUTH_STATE_STORE[state] = {
        "flow": "connect",
        "code_verifier": verifier,
        "user_id": current_user.id,
    }
    return {
        "mode": "google",
        "authorization_url": build_google_authorize_url(
            state, challenge, include_calendar_write=include_calendar_write
        ),
        "state": state,
    }


@router.post("/integrations/google/disconnect")
def disconnect_google_integration(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    from app.integrations.google_oauth import disconnect_google_account

    disconnect_google_account(db, current_user.id)
    return {"provider": "google", "connection_status": "disconnected"}


@router.get("/settings/export")
def export_user_data(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    tasks = list(db["tasks"].find({"user_id": current_user.id}))
    special_events = list(db["special_events"].find({"user_id": current_user.id}))
    calendar_events = list(db["calendar_events"].find({"user_id": current_user.id}))
    contacts = list(db["contacts"].find({"user_id": current_user.id}))
    goals = list(db["goals"].find({"user_id": current_user.id}))
    memories = list(db["user_memories"].find({"user_id": current_user.id}))

    return {
        "user": UserOut.model_validate(current_user).model_dump(mode="json"),
        "tasks": [{"id": t["id"], "title": t["title"], "status": t["status"], "priority": t["priority"]} for t in tasks],
        "special_events": [
            {"id": e["id"], "title": e["title"], "event_type": e["event_type"], "event_date": e["event_date"]}
            for e in special_events
        ],
        "calendar_events": [
            {
                "id": c["id"],
                "title": c["title"],
                "start_time": ensure_utc(c["start_time"]).isoformat(),  # type: ignore[union-attr]
                "end_time": ensure_utc(c["end_time"]).isoformat(),  # type: ignore[union-attr]
            }
            for c in calendar_events
        ],
        "contacts": [{"id": c["id"], "name": c["name"], "relationship": c.get("relationship")} for c in contacts],
        "goals": [{"id": g["id"], "title": g["title"], "progress": g["progress"], "status": g["status"]} for g in goals],
        "memories": [{"id": m["id"], "key": m["memory_key"], "value": m["memory_value"]} for m in memories],
    }


@router.delete("/settings/account", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    uid = current_user.id
    conv_ids = [c["id"] for c in db["conversations"].find({"user_id": uid}, {"id": 1})]
    if conv_ids:
        db["conversation_messages"].delete_many({"conversation_id": {"$in": conv_ids}})
    task_ids = [t["id"] for t in db["tasks"].find({"user_id": uid}, {"id": 1})]
    if task_ids:
        db["task_dependencies"].delete_many({"task_id": {"$in": task_ids}})

    for coll in (
        "user_preferences",
        "categories",
        "tasks",
        "calendar_events",
        "special_events",
        "contacts",
        "goals",
        "reminders",
        "notifications",
        "daily_plans",
        "user_memories",
        "conversations",
        "email_logs",
        "agent_execution_logs",
        "integration_accounts",
    ):
        db[coll].delete_many({"user_id": uid})
    db["users"].delete_one({"id": uid})
    return None
