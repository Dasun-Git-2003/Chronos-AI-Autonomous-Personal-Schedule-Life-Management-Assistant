"""Calendar specialized agent."""

from datetime import date

from sqlalchemy.orm import Session

from app.tools.chronos_tools import (
    create_calendar_event,
    delete_calendar_event,
    detect_calendar_conflicts,
    find_available_slots,
    get_calendar_events,
)
from app.utils.dates import local_day_bounds_utc, local_today


class CalendarAgent:
    name = "calendar_agent"

    @staticmethod
    def get_events_for_date(db: Session, user_id: str, tz_name: str, target_date: date | None = None):
        d = target_date or local_today(tz_name)
        s_utc, e_utc = local_day_bounds_utc(d, tz_name)
        return get_calendar_events(db, user_id, s_utc, e_utc)

    @staticmethod
    def find_slots(db: Session, user_id: str, tz_name: str, target_date: date, min_duration: int = 30):
        return find_available_slots(db, user_id, target_date, tz_name, min_duration)

    @staticmethod
    def check_conflicts(db: Session, user_id: str):
        return detect_calendar_conflicts(db, user_id)

    @staticmethod
    def create_event(db: Session, user_id: str, **kwargs):
        return create_calendar_event(db, user_id, **kwargs)

    @staticmethod
    def delete_event(db: Session, user_id: str, event_id: str):
        return delete_calendar_event(db, user_id, event_id)
