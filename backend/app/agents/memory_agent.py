"""Persistent personal memory agent with credential-exclusion guardrails (MongoDB)."""

import re

from pymongo import DESCENDING
from pymongo.database import Database

from app.database.mongo import new_id, utcnow

FORBIDDEN_SECRET_PATTERNS = [
    re.compile(r"(password|passcode|pin|api[_\s]?key|oauth[_\s]?token|access[_\s]?token|secret[_\s]?key)", re.IGNORECASE),
    re.compile(r"AIza[0-9A-Za-z\-_]{35}"),
]


def is_credential_content(text: str) -> bool:
    return any(p.search(text) for p in FORBIDDEN_SECRET_PATTERNS)


class MemoryAgent:
    name = "memory_agent"

    @staticmethod
    def load_memories(db: Database, user_id: str) -> list[dict]:
        rows = db["user_memories"].find({"user_id": user_id}).sort([("updated_at", DESCENDING)])
        return [
            {
                "id": m["id"],
                "memory_type": m["memory_type"],
                "memory_key": m["memory_key"],
                "memory_value": m["memory_value"],
                "source": m.get("source", "conversation"),
                "confidence": float(m.get("confidence", 0.9)),
            }
            for m in rows
        ]

    @staticmethod
    def save_memory(
        db: Database,
        user_id: str,
        memory_type: str,
        memory_key: str,
        memory_value: str,
        source: str = "conversation",
        confidence: float = 0.9,
    ) -> dict:
        if is_credential_content(memory_key) or is_credential_content(memory_value):
            raise ValueError("Credentials, passwords, API keys, and OAuth tokens cannot be stored in memory")

        now = utcnow()
        existing = db["user_memories"].find_one(
            {"user_id": user_id, "memory_type": memory_type, "memory_key": memory_key}
        )
        if existing:
            db["user_memories"].update_one(
                {"id": existing["id"]},
                {
                    "$set": {
                        "memory_value": memory_value,
                        "confidence": confidence,
                        "source": source,
                        "updated_at": now,
                    }
                },
            )
            mid = existing["id"]
        else:
            mid = new_id()
            db["user_memories"].insert_one(
                {
                    "_id": mid,
                    "id": mid,
                    "user_id": user_id,
                    "memory_type": memory_type,
                    "memory_key": memory_key,
                    "memory_value": memory_value,
                    "source": source,
                    "confidence": confidence,
                    "created_at": now,
                    "updated_at": now,
                }
            )
        return {
            "id": mid,
            "memory_type": memory_type,
            "memory_key": memory_key,
            "memory_value": memory_value,
        }
