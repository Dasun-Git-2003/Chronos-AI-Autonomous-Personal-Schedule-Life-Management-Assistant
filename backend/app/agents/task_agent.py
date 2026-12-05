"""Task management specialized agent."""

from sqlalchemy.orm import Session

from app.tools.chronos_tools import (
    complete_task,
    create_subtask,
    create_task,
    get_overdue_tasks,
    get_pending_tasks,
    get_tasks,
)


class TaskAgent:
    name = "task_agent"

    @staticmethod
    def add_task(db: Session, user_id: str, **kwargs):
        return create_task(db, user_id, **kwargs)

    @staticmethod
    def list_pending(db: Session, user_id: str):
        return get_pending_tasks(db, user_id)

    @staticmethod
    def list_overdue(db: Session, user_id: str):
        return get_overdue_tasks(db, user_id)

    @staticmethod
    def list_all(db: Session, user_id: str):
        return get_tasks(db, user_id)

    @staticmethod
    def mark_complete(db: Session, user_id: str, task_id: str):
        return complete_task(db, user_id, task_id)

    @staticmethod
    def add_subtask(db: Session, user_id: str, parent_task_id: str, title: str):
        return create_subtask(db, user_id, parent_task_id, title)
