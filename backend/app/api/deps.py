"""FastAPI authentication and authorization dependencies."""

import jwt
from fastapi import Cookie, Depends, Header, HTTPException, status
from pymongo.database import Database

from app.core.security import decode_access_token
from app.database.mongo import Doc, to_doc
from app.database.session import get_db


def get_current_user(
    authorization: str | None = Header(default=None),
    chronos_session: str | None = Cookie(default=None),
    db: Database = Depends(get_db),
) -> Doc:
    token: str | None = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    elif chronos_session:
        token = chronos_session.strip()

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(token)
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token"
        ) from exc

    user = to_doc(db["users"].find_one({"id": user_id, "is_active": True}))
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    if "role" not in user or not user["role"]:
        user["role"] = "user"
    return user


def get_current_admin(current_user: Doc = Depends(get_current_user)) -> Doc:
    if current_user.get("role", "user") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required",
        )
    return current_user
