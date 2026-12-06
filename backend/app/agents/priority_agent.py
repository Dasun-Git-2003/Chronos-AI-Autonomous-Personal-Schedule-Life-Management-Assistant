"""Priority analysis specialized agent backed by deterministic scoring rules (MongoDB)."""

from pymongo.database import Database

from app.database.mongo import ensure_utc, utcnow
from app.services.priority_service import compute_priority_score


class PriorityAgent:
    name = "priority_agent"

    @staticmethod
    def reprioritize_user_tasks(db: Database, user_id: str) -> list[dict]:
        tasks = list(
            db["tasks"].find(
                {
                    "user_id": user_id,
                    "status": {"$in": ["Pending", "Scheduled", "In Progress", "Overdue"]},
                }
            )
        )
        results = []
        now = utcnow()
        for t in tasks:
            score, recommended_label = compute_priority_score(
                t.get("priority", "Medium"),
                ensure_utc(t.get("deadline")),
                int(t.get("estimated_duration_minutes", 45)),
                t.get("status", "Pending"),
                postponed_count=int(t.get("postponed_count", 0)),
            )
            db["tasks"].update_one(
                {"id": t["id"]}, {"$set": {"priority_score": score, "updated_at": now}}
            )
            results.append(
                {
                    "id": t["id"],
                    "title": t["title"],
                    "priority": t.get("priority", "Medium"),
                    "recommended_priority": recommended_label,
                    "priority_score": score,
                }
            )
        results.sort(key=lambda x: x["priority_score"], reverse=True)
        return results
