"""Special events, contacts, and personal goals models."""

from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, JSONType, TimestampMixin, UUIDPrimaryKeyMixin


class Contact(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "contacts"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    relationship: Mapped[str | None] = mapped_column(String(80), nullable=True)
    birthday: Mapped[str | None] = mapped_column(String(10), nullable=True)  # YYYY-MM-DD or MM-DD
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    interests: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class SpecialEvent(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "special_events"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    contact_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("contacts.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    event_type: Mapped[str] = mapped_column(String(64), default="birthday", nullable=False, index=True)
    person_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    relationship: Mapped[str | None] = mapped_column(String(80), nullable=True)
    # Supports "YYYY-MM-DD" or "MM-DD" when birth/original year is unknown
    event_date: Mapped[str] = mapped_column(String(10), nullable=False)
    original_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    recurrence_rule: Mapped[str] = mapped_column(String(64), default="yearly", nullable=False)
    reminder_days: Mapped[list[int]] = mapped_column(
        JSONType, default=lambda: [30, 14, 7, 3, 1, 0], nullable=False
    )
    leap_day_policy: Mapped[str] = mapped_column(String(16), default="feb28", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    notification_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Goal(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "goals"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    target_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)
