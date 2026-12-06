"""Google OAuth 2.0 flow with PKCE, encrypted token storage, and automatic refresh (MongoDB)."""

import base64
import hashlib
import secrets
from datetime import timedelta
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException, status
from pymongo.database import Database

from app.core.config import get_settings
from app.core.security import create_access_token, decrypt_secret, encrypt_secret
from app.database.mongo import Doc, ensure_utc, new_id, to_doc, utcnow
from app.services.auth_service import authenticate_or_create_user

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"
GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke"

BASE_SCOPES = [
    "openid",
    "email",
    "profile",
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/gmail.send",
]
CALENDAR_WRITE_SCOPE = "https://www.googleapis.com/auth/calendar.events"


def generate_pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def build_google_authorize_url(
    state: str, code_challenge: str, include_calendar_write: bool = False
) -> str:
    settings = get_settings()
    scopes = list(BASE_SCOPES)
    if include_calendar_write:
        scopes.append(CALENDAR_WRITE_SCOPE)
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": " ".join(scopes),
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


def store_google_tokens(
    db: Database,
    user: Doc,
    access_token: str,
    refresh_token: str | None,
    expires_in: int,
    scopes: str,
    external_email: str | None = None,
) -> Doc:
    now = utcnow()
    expiry = now + timedelta(seconds=max(60, expires_in))
    account = db["integration_accounts"].find_one({"user_id": user.id, "provider": "google"})
    if account is None:
        aid = new_id()
        doc = {
            "_id": aid,
            "id": aid,
            "user_id": user.id,
            "provider": "google",
            "encrypted_access_token": encrypt_secret(access_token),
            "encrypted_refresh_token": encrypt_secret(refresh_token or ""),
            "token_expiry": expiry,
            "granted_scopes": scopes,
            "connection_status": "connected",
            "sync_token": None,
            "external_email": external_email or user.email,
            "created_at": now,
            "updated_at": now,
        }
        db["integration_accounts"].insert_one(doc)
        return to_doc(doc)  # type: ignore[return-value]

    updates: dict = {
        "encrypted_access_token": encrypt_secret(access_token),
        "token_expiry": expiry,
        "granted_scopes": scopes,
        "connection_status": "connected",
        "updated_at": now,
    }
    if refresh_token:
        updates["encrypted_refresh_token"] = encrypt_secret(refresh_token)
    if external_email:
        updates["external_email"] = external_email
    db["integration_accounts"].update_one({"id": account["id"]}, {"$set": updates})
    return to_doc(db["integration_accounts"].find_one({"id": account["id"]}))  # type: ignore[return-value]


def exchange_code_and_provision_user(
    db: Database,
    code: str,
    code_verifier: str | None = None,
    user_id_override: str | None = None,
) -> tuple[Doc, str]:
    settings = get_settings()
    data = {
        "code": code,
        "client_id": settings.GOOGLE_CLIENT_ID,
        "client_secret": settings.GOOGLE_CLIENT_SECRET,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "grant_type": "authorization_code",
    }
    if code_verifier:
        data["code_verifier"] = code_verifier

    with httpx.Client(timeout=15.0) as client:
        token_resp = client.post(GOOGLE_TOKEN_URL, data=data)
        if token_resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to exchange Google OAuth authorization code",
            )
        token_json = token_resp.json()
        access_token = token_json["access_token"]
        refresh_token = token_json.get("refresh_token")
        expires_in = int(token_json.get("expires_in", 3600))
        scopes = token_json.get("scope", " ".join(BASE_SCOPES))

        info_resp = client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if info_resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to fetch Google user profile",
            )
        profile = info_resp.json()

    if user_id_override:
        user = to_doc(db["users"].find_one({"id": user_id_override}))
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        jwt_token = create_access_token(subject=user.id, extra_claims={"email": user.email})
    else:
        user, jwt_token = authenticate_or_create_user(
            db=db,
            email=profile["email"],
            full_name=profile.get("name") or profile["email"].split("@")[0],
            profile_image=profile.get("picture"),
        )

    store_google_tokens(
        db=db,
        user=user,
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=expires_in,
        scopes=scopes,
        external_email=profile.get("email"),
    )
    return user, jwt_token


def get_valid_google_access_token(db: Database, account: Doc) -> str:
    """Return a non-expired access token, refreshing via Google OAuth if expired."""
    now = utcnow()
    expiry = ensure_utc(account.get("token_expiry"))

    if expiry and expiry > now + timedelta(minutes=3) and account.get("encrypted_access_token"):
        return decrypt_secret(account["encrypted_access_token"])

    refresh_token = decrypt_secret(account.get("encrypted_refresh_token", ""))
    if not refresh_token:
        raise ValueError("Google refresh token missing; reconnection required")

    settings = get_settings()
    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            GOOGLE_TOKEN_URL,
            data={
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
        )
        if resp.status_code != 200:
            db["integration_accounts"].update_one(
                {"id": account["id"]},
                {"$set": {"connection_status": "expired", "updated_at": now}},
            )
            raise ValueError("Google token refresh failed")
        payload = resp.json()

    new_access = payload["access_token"]
    expires_in = int(payload.get("expires_in", 3600))
    new_enc = encrypt_secret(new_access)
    new_exp = now + timedelta(seconds=expires_in)
    db["integration_accounts"].update_one(
        {"id": account["id"]},
        {
            "$set": {
                "encrypted_access_token": new_enc,
                "token_expiry": new_exp,
                "connection_status": "connected",
                "updated_at": now,
            }
        },
    )
    account["encrypted_access_token"] = new_enc
    account["token_expiry"] = new_exp
    account["connection_status"] = "connected"
    return new_access


def disconnect_google_account(db: Database, user_id: str) -> None:
    account = db["integration_accounts"].find_one({"user_id": user_id, "provider": "google"})
    if not account:
        return
    if account.get("encrypted_access_token"):
        try:
            token = decrypt_secret(account["encrypted_access_token"])
            with httpx.Client(timeout=5.0) as client:
                client.post(GOOGLE_REVOKE_URL, params={"token": token})
        except Exception:
            pass
    db["integration_accounts"].update_one(
        {"id": account["id"]},
        {
            "$set": {
                "encrypted_access_token": "",
                "encrypted_refresh_token": "",
                "connection_status": "disconnected",
                "sync_token": None,
                "updated_at": utcnow(),
            }
        },
    )
