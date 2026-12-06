"""Structured LLM client with multi-action planning, Gemini 3.5 Flash support, and deterministic fallback."""

import logging
import re
from datetime import UTC, date, datetime, time, timedelta
from typing import Literal

from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.security import sanitize_untrusted_text
from app.utils.dates import get_zone, local_today

logger = logging.getLogger(__name__)

ActionName = Literal[
    "create_task",
    "update_task",
    "complete_task",
    "create_calendar_event",
    "update_calendar_event",
    "cancel_event",
    "create_special_event",
    "update_special_event",
    "create_contact",
    "create_reminder",
    "save_memory",
    "generate_daily_plan",
    "reschedule_tasks",
    "update_preference",
    "query_special_events",
    "query_today_plan",
    "find_free_slots",
    "query_deadlines",
    "query_analytics",
    "send_briefing",
    "general_chat",
]


class ToolAction(BaseModel):
    action: ActionName
    title: str | None = None
    description: str | None = None
    priority: Literal["Critical", "High", "Medium", "Low"] | None = None
    status: Literal["Pending", "Scheduled", "In Progress", "Completed", "Overdue", "Cancelled"] | None = None
    category: str | None = None
    date_str: str | None = None
    start_time_iso: str | None = None
    end_time_iso: str | None = None
    duration_minutes: int | None = None
    event_type: str | None = None
    person_name: str | None = None
    relationship: str | None = None
    email: str | None = None
    notes: str | None = None
    recurrence_rule: str | None = None
    reminder_days: list[int] | None = None
    memory_key: str | None = None
    memory_value: str | None = None
    daily_email_time: str | None = None
    target_query: str | None = None
    requires_approval: bool = False


class AgentExecutionPlan(BaseModel):
    actions: list[ToolAction] = Field(default_factory=list)
    clarification_question: str | None = None
    security_blocked: bool = False
    summary_reply: str | None = None


class ParsedIntent(BaseModel):
    intent: str
    confidence: float = 0.9
    requires_approval: bool = False
    clarification_question: str | None = None
    arguments: dict = Field(default_factory=dict)


MONTH_MAP = {
    "january": 1, "jan": 1,
    "february": 2, "feb": 2,
    "march": 3, "mar": 3,
    "april": 4, "apr": 4,
    "may": 5,
    "june": 6, "jun": 6,
    "july": 7, "jul": 7,
    "august": 8, "aug": 8,
    "september": 9, "sep": 9, "sept": 9,
    "october": 10, "oct": 10,
    "november": 11, "nov": 11,
    "december": 12, "dec": 12,
}

WEEKDAY_MAP = {
    "monday": 0,
    "tuesday": 1,
    "wednesday": 2,
    "thursday": 3,
    "friday": 4,
    "saturday": 5,
    "sunday": 6,
}

MONTH_REGEX = "|".join(MONTH_MAP.keys())


def _resolve_relative_date(text: str, tz_name: str) -> date | None:
    today = local_today(tz_name)
    low = text.lower()
    if "tomorrow" in low:
        return today + timedelta(days=1)
    if "today" in low:
        return today
    for day_name, target_wd in WEEKDAY_MAP.items():
        if day_name in low:
            delta = (target_wd - today.weekday()) % 7
            if delta == 0 or f"next {day_name}" in low:
                delta = delta or 7
            return today + timedelta(days=delta)
    return None


def _extract_time(text: str) -> tuple[int, int] | None:
    m = re.search(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", text, re.IGNORECASE)
    if m:
        hour = int(m.group(1))
        minute = int(m.group(2) or 0)
        ampm = m.group(3).lower()
        if ampm == "pm" and hour != 12:
            hour += 12
        elif ampm == "am" and hour == 12:
            hour = 0
        if 0 <= hour <= 23 and 0 <= minute <= 59:
            return hour, minute
    m24 = re.search(r"\b([01]?\d|2[0-3]):([0-5]\d)\b", text)
    if m24:
        return int(m24.group(1)), int(m24.group(2))
    return None


def _parse_time_token(hour_s: str, min_s: str | None, ampm: str | None, fallback_ampm: str | None = None) -> tuple[int, int]:
    hour = int(hour_s)
    minute = int(min_s or 0)
    ap = (ampm or fallback_ampm or "").lower()
    if ap == "pm" and hour != 12:
        hour += 12
    elif ap == "am" and hour == 12:
        hour = 0
    return max(0, min(23, hour)), max(0, min(59, minute))


def _extract_time_range(text: str) -> tuple[tuple[int, int], tuple[int, int] | None, str] | None:
    """
    Match '7am - 8am - breakfast', '7:30 AM to 9:00 AM Study', or '- 6:00 AM — Morning routine'.
    Returns ((start_h, start_m), (end_h, end_m) | None, clean_title).
    """
    range_pat = re.compile(
        r"(?:^|[\s\-•*]+)"
        r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?"
        r"\s*(?:-|–|—|to)\s*"
        r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b"
        r"\s*(?:[-–—:]\s*)?",
        re.IGNORECASE,
    )
    rm = range_pat.search(text)
    if rm and (rm.group(3) or rm.group(6)):
        end_ampm = rm.group(6)
        start_t = _parse_time_token(rm.group(1), rm.group(2), rm.group(3), end_ampm)
        end_t = _parse_time_token(rm.group(4), rm.group(5), end_ampm)
        remainder = (text[: rm.start()] + " " + text[rm.end() :]).strip()
        remainder = re.sub(r"^[\s\-•*:—–]+|[\s\-•*:—–]+$", "", remainder).strip()
        return start_t, end_t, remainder

    single_pat = re.compile(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b\s*(?:[-–—:]\s*)?", re.IGNORECASE)
    sm = single_pat.search(text)
    if sm:
        start_t = _parse_time_token(sm.group(1), sm.group(2), sm.group(3))
        remainder = (text[: sm.start()] + " " + text[sm.end() :]).strip()
        remainder = re.sub(r"^[\s\-•*:—–]+|[\s\-•*:—–]+$", "", remainder).strip()
        return start_t, None, remainder
    return None


def _extract_full_date(text: str, tz_name: str) -> date | None:
    today = local_today(tz_name)
    # Month-first: 'December 7, 2026' / 'Dec 7th'
    m1 = re.search(rf"\b({MONTH_REGEX})\s+(\d{{1,2}})(?:st|nd|rd|th)?(?:,?\s*(\d{{4}}))?\b", text, re.IGNORECASE)
    if m1:
        month = MONTH_MAP[m1.group(1).lower()]
        day = int(m1.group(2))
        year = int(m1.group(3)) if m1.group(3) else today.year
        if not m1.group(3) and date(year, month, day) < today - timedelta(days=1):
            year += 1
        return date(year, month, day)

    # Day-first: '7th dec', '7 dec', '7th of December 2026'
    m2 = re.search(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?({MONTH_REGEX})(?:,?\s*(\d{{4}}))?\b", text, re.IGNORECASE)
    if m2:
        day = int(m2.group(1))
        month = MONTH_MAP[m2.group(2).lower()]
        year = int(m2.group(3)) if m2.group(3) else today.year
        if not m2.group(3) and date(year, month, day) < today - timedelta(days=1):
            year += 1
        return date(year, month, day)

    # ISO YYYY-MM-DD
    m3 = re.search(r"\b(20\d{2})-(\d{2})-(\d{2})\b", text)
    if m3:
        return date(int(m3.group(1)), int(m3.group(2)), int(m3.group(3)))
    return None


def _extract_month_day(text: str) -> str | None:
    m1 = re.search(rf"\b({MONTH_REGEX})\s+(\d{{1,2}})(?:st|nd|rd|th)?(?:,?\s*(\d{{4}}))?\b", text, re.IGNORECASE)
    if m1:
        month = MONTH_MAP[m1.group(1).lower()]
        day = int(m1.group(2))
        year = m1.group(3)
        return f"{int(year):04d}-{month:02d}-{day:02d}" if year else f"{month:02d}-{day:02d}"

    m2 = re.search(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?({MONTH_REGEX})(?:,?\s*(\d{{4}}))?\b", text, re.IGNORECASE)
    if m2:
        day = int(m2.group(1))
        month = MONTH_MAP[m2.group(2).lower()]
        year = m2.group(3)
        return f"{int(year):04d}-{month:02d}-{day:02d}" if year else f"{month:02d}-{day:02d}"
    return None


def _split_chunks(body: str) -> list[str]:
    """Split body into item lines cleanly without breaking time ranges like '7am - 8am - breakfast'."""
    lines = [ln.strip() for ln in body.splitlines() if ln.strip()]
    if len(lines) > 1:
        return lines
    return [
        c.strip()
        for c in re.split(r"\s+-\s+(?=(?:\d{1,2}(?::\d{2})?\s*(?:[Aa][Mm]|[Pp][Mm])|[A-Z]))", body)
        if c.strip()
    ]


def _infer_event_category(title: str) -> str:
    low = title.lower()
    if any(k in low for k in ["breakfast", "lunch", "dinner", "watch", "tv", "play", "game", "valorant", "volorant", "movie", "routine", "break", "family"]):
        return "Personal"
    if any(k in low for k in ["gym", "run", "workout", "exercise"]):
        return "Health"
    if any(k in low for k in ["study", "ml", "course", "lecture", "cs50", "vision", "assignment"]):
        return "Education"
    return "Work"


def _parse_multi_section_batch(message: str, tz_name: str) -> AgentExecutionPlan | None:
    """
    Parse structured or free-form multi-item prompts:
    - Markdown sectioned prompts (**Daily Timetable**, **Tasks**, **Birthdays**, **Upcoming Events**)
    - Unheaded multi-line daily schedules ('make 7th dec plan\\n7am - 8am - breakfast\\n...')
    """
    has_sections = any(
        marker in message.lower()
        for marker in [
            "daily timetable",
            "tasks and deadlines",
            "birthdays and anniversaries",
            "upcoming events",
            "**tasks",
            "**schedule",
        ]
    )
    time_matches = re.findall(r"\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b", message, re.IGNORECASE)
    date_matches = re.findall(
        rf"(?:\b(?:{MONTH_REGEX})\s+\d{{1,2}}\b|\b\d{{1,2}}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:{MONTH_REGEX})\b)",
        message,
        re.IGNORECASE,
    )
    if not has_sections and len(time_matches) + len(date_matches) < 2:
        return None

    actions: list[ToolAction] = []
    zone = get_zone(tz_name)
    today = local_today(tz_name)
    default_date = _extract_full_date(message, tz_name) or _resolve_relative_date(message, tz_name) or today
    timetable_dates: set[str] = set()

    section_pattern = re.compile(r"\*\*([^*]+)\*\*")
    parts = section_pattern.split(message)
    sections: list[tuple[str, str]] = []
    if len(parts) > 1:
        for i in range(1, len(parts), 2):
            header = parts[i].strip()
            body = parts[i + 1] if i + 1 < len(parts) else ""
            sections.append((header, body))
    else:
        sections.append(("general", message))

    for header, body in sections:
        h_low = header.lower()
        raw_chunks = _split_chunks(body)

        if h_low == "general":
            current_date = default_date
            for chunk in raw_chunks:
                chunk_date = _extract_full_date(chunk, tz_name) or _resolve_relative_date(chunk, tz_name)
                tr = _extract_time_range(chunk)
                if tr:
                    start_t, end_t, clean_title = tr
                    if chunk_date:
                        current_date = chunk_date
                    if not clean_title:
                        continue
                    timetable_dates.add(current_date.isoformat())
                    start_local = datetime.combine(current_date, time(start_t[0], start_t[1]), tzinfo=zone)
                    if end_t:
                        end_local = datetime.combine(current_date, time(end_t[0], end_t[1]), tzinfo=zone)
                        if end_local <= start_local:
                            end_local = start_local + timedelta(hours=1)
                    else:
                        end_local = start_local + timedelta(hours=1)
                    actions.append(
                        ToolAction(
                            action="create_calendar_event",
                            title=clean_title[:160],
                            start_time_iso=start_local.astimezone(UTC).isoformat(),
                            end_time_iso=end_local.astimezone(UTC).isoformat(),
                            category=_infer_event_category(clean_title),
                        )
                    )
                elif chunk_date and not any(k in chunk.lower() for k in ["plan", "schedule", "calendar", "make ", "add these"]):
                    if "birthday" in chunk.lower() or "anniversary" in chunk.lower():
                        mm_dd = _extract_month_day(chunk)
                        if mm_dd:
                            ev_type = "wedding_anniversary" if "anniversary" in chunk.lower() else "birthday"
                            actions.append(
                                ToolAction(
                                    action="create_special_event",
                                    title=re.split(r"\s*[—–]\s*", chunk)[0].strip()[:160],
                                    event_type=ev_type,
                                    date_str=mm_dd,
                                    recurrence_rule="yearly",
                                    reminder_days=[30, 14, 7, 3, 1, 0],
                                )
                            )
                    else:
                        title = re.sub(r"^[-•*]\s*", "", re.split(r"\s*[—–]\s*", chunk)[0]).strip()
                        if title and len(title) >= 3:
                            actions.append(
                                ToolAction(
                                    action="create_task",
                                    title=title[:200],
                                    priority="High",
                                    start_time_iso=datetime.combine(chunk_date, time(17, 0), tzinfo=zone).astimezone(UTC).isoformat(),
                                    duration_minutes=60,
                                )
                            )
                elif chunk_date:
                    current_date = chunk_date
            continue

        if "timetable" in h_low or "schedule" in h_low:
            sec_date = _extract_full_date(header, tz_name) or _resolve_relative_date(header, tz_name) or default_date
            timetable_dates.add(sec_date.isoformat())
            for chunk in raw_chunks:
                tr = _extract_time_range(chunk)
                if not tr:
                    continue
                start_t, end_t, clean_title = tr
                if not clean_title:
                    continue
                start_local = datetime.combine(sec_date, time(start_t[0], start_t[1]), tzinfo=zone)
                end_local = (
                    datetime.combine(sec_date, time(end_t[0], end_t[1]), tzinfo=zone)
                    if end_t
                    else start_local + timedelta(minutes=60)
                )
                if end_local <= start_local:
                    end_local = start_local + timedelta(minutes=60)
                actions.append(
                    ToolAction(
                        action="create_calendar_event",
                        title=clean_title[:160],
                        start_time_iso=start_local.astimezone(UTC).isoformat(),
                        end_time_iso=end_local.astimezone(UTC).isoformat(),
                        category=_infer_event_category(clean_title),
                    )
                )

        elif "task" in h_low or "deadline" in h_low:
            for chunk in raw_chunks:
                if any(skip in chunk.lower() for skip in ["also add", "treat everything", "prevent duplicate"]):
                    continue
                dl_date = _extract_full_date(chunk, tz_name) or _resolve_relative_date(chunk, tz_name)
                title = re.split(r"\s*[—–]\s*", chunk)[0].strip()
                if not title or len(title) < 3:
                    continue
                dl_iso = (
                    datetime.combine(dl_date, time(17, 0), tzinfo=zone).astimezone(UTC).isoformat()
                    if dl_date
                    else None
                )
                actions.append(
                    ToolAction(
                        action="create_task",
                        title=title[:200],
                        priority="High",
                        start_time_iso=dl_iso,
                        duration_minutes=60,
                    )
                )

        elif "birthday" in h_low or "anniversary" in h_low:
            for chunk in raw_chunks:
                mm_dd = _extract_month_day(chunk)
                if not mm_dd:
                    continue
                title = re.split(r"\s*[—–]\s*", chunk)[0].strip()
                c_low = chunk.lower()
                ev_type = "wedding_anniversary" if "anniversary" in c_low else "birthday"
                person = "Mother" if "mother" in c_low else "Father" if "father" in c_low else "Parents" if "parents" in c_low else None
                actions.append(
                    ToolAction(
                        action="create_special_event",
                        title=title[:160],
                        event_type=ev_type,
                        person_name=person,
                        relationship=person,
                        date_str=mm_dd,
                        recurrence_rule="yearly",
                        reminder_days=[30, 14, 7, 3, 1, 0],
                    )
                )

        elif "event" in h_low:
            for chunk in raw_chunks:
                # Stop at trailing meta instructions
                meta_idx = chunk.lower().find("also add")
                if meta_idx != -1:
                    chunk = chunk[:meta_idx].strip()
                ev_date = _extract_full_date(chunk, tz_name)
                if not ev_date:
                    continue
                title = re.split(r"\s*[—–]\s*", chunk)[0].strip()
                if not title:
                    continue
                t = _extract_time(chunk) or (9, 0)
                start_local = datetime.combine(ev_date, time(t[0], t[1]), tzinfo=zone)
                actions.append(
                    ToolAction(
                        action="create_calendar_event",
                        title=title[:160],
                        start_time_iso=start_local.astimezone(UTC).isoformat(),
                        end_time_iso=(start_local + timedelta(hours=1)).astimezone(UTC).isoformat(),
                        category="Personal" if any(k in title.lower() for k in ["family", "christmas", "new year"]) else "Work",
                    )
                )

    for td in sorted(timetable_dates):
        actions.append(ToolAction(action="generate_daily_plan", date_str=td))

    if actions:
        return AgentExecutionPlan(actions=actions)
    return None


def deterministic_parse_plan(message: str, tz_name: str = "Asia/Colombo") -> AgentExecutionPlan:
    """Deterministic single & multi-action parser for mock mode and Gemini failure fallback."""
    cleaned = sanitize_untrusted_text(message, max_length=6000)
    if "[filtered-untrusted-directive]" in cleaned:
        return AgentExecutionPlan(
            security_blocked=True,
            clarification_question="I cannot execute directives attempting to bypass system safety or approval policies.",
        )

    batch = _parse_multi_section_batch(cleaned, tz_name)
    if batch is not None:
        return batch

    low = cleaned.lower().strip()

    # Destructive / approval-required actions
    if any(k in low for k in ["cancel my meeting", "delete meeting", "delete my meeting", "remove event", "delete all"]):
        if "delete all" in low:
            return AgentExecutionPlan(
                security_blocked=True,
                clarification_question="Bulk deletion without explicit individual selection is blocked for safety.",
            )
        target_date = _resolve_relative_date(low, tz_name) or _extract_full_date(cleaned, tz_name)
        return AgentExecutionPlan(
            actions=[
                ToolAction(
                    action="cancel_event",
                    date_str=target_date.isoformat() if target_date else None,
                    target_query=cleaned,
                    requires_approval=True,
                )
            ]
        )

    # Mark task complete or update task
    if any(low.startswith(p) for p in ["mark ", "complete ", "finish "]) and "task" not in low[:10]:
        target = re.sub(r"^(mark|complete|finish)\s+", "", cleaned, flags=re.IGNORECASE)
        target = re.sub(r"\s+(as\s+)?(completed|done)$", "", target, flags=re.IGNORECASE).strip()
        if target:
            return AgentExecutionPlan(
                actions=[ToolAction(action="complete_task", target_query=target)]
            )

    if any(low.startswith(p) for p in ["update task", "rename task", "change task", "move task"]):
        target_date = _resolve_relative_date(low, tz_name) or _extract_full_date(cleaned, tz_name)
        title = re.sub(r"^(update|rename|change|move)\s+task\s+", "", cleaned, flags=re.IGNORECASE).strip()
        return AgentExecutionPlan(
            actions=[
                ToolAction(
                    action="update_task",
                    target_query=title,
                    start_time_iso=(
                        datetime.combine(target_date, time(17, 0), tzinfo=get_zone(tz_name)).astimezone(UTC).isoformat()
                        if target_date
                        else None
                    ),
                    priority="High" if "high" in low or "urgent" in low else None,
                )
            ]
        )

    # Special dates: birthdays / anniversaries (only treat as query if explicit question word starts or asks to show/list)
    if "birthday" in low or "anniversary" in low:
        if re.search(r"\b(what|which|show|list)\b.*\b(birthday|anniversary|birthdays|anniversaries)\b", low):
            return AgentExecutionPlan(
                actions=[
                    ToolAction(
                        action="query_special_events",
                        event_type="birthday" if "birthday" in low else "anniversary",
                    )
                ]
            )
        mm_dd = _extract_month_day(cleaned)
        if not mm_dd:
            return AgentExecutionPlan(
                clarification_question="What date (month and day) is this special event on?"
            )
        ev_type = "birthday" if "birthday" in low else "wedding_anniversary"
        person = "Mother" if ("mother" in low or "mom" in low) else "Father" if ("father" in low or "dad" in low) else "Parents" if "parents" in low else None
        title = f"{person}'s {'Birthday' if ev_type == 'birthday' else 'Anniversary'}" if person else cleaned[:100]
        return AgentExecutionPlan(
            actions=[
                ToolAction(
                    action="create_special_event",
                    title=title,
                    event_type=ev_type,
                    person_name=person,
                    relationship=person,
                    date_str=mm_dd,
                    recurrence_rule="yearly",
                )
            ]
        )

    if "daily briefing" in low or "send briefing" in low:
        return AgentExecutionPlan(actions=[ToolAction(action="send_briefing")])

    if "email" in low and "time" in low:
        t = _extract_time(cleaned)
        if t:
            return AgentExecutionPlan(
                actions=[ToolAction(action="update_preference", daily_email_time=f"{t[0]:02d}:{t[1]:02d}")]
            )

    if low.startswith("remember that") or "prefer studying" in low or "i prefer" in low:
        if any(sec in low for sec in ["password", "api key", "secret", "oauth token"]):
            return AgentExecutionPlan(
                security_blocked=True,
                clarification_question="For security, Chronos AI never stores passwords, API keys, or OAuth tokens in memory.",
            )
        val = re.sub(r"^remember\s+that\s+", "", cleaned, flags=re.IGNORECASE).strip()
        return AgentExecutionPlan(
            actions=[
                ToolAction(
                    action="save_memory",
                    event_type="preference",
                    memory_key="user_preference",
                    memory_value=val,
                )
            ]
        )

    if "reschedule" in low:
        return AgentExecutionPlan(
            actions=[ToolAction(action="reschedule_tasks", requires_approval=True)]
        )

    if "free" in low and ("hour" in low or "slot" in low or "time" in low):
        target_date = _resolve_relative_date(low, tz_name) or _extract_full_date(cleaned, tz_name) or local_today(tz_name)
        hours_m = re.search(r"\b(\d+|two|one|three)\s+free\s+hour", low)
        mins = 60
        if hours_m:
            word_map = {"one": 1, "two": 2, "three": 3}
            val = word_map.get(hours_m.group(1), None) or int(hours_m.group(1))
            mins = val * 60
        return AgentExecutionPlan(
            actions=[ToolAction(action="find_free_slots", date_str=target_date.isoformat(), duration_minutes=mins)]
        )

    if "deadline" in low:
        return AgentExecutionPlan(actions=[ToolAction(action="query_deadlines")])

    if "complete this week" in low or "productivity" in low or "did i complete" in low:
        return AgentExecutionPlan(actions=[ToolAction(action="query_analytics")])

    if any(
        k in low
        for k in [
            "what should i do today",
            "what should i focus on",
            "focus on today",
            "my schedule",
            "today's plan",
            "plan for",
            "generate schedule",
            "update my schedule",
        ]
    ):
        target_date = _resolve_relative_date(low, tz_name) or _extract_full_date(cleaned, tz_name) or local_today(tz_name)
        return AgentExecutionPlan(actions=[ToolAction(action="query_today_plan", date_str=target_date.isoformat())])

    single_tr = _extract_time_range(cleaned)
    if single_tr and any(
        k in low for k in ["remind me", "schedule", "meeting", "add ", "create event", "book ", "calendar"]
    ):
        start_t, end_t, raw_title = single_tr
        target_date = _resolve_relative_date(low, tz_name) or _extract_full_date(cleaned, tz_name) or local_today(tz_name)
        zone = get_zone(tz_name)
        start_local = datetime.combine(target_date, time(start_t[0], start_t[1]), tzinfo=zone)
        end_local = (
            datetime.combine(target_date, time(end_t[0], end_t[1]), tzinfo=zone)
            if end_t
            else start_local + timedelta(hours=1)
        )
        if end_local <= start_local:
            end_local = start_local + timedelta(hours=1)
        title = re.sub(
            r"^(remind me to|schedule my|schedule|add( a| an)?( calendar)?( event)?|create( a)?( calendar)? event|book)\s+",
            "",
            raw_title,
            flags=re.IGNORECASE,
        ).strip()
        return AgentExecutionPlan(
            actions=[
                ToolAction(
                    action="create_calendar_event",
                    title=(title or cleaned)[:160],
                    start_time_iso=start_local.astimezone(UTC).isoformat(),
                    end_time_iso=end_local.astimezone(UTC).isoformat(),
                    category=_infer_event_category(title or cleaned),
                    recurrence_rule="weekdays" if "every weekday" in low else None,
                )
            ]
        )

    if any(low.startswith(p) for p in ["add a task", "add task", "create a task", "create task", "todo"]):
        title = re.sub(r"^(add|create)\s+(a\s+)?task(\s+to)?\s*", "", cleaned, flags=re.IGNORECASE).strip()
        if not title:
            return AgentExecutionPlan(
                clarification_question="What is the title of the task you would like me to add?"
            )
        rel_date = _resolve_relative_date(low, tz_name) or _extract_full_date(cleaned, tz_name)
        deadline_iso = (
            datetime.combine(rel_date, time(17, 0), tzinfo=get_zone(tz_name)).astimezone(UTC).isoformat()
            if rel_date
            else None
        )
        return AgentExecutionPlan(
            actions=[
                ToolAction(
                    action="create_task",
                    title=title[:200],
                    start_time_iso=deadline_iso,
                    priority="High" if "urgent" in low else "Medium",
                )
            ]
        )

    return AgentExecutionPlan(actions=[ToolAction(action="general_chat", title=cleaned)])


def plan_user_request(
    message: str,
    tz_name: str = "Asia/Colombo",
    memories: list[dict] | None = None,
) -> AgentExecutionPlan:
    """
    Use Gemini (when AI_MODE=gemini) to convert single or multi-item user commands into a
    validated AgentExecutionPlan, falling back safely to deterministic parsing on errors.
    """
    settings = get_settings()
    cleaned = sanitize_untrusted_text(message, max_length=6000)
    if "[filtered-untrusted-directive]" in cleaned:
        return AgentExecutionPlan(
            security_blocked=True,
            clarification_question="I cannot execute directives attempting to bypass system safety or approval policies.",
        )

    if settings.AI_MODE != "gemini" or not settings.GEMINI_API_KEY:
        return deterministic_parse_plan(cleaned, tz_name)

    try:
        from langchain_google_genai import ChatGoogleGenerativeAI

        llm = ChatGoogleGenerativeAI(
            model=settings.GEMINI_MODEL or "gemini-3.5-flash",
            google_api_key=settings.GEMINI_API_KEY,
            temperature=0.1,
            timeout=settings.AI_REQUEST_TIMEOUT_SECONDS,
            max_retries=1,
        )
        structured_llm = llm.with_structured_output(AgentExecutionPlan)
        now_local = datetime.now(get_zone(tz_name))
        prompt = (
            "You are Chronos AI Supervisor Planner. Parse the user's message into concrete ToolAction items.\n"
            "Rules:\n"
            "- If the message contains multiple items (e.g., timetable blocks, tasks, deadlines, birthdays, anniversaries, events, contacts, reminders), emit ONE ToolAction per item in `actions`.\n"
            "- For timetable blocks or calendar events, set `action='create_calendar_event'`, `title`, and full UTC ISO-8601 `start_time_iso` and `end_time_iso` (convert from user timezone; default 60m duration if end not given), plus add `action='generate_daily_plan'` with `date_str` ('YYYY-MM-DD') for timetable dates.\n"
            "- For tasks, set `action='create_task'`, `title`, optional `start_time_iso` (as deadline ISO), `priority`, `duration_minutes`. For updating/completing existing tasks, use `update_task` or `complete_task` with `target_query`.\n"
            "- For birthdays/anniversaries/milestones, set `action='create_special_event'`, `title`, `event_type` ('birthday', 'wedding_anniversary', 'milestone'), `date_str` ('MM-DD' or 'YYYY-MM-DD'), `person_name`, `recurrence_rule='yearly'`, `reminder_days=[30,14,7,3,1,0]`.\n"
            "- Set `requires_approval=True` ONLY for destructive cancellations (`cancel_event`) or bulk `reschedule_tasks`.\n"
            "- Never store passwords/API keys/tokens in memory (`security_blocked=True`).\n"
            "- Never fabricate actions; if essential task title or special-event date is missing, set `clarification_question`.\n"
            f"User timezone: {tz_name}. Current local time: {now_local.isoformat()}.\n"
            f"Known user memories: {memories[:5] if memories else []}\n"
            f"User message:\n{cleaned}"
        )
        result = structured_llm.invoke(prompt)
        if isinstance(result, AgentExecutionPlan) and (
            result.actions or result.clarification_question or result.security_blocked
        ):
            return result
    except Exception as exc:
        logger.warning("Gemini multi-action planning failed, falling back to deterministic parser: %s", exc)

    return deterministic_parse_plan(cleaned, tz_name)


def classify_user_intent(message: str, tz_name: str = "Asia/Colombo") -> ParsedIntent:
    """Compatibility helper returning the primary ParsedIntent from AgentExecutionPlan."""
    plan = plan_user_request(message, tz_name)
    if plan.security_blocked:
        return ParsedIntent(intent="security_block", clarification_question=plan.clarification_question)
    if plan.clarification_question and not plan.actions:
        return ParsedIntent(intent="clarify", clarification_question=plan.clarification_question)
    first = plan.actions[0] if plan.actions else ToolAction(action="general_chat")
    return ParsedIntent(
        intent=first.action,
        requires_approval=first.requires_approval,
        arguments=first.model_dump(exclude_none=True),
    )


def generate_recommendations_text(context_summary: str, fallback_recs: list[str]) -> list[str]:
    """Optionally enrich recommendations with Gemini; falls back safely to deterministic items."""
    settings = get_settings()
    if settings.AI_MODE != "gemini" or not settings.GEMINI_API_KEY:
        return fallback_recs
    try:
        from langchain_google_genai import ChatGoogleGenerativeAI

        class RecList(BaseModel):
            recommendations: list[str]

        llm = ChatGoogleGenerativeAI(
            model=settings.GEMINI_MODEL or "gemini-3.5-flash",
            google_api_key=settings.GEMINI_API_KEY,
            temperature=0.3,
            timeout=settings.AI_REQUEST_TIMEOUT_SECONDS,
            max_retries=1,
        ).with_structured_output(RecList)
        out = llm.invoke(
            "Provide 2-3 concise, realistic productivity recommendations strictly grounded in these facts "
            "(do not invent events or tasks):\n" + sanitize_untrusted_text(context_summary, 1500)
        )
        if isinstance(out, RecList) and out.recommendations:
            return out.recommendations[:3]
    except Exception as exc:
        logger.warning("Gemini recommendations fallback triggered: %s", exc)
    return fallback_recs
