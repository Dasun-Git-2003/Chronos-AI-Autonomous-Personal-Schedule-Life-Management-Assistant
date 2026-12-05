"""Priority analysis specialized agent backed by deterministic scoring rules."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Task
from app.services.priority_service import compute_priority_score


class PriorityAgent:
    name = "priority_agent"

    @staticmethod
    def reprioritize_user_tasks(db: Session, user_id: str) -> list[dict]:
        tasks = list(
            db.scalars(
                select(Task).where(
                    Task.user_id == user_id,
                    Task.status.in_(["Pending", "Scheduled", "In Progress", "Overdue"]),
                )
            ).all()
        )
        results = []
        for t in tasks:
            score, recommended_label = compute_priority_score(
                t.priority,
                t.deadline,
                t.estimated_duration_minutes,
                t.status,
                postponed_count=t.postponed_count,
            )
            t.priority_score = score
            results.append(
                {
                    "id": t.id,
                    "title": t.title,
                    "priority": t.priority,
                    "recommended_priority": recommended_label,
                    "priority_score": score,
                }
            )
        db.commit()
        results.sort(key=lambda x: x["priority_score"], reverse=True)
        return results
