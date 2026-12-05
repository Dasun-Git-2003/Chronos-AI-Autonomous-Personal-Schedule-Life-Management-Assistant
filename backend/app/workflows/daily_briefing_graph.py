"""LangGraph Daily Briefing workflow with deterministic validation & bounded repair retry."""

from datetime import date, datetime, timezone
from uuid import uuid4

from langgraph.graph import END, START, StateGraph
from sqlalchemy.orm import Session

from app.agents.calendar_agent import CalendarAgent
from app.agents.email_agent import EmailAgent
from app.agents.llm_client import generate_recommendations_text
from app.agents.planning_agent import PlanningAgent
from app.agents.priority_agent import PriorityAgent
from app.agents.special_dates_agent import SpecialDatesAgent
from app.agents.state import ChronosAgentState
from app.agents.supervisor import log_agent_execution
from app.agents.task_agent import TaskAgent
from app.models import User
from app.services.planning_service import validate_schedule_blocks
from app.utils.dates import local_today


def run_daily_briefing_workflow(
    db: Session,
    user: User,
    target_date: date | None = None,
    force_send: bool = False,
) -> dict:
    """Run the end-to-end LangGraph daily briefing pipeline with bounded plan repair."""
    plan_date = target_date or local_today(user.timezone)
    exec_id = uuid4().hex[:16]

    def node_retrieve_context(state: ChronosAgentState) -> ChronosAgentState:
        cal = CalendarAgent.get_events_for_date(db, user.id, user.timezone, plan_date)
        tasks = TaskAgent.list_pending(db, user.id)
        specials = SpecialDatesAgent.upcoming_all(db, user.id, user.timezone, days=30)
        return {
            "calendar_events": cal,
            "tasks": tasks,
            "special_events": specials,
            "repair_attempts": 0,
        }

    def node_prioritize_and_plan(state: ChronosAgentState) -> ChronosAgentState:
        PriorityAgent.reprioritize_user_tasks(db, user.id)
        plan = PlanningAgent.build_validated_daily_plan(db, user.id, user.timezone, plan_date)
        return {
            "draft_plan": plan,
            "validation_errors": plan.get("validation_errors", []),
        }

    def node_repair_plan(state: ChronosAgentState) -> ChronosAgentState:
        attempts = state.get("repair_attempts", 0) + 1
        plan = PlanningAgent.build_validated_daily_plan(db, user.id, user.timezone, plan_date)
        errors = validate_schedule_blocks(plan.get("generated_schedule", []))
        return {
            "draft_plan": plan,
            "validation_errors": errors,
            "repair_attempts": attempts,
        }

    def should_repair(state: ChronosAgentState) -> str:
        if state.get("validation_errors") and state.get("repair_attempts", 0) < 2:
            return "repair"
        return "proceed"

    def node_recommendations(state: ChronosAgentState) -> ChronosAgentState:
        plan = state.get("draft_plan") or {}
        fallback_recs = plan.get("ai_recommendations") or [
            "Focus on your highest-priority block first before checking messages."
        ]
        summary = (
            f"Tasks pending: {len(state.get('tasks', []))}, "
            f"Calendar events: {len(state.get('calendar_events', []))}, "
            f"Upcoming special dates: {len(state.get('special_events', []))}"
        )
        recs = generate_recommendations_text(summary, fallback_recs)
        return {"recommendations": recs}

    def node_send_email(state: ChronosAgentState) -> ChronosAgentState:
        result = EmailAgent.send_daily_briefing(
            db, user, force=force_send, recommendations=state.get("recommendations")
        )
        log_agent_execution(
            db, user.id, "daily_briefing", exec_id, "daily_briefing_workflow", "completed", 0
        )
        return {"email_result": result}

    builder = StateGraph(ChronosAgentState)
    builder.add_node("retrieve_context", node_retrieve_context)
    builder.add_node("prioritize_and_plan", node_prioritize_and_plan)
    builder.add_node("repair_plan", node_repair_plan)
    builder.add_node("recommendations", node_recommendations)
    builder.add_node("send_email", node_send_email)

    builder.add_edge(START, "retrieve_context")
    builder.add_edge("retrieve_context", "prioritize_and_plan")
    builder.add_conditional_edges(
        "prioritize_and_plan",
        should_repair,
        {"repair": "repair_plan", "proceed": "recommendations"},
    )
    builder.add_conditional_edges(
        "repair_plan",
        should_repair,
        {"repair": "repair_plan", "proceed": "recommendations"},
    )
    builder.add_edge("recommendations", "send_email")
    builder.add_edge("send_email", END)

    graph = builder.compile()
    final_state = graph.invoke(
        {
            "execution_id": exec_id,
            "workflow_name": "daily_briefing",
            "user_id": user.id,
            "timezone": user.timezone,
            "current_time_utc": datetime.now(timezone.utc).isoformat(),
        }
    )
    return {
        "execution_id": exec_id,
        "plan": final_state.get("draft_plan"),
        "recommendations": final_state.get("recommendations"),
        "email_result": final_state.get("email_result"),
    }
