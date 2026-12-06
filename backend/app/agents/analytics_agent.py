"""Deterministic productivity analytics calculations & insight generation (MongoDB)."""

from datetime import UTC, datetime, timedelta

from pymongo.database import Database

from app.database.mongo import ensure_utc


def compute_productivity_metrics(db: Database, user_id: str, days: int = 7) -> dict:
    """Compute exact backend metrics (completion rate, planned vs actual, category breakdown, postponed)."""
    now = datetime.now(UTC)
    cutoff = now - timedelta(days=days)

    cat_map = {c["id"]: c["name"] for c in db["categories"].find({"user_id": user_id})}
    tasks = list(db["tasks"].find({"user_id": user_id, "parent_task_id": None}))

    recent_tasks = [
        t
        for t in tasks
        if (ensure_utc(t.get("created_at")) or now) >= cutoff or t.get("status") != "Completed"
    ]

    completed = [t for t in recent_tasks if t.get("status") == "Completed"]
    overdue = [t for t in recent_tasks if t.get("status") == "Overdue"]
    pending = [t for t in recent_tasks if t.get("status") in ("Pending", "Scheduled", "In Progress")]
    total = len(recent_tasks)
    completion_rate = round((len(completed) / total) * 100, 1) if total else 0.0

    planned_minutes = sum(int(t.get("estimated_duration_minutes", 45)) for t in recent_tasks)
    actual_minutes = sum(
        int(t.get("actual_duration_minutes") or t.get("estimated_duration_minutes", 45))
        for t in completed
    )

    by_category: dict[str, dict[str, int]] = {}
    for t in recent_tasks:
        cat_name = cat_map.get(t.get("category_id"), "Uncategorized")
        bucket = by_category.setdefault(cat_name, {"total": 0, "completed": 0, "minutes": 0})
        bucket["total"] += 1
        if t.get("status") == "Completed":
            bucket["completed"] += 1
            bucket["minutes"] += int(
                t.get("actual_duration_minutes") or t.get("estimated_duration_minutes", 45)
            )
        else:
            bucket["minutes"] += int(t.get("estimated_duration_minutes", 45))

    frequently_postponed = [
        {"id": t["id"], "title": t["title"], "postponed_count": int(t.get("postponed_count", 0))}
        for t in recent_tasks
        if int(t.get("postponed_count", 0)) >= 2
    ]

    goals = list(db["goals"].find({"user_id": user_id}))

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
            {"category": k, **v}
            for k, v in sorted(by_category.items(), key=lambda x: x[1]["minutes"], reverse=True)
        ],
        "frequently_postponed": frequently_postponed,
        "goals": [
            {"id": g["id"], "title": g["title"], "progress": g["progress"], "status": g["status"]}
            for g in goals
        ],
        "insights": insights,
    }


class AnalyticsAgent:
    name = "analytics_agent"

    @staticmethod
    def analyze(db: Database, user_id: str, days: int = 7) -> dict:
        return compute_productivity_metrics(db, user_id, days=days)
