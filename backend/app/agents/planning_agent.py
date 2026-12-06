"""Planning specialized agent with deterministic conflict & buffer validation (MongoDB)."""

from datetime import date

from pymongo.database import Database

from app.services import planning_service


class PlanningAgent:
    name = "planning_agent"

    @staticmethod
    def build_validated_daily_plan(
        db: Database, user_id: str, tz_name: str, target_date: date | None = None
    ) -> dict:
        plan = planning_service.generate_daily_plan(db, user_id, tz_name, target_date)
        errors = planning_service.validate_schedule_blocks(plan["generated_schedule"])
        return {
            "id": plan["id"],
            "plan_date": plan["plan_date"],
            "generated_schedule": plan["generated_schedule"],
            "unscheduled_tasks": plan["unscheduled_tasks"],
            "ai_recommendations": plan["ai_recommendations"],
            "total_planned_minutes": plan["total_planned_minutes"],
            "status": plan["status"],
            "validation_errors": errors,
        }

    @staticmethod
    def reschedule(db: Database, user_id: str, tz_name: str) -> dict:
        plan = planning_service.reschedule_incomplete_tasks(db, user_id, tz_name)
        return {
            "id": plan["id"],
            "plan_date": plan["plan_date"],
            "generated_schedule": plan["generated_schedule"],
            "unscheduled_tasks": plan["unscheduled_tasks"],
            "total_planned_minutes": plan["total_planned_minutes"],
        }
