"""Persistent user memory CRUD endpoints with credential protection (MongoDB)."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pymongo import DESCENDING
from pymongo.database import Database

from app.agents.memory_agent import MemoryAgent, is_credential_content
from app.api.deps import get_current_user
from app.database.mongo import Doc, to_doc, to_docs, utcnow
from app.database.session import get_db
from app.schemas.domain import MemoryCreate, MemoryOut, MemoryUpdate

router = APIRouter(prefix="/memories", tags=["Memory"])


@router.get("", response_model=list[MemoryOut])
def list_memories(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return to_docs(
        list(db["user_memories"].find({"user_id": current_user.id}).sort([("updated_at", DESCENDING)]))
    )


@router.post("", response_model=MemoryOut, status_code=status.HTTP_201_CREATED)
def create_memory(
    payload: MemoryCreate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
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
    return to_doc(db["user_memories"].find_one({"id": res["id"]}))


@router.patch("/{memory_id}", response_model=MemoryOut)
def update_memory(
    memory_id: str,
    payload: MemoryUpdate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    mem = db["user_memories"].find_one({"id": memory_id, "user_id": current_user.id})
    if not mem:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory not found")
    data = payload.model_dump(exclude_unset=True)
    for v in data.values():
        if isinstance(v, str) and is_credential_content(v):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Credentials cannot be stored in memory",
            )
    data["updated_at"] = utcnow()
    db["user_memories"].update_one({"id": memory_id, "user_id": current_user.id}, {"$set": data})
    return to_doc(db["user_memories"].find_one({"id": memory_id}))


@router.delete("/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memory(
    memory_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    res = db["user_memories"].delete_one({"id": memory_id, "user_id": current_user.id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Memory not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
