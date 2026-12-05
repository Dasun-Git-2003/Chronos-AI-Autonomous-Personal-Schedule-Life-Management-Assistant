"""Task, category, and task dependency models."""

from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

DEFAULT_CATEGORIES = [
    {"name": "Education", "color": "#3B82F6", "icon": "GraduationCap"},
    {"name": "Work", "color": "#6366F1", "icon": "Briefcase"},
    {"name": "Personal", "color": "#8B5CF6", "icon": "User"},
    {"name": "Family", "color": "#EC4899", "icon": "Heart"},
    {"name": "Health", "color": "#10B981", "icon": "Stethoscope"},
    {"name": "Fitness", "color": "#14B8A6", "icon": "Dumbbell"},
    {"name": "Projects", "color": "#F59E0B", "icon": "FolderKanban"},
    {"name": "Finance", "color": "#22C55E", "icon": "Wallet"},
    {"name": "Other", "color": "#64748B", "icon": "Tag"},
]


class Category(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "categories"
    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_category_user_name"),)

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    color: Mapped[str] = mapped_column(String(16), default="#3B82F6", nullable=False)
    icon: Mapped[str] = mapped_column(String(64), default="Tag", nullable=False)


class Task(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "tasks"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    category_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("categories.id", ondelete="SET NULL"), nullable=True
    )
    priority: Mapped[str] = mapped_column(String(16), default="Medium", nullable=False, index=True)
    priority_score: Mapped[float] = mapped_column(Float, default=50.0, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="Pending", nullable=False, index=True)
    deadline: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    estimated_duration_minutes: Mapped[int] = mapped_column(Integer, default=45, nullable=False)
    actual_duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    scheduled_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    scheduled_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    recurrence_rule: Mapped[str | None] = mapped_column(String(120), nullable=True)
    parent_task_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=True
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    postponed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    category: Mapped["Category | None"] = relationship()
    subtasks: Mapped[list["Task"]] = relationship(
        back_populates="parent_task", cascade="all, delete-orphan"
    )
    parent_task: Mapped["Task | None"] = relationship(
        remote_side="Task.id", back_populates="subtasks"
    )


class TaskDependency(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "task_dependencies"
    __table_args__ = (UniqueConstraint("task_id", "depends_on_task_id", name="uq_task_dependency"),)

    task_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tasks.id", ondelete="CASCADE"), index=True, nullable=False
    )
    depends_on_task_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tasks.id", ondelete="CASCADE"), index=True, nullable=False
    )
