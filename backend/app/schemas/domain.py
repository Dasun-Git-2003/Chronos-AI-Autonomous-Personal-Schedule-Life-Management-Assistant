"""Calendar, reminder, planning, memory, contact, goal, email, and assistant schemas."""

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class CalendarEventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    description: str | None = None
    start_time: datetime
    end_time: datetime
    all_day: bool = False
    location: str | None = None
    recurrence_rule: str | None = None
    category: str | None = None


class CalendarEventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    description: str | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    all_day: bool | None = None
    location: str | None = None
    recurrence_rule: str | None = None
    category: str | None = None


class CalendarEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    description: str | None = None
    start_time: datetime
    end_time: datetime
    all_day: bool
    location: str | None = None
    source: str
    external_event_id: str | None = None
    recurrence_rule: str | None = None
    sync_status: str
    category: str | None = None
    created_at: datetime
    updated_at: datetime


class FreeSlotOut(BaseModel):
    start_time: datetime
    end_time: datetime
    duration_minutes: int


class ReminderCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    task_id: str | None = None
    special_event_id: str | None = None
    calendar_event_id: str | None = None
    reminder_time: datetime
    notification_channel: Literal["in_app", "email", "telegram"] = "in_app"
    is_urgent: bool = False


class ReminderUpdate(BaseModel):
    title: str | None = None
    reminder_time: datetime | None = None
    notification_channel: Literal["in_app", "email", "telegram"] | None = None
    status: str | None = None
    is_urgent: bool | None = None


class ReminderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    task_id: str | None = None
    special_event_id: str | None = None
    calendar_event_id: str | None = None
    title: str
    reminder_time: datetime
    notification_channel: str
    status: str
    occurrence_key: str
    is_urgent: bool
    sent_at: datetime | None = None
    retry_count: int
    error_message: str | None = None
    created_at: datetime


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    message: str
    notification_type: str
    priority: str
    is_read: bool
    created_at: datetime


class ScheduleBlock(BaseModel):
    block_type: Literal["calendar_event", "task", "break", "meal", "buffer"]
    title: str
    start_time: datetime
    end_time: datetime
    duration_minutes: int
    task_id: str | None = None
    priority: str | None = None
    category: str | None = None
    reason: str | None = None


class DailyPlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    plan_date: date
    generated_schedule: list[dict[str, Any]]
    unscheduled_tasks: list[dict[str, Any]]
    ai_recommendations: list[str]
    total_planned_minutes: int
    status: str
    created_at: datetime
    updated_at: datetime


class ContactCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    relationship: str | None = None
    birthday: str | None = None
    email: EmailStr | None = None
    interests: str | None = None
    notes: str | None = None


class ContactUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    relationship: str | None = None
    birthday: str | None = None
    email: EmailStr | None = None
    interests: str | None = None
    notes: str | None = None


class ContactOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    name: str
    relationship: str | None = None
    birthday: str | None = None
    email: str | None = None
    interests: str | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime


class GoalCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    target_date: date | None = None
    progress: int = Field(default=0, ge=0, le=100)
    status: str = "active"


class GoalUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    target_date: date | None = None
    progress: int | None = Field(default=None, ge=0, le=100)
    status: str | None = None


class GoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    description: str | None = None
    target_date: date | None = None
    progress: int
    status: str
    created_at: datetime
    updated_at: datetime


class MemoryCreate(BaseModel):
    memory_type: str = Field(min_length=1, max_length=64)
    memory_key: str = Field(min_length=1, max_length=160)
    memory_value: str = Field(min_length=1)
    source: str = "manual"
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)


class MemoryUpdate(BaseModel):
    memory_type: str | None = None
    memory_key: str | None = None
    memory_value: str | None = None
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)


class MemoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    memory_type: str
    memory_key: str
    memory_value: str
    source: str
    confidence: float
    created_at: datetime
    updated_at: datetime


class EmailLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    recipient: str
    subject: str
    email_type: str
    delivery_status: str
    idempotency_key: str
    provider_message_id: str | None = None
    error_message: str | None = None
    html_body: str | None = None
    sent_at: datetime | None = None
    created_at: datetime


class AssistantChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = None


class AssistantApprovalRequest(BaseModel):
    conversation_id: str
    message_id: str


class ConversationMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str
    role: str
    content: str
    tool_calls: list[dict[str, Any]] | None = None
    structured_cards: list[dict[str, Any]] | None = None
    pending_approval: dict[str, Any] | None = None
    created_at: datetime


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    created_at: datetime
    updated_at: datetime
    messages: list[ConversationMessageOut] = Field(default_factory=list)
