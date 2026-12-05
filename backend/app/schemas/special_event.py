"""Special event, contact, and goal schemas."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.utils.dates import parse_event_month_day

LeapDayPolicy = Literal["feb28", "mar1"]
RecurrenceRule = Literal["once", "monthly", "yearly"]


class SpecialEventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    event_type: str = Field(default="birthday", max_length=64)
    person_name: str | None = Field(default=None, max_length=160)
    relationship: str | None = Field(default=None, max_length=80)
    contact_id: str | None = None
    event_date: str = Field(description="YYYY-MM-DD or MM-DD")
    original_year: int | None = Field(default=None, ge=1900, le=2100)
    recurrence_rule: str = "yearly"
    reminder_days: list[int] = Field(default_factory=lambda: [30, 14, 7, 3, 1, 0])
    leap_day_policy: LeapDayPolicy = "feb28"
    notes: str | None = None
    notification_enabled: bool = True

    @field_validator("event_date")
    @classmethod
    def check_event_date(cls, v: str) -> str:
        parse_event_month_day(v)
        return v.strip()


class SpecialEventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    event_type: str | None = Field(default=None, max_length=64)
    person_name: str | None = Field(default=None, max_length=160)
    relationship: str | None = Field(default=None, max_length=80)
    contact_id: str | None = None
    event_date: str | None = None
    original_year: int | None = Field(default=None, ge=1900, le=2100)
    recurrence_rule: str | None = None
    reminder_days: list[int] | None = None
    leap_day_policy: LeapDayPolicy | None = None
    notes: str | None = None
    notification_enabled: bool | None = None

    @field_validator("event_date")
    @classmethod
    def check_event_date(cls, v: str | None) -> str | None:
        if v is not None:
            parse_event_month_day(v)
            return v.strip()
        return v


class SpecialEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    contact_id: str | None = None
    title: str
    event_type: str
    person_name: str | None = None
    relationship: str | None = None
    event_date: str
    original_year: int | None = None
    recurrence_rule: str
    reminder_days: list[int]
    leap_day_policy: str
    notes: str | None = None
    notification_enabled: bool
    next_occurrence: date | None = None
    days_remaining: int | None = None
    turning_age: int | None = None
    anniversary_year: int | None = None
    created_at: datetime
    updated_at: datetime
