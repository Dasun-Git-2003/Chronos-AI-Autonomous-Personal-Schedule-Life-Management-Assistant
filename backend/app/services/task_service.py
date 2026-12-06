"""Task CRUD, dependency tracking, status transitions, and query helpers (MongoDB)."""

import re
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from pymongo import DESCENDING
from pymongo.database import Database

from app.database.mongo import ensure_utc, new_id, to_doc, utcnow
from app.schemas.task import CategoryOut, TaskCreate, TaskOut, TaskUpdate
from app.services.priority_service import compute_priority_score
from app.utils.dates import local_day_bounds_utc, local_today


def _build_task_out(
    db: Database,
    raw: dict,
    cat_map: dict[str, CategoryOut],
    subtasks_by_parent: dict[str, list[dict]],
    deps_by_task: dict[str, list[str]],
) -> TaskOut:
    tid = raw["id"]
    cat_id = raw.get("category_id")
    children = [
        _build_task_out(db, child, cat_map, subtasks_by_parent, deps_by_task)
        for child in subtasks_by_parent.get(tid, [])
    ]
    return TaskOut(
        id=tid,
        user_id=raw["user_id"],
        title=raw["title"],
        description=raw.get("description"),
        category_id=cat_id,
        category=cat_map.get(cat_id) if cat_id else None,
        priority=raw.get("priority", "Medium"),
        priority_score=float(raw.get("priority_score", 50.0)),
        status=raw.get("status", "Pending"),
        deadline=ensure_utc(raw.get("deadline")),
        estimated_duration_minutes=int(raw.get("estimated_duration_minutes", 45)),
        actual_duration_minutes=raw.get("actual_duration_minutes"),
        scheduled_start=ensure_utc(raw.get("scheduled_start")),
        scheduled_end=ensure_utc(raw.get("scheduled_end")),
        recurrence_rule=raw.get("recurrence_rule"),
        parent_task_id=raw.get("parent_task_id"),
        completed_at=ensure_utc(raw.get("completed_at")),
        postponed_count=int(raw.get("postponed_count", 0)),
        created_at=ensure_utc(raw["created_at"]) or utcnow(),
        updated_at=ensure_utc(raw["updated_at"]) or utcnow(),
        subtasks=children,
        depends_on_task_ids=deps_by_task.get(tid, []),
    )


def _hydrate_tasks(db: Database, user_id: str, roots: list[dict]) -> list[TaskOut]:
    if not roots:
        return []
    cat_map = {
        c["id"]: CategoryOut.model_validate(to_doc(c))
        for c in db["categories"].find({"user_id": user_id})
    }
    all_user_tasks = list(db["tasks"].find({"user_id": user_id}))
    subtasks_by_parent: dict[str, list[dict]] = {}
    for t in all_user_tasks:
        pid = t.get("parent_task_id")
        if pid:
            subtasks_by_parent.setdefault(pid, []).append(t)

    deps_by_task: dict[str, list[str]] = {}
    task_ids = [t["id"] for t in all_user_tasks]
    if task_ids:
        for dep in db["task_dependencies"].find({"task_id": {"$in": task_ids}}):
            deps_by_task.setdefault(dep["task_id"], []).append(dep["depends_on_task_id"])

    return [_build_task_out(db, t, cat_map, subtasks_by_parent, deps_by_task) for t in roots]


def refresh_overdue_tasks(db: Database, user_id: str, now_utc: datetime | None = None) -> None:
    ref = now_utc or utcnow()
    candidates = db["tasks"].find(
        {
            "user_id": user_id,
            "status": {"$in": ["Pending", "Scheduled", "In Progress"]},
            "deadline": {"$ne": None},
        }
    )
    for t in candidates:
        dl = ensure_utc(t.get("deadline"))
        if dl and dl < ref:
            score, _ = compute_priority_score(
                t.get("priority", "Medium"),
                dl,
                int(t.get("estimated_duration_minutes", 45)),
                "Overdue",
                postponed_count=int(t.get("postponed_count", 0)),
                now_utc=ref,
            )
            db["tasks"].update_one(
                {"id": t["id"]},
                {"$set": {"status": "Overdue", "priority_score": score, "updated_at": ref}},
            )


def create_task(db: Database, user_id: str, payload: TaskCreate) -> TaskOut:
    if payload.category_id:
        cat = db["categories"].find_one({"id": payload.category_id, "user_id": user_id})
        if not cat:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")

    if payload.parent_task_id:
        parent = db["tasks"].find_one({"id": payload.parent_task_id, "user_id": user_id})
        if not parent:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent task not found")

    score, _ = compute_priority_score(
        payload.priority,
        payload.deadline,
        payload.estimated_duration_minutes,
        payload.status,
        dependency_count=len(payload.depends_on_task_ids),
    )
    now = utcnow()
    tid = new_id()
    doc = {
        "_id": tid,
        "id": tid,
        "user_id": user_id,
        "title": payload.title,
        "description": payload.description,
        "category_id": payload.category_id,
        "priority": payload.priority,
        "priority_score": score,
        "status": payload.status,
        "deadline": ensure_utc(payload.deadline),
        "estimated_duration_minutes": payload.estimated_duration_minutes,
        "actual_duration_minutes": None,
        "scheduled_start": ensure_utc(payload.scheduled_start),
        "scheduled_end": ensure_utc(payload.scheduled_end),
        "recurrence_rule": payload.recurrence_rule,
        "parent_task_id": payload.parent_task_id,
        "completed_at": None,
        "postponed_count": 0,
        "created_at": now,
        "updated_at": now,
    }
    db["tasks"].insert_one(doc)

    for dep_id in payload.depends_on_task_ids:
        dep_task = db["tasks"].find_one({"id": dep_id, "user_id": user_id})
        if not dep_task:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail=f"Dependency task {dep_id} not found"
            )
        did = new_id()
        db["task_dependencies"].insert_one(
            {"_id": did, "id": did, "task_id": tid, "depends_on_task_id": dep_id}
        )

    return get_task_by_id(db, user_id, tid)


def list_tasks(
    db: Database,
    user_id: str,
    status_filter: str | None = None,
    priority_filter: str | None = None,
    category_id: str | None = None,
    search: str | None = None,
    include_subtasks: bool = False,
) -> list[TaskOut]:
    refresh_overdue_tasks(db, user_id)
    query: dict = {"user_id": user_id}
    if not include_subtasks:
        query["parent_task_id"] = None
    if status_filter:
        query["status"] = status_filter
    if priority_filter:
        query["priority"] = priority_filter
    if category_id:
        query["category_id"] = category_id
    if search:
        query["title"] = {"$regex": re.escape(search), "$options": "i"}

    roots = list(db["tasks"].find(query).sort([("priority_score", DESCENDING)]))
    return _hydrate_tasks(db, user_id, roots)


def get_task_by_id(db: Database, user_id: str, task_id: str) -> TaskOut:
    raw = db["tasks"].find_one({"id": task_id, "user_id": user_id})
    if not raw:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return _hydrate_tasks(db, user_id, [raw])[0]


def update_task(db: Database, user_id: str, task_id: str, payload: TaskUpdate) -> TaskOut:
    task = db["tasks"].find_one({"id": task_id, "user_id": user_id})
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    data = payload.model_dump(exclude_unset=True)
    if "category_id" in data and data["category_id"] is not None:
        cat = db["categories"].find_one({"id": data["category_id"], "user_id": user_id})
        if not cat:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")

    for dt_field in ("deadline", "scheduled_start", "scheduled_end"):
        if dt_field in data:
            data[dt_field] = ensure_utc(data[dt_field])

    merged = {**task, **data}
    score, _ = compute_priority_score(
        merged.get("priority", "Medium"),
        merged.get("deadline"),
        int(merged.get("estimated_duration_minutes", 45)),
        merged.get("status", "Pending"),
        postponed_count=int(merged.get("postponed_count", 0)),
    )
    data["priority_score"] = score
    data["updated_at"] = utcnow()
    db["tasks"].update_one({"id": task_id, "user_id": user_id}, {"$set": data})
    return get_task_by_id(db, user_id, task_id)


def complete_task(
    db: Database, user_id: str, task_id: str, actual_duration_minutes: int | None = None
) -> TaskOut:
    task = db["tasks"].find_one({"id": task_id, "user_id": user_id})
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    now = utcnow()
    actual = (
        actual_duration_minutes
        if actual_duration_minutes is not None
        else (task.get("actual_duration_minutes") or task.get("estimated_duration_minutes", 45))
    )
    db["tasks"].update_one(
        {"id": task_id, "user_id": user_id},
        {
            "$set": {
                "status": "Completed",
                "completed_at": now,
                "actual_duration_minutes": actual,
                "updated_at": now,
            }
        },
    )
    return get_task_by_id(db, user_id, task_id)


def delete_task(db: Database, user_id: str, task_id: str) -> None:
    res = db["tasks"].delete_one({"id": task_id, "user_id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    db["tasks"].delete_many({"parent_task_id": task_id, "user_id": user_id})
    db["task_dependencies"].delete_many({"$or": [{"task_id": task_id}, {"depends_on_task_id": task_id}]})


def get_today_tasks(db: Database, user_id: str, tz_name: str) -> list[TaskOut]:
    refresh_overdue_tasks(db, user_id)
    today = local_today(tz_name)
    start_utc, end_utc = local_day_bounds_utc(today, tz_name)
    roots = list(
        db["tasks"]
        .find({"user_id": user_id, "parent_task_id": None, "status": {"$ne": "Cancelled"}})
        .sort([("priority_score", DESCENDING)])
    )
    matched: list[dict] = []
    for t in roots:
        st = ensure_utc(t.get("scheduled_start"))
        if st and start_utc <= st < end_utc:
            matched.append(t)
            continue
        dl = ensure_utc(t.get("deadline"))
        if dl and start_utc <= dl < end_utc:
            matched.append(t)
            continue
        if t.get("status") in ("Pending", "In Progress", "Scheduled") and t.get("priority") in ("Critical", "High"):
            matched.append(t)
    return _hydrate_tasks(db, user_id, matched)


def get_overdue_tasks(db: Database, user_id: str) -> list[TaskOut]:
    refresh_overdue_tasks(db, user_id)
    roots = list(db["tasks"].find({"user_id": user_id, "status": "Overdue"}).sort([("deadline", 1)]))
    return _hydrate_tasks(db, user_id, roots)


def get_upcoming_tasks(db: Database, user_id: str, days: int = 7) -> list[TaskOut]:
    refresh_overdue_tasks(db, user_id)
    now = datetime.now(UTC)
    cutoff = now + timedelta(days=days)
    roots = list(
        db["tasks"]
        .find(
            {
                "user_id": user_id,
                "status": {"$nin": ["Completed", "Cancelled"]},
                "deadline": {"$gte": now, "$lte": cutoff},
            }
        )
        .sort([("deadline", 1)])
    )
    return _hydrate_tasks(db, user_id, roots)
