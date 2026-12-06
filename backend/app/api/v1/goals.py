"""Personal Goals CRUD REST endpoints (MongoDB)."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pymongo import DESCENDING
from pymongo.database import Database

from app.api.deps import get_current_user
from app.database.mongo import Doc, encode_date, new_id, to_doc, to_docs, utcnow
from app.database.session import get_db
from app.schemas.domain import GoalCreate, GoalOut, GoalUpdate

router = APIRouter(prefix="/goals", tags=["Goals"])


@router.get("", response_model=list[GoalOut])
def list_goals(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    return to_docs(list(db["goals"].find({"user_id": current_user.id}).sort([("created_at", DESCENDING)])))


@router.post("", response_model=GoalOut, status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: GoalCreate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    now = utcnow()
    gid = new_id()
    data = payload.model_dump()
    data["target_date"] = encode_date(data.get("target_date"))
    doc = {
        "_id": gid,
        "id": gid,
        "user_id": current_user.id,
        **data,
        "created_at": now,
        "updated_at": now,
    }
    db["goals"].insert_one(doc)
    return to_doc(doc)


@router.patch("/{goal_id}", response_model=GoalOut)
def update_goal(
    goal_id: str,
    payload: GoalUpdate,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    goal = db["goals"].find_one({"id": goal_id, "user_id": current_user.id})
    if not goal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
    updates = payload.model_dump(exclude_unset=True)
    if "target_date" in updates:
        updates["target_date"] = encode_date(updates["target_date"])
    if updates.get("progress", goal.get("progress", 0)) >= 100:
        updates["status"] = "completed"
    updates["updated_at"] = utcnow()
    db["goals"].update_one({"id": goal_id, "user_id": current_user.id}, {"$set": updates})
    return to_doc(db["goals"].find_one({"id": goal_id}))


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(
    goal_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    res = db["goals"].delete_one({"id": goal_id, "user_id": current_user.id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
