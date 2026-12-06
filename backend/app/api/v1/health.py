"""System health and readiness endpoints (MongoDB)."""

from datetime import UTC, datetime

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.database.session import check_database_connection

router = APIRouter(tags=["System"])


@router.get("/health")
def health_check():
    settings = get_settings()
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "database_engine": "mongodb",
        "database_name": settings.MONGODB_DB_NAME,
        "ai_mode": settings.AI_MODE,
        "email_provider": settings.EMAIL_PROVIDER,
        "calendar_provider": settings.CALENDAR_PROVIDER,
        "timestamp": datetime.now(UTC).isoformat(),
    }


@router.get("/ready")
def readiness_check():
    db_ok = check_database_connection()
    if not db_ok:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "not_ready", "database": "unreachable"},
        )
    return {"status": "ready", "database": "mongodb_connected"}
