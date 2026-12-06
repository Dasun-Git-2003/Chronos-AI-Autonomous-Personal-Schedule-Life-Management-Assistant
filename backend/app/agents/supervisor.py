"""Supervisor agent executing single & multi-action Chronos plans with deduplication and HITL gates."""

import re
import time
from datetime import date, datetime, timedelta
from typing import Any
from uuid import uuid4

from pymongo import ASCENDING
from pymongo.database import Database

from app.agents.analytics_agent import AnalyticsAgent
from app.agents.calendar_agent import CalendarAgent
from app.agents.email_agent import EmailAgent
from app.agents.llm_client import AgentExecutionPlan, ParsedIntent, ToolAction
from app.agents.memory_agent import MemoryAgent
from app.agents.planning_agent import PlanningAgent
from app.agents.special_dates_agent import SpecialDatesAgent
from app.agents.task_agent import TaskAgent
from app.database.mongo import Doc, ensure_utc, new_id, utcnow
from app.schemas.domain import ReminderCreate
from app.schemas.task import TaskUpdate
from app.services import reminder_service, task_service
from app.utils.dates import get_zone, local_today


def log_agent_execution(
    db: Database,
    user_id: str | None,
    workflow_name: str,
    execution_id: str,
    agent_name: str,
    status: str,
    duration_ms: int,
    error_message: str | None = None,
) -> None:
    lid = new_id()
    db["agent_execution_logs"].insert_one(
        {
            "_id": lid,
            "id": lid,
            "user_id": user_id,
            "workflow_name": workflow_name,
            "execution_id": execution_id,
            "agent_name": agent_name,
            "execution_status": status,
            "execution_duration_ms": duration_ms,
            "token_usage": None,
            "error_message": error_message,
            "created_at": utcnow(),
        }
    )


def _find_task_by_query(db: Database, user_id: str, query_text: str) -> dict | None:
    if not query_text:
        return None
    exact = db["tasks"].find_one(
        {"user_id": user_id, "title": {"$regex": f"^{re.escape(query_text)}$", "$options": "i"}}
    )
    if exact:
        return exact
    return db["tasks"].find_one(
        {"user_id": user_id, "title": {"$regex": re.escape(query_text[:40]), "$options": "i"}}
    )


def _execute_single_action(
    db: Database,
    user: Doc,
    act: ToolAction,
    tool_calls: list[dict[str, Any]],
    structured_cards: list[dict[str, Any]],
    summaries: list[str],
) -> None:
    kind = act.action

    if kind == "create_task" and act.title:
        # Deduplicate by title for user
        existing = db["tasks"].find_one(
            {"user_id": user.id, "title": {"$regex": f"^{re.escape(act.title.strip())}$", "$options": "i"}}
        )
        deadline = datetime.fromisoformat(act.start_time_iso) if act.start_time_iso else None
        if existing:
            task = task_service.update_task(
                db,
                user.id,
                existing["id"],
                TaskUpdate(
                    priority=act.priority or existing.get("priority"),
                    deadline=deadline or existing.get("deadline"),
                    estimated_duration_minutes=act.duration_minutes or existing.get("estimated_duration_minutes"),
                ),
            ).model_dump(mode="json")
            tool_calls.append({"name": "update_task", "status": "completed", "summary": task["title"]})
            summaries.append(f"Updated existing task **{task['title']}**")
        else:
            task = TaskAgent.add_task(
                db,
                user.id,
                title=act.title.strip(),
                description=act.description,
                priority=act.priority or "Medium",
                deadline=deadline,
                estimated_duration_minutes=act.duration_minutes or 45,
            )
            tool_calls.append({"name": "create_task", "status": "completed", "summary": task["title"]})
            structured_cards.append({"type": "task", "data": task})
            summaries.append(f"Added task **{task['title']}** ({task['priority']})")

    elif kind == "update_task":
        match = _find_task_by_query(db, user.id, act.target_query or act.title or "")
        if not match:
            summaries.append(f"Could not find a task matching '{act.target_query or act.title}'.")
            return
        dl = datetime.fromisoformat(act.start_time_iso) if act.start_time_iso else None
        updated = task_service.update_task(
            db,
            user.id,
            match["id"],
            TaskUpdate(
                priority=act.priority,
                status=act.status,
                deadline=dl,
                estimated_duration_minutes=act.duration_minutes,
            ),
        ).model_dump(mode="json")
        tool_calls.append({"name": "update_task", "status": "completed", "summary": updated["title"]})
        summaries.append(f"Updated task **{updated['title']}**")

    elif kind == "complete_task":
        match = _find_task_by_query(db, user.id, act.target_query or act.title or "")
        if not match:
            summaries.append(f"Could not find a task matching '{act.target_query or act.title}'.")
            return
        done = TaskAgent.mark_complete(db, user.id, match["id"])
        tool_calls.append({"name": "complete_task", "status": "completed", "summary": done["title"]})
        summaries.append(f"Marked **{done['title']}** as Completed")

    elif kind == "create_calendar_event" and act.title and act.start_time_iso:
        s_dt = ensure_utc(datetime.fromisoformat(act.start_time_iso))
        assert s_dt is not None
        e_dt = (
            ensure_utc(datetime.fromisoformat(act.end_time_iso))
            if act.end_time_iso
            else s_dt + timedelta(minutes=act.duration_minutes or 60)
        )
        assert e_dt is not None
        if e_dt <= s_dt:
            e_dt = s_dt + timedelta(minutes=60)

        existing = db["calendar_events"].find_one(
            {
                "user_id": user.id,
                "title": {"$regex": f"^{re.escape(act.title.strip())}$", "$options": "i"},
                "start_time": s_dt,
            }
        )
        if existing:
            tool_calls.append({"name": "dedup_calendar_event", "status": "skipped", "summary": existing["title"]})
            summaries.append(f"Kept existing event **{existing['title']}** (duplicate prevented)")
        else:
            ev = CalendarAgent.create_event(
                db,
                user.id,
                title=act.title.strip(),
                description=act.description,
                start_time=s_dt,
                end_time=e_dt,
                recurrence_rule=act.recurrence_rule,
                category=act.category,
            )
            tool_calls.append({"name": "create_calendar_event", "status": "completed", "summary": ev["title"]})
            structured_cards.append({"type": "calendar_event", "data": ev})
            summaries.append(f"Scheduled **{ev['title']}**")

    elif kind == "cancel_event":
        events = list(db["calendar_events"].find({"user_id": user.id}).sort([("start_time", ASCENDING)]))
        target_d = act.date_str
        q = (act.target_query or "").lower()
        matched = [
            e
            for e in events
            if (not target_d or ensure_utc(e["start_time"]).date().isoformat() == target_d)  # type: ignore[union-attr]
            and (not q or q in e["title"].lower() or "meeting" in q)
        ]
        if not matched:
            summaries.append("No matching calendar events were found to cancel.")
        else:
            ev = matched[0]
            CalendarAgent.delete_event(db, user.id, ev["id"])
            tool_calls.append({"name": "delete_calendar_event", "status": "completed", "summary": ev["title"]})
            summaries.append(f"Cancelled calendar event: **{ev['title']}**")

    elif kind == "create_special_event" and act.title and act.date_str:
        existing = db["special_events"].find_one(
            {
                "user_id": user.id,
                "title": {"$regex": f"^{re.escape(act.title.strip())}$", "$options": "i"},
            }
        )
        if existing:
            tool_calls.append({"name": "dedup_special_event", "status": "skipped", "summary": existing["title"]})
            summaries.append(f"Kept existing special date **{existing['title']}** (duplicate prevented)")
        else:
            ev = SpecialDatesAgent.add_special_date(
                db,
                user.id,
                user.timezone,
                title=act.title.strip(),
                event_type=act.event_type or "birthday",
                person_name=act.person_name,
                relationship=act.relationship,
                event_date=act.date_str,
                recurrence_rule=act.recurrence_rule or "yearly",
                reminder_days=act.reminder_days or [30, 14, 7, 3, 1, 0],
                notes=act.notes,
            )
            tool_calls.append({"name": "create_special_event", "status": "completed", "summary": ev["title"]})
            structured_cards.append({"type": "special_event", "data": ev})
            summaries.append(
                f"Saved **{ev['title']}** ({ev['next_occurrence']}, {ev['days_remaining']} day(s) remaining)"
            )

    elif kind == "create_contact" and act.person_name:
        name = act.person_name.strip()
        existing = db["contacts"].find_one(
            {"user_id": user.id, "name": {"$regex": f"^{re.escape(name)}$", "$options": "i"}}
        )
        if not existing:
            cid = new_id()
            now = utcnow()
            db["contacts"].insert_one(
                {
                    "_id": cid,
                    "id": cid,
                    "user_id": user.id,
                    "name": name,
                    "relationship": act.relationship,
                    "birthday": act.date_str,
                    "email": act.email,
                    "interests": None,
                    "notes": act.notes,
                    "created_at": now,
                    "updated_at": now,
                }
            )
            tool_calls.append({"name": "create_contact", "status": "completed", "summary": name})
            summaries.append(f"Added contact **{name}**")

    elif kind == "create_reminder" and act.title:
        rem_dt = (
            ensure_utc(datetime.fromisoformat(act.start_time_iso))
            if act.start_time_iso
            else utcnow() + timedelta(hours=1)
        )
        assert rem_dt is not None
        reminder_service.create_reminder(
            db,
            user.id,
            ReminderCreate(title=act.title, reminder_time=rem_dt, notification_channel="in_app"),
        )
        tool_calls.append({"name": "create_reminder", "status": "completed", "summary": act.title})
        summaries.append(f"Created reminder **{act.title}**")

    elif kind == "query_special_events":
        if act.event_type == "birthday":
            items = SpecialDatesAgent.upcoming_birthdays(db, user.id, user.timezone, days=45)
        else:
            items = SpecialDatesAgent.upcoming_all(db, user.id, user.timezone, days=45)
        tool_calls.append({"name": "get_upcoming_special_events", "status": "completed", "summary": f"{len(items)} found"})
        if items:
            lines = [f"- {e['title']} ({e['next_occurrence']}, {e['days_remaining']}d)" for e in items[:6]]
            summaries.append("Upcoming special dates:\n" + "\n".join(lines))
        else:
            summaries.append("No birthdays or special dates are coming up in the next 45 days.")

    elif kind in ("query_today_plan", "generate_daily_plan"):
        td = date.fromisoformat(act.date_str) if act.date_str else local_today(user.timezone)
        plan = PlanningAgent.build_validated_daily_plan(db, user.id, user.timezone, td)
        tool_calls.append({"name": "generate_daily_plan", "status": "completed", "summary": plan["plan_date"]})
        structured_cards.append({"type": "schedule", "data": plan})
        summaries.append(
            f"Generated validated schedule for **{plan['plan_date']}** ({plan['total_planned_minutes']}m task blocks)"
        )

    elif kind == "find_free_slots":
        td = date.fromisoformat(act.date_str) if act.date_str else local_today(user.timezone)
        min_d = int(act.duration_minutes or 60)
        slots = CalendarAgent.find_slots(db, user.id, user.timezone, td, min_duration=min_d)
        day_events = CalendarAgent.get_events_for_date(db, user.id, user.timezone, td)
        pending_tasks = TaskAgent.list_pending(db, user.id)
        zone = get_zone(user.timezone)

        def _as_utc(val: Any) -> datetime:
            if isinstance(val, str):
                parsed_dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
                dt_utc = ensure_utc(parsed_dt)
            else:
                dt_utc = ensure_utc(val)
            assert dt_utc is not None
            return dt_utc

        tool_calls.append({"name": "find_available_slots", "status": "completed", "summary": f"{len(slots)} slot(s)"})
        if slots:
            slot_lines: list[str] = []
            for sl in slots[:6]:
                s_loc = _as_utc(sl["start_time"]).astimezone(zone)
                e_loc = _as_utc(sl["end_time"]).astimezone(zone)
                dur_m = int(sl["duration_minutes"])
                hrs, rem = divmod(dur_m, 60)
                dur_lbl = f"{hrs}h {rem}m" if hrs and rem else (f"{hrs}h" if hrs else f"{rem}m")
                slot_lines.append(
                    f"- **{s_loc.strftime('%I:%M %p').lstrip('0')} – {e_loc.strftime('%I:%M %p').lstrip('0')}** ({dur_lbl} available)"
                )

            if day_events:
                busy_desc = ", ".join(
                    f"{ev['title']} ({_as_utc(ev['start_time']).astimezone(zone).strftime('%I:%M %p').lstrip('0')})"
                    for ev in day_events[:4]
                )
                reason_line = f"**Why:** Based on your active hours and {len(day_events)} scheduled item(s) ({busy_desc}), these windows remain conflict-free."
            else:
                reason_line = "**Why:** You currently have no conflicting events booked inside your active hours on this date."

            if pending_tasks:
                top_t = pending_tasks[0]
                rec_line = f"**Suggested fit:** Ideal for **{top_t['title']}** ({top_t.get('estimated_duration_minutes', 45)}m, {top_t.get('priority', 'Medium')} priority)."
            else:
                rec_line = f"**Suggested fit:** Great time to reserve a focused {min_d}-minute work or study block."

            summaries.append(
                f"Found **{len(slots)} open slot(s)** of at least {min_d} minutes on **{td.strftime('%a, %b %d, %Y')}**:\n"
                + "\n".join(slot_lines)
                + f"\n{reason_line}\n{rec_line}"
            )
        else:
            busy_count = len(day_events)
            summaries.append(
                f"No contiguous {min_d}-minute free slot is available on **{td.isoformat()}** "
                f"({busy_count} existing event(s) fill your active hours). Try requesting a shorter 30–60 minute block or checking another day."
            )

    elif kind == "reschedule_tasks":
        plan = PlanningAgent.reschedule(db, user.id, user.timezone)
        tool_calls.append({"name": "reschedule_incomplete_tasks", "status": "completed", "summary": plan["plan_date"]})
        structured_cards.append({"type": "schedule", "data": plan})
        summaries.append(f"Rescheduled incomplete tasks into today's validated plan ({plan['total_planned_minutes']}m).")

    elif kind == "query_deadlines":
        pending = TaskAgent.list_pending(db, user.id)
        overdue = TaskAgent.list_overdue(db, user.id)
        tool_calls.append({"name": "get_pending_tasks", "status": "completed", "summary": f"{len(pending)} pending, {len(overdue)} overdue"})
        if pending or overdue:
            top_lines = [
                f"- **{t['title']}** ({t.get('priority', 'Medium')}, {t.get('estimated_duration_minutes', 45)}m)"
                for t in (overdue + pending)[:5]
            ]
            summaries.append(
                f"You have **{len(overdue)} overdue** and **{len(pending)} active task(s)**:\n"
                + "\n".join(top_lines)
                + "\n**Recommendation:** Tackle the highest-priority item first during your next open focus block."
            )
        else:
            summaries.append("You have 0 overdue and 0 active tasks right now — all caught up!")

    elif kind == "send_briefing":
        res = EmailAgent.send_daily_briefing(db, user, force=True)
        tool_calls.append({"name": "send_daily_briefing", "status": "completed", "summary": res["delivery_status"]})
        summaries.append(f"Daily briefing processed ({res['delivery_status']}) to {res['recipient']}.")

    elif kind == "query_analytics":
        metrics = AnalyticsAgent.analyze(db, user.id, days=7)
        tool_calls.append({"name": "compute_productivity_metrics", "status": "completed", "summary": f"{metrics['completion_rate']}%"})
        summaries.append(
            f"This week you completed **{metrics['completed_count']}** of **{metrics['total_tasks']}** "
            f"tasks ({metrics['completion_rate']}% completion rate)."
        )

    elif kind == "update_preference":
        if act.daily_email_time:
            db["user_preferences"].update_one(
                {"user_id": user.id},
                {"$set": {"daily_email_time": act.daily_email_time, "updated_at": utcnow()}},
            )
            tool_calls.append({"name": "update_preferences", "status": "completed", "summary": act.daily_email_time})
            summaries.append(f"Updated daily email delivery time to **{act.daily_email_time}**.")

    elif kind == "save_memory" and act.memory_value:
        mem = MemoryAgent.save_memory(
            db,
            user.id,
            memory_type=act.event_type or "preference",
            memory_key=act.memory_key or "user_preference",
            memory_value=act.memory_value,
        )
        tool_calls.append({"name": "save_memory", "status": "completed", "summary": mem["memory_value"]})
        summaries.append(f"Remembered: \"{mem['memory_value']}\"")

    else:
        pending = TaskAgent.list_pending(db, user.id)
        summaries.append(
            f"I'm Chronos AI, ready to help. You currently have {len(pending)} active task(s). "
            "You can ask me to add or update tasks, schedules, calendar events, birthdays, or send your briefing."
        )


class SupervisorAgent:
    """Central supervisor routing single or multi-item plans to deterministic tools."""

    @staticmethod
    def execute_plan(
        db: Database,
        user: Doc,
        plan: AgentExecutionPlan,
        approved: bool = False,
        execution_id: str | None = None,
    ) -> dict[str, Any]:
        exec_id = execution_id or uuid4().hex[:16]
        t0 = time.monotonic()
        tool_calls: list[dict[str, Any]] = []
        structured_cards: list[dict[str, Any]] = []

        if plan.security_blocked:
            return {
                "assistant_response": plan.clarification_question
                or "Request blocked by Chronos security policy.",
                "tool_calls": [],
                "structured_cards": [],
                "pending_approval": None,
            }

        if plan.clarification_question and not plan.actions:
            return {
                "assistant_response": plan.clarification_question,
                "tool_calls": [],
                "structured_cards": [],
                "pending_approval": None,
            }

        # HITL gate if any action requires explicit user approval
        approval_actions = [a for a in plan.actions if a.requires_approval]
        if approval_actions and not approved:
            first_ap = approval_actions[0]
            summary = (
                "Cancel matching calendar event(s)"
                if first_ap.action == "cancel_event"
                else "Reschedule incomplete tasks into today's available slots"
            )
            return {
                "assistant_response": f"Approval required before proceeding: {summary}. Please approve or reject.",
                "tool_calls": [],
                "structured_cards": [],
                "pending_approval": {
                    "action": first_ap.action,
                    "summary": summary,
                    "arguments": first_ap.model_dump(exclude_none=True),
                    "plan": plan.model_dump(mode="json"),
                },
            }

        summaries: list[str] = []
        try:
            for act in plan.actions:
                _execute_single_action(db, user, act, tool_calls, structured_cards, summaries)

            # Sync due reminders once after batch mutations
            if any(
                a.action in ("create_task", "create_calendar_event", "create_special_event")
                for a in plan.actions
            ):
                reminder_service.generate_due_reminders_for_user(db, user)

            duration_ms = int((time.monotonic() - t0) * 1000)
            log_agent_execution(db, user.id, "conversational", exec_id, "supervisor", "completed", duration_ms)

            if len(summaries) > 1:
                reply = f"Completed {len(tool_calls)} action(s) in your Chronos workspace:\n" + "\n".join(
                    f"- {s}" for s in summaries
                )
            elif summaries:
                reply = summaries[0]
            else:
                reply = plan.summary_reply or "Done."

            return {
                "assistant_response": reply,
                "tool_calls": tool_calls,
                "structured_cards": structured_cards,
                "pending_approval": None,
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

    @staticmethod
    def route_and_execute(
        db: Database,
        user: Doc,
        parsed: ParsedIntent,
        approved: bool = False,
        execution_id: str | None = None,
    ) -> dict[str, Any]:
        """Backward-compatible wrapper converting a single ParsedIntent into AgentExecutionPlan."""
        if parsed.intent == "security_block":
            return SupervisorAgent.execute_plan(
                db,
                user,
                AgentExecutionPlan(security_blocked=True, clarification_question=parsed.clarification_question),
                approved=approved,
                execution_id=execution_id,
            )
        if parsed.intent == "clarify":
            return SupervisorAgent.execute_plan(
                db,
                user,
                AgentExecutionPlan(clarification_question=parsed.clarification_question),
                approved=approved,
                execution_id=execution_id,
            )
        args = parsed.arguments
        act = ToolAction(
            action=parsed.intent,  # type: ignore[arg-type]
            title=args.get("title"),
            priority=args.get("priority"),
            start_time_iso=args.get("start_time") or args.get("start_time_iso") or args.get("deadline"),
            end_time_iso=args.get("end_time") or args.get("end_time_iso"),
            date_str=args.get("date_str") or args.get("target_date") or args.get("event_date"),
            duration_minutes=args.get("duration_minutes") or args.get("min_duration"),
            event_type=args.get("event_type") or args.get("memory_type"),
            person_name=args.get("person_name"),
            relationship=args.get("relationship"),
            recurrence_rule=args.get("recurrence_rule"),
            memory_key=args.get("memory_key"),
            memory_value=args.get("memory_value"),
            daily_email_time=args.get("daily_email_time"),
            target_query=args.get("target_query") or args.get("query"),
            requires_approval=parsed.requires_approval,
        )
        return SupervisorAgent.execute_plan(
            db, user, AgentExecutionPlan(actions=[act]), approved=approved, execution_id=execution_id
        )
