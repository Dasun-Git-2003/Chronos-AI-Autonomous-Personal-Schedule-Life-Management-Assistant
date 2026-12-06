"""MongoDB (PyMongo) connection management, index initialization, and document helpers."""

from datetime import UTC, date, datetime
from functools import lru_cache
from typing import Any
from uuid import uuid4

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database

from app.core.config import get_settings


class Doc(dict):
    """Attribute-accessible MongoDB document wrapper compatible with Pydantic from_attributes."""

    def __getattr__(self, key: str) -> Any:
        try:
            return self[key]
        except KeyError as exc:
            raise AttributeError(key) from exc

    def __setattr__(self, key: str, value: Any) -> None:
        self[key] = value


def to_doc(raw: dict[str, Any] | None) -> Doc | None:
    if raw is None:
        return None
    cleaned = dict(raw)
    if "id" not in cleaned and "_id" in cleaned:
        cleaned["id"] = str(cleaned["_id"])
    return Doc(cleaned)


def to_docs(items: list[dict[str, Any]]) -> list[Doc]:
    return [to_doc(item) for item in items if item is not None]  # type: ignore[misc]


def new_id() -> str:
    return str(uuid4())


def utcnow() -> datetime:
    return datetime.now(UTC)


def ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def encode_date(val: date | str | None) -> str | None:
    if val is None:
        return None
    return val.isoformat() if isinstance(val, date) else str(val)


@lru_cache
def get_mongo_client() -> MongoClient:
    settings = get_settings()
    if settings.MONGODB_URI and settings.APP_ENV != "test":
        return MongoClient(
            settings.MONGODB_URI,
            tz_aware=True,
            serverSelectionTimeoutMS=20000,
        )
    import mongomock

    return mongomock.MongoClient(tz_aware=True)


def get_mongo_db() -> Database:
    settings = get_settings()
    return get_mongo_client()[settings.MONGODB_DB_NAME]


def ensure_mongo_indexes(db: Database) -> None:
    """Create unique and query indexes idempotently on all Chronos AI collections."""
    db["users"].create_index([("email", ASCENDING)], unique=True)
    db["users"].create_index([("id", ASCENDING)], unique=True)

    db["user_preferences"].create_index([("user_id", ASCENDING)], unique=True)
    db["categories"].create_index([("user_id", ASCENDING), ("name", ASCENDING)], unique=True)

    db["tasks"].create_index([("id", ASCENDING)], unique=True)
    db["tasks"].create_index([("user_id", ASCENDING), ("status", ASCENDING)])
    db["tasks"].create_index([("user_id", ASCENDING), ("parent_task_id", ASCENDING)])
    db["task_dependencies"].create_index(
        [("task_id", ASCENDING), ("depends_on_task_id", ASCENDING)], unique=True
    )

    db["calendar_events"].create_index([("id", ASCENDING)], unique=True)
    db["calendar_events"].create_index([("user_id", ASCENDING), ("start_time", ASCENDING)])
    db["calendar_events"].create_index([("user_id", ASCENDING), ("external_event_id", ASCENDING)])

    db["special_events"].create_index([("id", ASCENDING)], unique=True)
    db["special_events"].create_index([("user_id", ASCENDING), ("event_type", ASCENDING)])

    db["contacts"].create_index([("id", ASCENDING)], unique=True)
    db["contacts"].create_index([("user_id", ASCENDING), ("name", ASCENDING)])

    db["goals"].create_index([("id", ASCENDING)], unique=True)
    db["goals"].create_index([("user_id", ASCENDING)])

    db["reminders"].create_index([("id", ASCENDING)], unique=True)
    db["reminders"].create_index([("user_id", ASCENDING), ("occurrence_key", ASCENDING)], unique=True)

    db["notifications"].create_index([("id", ASCENDING)], unique=True)
    db["notifications"].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])

    db["daily_plans"].create_index([("id", ASCENDING)], unique=True)
    db["daily_plans"].create_index([("user_id", ASCENDING), ("plan_date", ASCENDING)], unique=True)

    db["user_memories"].create_index([("id", ASCENDING)], unique=True)
    db["user_memories"].create_index(
        [("user_id", ASCENDING), ("memory_type", ASCENDING), ("memory_key", ASCENDING)]
    )

    db["conversations"].create_index([("id", ASCENDING)], unique=True)
    db["conversations"].create_index([("user_id", ASCENDING), ("updated_at", DESCENDING)])

    db["conversation_messages"].create_index([("id", ASCENDING)], unique=True)
    db["conversation_messages"].create_index(
        [("conversation_id", ASCENDING), ("created_at", ASCENDING)]
    )

    db["email_logs"].create_index([("id", ASCENDING)], unique=True)
    db["email_logs"].create_index([("user_id", ASCENDING), ("idempotency_key", ASCENDING)], unique=True)

    db["agent_execution_logs"].create_index([("user_id", ASCENDING), ("execution_id", ASCENDING)])
    db["integration_accounts"].create_index(
        [("user_id", ASCENDING), ("provider", ASCENDING)], unique=True
    )
    db["scheduler_locks"].create_index([("lock_name", ASCENDING)], unique=True)
    db["scheduler_job_runs"].create_index([("job_name", ASCENDING)])
