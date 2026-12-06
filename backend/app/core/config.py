"""Application configuration and environment validation."""

from functools import lru_cache
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "Chronos AI"
    APP_ENV: Literal["development", "test", "staging", "production"] = "development"
    APP_DEBUG: bool = False
    LOG_LEVEL: str = "INFO"

    MONGODB_URI: str = ""
    MONGODB_DB_NAME: str = "chronos_ai"
    DATABASE_URL: str = "sqlite:///./chronos_dev.db"
    TEST_DATABASE_URL: str = "sqlite:///./test_chronos.db"

    SECRET_KEY: str = "dev-insecure-secret-key-change-before-production-32chars"
    TOKEN_ENCRYPTION_KEY: str = ""
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7
    ENABLE_DEV_AUTH: bool = True
    ADMIN_EMAIL: str = "admin@chronos.ai"
    ADMIN_PASSWORD: str = ""
    ADMIN_FULL_NAME: str = "Chronos Admin"

    AI_MODE: Literal["mock", "gemini"] = "mock"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    AI_REQUEST_TIMEOUT_SECONDS: int = 30

    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/v1/auth/google/callback"

    EMAIL_PROVIDER: Literal["mock", "gmail", "smtp"] = "mock"
    CALENDAR_PROVIDER: Literal["mock", "google"] = "mock"

    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_FROM_NAME: str = "Chronos AI"
    SMTP_USE_TLS: bool = True
    SMTP_USE_SSL: bool = False
    SMTP_TIMEOUT_SECONDS: int = 20

    DEFAULT_TIMEZONE: str = "Asia/Colombo"
    DAILY_BRIEFING_TIME: str = "06:00"
    EVENING_SUMMARY_TIME: str = "21:00"
    WEEKLY_REPORT_DAY: str = "sunday"
    WEEKLY_REPORT_TIME: str = "19:00"

    SCHEDULER_ENABLED: bool = True
    SCHEDULER_POLL_SECONDS: int = 30

    FRONTEND_URL: str = "http://localhost:5173"
    BACKEND_URL: str = "http://localhost:8000"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    CORS_ORIGIN_REGEX: str = r"^https://chronos-ai-[a-z0-9-]+\.vercel\.app$"
    RATE_LIMIT_PER_MINUTE: int = 120

    @field_validator("DEFAULT_TIMEZONE")
    @classmethod
    def validate_timezone(cls, v: str) -> str:
        try:
            ZoneInfo(v)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Invalid timezone: {v}") from exc
        return v

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.APP_ENV == "production":
            if len(self.SECRET_KEY) < 32 or "change-me" in self.SECRET_KEY or "dev-insecure" in self.SECRET_KEY:
                raise ValueError("SECRET_KEY must be a strong 32+ char secret in production")
            if not self.TOKEN_ENCRYPTION_KEY:
                raise ValueError("TOKEN_ENCRYPTION_KEY must be configured in production")
            if self.ENABLE_DEV_AUTH:
                raise ValueError("ENABLE_DEV_AUTH must be false in production")
        if self.AI_MODE == "gemini" and not self.GEMINI_API_KEY:
            raise ValueError("GEMINI_API_KEY is required when AI_MODE=gemini")
        return self

    @property
    def admin_seed_password(self) -> str:
        return self.ADMIN_PASSWORD.strip()

    @property
    def cors_origins_list(self) -> list[str]:
        origins: list[str] = []
        for raw in [*self.CORS_ORIGINS.split(","), self.FRONTEND_URL]:
            cleaned = raw.strip().rstrip("/")
            if cleaned and cleaned not in origins:
                origins.append(cleaned)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()
