"""Reminders and in-app notifications REST endpoints (MongoDB)."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pymongo import DESCENDING
from pymongo.database import Database

from app.api.deps import get_current_user
from app.database.mongo import Doc, to_doc, to_docs
from app.database.session import get_db
from app.schemas.domain import NotificationOut, ReminderCreate, ReminderOut, ReminderUpdate
from app.services import reminder_service

router = APIRouter(tags=["Reminders & Notifications"])


@router.get("/reminders", response_model=list[ReminderOut])
def list_reminders(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return reminder_service.list_reminders(db, current_user.id)


@router.post("/reminders", response_model=ReminderOut, status_code=status.HTTP_201_CREATED)
def create_reminder(
    payload: ReminderCreate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return reminder_service.create_reminder(db, current_user.id, payload)


@router.post("/reminders/sync-due", response_model=list[ReminderOut])
def sync_due_reminders(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    reminder_service.generate_due_reminders_for_user(db, current_user)
    reminder_service.dispatch_due_reminders(db, current_user)
    return reminder_service.list_reminders(db, current_user.id)


@router.patch("/reminders/{reminder_id}", response_model=ReminderOut)
def update_reminder(
    reminder_id: str,
    payload: ReminderUpdate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return reminder_service.update_reminder(db, current_user.id, reminder_id, payload)


@router.delete("/reminders/{reminder_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reminder(
    reminder_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    reminder_service.delete_reminder(db, current_user.id, reminder_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return to_docs(
        list(
            db["notifications"]
            .find({"user_id": current_user.id})
            .sort([("created_at", DESCENDING)])
            .limit(50)
        )
    )


@router.post("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    notif = db["notifications"].find_one({"id": notification_id, "user_id": current_user.id})
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    db["notifications"].update_one({"id": notification_id}, {"$set": {"is_read": True}})
    return to_doc(db["notifications"].find_one({"id": notification_id}))
