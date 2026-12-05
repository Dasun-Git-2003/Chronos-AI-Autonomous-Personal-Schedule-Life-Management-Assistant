"""Email specialized agent enforcing verified recipient and idempotent delivery."""

from sqlalchemy.orm import Session

from app.models import User
from app.services.email_service import (
    send_daily_briefing_for_user,
    send_evening_summary_for_user,
    send_weekly_report_for_user,
)


class EmailAgent:
    name = "email_agent"

    @staticmethod
    def send_daily_briefing(
        db: Session, user: User, force: bool = False, recommendations: list[str] | None = None
    ) -> dict:
        log = send_daily_briefing_for_user(
            db, user, force=force, ai_recommendations=recommendations
        )
        return {
            "email_id": log.id,
            "recipient": log.recipient,
            "subject": log.subject,
            "delivery_status": log.delivery_status,
        }

    @staticmethod
    def send_evening_summary(db: Session, user: User, force: bool = False) -> dict:
        log = send_evening_summary_for_user(db, user, force=force)
        return {
            "email_id": log.id,
            "recipient": log.recipient,
            "subject": log.subject,
            "delivery_status": log.delivery_status,
        }

    @staticmethod
    def send_weekly_report(db: Session, user: User, force: bool = False) -> dict:
        log = send_weekly_report_for_user(db, user, force=force)
        return {
            "email_id": log.id,
            "recipient": log.recipient,
            "subject": log.subject,
            "delivery_status": log.delivery_status,
        }
