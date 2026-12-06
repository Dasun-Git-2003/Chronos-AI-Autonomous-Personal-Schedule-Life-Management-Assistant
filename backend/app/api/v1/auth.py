"""Authentication endpoints: register, login, Google OAuth 2.0, dev-login, logout, me (MongoDB)."""

import secrets

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pymongo.database import Database

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.database.mongo import Doc
from app.database.session import get_db
from app.schemas.auth import (
    AuthTokenResponse,
    DevLoginRequest,
    LoginRequest,
    RegisterRequest,
    UserOut,
)
from app.services.auth_service import authenticate_or_create_user, login_user, register_user

router = APIRouter(prefix="/auth", tags=["Authentication"])

_OAUTH_STATE_STORE: dict[str, dict] = {}


def _set_session_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key="chronos_session",
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.APP_ENV == "production",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response, db: Database = Depends(get_db)):
    user, token = register_user(
        db=db,
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        timezone_name=payload.timezone,
    )
    _set_session_cookie(response, token)
    return AuthTokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=AuthTokenResponse)
def login(payload: LoginRequest, response: Response, db: Database = Depends(get_db)):
    user, token = login_user(db=db, email=payload.email, password=payload.password)
    _set_session_cookie(response, token)
    return AuthTokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/dev-login", response_model=AuthTokenResponse)
def dev_login(payload: DevLoginRequest, response: Response, db: Database = Depends(get_db)):
    settings = get_settings()
    if not settings.ENABLE_DEV_AUTH:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Development login is disabled in this environment",
        )
    user, token = authenticate_or_create_user(
        db=db,
        email=payload.email,
        full_name=payload.full_name,
        timezone_name=payload.timezone or settings.DEFAULT_TIMEZONE,
        role=payload.role,
    )
    _set_session_cookie(response, token)
    return AuthTokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/google")
def google_oauth_start(include_calendar_write: bool = False):
    settings = get_settings()
    state = secrets.token_urlsafe(32)
    from app.integrations.google_oauth import build_google_authorize_url, generate_pkce_pair

    verifier, challenge = generate_pkce_pair()
    _OAUTH_STATE_STORE[state] = {"flow": "login", "code_verifier": verifier}
    if not settings.GOOGLE_CLIENT_ID:
        return {
            "mode": "mock",
            "authorization_url": None,
            "state": state,
            "message": "GOOGLE_CLIENT_ID is not configured. Sign in with email/password or Demo Workspace.",
        }
    return {
        "mode": "google",
        "authorization_url": build_google_authorize_url(
            state, challenge, include_calendar_write=include_calendar_write
        ),
        "state": state,
    }


@router.get("/google/callback")
def google_oauth_callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: Database = Depends(get_db),
):
    if error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Google OAuth error: {error}")
    if not state or state not in _OAUTH_STATE_STORE:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid OAuth state")
    state_data = _OAUTH_STATE_STORE.pop(state, {})
    if not code:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing OAuth code")

    settings = get_settings()
    if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth credentials are not configured on this server",
        )
    from app.integrations.google_oauth import exchange_code_and_provision_user

    user, token = exchange_code_and_provision_user(
        db,
        code,
        code_verifier=state_data.get("code_verifier"),
        user_id_override=state_data.get("user_id"),
    )
    return AuthTokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("chronos_session")
    return {"status": "logged_out"}


@router.get("/me", response_model=UserOut)
def get_me(current_user: Doc = Depends(get_current_user)):
    return UserOut.model_validate(current_user)
