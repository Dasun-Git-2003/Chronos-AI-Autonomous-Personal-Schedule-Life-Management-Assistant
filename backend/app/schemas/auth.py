"""Authentication, user, preference, and integration schemas."""

from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    full_name: str
    email: EmailStr
    timezone: str
    profile_image: str | None = None
    is_active: bool
    created_at: datetime


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    timezone: str = "Asia/Colombo"

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters")
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        if not any(c.isalpha() for c in v) or not any(c.isdigit() for c in v):
            raise ValueError("Password must contain at least one letter and one number")
        return v

    @field_validator("timezone")
    @classmethod
    def validate_tz(cls, v: str) -> str:
        try:
            ZoneInfo(v)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Invalid timezone: {v}") from exc
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class DevLoginRequest(BaseModel):
    email: EmailStr = "alex.mercer@example.com"
    full_name: str = "Alex Mercer"
    timezone: str = "Asia/Colombo"


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserPreferenceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    wake_up_time: str
    sleep_time: str
    working_hours_start: str
    working_hours_end: str
    preferred_study_time: str
    default_task_duration: int
    break_duration: int
    daily_email_enabled: bool
    daily_email_time: str
    evening_email_enabled: bool
    evening_email_time: str
    weekly_report_enabled: bool
    weekly_report_time: str
    quiet_hours_start: str
    quiet_hours_end: str
    calendar_write_enabled: bool
    telegram_enabled: bool
    theme: str


class SettingsOut(BaseModel):
    user: UserOut
    preferences: UserPreferenceOut


class SettingsUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=160)
    timezone: str | None = None
    wake_up_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    sleep_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    working_hours_start: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    working_hours_end: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    preferred_study_time: str | None = None
    default_task_duration: int | None = Field(default=None, ge=5, le=480)
    break_duration: int | None = Field(default=None, ge=0, le=120)
    daily_email_enabled: bool | None = None
    daily_email_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    evening_email_enabled: bool | None = None
    evening_email_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    weekly_report_enabled: bool | None = None
    weekly_report_time: str | None = None
    quiet_hours_start: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    quiet_hours_end: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    calendar_write_enabled: bool | None = None
    telegram_enabled: bool | None = None
    theme: str | None = Field(default=None, pattern=r"^(dark|light)$")


class IntegrationStatusOut(BaseModel):
    provider: str
    connection_status: str
    granted_scopes: list[str]
    external_email: str | None = None
    token_expiry: datetime | None = None
