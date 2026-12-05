"""Authentication, user provisioning, and default category/preference initialization."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import create_access_token
from app.models import Category, DEFAULT_CATEGORIES, User, UserPreference


def ensure_user_defaults(db: Session, user: User) -> None:
    """Create default preferences and categories if they do not exist for the user."""
    pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
    if pref is None:
        pref = UserPreference(user_id=user.id)
        db.add(pref)

    existing_cats = set(
        db.scalars(select(Category.name).where(Category.user_id == user.id)).all()
    )
    for cat in DEFAULT_CATEGORIES:
        if cat["name"] not in existing_cats:
            db.add(
                Category(
                    user_id=user.id,
                    name=cat["name"],
                    color=cat["color"],
                    icon=cat["icon"],
                )
            )
    db.commit()


def authenticate_or_create_user(
    db: Session,
    email: str,
    full_name: str,
    timezone_name: str = "Asia/Colombo",
    profile_image: str | None = None,
) -> tuple[User, str]:
    """Fetch existing user by email or create a new active user with defaults."""
    user = db.scalar(select(User).where(User.email == email.lower()))
    if user is None:
        user = User(
            email=email.lower(),
            full_name=full_name,
            timezone=timezone_name,
            profile_image=profile_image,
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    else:
        changed = False
        if full_name and user.full_name != full_name:
            user.full_name = full_name
            changed = True
        if profile_image and user.profile_image != profile_image:
            user.profile_image = profile_image
            changed = True
        if changed:
            db.commit()
            db.refresh(user)

    ensure_user_defaults(db, user)
    token = create_access_token(subject=user.id, extra_claims={"email": user.email})
    return user, token
