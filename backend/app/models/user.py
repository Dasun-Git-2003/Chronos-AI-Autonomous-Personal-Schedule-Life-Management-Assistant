"""User, preferences, and OAuth integration account models."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class User(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "users"

    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Colombo", nullable=False)
    profile_image: Mapped[str | None] = mapped_column(String(512), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    preferences: Mapped["UserPreference | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    integrations: Mapped[list["IntegrationAccount"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class UserPreference(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "user_preferences"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    wake_up_time: Mapped[str] = mapped_column(String(5), default="06:00", nullable=False)
    sleep_time: Mapped[str] = mapped_column(String(5), default="22:30", nullable=False)
    working_hours_start: Mapped[str] = mapped_column(String(5), default="09:00", nullable=False)
    working_hours_end: Mapped[str] = mapped_column(String(5), default="18:00", nullable=False)
    preferred_study_time: Mapped[str] = mapped_column(String(32), default="evening", nullable=False)
    default_task_duration: Mapped[int] = mapped_column(Integer, default=45, nullable=False)
    break_duration: Mapped[int] = mapped_column(Integer, default=15, nullable=False)

    daily_email_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    daily_email_time: Mapped[str] = mapped_column(String(5), default="06:00", nullable=False)
    evening_email_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    evening_email_time: Mapped[str] = mapped_column(String(5), default="21:00", nullable=False)
    weekly_report_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    weekly_report_time: Mapped[str] = mapped_column(String(16), default="sunday 19:00", nullable=False)

    quiet_hours_start: Mapped[str] = mapped_column(String(5), default="22:30", nullable=False)
    quiet_hours_end: Mapped[str] = mapped_column(String(5), default="06:00", nullable=False)
    calendar_write_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    telegram_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    theme: Mapped[str] = mapped_column(String(16), default="dark", nullable=False)

    user: Mapped["User"] = relationship(back_populates="preferences")


class IntegrationAccount(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "integration_accounts"
    __table_args__ = (UniqueConstraint("user_id", "provider", name="uq_integration_user_provider"),)

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    provider: Mapped[str] = mapped_column(String(64), nullable=False)
    encrypted_access_token: Mapped[str] = mapped_column(Text, default="", nullable=False)
    encrypted_refresh_token: Mapped[str] = mapped_column(Text, default="", nullable=False)
    token_expiry: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    granted_scopes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    connection_status: Mapped[str] = mapped_column(String(32), default="disconnected", nullable=False)
    sync_token: Mapped[str | None] = mapped_column(Text, nullable=True)
    external_email: Mapped[str | None] = mapped_column(String(255), nullable=True)

    user: Mapped["User"] = relationship(back_populates="integrations")
