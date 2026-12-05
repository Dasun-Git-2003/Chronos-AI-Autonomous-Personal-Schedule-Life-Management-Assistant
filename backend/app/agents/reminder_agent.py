"""Reminder specialized agent."""

from sqlalchemy.orm import Session

from app.models import User
from app.services.reminder_service import dispatch_due_reminders, generate_due_reminders_for_user
from app.tools.chronos_tools import get_due_reminders


class ReminderAgent:
    name = "reminder_agent"

    @staticmethod
    def sync_and_dispatch(db: Session, user: User) -> dict:
        created = generate_due_reminders_for_user(db, user)
        sent = dispatch_due_reminders(db, user)
        return {"created": len(created), "sent": sent, "due": get_due_reminders(db, user.id)}
