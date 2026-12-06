"""Database-backed distributed lock and job execution logging for the dedicated scheduler (MongoDB)."""

import socket
from datetime import timedelta

from pymongo.database import Database

from app.database.mongo import ensure_utc, new_id, utcnow

INSTANCE_ID = f"{socket.gethostname()}"


def acquire_job_lock(db: Database, lock_name: str, ttl_seconds: int = 300) -> bool:
    """Acquire or renew an expired MongoDB lock to prevent duplicate scheduler runs."""
    now = utcnow()
    expires = now + timedelta(seconds=ttl_seconds)
    lock = db["scheduler_locks"].find_one({"lock_name": lock_name})
    if lock is None:
        try:
            db["scheduler_locks"].insert_one(
                {
                    "_id": lock_name,
                    "lock_name": lock_name,
                    "owner_id": INSTANCE_ID,
                    "acquired_at": now,
                    "expires_at": expires,
                }
            )
            return True
        except Exception:
            return False

    exp = ensure_utc(lock.get("expires_at"))
    if (exp and exp <= now) or lock.get("owner_id") == INSTANCE_ID:
        db["scheduler_locks"].update_one(
            {"lock_name": lock_name},
            {"$set": {"owner_id": INSTANCE_ID, "acquired_at": now, "expires_at": expires}},
        )
        return True
    return False


def release_job_lock(db: Database, lock_name: str) -> None:
    db["scheduler_locks"].delete_one({"lock_name": lock_name, "owner_id": INSTANCE_ID})


def record_job_run(
    db: Database,
    job_name: str,
    status: str,
    user_id: str | None = None,
    idempotency_key: str | None = None,
    details: str | None = None,
) -> dict:
    now = utcnow()
    rid = new_id()
    doc = {
        "_id": rid,
        "id": rid,
        "job_name": job_name,
        "user_id": user_id,
        "status": status,
        "idempotency_key": idempotency_key,
        "details": details,
        "started_at": now,
        "finished_at": now,
    }
    db["scheduler_job_runs"].insert_one(doc)
    return doc
