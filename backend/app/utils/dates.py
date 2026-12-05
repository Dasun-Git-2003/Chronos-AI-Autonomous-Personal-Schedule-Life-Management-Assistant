"""Deterministic date, timezone, recurrence, age, and countdown utilities."""

import calendar
import re
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo


def get_zone(tz_name: str | None) -> ZoneInfo:
    return ZoneInfo(tz_name or "Asia/Colombo")


def to_utc(dt: datetime, default_tz: str = "Asia/Colombo") -> datetime:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=get_zone(default_tz))
    return dt.astimezone(timezone.utc)


def to_local(dt: datetime, tz_name: str = "Asia/Colombo") -> datetime:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(get_zone(tz_name))


def local_today(tz_name: str = "Asia/Colombo", now_utc: datetime | None = None) -> date:
    ref = now_utc or datetime.now(timezone.utc)
    return to_local(ref, tz_name).date()


def parse_event_month_day(event_date: str) -> tuple[int, int, int | None]:
    """Parse 'YYYY-MM-DD' or 'MM-DD' into (month, day, optional_year)."""
    cleaned = event_date.strip()
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", cleaned):
        parts = cleaned.split("-")
        return int(parts[1]), int(parts[2]), int(parts[0])
    if re.fullmatch(r"\d{2}-\d{2}", cleaned):
        parts = cleaned.split("-")
        return int(parts[0]), int(parts[1]), None
    raise ValueError(f"Invalid event_date format '{event_date}'. Expected YYYY-MM-DD or MM-DD.")


def resolve_leap_day(year: int, month: int, day: int, leap_day_policy: str = "feb28") -> date:
    """Resolve Feb 29 dates on non-leap years according to policy ('feb28' or 'mar1')."""
    if month == 2 and day == 29 and not calendar.isleap(year):
        if leap_day_policy == "mar1":
            return date(year, 3, 1)
        return date(year, 2, 28)
    max_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(day, max_day))


def calculate_next_occurrence(
    event_date: str,
    recurrence_rule: str = "yearly",
    leap_day_policy: str = "feb28",
    reference_date: date | None = None,
    tz_name: str = "Asia/Colombo",
) -> date:
    """Compute the next occurrence on or after reference_date."""
    ref = reference_date or local_today(tz_name)
    month, day, parsed_year = parse_event_month_day(event_date)
    rule = (recurrence_rule or "yearly").lower()

    if rule in ("once", "one-time", "one_time"):
        year = parsed_year or ref.year
        return resolve_leap_day(year, month, day, leap_day_policy)

    if rule == "monthly":
        candidate = resolve_leap_day(ref.year, ref.month, day, leap_day_policy)
        if candidate < ref:
            next_month = 1 if ref.month == 12 else ref.month + 1
            next_year = ref.year + 1 if ref.month == 12 else ref.year
            candidate = resolve_leap_day(next_year, next_month, day, leap_day_policy)
        return candidate

    # Default: yearly (handles Dec -> Jan year rollover naturally)
    candidate = resolve_leap_day(ref.year, month, day, leap_day_policy)
    if candidate < ref:
        candidate = resolve_leap_day(ref.year + 1, month, day, leap_day_policy)
    return candidate


def calculate_age(
    original_year: int | None,
    event_date: str,
    on_date: date,
    leap_day_policy: str = "feb28",
) -> int | None:
    """Calculate age on a given occurrence date; returns None if birth year is unknown."""
    _, _, parsed_year = parse_event_month_day(event_date)
    birth_year = original_year if original_year is not None else parsed_year
    if birth_year is None or birth_year <= 0 or birth_year > on_date.year:
        return None
    month, day, _ = parse_event_month_day(event_date)
    celebration_this_year = resolve_leap_day(on_date.year, month, day, leap_day_policy)
    age = on_date.year - birth_year
    if on_date < celebration_this_year:
        age -= 1
    return max(age, 0)


def calculate_anniversary_year(
    original_year: int | None,
    event_date: str,
    on_date: date,
) -> int | None:
    """Calculate anniversary year count; returns None if original year is unknown."""
    _, _, parsed_year = parse_event_month_day(event_date)
    start_year = original_year if original_year is not None else parsed_year
    if start_year is None or start_year <= 0 or start_year > on_date.year:
        return None
    return on_date.year - start_year


def calculate_reminder_dates(
    occurrence_date: date,
    reminder_days: list[int] | None = None,
) -> list[tuple[int, date]]:
    """Return sorted (days_before, reminder_date) pairs for a target occurrence."""
    days = sorted(set(reminder_days if reminder_days is not None else [30, 14, 7, 3, 1, 0]), reverse=True)
    return [(d, occurrence_date - timedelta(days=d)) for d in days if d >= 0]


def parse_hhmm(hhmm: str) -> time:
    parts = hhmm.strip().split(":")
    if len(parts) != 2:
        raise ValueError(f"Invalid HH:MM time '{hhmm}'")
    return time(hour=int(parts[0]), minute=int(parts[1]))


def local_day_bounds_utc(target_date: date, tz_name: str) -> tuple[datetime, datetime]:
    zone = get_zone(tz_name)
    start_local = datetime.combine(target_date, time.min, tzinfo=zone)
    end_local = start_local + timedelta(days=1)
    return start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc)
