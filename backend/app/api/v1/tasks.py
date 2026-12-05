"""Task and Category REST endpoints."""

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models import Category, User
from app.schemas.task import CategoryOut, TaskCompleteRequest, TaskCreate, TaskOut, TaskUpdate
from app.services import task_service

router = APIRouter(prefix="/tasks", tags=["Tasks"])


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list(
        db.scalars(
            select(Category).where(Category.user_id == current_user.id).order_by(Category.name.asc())
        ).all()
    )


@router.get("", response_model=list[TaskOut])
def list_tasks(
    status_filter: str | None = Query(default=None, alias="status"),
    priority: str | None = None,
    category_id: str | None = None,
    search: str | None = None,
    include_subtasks: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return task_service.list_tasks(
        db,
        current_user.id,
        status_filter=status_filter,
        priority_filter=priority,
        category_id=category_id,
        search=search,
        include_subtasks=include_subtasks,
    )


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return task_service.create_task(db, current_user.id, payload)


@router.get("/today", response_model=list[TaskOut])
def today_tasks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return task_service.get_today_tasks(db, current_user.id, current_user.timezone)


@router.get("/overdue", response_model=list[TaskOut])
def overdue_tasks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return task_service.get_overdue_tasks(db, current_user.id)


@router.get("/upcoming", response_model=list[TaskOut])
def upcoming_tasks(
    days: int = Query(default=7, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return task_service.get_upcoming_tasks(db, current_user.id, days=days)


@router.get("/{task_id}", response_model=TaskOut)
def get_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return task_service.get_task_by_id(db, current_user.id, task_id)


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: str,
    payload: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return task_service.update_task(db, current_user.id, task_id, payload)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task_service.delete_task(db, current_user.id, task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{task_id}/complete", response_model=TaskOut)
def complete_task(
    task_id: str,
    payload: TaskCompleteRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    actual = payload.actual_duration_minutes if payload else None
    return task_service.complete_task(db, current_user.id, task_id, actual_duration_minutes=actual)
