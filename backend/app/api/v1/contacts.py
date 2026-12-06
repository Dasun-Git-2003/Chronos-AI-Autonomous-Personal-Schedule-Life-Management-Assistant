"""Contacts CRUD REST endpoints (MongoDB)."""

import re

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pymongo import ASCENDING
from pymongo.database import Database

from app.api.deps import get_current_user
from app.database.mongo import Doc, new_id, to_doc, to_docs, utcnow
from app.database.session import get_db
from app.schemas.domain import ContactCreate, ContactOut, ContactUpdate

router = APIRouter(prefix="/contacts", tags=["Contacts"])


@router.get("", response_model=list[ContactOut])
def list_contacts(
    search: str | None = None,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    query: dict = {"user_id": current_user.id}
    if search:
        query["name"] = {"$regex": re.escape(search), "$options": "i"}
    return to_docs(list(db["contacts"].find(query).sort([("name", ASCENDING)])))


@router.post("", response_model=ContactOut, status_code=status.HTTP_201_CREATED)
def create_contact(
    payload: ContactCreate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    now = utcnow()
    cid = new_id()
    doc = {
        "_id": cid,
        "id": cid,
        "user_id": current_user.id,
        **payload.model_dump(),
        "created_at": now,
        "updated_at": now,
    }
    db["contacts"].insert_one(doc)
    return to_doc(doc)


@router.patch("/{contact_id}", response_model=ContactOut)
def update_contact(
    contact_id: str,
    payload: ContactUpdate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    contact = db["contacts"].find_one({"id": contact_id, "user_id": current_user.id})
    if not contact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contact not found")
    updates = payload.model_dump(exclude_unset=True)
    updates["updated_at"] = utcnow()
    db["contacts"].update_one({"id": contact_id, "user_id": current_user.id}, {"$set": updates})
    return to_doc(db["contacts"].find_one({"id": contact_id}))


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact(
    contact_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    res = db["contacts"].delete_one({"id": contact_id, "user_id": current_user.id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contact not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
