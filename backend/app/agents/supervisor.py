"""Supervisor agent coordinating specialized Chronos agents and approval gates."""

from datetime import date, datetime, timezone
import time
from typing import Any
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.analytics_agent import AnalyticsAgent
from app.agents.calendar_agent import CalendarAgent
from app.agents.email_agent import EmailAgent
from app.agents.llm_client import ParsedIntent, classify_user_intent
from app.agents.memory_agent import MemoryAgent
from app.agents.planning_agent import PlanningAgent
from app.agents.special_dates_agent import SpecialDatesAgent
from app.agents.task_agent import TaskAgent
from app.models import AgentExecutionLog, CalendarEvent, User, UserPreference
from app.utils.dates import local_today


def log_agent_execution(
    db: Session,
    user_id: str | None,
    workflow_name: str,
    execution_id: str,
    agent_name: str,
    status: str,
    duration_ms: int,
    error_message: str | None = None,
) -> None:
    db.add(
        AgentExecutionLog(
            user_id=user_id,
            workflow_name=workflow_name,
            execution_id=execution_id,
            agent_name=agent_name,
            execution_status=status,
            execution_duration_ms=duration_ms,
            error_message=error_message,
        )
    )
    db.commit()


class SupervisorAgent:
    """Central supervisor routing validated intents to deterministic tools and specialized agents."""

    @staticmethod
    def route_and_execute(
        db: Session,
        user: User,
        parsed: ParsedIntent,
        approved: bool = False,
        execution_id: str | None = None,
    ) -> dict[str, Any]:
        exec_id = execution_id or uuid4().hex[:16]
        t0 = time.monotonic()
        tool_calls: list[dict[str, Any]] = []
        structured_cards: list[dict[str, Any]] = []
        pending_approval: dict[str, Any] | None = None

        if parsed.intent == "security_block":
            return {
                "assistant_response": parsed.clarification_question
                or "Request blocked by Chronos security policy.",
                "tool_calls": [],
                "structured_cards": [],
                "pending_approval": None,
            }

        if parsed.intent == "clarify":
            return {
                "assistant_response": parsed.clarification_question
                or "Could you clarify the missing details so I can complete this for you?",
                "tool_calls": [],
                "structured_cards": [],
                "pending_approval": None,
            }

        # Check HITL approval gate
        if parsed.requires_approval and not approved:
            summary = (
                "Cancel matching calendar event(s)"
                if parsed.intent == "cancel_event"
                else "Reschedule incomplete tasks into today's available slots"
            )
            return {
                "assistant_response": f"Approval required before proceeding: {summary}. Please approve or reject.",
                "tool_calls": [],
                "structured_cards": [],
                "pending_approval": {
                    "action": parsed.intent,
                    "summary": summary,
                    "arguments": parsed.arguments,
                },
            }

        try:
            args = parsed.arguments
            if parsed.intent == "create_task":
                deadline = (
                    datetime.fromisoformat(args["deadline"]) if args.get("deadline") else None
                )
                task = TaskAgent.add_task(
                    db,
                    user.id,
                    title=args["title"],
                    priority=args.get("priority", "Medium"),
                    deadline=deadline,
                )
                tool_calls.append({"name": "create_task", "status": "completed", "summary": task["title"]})
                structured_cards.append({"type": "task", "data": task})
                reply = f"Task added: **{task['title']}** (Priority: {task['priority']})."

            elif parsed.intent == "create_calendar_event":
                ev = CalendarAgent.create_event(
                    db,
                    user.id,
                    title=args["title"],
                    start_time=datetime.fromisoformat(args["start_time"]),
                    end_time=datetime.fromisoformat(args["end_time"]),
                    recurrence_rule=args.get("recurrence_rule"),
                )
                tool_calls.append({"name": "create_calendar_event", "status": "completed", "summary": ev["title"]})
                structured_cards.append({"type": "calendar_event", "data": ev})
                reply = f"Scheduled **{ev['title']}** on your calendar."

            elif parsed.intent == "cancel_event":
                events = db.scalars(
                    select(CalendarEvent)
                    .where(CalendarEvent.user_id == user.id)
                    .order_by(CalendarEvent.start_time.asc())
                ).all()
                target_d = args.get("target_date")
                matched = [
                    e
                    for e in events
                    if not target_d or e.start_time.date().isoformat() == target_d
                ]
                if not matched:
                    reply = "No matching calendar events were found to cancel."
                else:
                    ev = matched[0]
                    CalendarAgent.delete_event(db, user.id, ev.id)
                    tool_calls.append({"name": "delete_calendar_event", "status": "completed", "summary": ev.title})
                    reply = f"Cancelled calendar event: **{ev.title}**."

            elif parsed.intent == "create_special_event":
                ev = SpecialDatesAgent.add_special_date(
                    db,
                    user.id,
                    user.timezone,
                    title=args["title"],
                    event_type=args.get("event_type", "birthday"),
                    person_name=args.get("person_name"),
                    relationship=args.get("relationship"),
                    event_date=args["event_date"],
                )
                tool_calls.append({"name": "create_special_event", "status": "completed", "summary": ev["title"]})
                structured_cards.append({"type": "special_event", "data": ev})
                reply = (
                    f"Saved **{ev['title']}** ({ev['next_occurrence']}, "
                    f"{ev['days_remaining']} day(s) remaining)."
                )

            elif parsed.intent == "query_special_events":
                if args.get("event_type") == "birthday":
                    items = SpecialDatesAgent.upcoming_birthdays(db, user.id, user.timezone, days=45)
                else:
                    items = SpecialDatesAgent.upcoming_all(db, user.id, user.timezone, days=45)
                tool_calls.append({"name": "get_upcoming_special_events", "status": "completed", "summary": f"{len(items)} found"})
                if items:
                    lines = [f"- {e['title']} ({e['next_occurrence']}, {e['days_remaining']}d)" for e in items[:6]]
                    reply = "Upcoming special dates:\n" + "\n".join(lines)
                else:
                    reply = "No birthdays or special dates are coming up in the next 45 days."

            elif parsed.intent == "query_today_plan":
                td = date.fromisoformat(args["target_date"]) if args.get("target_date") else local_today(user.timezone)
                plan = PlanningAgent.build_validated_daily_plan(db, user.id, user.timezone, td)
                tool_calls.append({"name": "generate_daily_plan", "status": "completed", "summary": plan["plan_date"]})
                structured_cards.append({"type": "schedule", "data": plan})
                reply = (
                    f"Here is your validated schedule for **{plan['plan_date']}** "
                    f"({plan['total_planned_minutes']} minutes of focused task blocks)."
                )

            elif parsed.intent == "find_free_slots":
                td = date.fromisoformat(args["target_date"]) if args.get("target_date") else local_today(user.timezone)
                min_d = int(args.get("min_duration", 60))
                slots = CalendarAgent.find_slots(db, user.id, user.timezone, td, min_duration=min_d)
                tool_calls.append({"name": "find_available_slots", "status": "completed", "summary": f"{len(slots)} slot(s)"})
                if slots:
                    reply = f"Found {len(slots)} open slot(s) of at least {min_d} minutes on {td.isoformat()}."
                else:
                    reply = f"No contiguous {min_d}-minute free slot is available on {td.isoformat()}."

            elif parsed.intent == "reschedule_tasks":
                plan = PlanningAgent.reschedule(db, user.id, user.timezone)
                tool_calls.append({"name": "reschedule_incomplete_tasks", "status": "completed", "summary": plan["plan_date"]})
                structured_cards.append({"type": "schedule", "data": plan})
                reply = f"Rescheduled your incomplete tasks into today's validated plan ({plan['total_planned_minutes']}m)."

            elif parsed.intent == "query_deadlines":
                pending = TaskAgent.list_pending(db, user.id)
                overdue = TaskAgent.list_overdue(db, user.id)
                tool_calls.append({"name": "get_pending_tasks", "status": "completed", "summary": f"{len(pending)} pending, {len(overdue)} overdue"})
                reply = f"You have {len(overdue)} overdue task(s) and {len(pending)} active task(s)."

            elif parsed.intent == "send_briefing":
                res = EmailAgent.send_daily_briefing(db, user, force=True)
                tool_calls.append({"name": "send_daily_briefing", "status": "completed", "summary": res["delivery_status"]})
                reply = f"Daily briefing processed ({res['delivery_status']}) to {res['recipient']}."

            elif parsed.intent == "query_analytics":
                metrics = AnalyticsAgent.analyze(db, user.id, days=7)
                tool_calls.append({"name": "compute_productivity_metrics", "status": "completed", "summary": f"{metrics['completion_rate']}%"})
                reply = (
                    f"This week you completed **{metrics['completed_count']}** of **{metrics['total_tasks']}** "
                    f"tasks ({metrics['completion_rate']}% completion rate)."
                )

            elif parsed.intent == "update_preference":
                pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user.id))
                if pref and args.get("daily_email_time"):
                    pref.daily_email_time = args["daily_email_time"]
                    db.commit()
                    tool_calls.append({"name": "update_preferences", "status": "completed", "summary": pref.daily_email_time})
                    reply = f"Updated your daily email briefing delivery time to **{pref.daily_email_time}**."
                else:
                    reply = "Could not update preferences."

            elif parsed.intent == "save_memory":
                mem = MemoryAgent.save_memory(
                    db,
                    user.id,
                    memory_type=args.get("memory_type", "preference"),
                    memory_key=args.get("memory_key", "note"),
                    memory_value=args["memory_value"],
                )
                tool_calls.append({"name": "save_memory", "status": "completed", "summary": mem["memory_value"]})
                reply = f"Remembered: \"{mem['memory_value']}\"."

            else:
                pending = TaskAgent.list_pending(db, user.id)
                reply = (
                    f"I'm Chronos AI, ready to help. You currently have {len(pending)} active task(s). "
                    "You can ask me to add tasks, check birthdays, find free slots, build your daily plan, or send your briefing."
                )

            duration_ms = int((time.monotonic() - t0) * 1000)
            log_agent_execution(db, user.id, "conversational", exec_id, "supervisor", "completed", duration_ms)
            return {
                "assistant_response": reply,
                "tool_calls": tool_calls,
                "structured_cards": structured_cards,
                "pending_approval": pending_approval,
            }
        except Exception as exc:
            duration_ms = int((time.monotonic() - t0) * 1000)
            log_agent_execution(
                db, user.id, "conversational", exec_id, "supervisor", "failed", duration_ms, str(exc)
            )
            return {
                "assistant_response": f"I was unable to complete that operation safely: {exc}",
                "tool_calls": tool_calls,
                "structured_cards": [],
                "pending_approval": None,
            }
