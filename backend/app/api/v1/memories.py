"""Persistent user memory CRUD endpoints with credential protection."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.memory_agent import MemoryAgent, is_credential_content
from app.api.deps import get_current_user
from app.database.session import get_db
from app.models import User, UserMemory
from app.schemas.domain import MemoryCreate, MemoryOut, MemoryUpdate

router = APIRouter(prefix="/memories", tags=["Memory"])


@router.get("", response_model=list[MemoryOut])
def list_memories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list(
        db.scalars(
            select(UserMemory)
            .where(UserMemory.user_id == current_user.id)
            .order_by(UserMemory.updated_at.desc())
        ).all()
    )


@router.post("", response_model=MemoryOut, status_code=status.HTTP_201_CREATED)
def create_memory(
    payload: MemoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if is_credential_content(payload.memory_key) or is_credential_content(payload.memory_value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Credentials, passwords, API keys, and tokens cannot be stored in memory",
        )
    res = MemoryAgent.save_memory(
        db,
        current_user.id,
        memory_type=payload.memory_type,
        memory_key=payload.memory_key,
        memory_value=payload.memory_value,
        source=payload.source,
        confidence=payload.confidence,
    )
    return db.get(UserMemory, res["id"])


@router.patch("/{memory_id}", response_model=MemoryOut)
def update_memory(
    memory_id: str,
    payload: MemoryUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    mem = db.scalar(
        select(UserMemory).where(UserMemory.id == memory_id, UserMemory.user_id == current_user.id)
    )
    if not mem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory not found")
    data = payload.model_dump(exclude_unset=True)
    for v in data.values():
        if isinstance(v, str) and is_credential_content(v):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Credentials cannot be stored in memory",
            )
    for k, v in data.items():
        setattr(mem, k, v)
    db.commit()
    db.refresh(mem)
    return mem


@router.delete("/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memory(
    memory_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    mem = db.scalar(
        select(UserMemory).where(UserMemory.id == memory_id, UserMemory.user_id == current_user.id)
    )
    if not mem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory not found")
    db.delete(mem)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
