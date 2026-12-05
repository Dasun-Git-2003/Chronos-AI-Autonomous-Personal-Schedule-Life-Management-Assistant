"""Special Dates specialized agent."""

from sqlalchemy.orm import Session

from app.tools.chronos_tools import (
    create_special_event,
    get_upcoming_anniversaries,
    get_upcoming_birthdays,
    get_upcoming_special_events,
)


class SpecialDatesAgent:
    name = "special_dates_agent"

    @staticmethod
    def add_special_date(db: Session, user_id: str, tz_name: str, **kwargs):
        return create_special_event(db, user_id, tz_name, **kwargs)

    @staticmethod
    def upcoming_birthdays(db: Session, user_id: str, tz_name: str, days: int = 30):
        return get_upcoming_birthdays(db, user_id, tz_name, days=days)

    @staticmethod
    def upcoming_anniversaries(db: Session, user_id: str, tz_name: str, days: int = 30):
        return get_upcoming_anniversaries(db, user_id, tz_name, days=days)

    @staticmethod
    def upcoming_all(db: Session, user_id: str, tz_name: str, days: int = 30):
        return get_upcoming_special_events(db, user_id, tz_name, days=days)
