"""LangGraph Conversational Assistant workflow with memory, multi-action routing, and HITL approval."""

from datetime import UTC, datetime
from uuid import uuid4

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from pymongo.database import Database

from app.agents.llm_client import AgentExecutionPlan, plan_user_request
from app.agents.memory_agent import MemoryAgent
from app.agents.state import ChronosAgentState
from app.agents.supervisor import SupervisorAgent
from app.database.mongo import Doc, new_id, to_doc, utcnow


def run_conversational_workflow(
    db: Database,
    user: Doc,
    message: str,
    conversation_id: str | None = None,
) -> dict:
    """Execute the typed LangGraph conversational workflow and persist conversation state in MongoDB."""
    now = utcnow()
    conv = None
    if conversation_id:
        conv = db["conversations"].find_one({"id": conversation_id, "user_id": user.id})
    if conv is None:
        cid = new_id()
        conv = {
            "_id": cid,
            "id": cid,
            "user_id": user.id,
            "title": message[:60],
            "created_at": now,
            "updated_at": now,
        }
        db["conversations"].insert_one(conv)
    else:
        db["conversations"].update_one({"id": conv["id"]}, {"$set": {"updated_at": now}})

    umid = new_id()
    db["conversation_messages"].insert_one(
        {
            "_id": umid,
            "id": umid,
            "conversation_id": conv["id"],
            "role": "user",
            "content": message,
            "tool_calls": None,
            "structured_cards": None,
            "pending_approval": None,
            "created_at": now,
        }
    )

    plan_holder: dict[str, AgentExecutionPlan] = {}

    def node_load_memory(state: ChronosAgentState) -> ChronosAgentState:
        memories = MemoryAgent.load_memories(db, user.id)
        return {"memories": memories}

    def node_plan_actions(state: ChronosAgentState) -> ChronosAgentState:
        plan = plan_user_request(
            state["user_message"],
            state["timezone"],
            memories=state.get("memories"),
        )
        plan_holder["plan"] = plan
        primary_intent = (
            "security_block"
            if plan.security_blocked
            else "clarify"
            if (plan.clarification_question and not plan.actions)
            else (plan.actions[0].action if plan.actions else "general_chat")
        )
        needs_approval = any(a.requires_approval for a in plan.actions)
        return {
            "intent": primary_intent,
            "missing_info_question": plan.clarification_question,
            "approval_status": "pending" if needs_approval else "not_required",
        }

    def node_execute_supervisor(state: ChronosAgentState) -> ChronosAgentState:
        plan = plan_holder["plan"]
        result = SupervisorAgent.execute_plan(
            db,
            user,
            plan,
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
    graph_builder.add_node("plan_actions", node_plan_actions)
    graph_builder.add_node("execute_supervisor", node_execute_supervisor)
    graph_builder.add_edge(START, "load_memory")
    graph_builder.add_edge("load_memory", "plan_actions")
    graph_builder.add_edge("plan_actions", "execute_supervisor")
    graph_builder.add_edge("execute_supervisor", END)

    checkpointer = MemorySaver()
    graph = graph_builder.compile(checkpointer=checkpointer)

    exec_id = uuid4().hex[:16]
    final_state = graph.invoke(
        {
            "execution_id": exec_id,
            "workflow_name": "conversational",
            "user_id": user.id,
            "conversation_id": conv["id"],
            "timezone": user.timezone,
            "current_time_utc": datetime.now(UTC).isoformat(),
            "user_message": message,
        },
        config={"configurable": {"thread_id": conv["id"]}},
    )

    amid = new_id()
    pending = final_state.get("pending_approval")
    if pending is not None:
        pending = {**pending, "message_id": amid}

    asst_doc = {
        "_id": amid,
        "id": amid,
        "conversation_id": conv["id"],
        "role": "assistant",
        "content": final_state.get("assistant_response", ""),
        "tool_calls": final_state.get("proposed_tool_calls") or [],
        "structured_cards": final_state.get("structured_cards") or [],
        "pending_approval": pending,
        "created_at": utcnow(),
    }
    db["conversation_messages"].insert_one(asst_doc)

    return {
        "conversation_id": conv["id"],
        "message": to_doc(asst_doc),
    }
