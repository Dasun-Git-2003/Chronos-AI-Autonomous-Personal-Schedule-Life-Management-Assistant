"""Productivity analytics REST endpoints (MongoDB)."""

from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.agents.analytics_agent import compute_productivity_metrics
from app.api.deps import get_current_user
from app.database.mongo import Doc
from app.database.session import get_db

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/daily")
def daily_analytics(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return compute_productivity_metrics(db, current_user.id, days=1)


@router.get("/weekly")
def weekly_analytics(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return compute_productivity_metrics(db, current_user.id, days=7)


@router.get("/monthly")
def monthly_analytics(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return compute_productivity_metrics(db, current_user.id, days=30)


@router.get("/productivity")
def productivity_overview(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return {
        "daily": compute_productivity_metrics(db, current_user.id, days=1),
        "weekly": compute_productivity_metrics(db, current_user.id, days=7),
        "monthly": compute_productivity_metrics(db, current_user.id, days=30),
    }
