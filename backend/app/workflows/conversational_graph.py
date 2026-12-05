"""LangGraph Conversational Assistant workflow with memory, tool routing, and HITL approval."""

from datetime import datetime, timezone
from uuid import uuid4

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from sqlalchemy.orm import Session

from app.agents.llm_client import ParsedIntent, classify_user_intent
from app.agents.memory_agent import MemoryAgent
from app.agents.state import ChronosAgentState
from app.agents.supervisor import SupervisorAgent
from app.models import Conversation, ConversationMessage, User


def run_conversational_workflow(
    db: Session,
    user: User,
    message: str,
    conversation_id: str | None = None,
) -> dict:
    """Execute the typed LangGraph conversational workflow and persist conversation state."""
    if conversation_id:
        conv = db.get(Conversation, conversation_id)
        if not conv or conv.user_id != user.id:
            conv = Conversation(user_id=user.id, title=message[:60])
            db.add(conv)
            db.commit()
            db.refresh(conv)
    else:
        conv = Conversation(user_id=user.id, title=message[:60])
        db.add(conv)
        db.commit()
        db.refresh(conv)

    user_msg = ConversationMessage(
        conversation_id=conv.id,
        role="user",
        content=message,
    )
    db.add(user_msg)
    db.commit()

    parsed_holder: dict[str, ParsedIntent] = {}

    def node_load_memory(state: ChronosAgentState) -> ChronosAgentState:
        memories = MemoryAgent.load_memories(db, user.id)
        return {"memories": memories}

    def node_classify_intent(state: ChronosAgentState) -> ChronosAgentState:
        parsed = classify_user_intent(state["user_message"], state["timezone"])
        parsed_holder["parsed"] = parsed
        return {
            "intent": parsed.intent,
            "missing_info_question": parsed.clarification_question,
            "approval_status": "pending" if parsed.requires_approval else "not_required",
        }

    def node_execute_supervisor(state: ChronosAgentState) -> ChronosAgentState:
        parsed = parsed_holder["parsed"]
        result = SupervisorAgent.route_and_execute(
            db,
            user,
            parsed,
            approved=False,
            execution_id=state["execution_id"],
        )
        return {
            "assistant_response": result["assistant_response"],
            "proposed_tool_calls": result["tool_calls"],
            "structured_cards": result["structured_cards"],
            "pending_approval": result["pending_approval"],
        }

    graph_builder = StateGraph(ChronosAgentState)
    graph_builder.add_node("load_memory", node_load_memory)
    graph_builder.add_node("classify_intent", node_classify_intent)
    graph_builder.add_node("execute_supervisor", node_execute_supervisor)
    graph_builder.add_edge(START, "load_memory")
    graph_builder.add_edge("load_memory", "classify_intent")
    graph_builder.add_edge("classify_intent", "execute_supervisor")
    graph_builder.add_edge("execute_supervisor", END)

    checkpointer = MemorySaver()
    graph = graph_builder.compile(checkpointer=checkpointer)

    exec_id = uuid4().hex[:16]
    final_state = graph.invoke(
        {
            "execution_id": exec_id,
            "workflow_name": "conversational",
            "user_id": user.id,
            "conversation_id": conv.id,
            "timezone": user.timezone,
            "current_time_utc": datetime.now(timezone.utc).isoformat(),
            "user_message": message,
        },
        config={"configurable": {"thread_id": conv.id}},
    )

    asst_msg = ConversationMessage(
        conversation_id=conv.id,
        role="assistant",
        content=final_state.get("assistant_response", ""),
        tool_calls=final_state.get("proposed_tool_calls") or [],
        structured_cards=final_state.get("structured_cards") or [],
        pending_approval=final_state.get("pending_approval"),
    )
    db.add(asst_msg)
    db.commit()
    db.refresh(asst_msg)

    if asst_msg.pending_approval is not None:
        asst_msg.pending_approval = {**asst_msg.pending_approval, "message_id": asst_msg.id}
        db.commit()
        db.refresh(asst_msg)

    return {
        "conversation_id": conv.id,
        "message": asst_msg,
    }
