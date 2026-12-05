"""Deterministic productivity analytics calculations & insight generation."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Goal, Task


def compute_productivity_metrics(db: Session, user_id: str, days: int = 7) -> dict:
    """Compute exact backend metrics (completion rate, planned vs actual, category breakdown, postponed)."""
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=days)

    tasks = list(
        db.scalars(
            select(Task)
            .options(selectinload(Task.category))
            .where(Task.user_id == user_id, Task.parent_task_id.is_(None))
        ).all()
    )

    recent_tasks = [
        t
        for t in tasks
        if (t.created_at if t.created_at.tzinfo else t.created_at.replace(tzinfo=timezone.utc)) >= cutoff
        or t.status != "Completed"
    ]

    completed = [t for t in recent_tasks if t.status == "Completed"]
    overdue = [t for t in recent_tasks if t.status == "Overdue"]
    pending = [t for t in recent_tasks if t.status in ("Pending", "Scheduled", "In Progress")]
    total = len(recent_tasks)
    completion_rate = round((len(completed) / total) * 100, 1) if total else 0.0

    planned_minutes = sum(t.estimated_duration_minutes for t in recent_tasks)
    actual_minutes = sum(
        (t.actual_duration_minutes or t.estimated_duration_minutes) for t in completed
    )

    by_category: dict[str, dict[str, int]] = {}
    for t in recent_tasks:
        cat_name = t.category.name if t.category else "Uncategorized"
        bucket = by_category.setdefault(cat_name, {"total": 0, "completed": 0, "minutes": 0})
        bucket["total"] += 1
        if t.status == "Completed":
            bucket["completed"] += 1
            bucket["minutes"] += t.actual_duration_minutes or t.estimated_duration_minutes
        else:
            bucket["minutes"] += t.estimated_duration_minutes

    frequently_postponed = [
        {"id": t.id, "title": t.title, "postponed_count": t.postponed_count}
        for t in recent_tasks
        if t.postponed_count >= 2
    ]

    goals = list(db.scalars(select(Goal).where(Goal.user_id == user_id)).all())

    insights: list[str] = []
    if total == 0:
        insights.append("No tasks recorded in this period yet.")
    else:
        insights.append(
            f"Completed {len(completed)} of {total} tasks ({completion_rate}% completion rate)."
        )
    if overdue:
        insights.append(f"{len(overdue)} task(s) are overdue and should be rescheduled into morning focus slots.")
    if frequently_postponed:
        insights.append(
            f"{len(frequently_postponed)} task(s) were postponed multiple times — consider breaking them into smaller subtasks."
        )

    return {
        "period_days": days,
        "total_tasks": total,
        "completed_count": len(completed),
        "pending_count": len(pending),
        "overdue_count": len(overdue),
        "completion_rate": completion_rate,
        "planned_minutes": planned_minutes,
        "actual_minutes": actual_minutes,
        "category_breakdown": [
            {"category": k, **v} for k, v in sorted(by_category.items(), key=lambda x: x[1]["minutes"], reverse=True)
        ],
        "frequently_postponed": frequently_postponed,
        "goals": [
            {"id": g.id, "title": g.title, "progress": g.progress, "status": g.status}
            for g in goals
        ],
        "insights": insights,
    }


class AnalyticsAgent:
    name = "analytics_agent"

    @staticmethod
    def analyze(db: Session, user_id: str, days: int = 7) -> dict:
        return compute_productivity_metrics(db, user_id, days=days)
