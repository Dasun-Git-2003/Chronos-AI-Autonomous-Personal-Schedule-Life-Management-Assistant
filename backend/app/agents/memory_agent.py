"""Persistent personal memory agent with credential-exclusion guardrails."""

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import UserMemory

FORBIDDEN_SECRET_PATTERNS = [
    re.compile(r"(password|passcode|pin|api[_\s]?key|oauth[_\s]?token|access[_\s]?token|secret[_\s]?key)", re.IGNORECASE),
    re.compile(r"AIza[0-9A-Za-z\-_]{35}"),
]


def is_credential_content(text: str) -> bool:
    return any(p.search(text) for p in FORBIDDEN_SECRET_PATTERNS)


class MemoryAgent:
    name = "memory_agent"

    @staticmethod
    def load_memories(db: Session, user_id: str) -> list[dict]:
        rows = db.scalars(
            select(UserMemory)
            .where(UserMemory.user_id == user_id)
            .order_by(UserMemory.updated_at.desc())
        ).all()
        return [
            {
                "id": m.id,
                "memory_type": m.memory_type,
                "memory_key": m.memory_key,
                "memory_value": m.memory_value,
                "source": m.source,
                "confidence": m.confidence,
            }
            for m in rows
        ]

    @staticmethod
    def save_memory(
        db: Session,
        user_id: str,
        memory_type: str,
        memory_key: str,
        memory_value: str,
        source: str = "conversation",
        confidence: float = 0.9,
    ) -> dict:
        if is_credential_content(memory_key) or is_credential_content(memory_value):
            raise ValueError("Credentials, passwords, API keys, and OAuth tokens cannot be stored in memory")

        existing = db.scalar(
            select(UserMemory).where(
                UserMemory.user_id == user_id,
                UserMemory.memory_type == memory_type,
                UserMemory.memory_key == memory_key,
            )
        )
        if existing:
            existing.memory_value = memory_value
            existing.confidence = confidence
            existing.source = source
            mem = existing
        else:
            mem = UserMemory(
                user_id=user_id,
                memory_type=memory_type,
                memory_key=memory_key,
                memory_value=memory_value,
                source=source,
                confidence=confidence,
            )
            db.add(mem)
        db.commit()
        db.refresh(mem)
        return {
            "id": mem.id,
            "memory_type": mem.memory_type,
            "memory_key": mem.memory_key,
            "memory_value": mem.memory_value,
        }
