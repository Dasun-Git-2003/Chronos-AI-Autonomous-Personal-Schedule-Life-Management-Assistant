"""Task and category Pydantic schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

TaskPriority = Literal["Critical", "High", "Medium", "Low"]
TaskStatus = Literal["Pending", "Scheduled", "In Progress", "Completed", "Overdue", "Cancelled"]


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    color: str
    icon: str


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: str | None = None
    category_id: str | None = None
    priority: TaskPriority = "Medium"
    status: TaskStatus = "Pending"
    deadline: datetime | None = None
    estimated_duration_minutes: int = Field(default=45, ge=5, le=720)
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    recurrence_rule: str | None = None
    parent_task_id: str | None = None
    depends_on_task_ids: list[str] = Field(default_factory=list)


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    description: str | None = None
    category_id: str | None = None
    priority: TaskPriority | None = None
    status: TaskStatus | None = None
    deadline: datetime | None = None
    estimated_duration_minutes: int | None = Field(default=None, ge=5, le=720)
    actual_duration_minutes: int | None = Field(default=None, ge=1, le=1440)
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    recurrence_rule: str | None = None


class TaskCompleteRequest(BaseModel):
    actual_duration_minutes: int | None = Field(default=None, ge=1, le=1440)


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    description: str | None = None
    category_id: str | None = None
    category: CategoryOut | None = None
    priority: str
    priority_score: float
    status: str
    deadline: datetime | None = None
    estimated_duration_minutes: int
    actual_duration_minutes: int | None = None
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None
    recurrence_rule: str | None = None
    parent_task_id: str | None = None
    completed_at: datetime | None = None
    postponed_count: int = 0
    created_at: datetime
    updated_at: datetime
    subtasks: list["TaskOut"] = Field(default_factory=list)
    depends_on_task_ids: list[str] = Field(default_factory=list)
