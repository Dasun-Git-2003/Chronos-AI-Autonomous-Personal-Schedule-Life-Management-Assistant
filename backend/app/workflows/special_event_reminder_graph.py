"""LangGraph Special Event Reminder workflow."""

from datetime import datetime, timezone
from uuid import uuid4

from langgraph.graph import END, START, StateGraph
from sqlalchemy.orm import Session

from app.agents.special_dates_agent import SpecialDatesAgent
from app.agents.state import ChronosAgentState
from app.agents.supervisor import log_agent_execution
from app.models import User
from app.services.reminder_service import dispatch_due_reminders, generate_due_reminders_for_user


def run_special_event_reminder_workflow(db: Session, user: User) -> dict:
    exec_id = uuid4().hex[:16]

    def node_identify(state: ChronosAgentState) -> ChronosAgentState:
        upcoming = SpecialDatesAgent.upcoming_all(db, user.id, user.timezone, days=30)
        created = generate_due_reminders_for_user(db, user)
        return {
            "special_events": upcoming,
            "tool_results": [{"created_reminders": len(created)}],
        }

    def node_dispatch(state: ChronosAgentState) -> ChronosAgentState:
        sent = dispatch_due_reminders(db, user)
        log_agent_execution(
            db, user.id, "special_event_reminder", exec_id, "reminder_agent", "completed", 0
        )
        return {"tool_results": state.get("tool_results", []) + [{"dispatched": sent}]}

    builder = StateGraph(ChronosAgentState)
    builder.add_node("identify", node_identify)
    builder.add_node("dispatch", node_dispatch)
    builder.add_edge(START, "identify")
    builder.add_edge("identify", "dispatch")
    builder.add_edge("dispatch", END)

    graph = builder.compile()
    final_state = graph.invoke(
        {
            "execution_id": exec_id,
            "workflow_name": "special_event_reminder",
            "user_id": user.id,
            "timezone": user.timezone,
            "current_time_utc": datetime.now(timezone.utc).isoformat(),
        }
    )
    return {"execution_id": exec_id, "results": final_state.get("tool_results", [])}
