"""AI Assistant conversational endpoints, SSE streaming, and HITL approval gates."""

import json

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.agents.llm_client import ParsedIntent
from app.agents.supervisor import SupervisorAgent
from app.api.deps import get_current_user
from app.database.session import get_db
from app.models import Conversation, ConversationMessage, User
from app.schemas.domain import (
    AssistantApprovalRequest,
    AssistantChatRequest,
    ConversationMessageOut,
    ConversationOut,
)
from app.workflows.conversational_graph import run_conversational_workflow

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])


@router.post("/chat")
def chat(
    payload: AssistantChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list(
        db.scalars(
            select(Conversation)
            .options(selectinload(Conversation.messages))
            .where(Conversation.user_id == current_user.id)
            .order_by(Conversation.updated_at.desc())
        ).all()
    )


@router.get("/conversations/{conversation_id}", response_model=ConversationOut)
def get_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = db.scalar(
        select(Conversation)
        .options(selectinload(Conversation.messages))
        .where(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    return conv


@router.post("/approve-action")
def approve_action(
    payload: AssistantApprovalRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = db.scalar(
        select(Conversation).where(
            Conversation.id == payload.conversation_id,
            Conversation.user_id == current_user.id,
        )
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    msg = db.scalar(
        select(ConversationMessage).where(
            ConversationMessage.id == payload.message_id,
            ConversationMessage.conversation_id == conv.id,
        )
    )
    if not msg or not msg.pending_approval:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No pending approval found")

    action_spec = msg.pending_approval
    parsed = ParsedIntent(
        intent=action_spec["action"],
        requires_approval=True,
        arguments=action_spec.get("arguments", {}),
    )
    result = SupervisorAgent.route_and_execute(db, current_user, parsed, approved=True)

    msg.pending_approval = None
    db.commit()

    follow_up = ConversationMessage(
        conversation_id=conv.id,
        role="assistant",
        content=result["assistant_response"],
        tool_calls=result["tool_calls"],
        structured_cards=result["structured_cards"],
    )
    db.add(follow_up)
    db.commit()
    db.refresh(follow_up)

    return {
        "status": "approved",
        "message": ConversationMessageOut.model_validate(follow_up).model_dump(mode="json"),
    }


@router.post("/reject-action")
def reject_action(
    payload: AssistantApprovalRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = db.scalar(
        select(Conversation).where(
            Conversation.id == payload.conversation_id,
            Conversation.user_id == current_user.id,
        )
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    msg = db.scalar(
        select(ConversationMessage).where(
            ConversationMessage.id == payload.message_id,
            ConversationMessage.conversation_id == conv.id,
        )
    )
    if not msg or not msg.pending_approval:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No pending approval found")

    msg.pending_approval = None
    follow_up = ConversationMessage(
        conversation_id=conv.id,
        role="assistant",
        content="Action cancelled as requested. No changes were made.",
    )
    db.add(follow_up)
    db.commit()
    db.refresh(follow_up)
    return {
        "status": "rejected",
        "message": ConversationMessageOut.model_validate(follow_up).model_dump(mode="json"),
    }
