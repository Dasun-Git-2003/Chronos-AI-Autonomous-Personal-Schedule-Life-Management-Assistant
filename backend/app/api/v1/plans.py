"""Daily and weekly planning REST endpoints (MongoDB)."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.database import Database

from app.api.deps import get_current_user
from app.database.mongo import Doc
from app.database.session import get_db
from app.schemas.domain import DailyPlanOut
from app.services import planning_service
from app.utils.dates import local_today

router = APIRouter(prefix="/plans", tags=["Planning"])


@router.post("/generate-daily", response_model=DailyPlanOut)
def generate_daily(
    target_date: date | None = None,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return planning_service.generate_daily_plan(db, current_user.id, current_user.timezone, target_date)


@router.post("/generate-weekly", response_model=list[DailyPlanOut])
def generate_weekly(
    start_date: date | None = None,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return planning_service.generate_weekly_plan(db, current_user.id, current_user.timezone, start_date)


@router.get("/today", response_model=DailyPlanOut)
def get_today_plan(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    today = local_today(current_user.timezone)
    plan = planning_service.get_daily_plan(db, current_user.id, today)
    if not plan:
        plan = planning_service.generate_daily_plan(db, current_user.id, current_user.timezone, today)
    return plan


@router.get("/{plan_date}", response_model=DailyPlanOut)
def get_plan_by_date(
    plan_date: date,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    plan = planning_service.get_daily_plan(db, current_user.id, plan_date)
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found for date")
    return plan


@router.post("/reschedule", response_model=DailyPlanOut)
def reschedule_incomplete(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return planning_service.reschedule_incomplete_tasks(db, current_user.id, current_user.timezone)


@router.post("/{plan_id}/approve", response_model=DailyPlanOut)
def approve_plan(
    plan_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return planning_service.approve_daily_plan(db, current_user.id, plan_id)
