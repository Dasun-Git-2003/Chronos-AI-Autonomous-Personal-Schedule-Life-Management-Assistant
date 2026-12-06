"""Model package exports for SQLAlchemy & Alembic discovery."""

from app.models.agent import AgentExecutionLog, Conversation, ConversationMessage, UserMemory
from app.models.automation import (
    DailyPlan,
    EmailLog,
    Notification,
    Reminder,
    SchedulerJobRun,
    SchedulerLock,
)
from app.models.calendar import CalendarEvent
from app.models.life import Contact, Goal, SpecialEvent
from app.models.task import DEFAULT_CATEGORIES, Category, Task, TaskDependency
from app.models.user import IntegrationAccount, User, UserPreference

__all__ = [
    "AgentExecutionLog",
    "CalendarEvent",
    "Category",
    "Contact",
    "Conversation",
    "ConversationMessage",
    "DEFAULT_CATEGORIES",
    "DailyPlan",
    "EmailLog",
    "Goal",
    "IntegrationAccount",
    "Notification",
    "Reminder",
    "SchedulerJobRun",
    "SchedulerLock",
    "SpecialEvent",
    "Task",
    "TaskDependency",
    "User",
    "UserMemory",
    "UserPreference",
]
