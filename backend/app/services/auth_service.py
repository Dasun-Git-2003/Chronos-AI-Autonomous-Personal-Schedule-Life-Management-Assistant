"""Authentication, user provisioning, and default category/preference initialization (MongoDB)."""

from fastapi import HTTPException, status
from pymongo.database import Database

from app.core.security import create_access_token, hash_password, verify_password
from app.database.mongo import Doc, new_id, to_doc, utcnow
from app.models.task import DEFAULT_CATEGORIES


def ensure_user_defaults(db: Database, user: Doc) -> None:
    """Create default preferences and categories if they do not exist for the user."""
    now = utcnow()
    pref = db["user_preferences"].find_one({"user_id": user.id})
    if pref is None:
        pref_id = new_id()
        db["user_preferences"].insert_one(
            {
                "_id": pref_id,
                "id": pref_id,
                "user_id": user.id,
                "wake_up_time": "06:00",
                "sleep_time": "22:30",
                "working_hours_start": "09:00",
                "working_hours_end": "18:00",
                "preferred_study_time": "evening",
                "default_task_duration": 45,
                "break_duration": 15,
                "daily_email_enabled": True,
                "daily_email_time": "06:00",
                "evening_email_enabled": False,
                "evening_email_time": "21:00",
                "weekly_report_enabled": True,
                "weekly_report_time": "sunday 19:00",
                "quiet_hours_start": "22:30",
                "quiet_hours_end": "06:00",
                "calendar_write_enabled": False,
                "telegram_enabled": False,
                "theme": "dark",
                "created_at": now,
                "updated_at": now,
            }
        )

    existing_cats = {
        doc["name"] for doc in db["categories"].find({"user_id": user.id}, {"name": 1})
    }
    for cat in DEFAULT_CATEGORIES:
        if cat["name"] not in existing_cats:
            cat_id = new_id()
            db["categories"].insert_one(
                {
                    "_id": cat_id,
                    "id": cat_id,
                    "user_id": user.id,
                    "name": cat["name"],
                    "color": cat["color"],
                    "icon": cat["icon"],
                }
            )


def authenticate_or_create_user(
    db: Database,
    email: str,
    full_name: str,
    timezone_name: str = "Asia/Colombo",
    profile_image: str | None = None,
) -> tuple[Doc, str]:
    """Fetch existing user by email or create a new active user with defaults."""
    normalized_email = email.strip().lower()
    raw = db["users"].find_one({"email": normalized_email})
    now = utcnow()
    if raw is None:
        uid = new_id()
        doc = {
            "_id": uid,
            "id": uid,
            "email": normalized_email,
            "full_name": full_name,
            "password_hash": None,
            "timezone": timezone_name,
            "profile_image": profile_image,
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }
        db["users"].insert_one(doc)
        user = to_doc(doc)
    else:
        updates: dict = {}
        if full_name and raw.get("full_name") != full_name:
            updates["full_name"] = full_name
        if profile_image and raw.get("profile_image") != profile_image:
            updates["profile_image"] = profile_image
        if updates:
            updates["updated_at"] = now
            db["users"].update_one({"id": raw["id"]}, {"$set": updates})
            raw.update(updates)
        user = to_doc(raw)

    assert user is not None
    ensure_user_defaults(db, user)
    token = create_access_token(subject=user.id, extra_claims={"email": user.email})
    return user, token


def register_user(
    db: Database,
    full_name: str,
    email: str,
    password: str,
    timezone_name: str = "Asia/Colombo",
) -> tuple[Doc, str]:
    """Create a new password-authenticated user account with default preferences & categories."""
    normalized_email = email.strip().lower()
    existing = db["users"].find_one({"email": normalized_email})
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please sign in instead.",
        )

    now = utcnow()
    uid = new_id()
    doc = {
        "_id": uid,
        "id": uid,
        "email": normalized_email,
        "full_name": full_name.strip(),
        "password_hash": hash_password(password),
        "timezone": timezone_name,
        "profile_image": None,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    db["users"].insert_one(doc)
    user = to_doc(doc)
    assert user is not None

    ensure_user_defaults(db, user)
    token = create_access_token(subject=user.id, extra_claims={"email": user.email})
    return user, token


def login_user(db: Database, email: str, password: str) -> tuple[Doc, str]:
    """Authenticate an existing user by email and password."""
    normalized_email = email.strip().lower()
    raw = db["users"].find_one({"email": normalized_email})
    if raw is None or not raw.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not raw.get("password_hash"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This account does not have a password set. Sign in with Google or Demo Access.",
        )
    if not verify_password(password, raw.get("password_hash")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    user = to_doc(raw)
    assert user is not None
    ensure_user_defaults(db, user)
    token = create_access_token(subject=user.id, extra_claims={"email": user.email})
    return user, token
