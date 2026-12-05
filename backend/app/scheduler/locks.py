"""Database-backed distributed lock and job execution logging for the dedicated scheduler."""

import socket
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import SchedulerJobRun, SchedulerLock

INSTANCE_ID = f"{socket.gethostname()}"


def acquire_job_lock(db: Session, lock_name: str, ttl_seconds: int = 300) -> bool:
    """Acquire or renew an expired DB lock to prevent duplicate scheduler runs across restarts."""
    now = datetime.now(timezone.utc)
    lock = db.scalar(select(SchedulerLock).where(SchedulerLock.lock_name == lock_name))
    if lock is None:
        lock = SchedulerLock(
            lock_name=lock_name,
            owner_id=INSTANCE_ID,
            acquired_at=now,
            expires_at=now + timedelta(seconds=ttl_seconds),
        )
        db.add(lock)
        try:
            db.commit()
            return True
        except Exception:
            db.rollback()
            return False

    exp = lock.expires_at if lock.expires_at.tzinfo else lock.expires_at.replace(tzinfo=timezone.utc)
    if exp <= now or lock.owner_id == INSTANCE_ID:
        lock.owner_id = INSTANCE_ID
        lock.acquired_at = now
        lock.expires_at = now + timedelta(seconds=ttl_seconds)
        db.commit()
        return True
    return False


def release_job_lock(db: Session, lock_name: str) -> None:
    lock = db.scalar(
        select(SchedulerLock).where(
            SchedulerLock.lock_name == lock_name,
            SchedulerLock.owner_id == INSTANCE_ID,
        )
    )
    if lock:
        db.delete(lock)
        db.commit()


def record_job_run(
    db: Session,
    job_name: str,
    status: str,
    user_id: str | None = None,
    idempotency_key: str | None = None,
    details: str | None = None,
) -> SchedulerJobRun:
    run = SchedulerJobRun(
        job_name=job_name,
        user_id=user_id,
        status=status,
        idempotency_key=idempotency_key,
        details=details,
        finished_at=datetime.now(timezone.utc),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run
