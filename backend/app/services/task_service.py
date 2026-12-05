"""Task CRUD, dependency tracking, status transitions, and query helpers."""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Category, Task, TaskDependency
from app.schemas.task import TaskCreate, TaskOut, TaskUpdate
from app.services.priority_service import compute_priority_score
from app.utils.dates import local_day_bounds_utc, local_today


def _to_task_out(db: Session, task: Task) -> TaskOut:
    deps = list(
        db.scalars(
            select(TaskDependency.depends_on_task_id).where(TaskDependency.task_id == task.id)
        ).all()
    )
    subtask_outs = [_to_task_out(db, st) for st in task.subtasks]
    return TaskOut(
        id=task.id,
        user_id=task.user_id,
        title=task.title,
        description=task.description,
        category_id=task.category_id,
        category=task.category,
        priority=task.priority,
        priority_score=task.priority_score,
        status=task.status,
        deadline=task.deadline,
        estimated_duration_minutes=task.estimated_duration_minutes,
        actual_duration_minutes=task.actual_duration_minutes,
        scheduled_start=task.scheduled_start,
        scheduled_end=task.scheduled_end,
        recurrence_rule=task.recurrence_rule,
        parent_task_id=task.parent_task_id,
        completed_at=task.completed_at,
        postponed_count=task.postponed_count,
        created_at=task.created_at,
        updated_at=task.updated_at,
        subtasks=subtask_outs,
        depends_on_task_ids=deps,
    )


def refresh_overdue_tasks(db: Session, user_id: str, now_utc: datetime | None = None) -> None:
    ref = now_utc or datetime.now(timezone.utc)
    candidates = db.scalars(
        select(Task).where(
            Task.user_id == user_id,
            Task.status.in_(["Pending", "Scheduled", "In Progress"]),
            Task.deadline.is_not(None),
        )
    ).all()
    changed = False
    for t in candidates:
        dl = t.deadline if t.deadline.tzinfo else t.deadline.replace(tzinfo=timezone.utc)
        if dl < ref:
            t.status = "Overdue"
            t.priority_score, _ = compute_priority_score(
                t.priority, t.deadline, t.estimated_duration_minutes, "Overdue", postponed_count=t.postponed_count, now_utc=ref
            )
            changed = True
    if changed:
        db.commit()


def create_task(db: Session, user_id: str, payload: TaskCreate) -> TaskOut:
    if payload.category_id:
        cat = db.scalar(
            select(Category).where(Category.id == payload.category_id, Category.user_id == user_id)
        )
        if not cat:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")

    if payload.parent_task_id:
        parent = db.scalar(
            select(Task).where(Task.id == payload.parent_task_id, Task.user_id == user_id)
        )
        if not parent:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent task not found")

    score, _ = compute_priority_score(
        payload.priority,
        payload.deadline,
        payload.estimated_duration_minutes,
        payload.status,
        dependency_count=len(payload.depends_on_task_ids),
    )

    task = Task(
        user_id=user_id,
        title=payload.title,
        description=payload.description,
        category_id=payload.category_id,
        priority=payload.priority,
        priority_score=score,
        status=payload.status,
        deadline=payload.deadline,
        estimated_duration_minutes=payload.estimated_duration_minutes,
        scheduled_start=payload.scheduled_start,
        scheduled_end=payload.scheduled_end,
        recurrence_rule=payload.recurrence_rule,
        parent_task_id=payload.parent_task_id,
    )
    db.add(task)
    db.flush()

    for dep_id in payload.depends_on_task_ids:
        dep_task = db.scalar(select(Task).where(Task.id == dep_id, Task.user_id == user_id))
        if not dep_task:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Dependency task {dep_id} not found")
        db.add(TaskDependency(task_id=task.id, depends_on_task_id=dep_id))

    db.commit()
    db.refresh(task)
    return get_task_by_id(db, user_id, task.id)


def list_tasks(
    db: Session,
    user_id: str,
    status_filter: str | None = None,
    priority_filter: str | None = None,
    category_id: str | None = None,
    search: str | None = None,
    include_subtasks: bool = False,
) -> list[TaskOut]:
    refresh_overdue_tasks(db, user_id)
    stmt = (
        select(Task)
        .options(selectinload(Task.category), selectinload(Task.subtasks))
        .where(Task.user_id == user_id)
    )
    if not include_subtasks:
        stmt = stmt.where(Task.parent_task_id.is_(None))
    if status_filter:
        stmt = stmt.where(Task.status == status_filter)
    if priority_filter:
        stmt = stmt.where(Task.priority == priority_filter)
    if category_id:
        stmt = stmt.where(Task.category_id == category_id)
    if search:
        stmt = stmt.where(Task.title.ilike(f"%{search}%"))
    stmt = stmt.order_by(Task.priority_score.desc(), Task.deadline.asc())
    tasks = db.scalars(stmt).all()
    return [_to_task_out(db, t) for t in tasks]


def get_task_by_id(db: Session, user_id: str, task_id: str) -> TaskOut:
    task = db.scalar(
        select(Task)
        .options(selectinload(Task.category), selectinload(Task.subtasks))
        .where(Task.id == task_id, Task.user_id == user_id)
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return _to_task_out(db, task)


def update_task(db: Session, user_id: str, task_id: str, payload: TaskUpdate) -> TaskOut:
    task = db.scalar(select(Task).where(Task.id == task_id, Task.user_id == user_id))
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    data = payload.model_dump(exclude_unset=True)
    if "category_id" in data and data["category_id"] is not None:
        cat = db.scalar(
            select(Category).where(Category.id == data["category_id"], Category.user_id == user_id)
        )
        if not cat:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")

    for field, value in data.items():
        setattr(task, field, value)

    task.priority_score, _ = compute_priority_score(
        task.priority,
        task.deadline,
        task.estimated_duration_minutes,
        task.status,
        postponed_count=task.postponed_count,
    )
    db.commit()
    return get_task_by_id(db, user_id, task.id)


def complete_task(
    db: Session, user_id: str, task_id: str, actual_duration_minutes: int | None = None
) -> TaskOut:
    task = db.scalar(select(Task).where(Task.id == task_id, Task.user_id == user_id))
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    task.status = "Completed"
    task.completed_at = datetime.now(timezone.utc)
    if actual_duration_minutes is not None:
        task.actual_duration_minutes = actual_duration_minutes
    elif task.actual_duration_minutes is None:
        task.actual_duration_minutes = task.estimated_duration_minutes
    db.commit()
    return get_task_by_id(db, user_id, task.id)


def delete_task(db: Session, user_id: str, task_id: str) -> None:
    task = db.scalar(select(Task).where(Task.id == task_id, Task.user_id == user_id))
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    db.delete(task)
    db.commit()


def get_today_tasks(db: Session, user_id: str, tz_name: str) -> list[TaskOut]:
    refresh_overdue_tasks(db, user_id)
    today = local_today(tz_name)
    start_utc, end_utc = local_day_bounds_utc(today, tz_name)
    tasks = db.scalars(
        select(Task)
        .options(selectinload(Task.category), selectinload(Task.subtasks))
        .where(
            Task.user_id == user_id,
            Task.parent_task_id.is_(None),
            Task.status.notin_(["Cancelled"]),
        )
        .order_by(Task.priority_score.desc())
    ).all()

    matched: list[Task] = []
    for t in tasks:
        if t.scheduled_start:
            st = t.scheduled_start if t.scheduled_start.tzinfo else t.scheduled_start.replace(tzinfo=timezone.utc)
            if start_utc <= st < end_utc:
                matched.append(t)
                continue
        if t.deadline:
            dl = t.deadline if t.deadline.tzinfo else t.deadline.replace(tzinfo=timezone.utc)
            if start_utc <= dl < end_utc:
                matched.append(t)
                continue
        if t.status in ("Pending", "In Progress", "Scheduled") and t.priority in ("Critical", "High"):
            matched.append(t)
    return [_to_task_out(db, t) for t in matched]


def get_overdue_tasks(db: Session, user_id: str) -> list[TaskOut]:
    refresh_overdue_tasks(db, user_id)
    tasks = db.scalars(
        select(Task)
        .options(selectinload(Task.category), selectinload(Task.subtasks))
        .where(Task.user_id == user_id, Task.status == "Overdue")
        .order_by(Task.deadline.asc())
    ).all()
    return [_to_task_out(db, t) for t in tasks]


def get_upcoming_tasks(db: Session, user_id: str, days: int = 7) -> list[TaskOut]:
    refresh_overdue_tasks(db, user_id)
    now = datetime.now(timezone.utc)
    cutoff = now + timedelta(days=days)
    tasks = db.scalars(
        select(Task)
        .options(selectinload(Task.category), selectinload(Task.subtasks))
        .where(
            Task.user_id == user_id,
            Task.status.notin_(["Completed", "Cancelled"]),
            Task.deadline.is_not(None),
            Task.deadline >= now,
            Task.deadline <= cutoff,
        )
        .order_by(Task.deadline.asc())
    ).all()
    return [_to_task_out(db, t) for t in tasks]
