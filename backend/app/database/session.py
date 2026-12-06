"""Database session dependency backed by MongoDB (with optional SQLAlchemy legacy fallback)."""

from collections.abc import Generator
from contextlib import contextmanager

from pymongo.database import Database

from app.database.mongo import ensure_mongo_indexes, get_mongo_db


def get_db() -> Generator[Database, None, None]:
    yield get_mongo_db()


@contextmanager
def SessionLocal() -> Generator[Database, None, None]:
    yield get_mongo_db()


def init_database() -> None:
    import logging

    from app.services.auth_service import ensure_admin_user

    db = get_mongo_db()
    try:
        ensure_mongo_indexes(db)
        ensure_admin_user(db)
    except Exception as exc:
        logging.getLogger(__name__).warning("Deferred MongoDB index initialization: %s", exc)


def check_database_connection() -> bool:
    try:
        db = get_mongo_db()
        res = db.command("ping")
        return bool(res.get("ok"))
    except Exception:
        return False
