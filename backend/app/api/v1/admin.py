"""Administrator user management and platform analytics endpoints (MongoDB)."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pymongo import DESCENDING
from pymongo.database import Database

from app.api.deps import get_current_admin
from app.database.mongo import Doc, utcnow
from app.database.session import get_db
from app.schemas.auth import (
    AdminAnalyticsOut,
    AdminDomainMetric,
    AdminTopUserOut,
    AdminUserSummaryOut,
    AdminUserUpdateRequest,
)

router = APIRouter(prefix="/admin", tags=["Admin"])

_USER_OWNED_COLLECTIONS = (
    "user_preferences",
    "categories",
    "tasks",
    "calendar_events",
    "special_events",
    "contacts",
    "goals",
    "reminders",
    "notifications",
    "user_memories",
    "email_logs",
    "integration_accounts",
    "daily_plans",
    "conversations",
    "conversation_messages",
    "agent_execution_logs",
)


def _count_by_user(db: Database, collection_name: str, extra_match: dict | None = None) -> dict[str, int]:
    counts: dict[str, int] = {}
    cursor = db[collection_name].find(extra_match or {}, {"user_id": 1})
    for row in cursor:
        uid = row.get("user_id")
        if uid:
            counts[uid] = counts.get(uid, 0) + 1
    return counts


@router.get("/users", response_model=list[AdminUserSummaryOut])
def list_admin_users(
    search: str | None = None,
    role: Literal["user", "admin"] | None = None,
    status_filter: Literal["active", "inactive"] | None = None,
    _admin: Doc = Depends(get_current_admin),
    db: Database = Depends(get_db),
):
    users = list(db["users"].find({}).sort([("created_at", DESCENDING)]))
    tasks_counts = _count_by_user(db, "tasks")
    completed_tasks_counts = _count_by_user(db, "tasks", {"status": "Completed"})
    goals_counts = _count_by_user(db, "goals")
    special_counts = _count_by_user(db, "special_events")
    memories_counts = _count_by_user(db, "user_memories")

    q = (search or "").strip().lower()
    results: list[AdminUserSummaryOut] = []
    for raw in users:
        uid = str(raw.get("id") or raw.get("_id"))
        u_role = raw.get("role") if raw.get("role") in ("user", "admin") else "user"
        u_active = bool(raw.get("is_active", True))

        if role and u_role != role:
            continue
        if status_filter == "active" and not u_active:
            continue
        if status_filter == "inactive" and u_active:
            continue
        if q:
            hay = f"{raw.get('full_name', '')} {raw.get('email', '')}".lower()
            if q not in hay:
                continue

        results.append(
            AdminUserSummaryOut(
                id=uid,
                full_name=raw.get("full_name", ""),
                email=raw["email"],
                timezone=raw.get("timezone", "Asia/Colombo"),
                role=u_role,
                is_active=u_active,
                created_at=raw["created_at"],
                tasks_count=tasks_counts.get(uid, 0),
                completed_tasks_count=completed_tasks_counts.get(uid, 0),
                goals_count=goals_counts.get(uid, 0),
                special_events_count=special_counts.get(uid, 0),
                memories_count=memories_counts.get(uid, 0),
            )
        )
    return results


@router.patch("/users/{user_id}", response_model=AdminUserSummaryOut)
def update_admin_user(
    user_id: str,
    payload: AdminUserUpdateRequest,
    admin: Doc = Depends(get_current_admin),
    db: Database = Depends(get_db),
):
    raw = db["users"].find_one({"id": user_id})
    if not raw:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if user_id == admin.id:
        if payload.is_active is False:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Administrators cannot deactivate their own account",
            )
        if payload.role == "user":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Administrators cannot demote their own role",
            )

    updates = payload.model_dump(exclude_unset=True)
    if updates:
        updates["updated_at"] = utcnow()
        db["users"].update_one({"id": user_id}, {"$set": updates})
        raw.update(updates)

    u_role = raw.get("role") if raw.get("role") in ("user", "admin") else "user"
    return AdminUserSummaryOut(
        id=str(raw.get("id") or raw.get("_id")),
        full_name=raw.get("full_name", ""),
        email=raw["email"],
        timezone=raw.get("timezone", "Asia/Colombo"),
        role=u_role,
        is_active=bool(raw.get("is_active", True)),
        created_at=raw["created_at"],
        tasks_count=db["tasks"].count_documents({"user_id": user_id}),
        completed_tasks_count=db["tasks"].count_documents({"user_id": user_id, "status": "Completed"}),
        goals_count=db["goals"].count_documents({"user_id": user_id}),
        special_events_count=db["special_events"].count_documents({"user_id": user_id}),
        memories_count=db["user_memories"].count_documents({"user_id": user_id}),
    )


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_admin_user(
    user_id: str,
    admin: Doc = Depends(get_current_admin),
    db: Database = Depends(get_db),
):
    if user_id == admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot delete their own account",
        )
    res = db["users"].delete_one({"id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    for col in _USER_OWNED_COLLECTIONS:
        db[col].delete_many({"user_id": user_id})
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/analytics", response_model=AdminAnalyticsOut)
def get_admin_analytics(
    _admin: Doc = Depends(get_current_admin),
    db: Database = Depends(get_db),
):
    users = list(db["users"].find({}))
    total_users = len(users)
    active_users = sum(1 for u in users if u.get("is_active", True))
    inactive_users = total_users - active_users
    admin_users = sum(1 for u in users if u.get("role") == "admin")

    all_tasks = list(db["tasks"].find({}, {"user_id": 1, "status": 1}))
    total_tasks = len(all_tasks)
    status_buckets: dict[str, int] = {}
    user_task_totals: dict[str, int] = {}
    user_task_completed: dict[str, int] = {}

    for t in all_tasks:
        st = t.get("status") or "Pending"
        status_buckets[st] = status_buckets.get(st, 0) + 1
        uid = t.get("user_id")
        if uid:
            user_task_totals[uid] = user_task_totals.get(uid, 0) + 1
            if st == "Completed":
                user_task_completed[uid] = user_task_completed.get(uid, 0) + 1

    completed_tasks = status_buckets.get("Completed", 0)
    pending_tasks = status_buckets.get("Pending", 0) + status_buckets.get("Scheduled", 0) + status_buckets.get("In Progress", 0)
    overdue_tasks = status_buckets.get("Overdue", 0)
    completion_rate = round((completed_tasks / total_tasks) * 100, 1) if total_tasks else 0.0

    total_goals = db["goals"].count_documents({})
    completed_goals = db["goals"].count_documents({"status": "completed"})
    total_special_events = db["special_events"].count_documents({})
    total_reminders = db["reminders"].count_documents({})
    total_emails_sent = db["email_logs"].count_documents({})
    total_memories = db["user_memories"].count_documents({})
    connected_google = db["integration_accounts"].count_documents(
        {"provider": "google", "connection_status": "connected"}
    )

    tasks_by_status = [
        AdminDomainMetric(domain=st, count=cnt)
        for st, cnt in sorted(status_buckets.items(), key=lambda item: -item[1])
    ]

    activity_by_domain = [
        AdminDomainMetric(domain="Tasks", count=total_tasks),
        AdminDomainMetric(domain="Goals", count=total_goals),
        AdminDomainMetric(domain="Special Dates", count=total_special_events),
        AdminDomainMetric(domain="Reminders", count=total_reminders),
        AdminDomainMetric(domain="Memories", count=total_memories),
        AdminDomainMetric(domain="Emails", count=total_emails_sent),
    ]

    top_users: list[AdminTopUserOut] = []
    for raw in users:
        uid = str(raw.get("id") or raw.get("_id"))
        t_cnt = user_task_totals.get(uid, 0)
        c_cnt = user_task_completed.get(uid, 0)
        rate = round((c_cnt / t_cnt) * 100, 1) if t_cnt else 0.0
        u_role = raw.get("role") if raw.get("role") in ("user", "admin") else "user"
        top_users.append(
            AdminTopUserOut(
                id=uid,
                full_name=raw.get("full_name", ""),
                email=raw["email"],
                role=u_role,
                tasks_count=t_cnt,
                completed_tasks_count=c_cnt,
                completion_rate=rate,
            )
        )
    top_users.sort(key=lambda u: (-u.tasks_count, -u.completion_rate, u.full_name))

    return AdminAnalyticsOut(
        total_users=total_users,
        active_users=active_users,
        inactive_users=inactive_users,
        admin_users=admin_users,
        total_tasks=total_tasks,
        completed_tasks=completed_tasks,
        pending_tasks=pending_tasks,
        overdue_tasks=overdue_tasks,
        task_completion_rate=completion_rate,
        total_goals=total_goals,
        completed_goals=completed_goals,
        total_special_events=total_special_events,
        total_reminders=total_reminders,
        total_emails_sent=total_emails_sent,
        total_memories=total_memories,
        connected_google_accounts=connected_google,
        tasks_by_status=tasks_by_status,
        activity_by_domain=activity_by_domain,
        top_users=top_users[:8],
    )
