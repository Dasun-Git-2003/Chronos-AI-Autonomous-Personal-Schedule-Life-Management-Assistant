"""User settings, preferences, integrations, data export, and account deletion endpoints."""

from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models import (
    CalendarEvent,
    Contact,
    Goal,
    IntegrationAccount,
    SpecialEvent,
    Task,
    User,
    UserMemory,
    UserPreference,
)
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_user_defaults(db, current_user)
    pref = db.scalar(select(UserPreference).where(UserPreference.user_id == current_user.id))
    return SettingsOut(
        user=UserOut.model_validate(current_user),
        preferences=UserPreferenceOut.model_validate(pref),
    )


@router.patch("/settings", response_model=SettingsOut)
def update_settings_endpoint(
    payload: SettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_user_defaults(db, current_user)
    pref = db.scalar(select(UserPreference).where(UserPreference.user_id == current_user.id))
    data = payload.model_dump(exclude_unset=True)

    if "full_name" in data:
        current_user.full_name = data.pop("full_name")
    if "timezone" in data:
        tz = data.pop("timezone")
        try:
            ZoneInfo(tz)
        except ZoneInfoNotFoundError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid timezone") from exc
        current_user.timezone = tz

    for key, value in data.items():
        if hasattr(pref, key):
            setattr(pref, key, value)

    db.commit()
    db.refresh(current_user)
    db.refresh(pref)
    return SettingsOut(
        user=UserOut.model_validate(current_user),
        preferences=UserPreferenceOut.model_validate(pref),
    )


@router.get("/integrations", response_model=list[IntegrationStatusOut])
def list_integrations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    accounts = db.scalars(
        select(IntegrationAccount).where(IntegrationAccount.user_id == current_user.id)
    ).all()
    if not accounts:
        return [
            IntegrationStatusOut(
                provider="google",
                connection_status="disconnected",
                granted_scopes=[],
                external_email=None,
                token_expiry=None,
            )
        ]
    return [
        IntegrationStatusOut(
            provider=acc.provider,
            connection_status=acc.connection_status,
            granted_scopes=[s for s in acc.granted_scopes.split() if s],
            external_email=acc.external_email,
            token_expiry=acc.token_expiry,
        )
        for acc in accounts
    ]


@router.post("/integrations/google/connect")
def connect_google_integration(
    include_calendar_write: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.core.config import get_settings
    from app.integrations.google_oauth import (
        BASE_SCOPES,
        build_google_authorize_url,
        generate_pkce_pair,
        store_google_tokens,
    )
    import secrets
    from app.api.v1.auth import _OAUTH_STATE_STORE

    settings = get_settings()
    if not settings.GOOGLE_CLIENT_ID:
        # Mock mode connection so local integration UI works without Google Cloud credentials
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.integrations.google_oauth import disconnect_google_account

    disconnect_google_account(db, current_user.id)
    return {"provider": "google", "connection_status": "disconnected"}


@router.get("/settings/export")
def export_user_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tasks = db.scalars(select(Task).where(Task.user_id == current_user.id)).all()
    special_events = db.scalars(select(SpecialEvent).where(SpecialEvent.user_id == current_user.id)).all()
    calendar_events = db.scalars(select(CalendarEvent).where(CalendarEvent.user_id == current_user.id)).all()
    contacts = db.scalars(select(Contact).where(Contact.user_id == current_user.id)).all()
    goals = db.scalars(select(Goal).where(Goal.user_id == current_user.id)).all()
    memories = db.scalars(select(UserMemory).where(UserMemory.user_id == current_user.id)).all()

    return {
        "user": UserOut.model_validate(current_user).model_dump(mode="json"),
        "tasks": [{"id": t.id, "title": t.title, "status": t.status, "priority": t.priority} for t in tasks],
        "special_events": [
            {"id": e.id, "title": e.title, "event_type": e.event_type, "event_date": e.event_date}
            for e in special_events
        ],
        "calendar_events": [
            {"id": c.id, "title": c.title, "start_time": c.start_time.isoformat(), "end_time": c.end_time.isoformat()}
            for c in calendar_events
        ],
        "contacts": [{"id": c.id, "name": c.name, "relationship": c.relationship} for c in contacts],
        "goals": [{"id": g.id, "title": g.title, "progress": g.progress, "status": g.status} for g in goals],
        "memories": [{"id": m.id, "key": m.memory_key, "value": m.memory_value} for m in memories],
    }


@router.delete("/settings/account", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.delete(current_user)
    db.commit()
    return None
