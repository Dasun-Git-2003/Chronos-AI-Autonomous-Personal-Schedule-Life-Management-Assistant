"""AI Assistant conversational endpoints, SSE streaming, and HITL approval gates (MongoDB)."""

import json

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database

from app.agents.llm_client import AgentExecutionPlan, ParsedIntent
from app.agents.supervisor import SupervisorAgent
from app.api.deps import get_current_user
from app.database.mongo import Doc, new_id, to_doc, to_docs, utcnow
from app.database.session import get_db
from app.schemas.domain import (
    AssistantApprovalRequest,
    AssistantChatRequest,
    ConversationMessageOut,
    ConversationOut,
)
from app.workflows.conversational_graph import run_conversational_workflow

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])


def _hydrate_conversation(db: Database, raw_conv: dict) -> Doc:
    msgs = to_docs(
        list(
            db["conversation_messages"]
            .find({"conversation_id": raw_conv["id"]})
            .sort([("created_at", ASCENDING)])
        )
    )
    conv = to_doc(raw_conv)
    assert conv is not None
    conv["messages"] = msgs
    return conv


@router.post("/chat")
def chat(
    payload: AssistantChatRequest,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    result = run_conversational_workflow(
        db, current_user, payload.message, conversation_id=payload.conversation_id
    )
    return {
        "conversation_id": result["conversation_id"],
        "message": ConversationMessageOut.model_validate(result["message"]).model_dump(mode="json"),
    }


@router.post("/chat/stream")
def chat_stream(
    payload: AssistantChatRequest,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    result = run_conversational_workflow(
        db, current_user, payload.message, conversation_id=payload.conversation_id
    )
    msg_out = ConversationMessageOut.model_validate(result["message"]).model_dump(mode="json")

    def event_stream():
        text = msg_out["content"]
        words = text.split(" ")
        for idx in range(0, len(words), 4):
            chunk = " ".join(words[idx : idx + 4]) + (" " if idx + 4 < len(words) else "")
            yield f"data: {json.dumps({'type': 'token', 'content': chunk})}\n\n"
        yield f"data: {json.dumps({'type': 'done', 'conversation_id': result['conversation_id'], 'message': msg_out})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    convs = list(
        db["conversations"].find({"user_id": current_user.id}).sort([("updated_at", DESCENDING)])
    )
    return [_hydrate_conversation(db, c) for c in convs]


@router.get("/conversations/{conversation_id}", response_model=ConversationOut)
def get_conversation(
    conversation_id: str,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    conv = db["conversations"].find_one({"id": conversation_id, "user_id": current_user.id})
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    return _hydrate_conversation(db, conv)


@router.post("/approve-action")
def approve_action(
    payload: AssistantApprovalRequest,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    conv = db["conversations"].find_one({"id": payload.conversation_id, "user_id": current_user.id})
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    msg = db["conversation_messages"].find_one(
        {"id": payload.message_id, "conversation_id": conv["id"]}
    )
    if not msg or not msg.get("pending_approval"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No pending approval found")

    action_spec = msg["pending_approval"]
    if "plan" in action_spec:
        plan = AgentExecutionPlan.model_validate(action_spec["plan"])
        result = SupervisorAgent.execute_plan(db, current_user, plan, approved=True)
    else:
        parsed = ParsedIntent(
            intent=action_spec["action"],
            requires_approval=True,
            arguments=action_spec.get("arguments", {}),
        )
        result = SupervisorAgent.route_and_execute(db, current_user, parsed, approved=True)

    db["conversation_messages"].update_one(
        {"id": msg["id"]}, {"$set": {"pending_approval": None}}
    )

    fid = new_id()
    follow_up = {
        "_id": fid,
        "id": fid,
        "conversation_id": conv["id"],
        "role": "assistant",
        "content": result["assistant_response"],
        "tool_calls": result["tool_calls"],
        "structured_cards": result["structured_cards"],
        "pending_approval": None,
        "created_at": utcnow(),
    }
    db["conversation_messages"].insert_one(follow_up)

    return {
        "status": "approved",
        "message": ConversationMessageOut.model_validate(to_doc(follow_up)).model_dump(mode="json"),
    }


@router.post("/reject-action")
def reject_action(
    payload: AssistantApprovalRequest,
    current_user: Doc = Depends(get_current_user),
    db: Database = Depends(get_db),
):
    conv = db["conversations"].find_one({"id": payload.conversation_id, "user_id": current_user.id})
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    msg = db["conversation_messages"].find_one(
        {"id": payload.message_id, "conversation_id": conv["id"]}
    )
    if not msg or not msg.get("pending_approval"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No pending approval found")

    db["conversation_messages"].update_one(
        {"id": msg["id"]}, {"$set": {"pending_approval": None}}
    )

    fid = new_id()
    follow_up = {
        "_id": fid,
        "id": fid,
        "conversation_id": conv["id"],
        "role": "assistant",
        "content": "Action cancelled as requested. No changes were made.",
        "tool_calls": None,
        "structured_cards": None,
        "pending_approval": None,
        "created_at": utcnow(),
    }
    db["conversation_messages"].insert_one(follow_up)
    return {
        "status": "rejected",
        "message": ConversationMessageOut.model_validate(to_doc(follow_up)).model_dump(mode="json"),
    }
