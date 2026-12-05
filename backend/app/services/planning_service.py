"""Deterministic daily & weekly schedule generation, conflict validation, and rescheduling."""

from datetime import date, datetime, time, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import CalendarEvent, DailyPlan, Task, UserPreference
from app.services.calendar_service import detect_conflicts, find_free_slots, list_calendar_events
from app.services.priority_service import compute_priority_score
from app.utils.dates import get_zone, local_day_bounds_utc, local_today, parse_hhmm


def validate_schedule_blocks(blocks: list[dict]) -> list[str]:
    """Validate that scheduled blocks have positive durations and zero overlaps."""
    errors: list[str] = []
    intervals: list[tuple[datetime, datetime, str]] = []

    for idx, b in enumerate(blocks):
        try:
            s = datetime.fromisoformat(str(b["start_time"]))
            e = datetime.fromisoformat(str(b["end_time"]))
        except Exception:
            errors.append(f"Block {idx} has invalid timestamps")
            continue
        if e <= s:
            errors.append(f"Block '{b.get('title', idx)}' has non-positive duration")
            continue
        intervals.append((s, e, str(b.get("title", f"block-{idx}"))))

    for conflict in detect_conflicts(intervals):
        errors.append(f"Overlap between '{conflict['first']}' and '{conflict['second']}'")

    return errors


def _allocate_meals_and_events(
    db: Session, user_id: str, target_date: date, tz_name: str
) -> list[dict]:
    day_start, day_end = local_day_bounds_utc(target_date, tz_name)
    events = list_calendar_events(db, user_id, day_start, day_end)
    blocks: list[dict] = []

    for ev in events:
        if ev.all_day:
            continue
        s = ev.start_time if ev.start_time.tzinfo else ev.start_time.replace(tzinfo=timezone.utc)
        e = ev.end_time if ev.end_time.tzinfo else ev.end_time.replace(tzinfo=timezone.utc)
        mins = max(1, int((e - s).total_seconds() // 60))
        blocks.append(
            {
                "block_type": "calendar_event",
                "title": ev.title,
                "start_time": s.isoformat(),
                "end_time": e.isoformat(),
                "duration_minutes": mins,
                "category": ev.category or "Calendar",
                "reason": "Existing calendar commitment",
            }
        )

    zone = get_zone(tz_name)
    for meal_name, m_start, m_end in [
        ("Lunch Break", time(12, 30), time(13, 15)),
        ("Dinner Break", time(19, 30), time(20, 15)),
    ]:
        ms = datetime.combine(target_date, m_start, tzinfo=zone).astimezone(timezone.utc)
        me = datetime.combine(target_date, m_end, tzinfo=zone).astimezone(timezone.utc)
        overlaps = any(
            ms < datetime.fromisoformat(b["end_time"]) and me > datetime.fromisoformat(b["start_time"])
            for b in blocks
        )
        if not overlaps:
            blocks.append(
                {
                    "block_type": "meal",
                    "title": meal_name,
                    "start_time": ms.isoformat(),
                    "end_time": me.isoformat(),
                    "duration_minutes": 45,
                    "category": "Personal",
                    "reason": "Scheduled meal & recharge window",
                }
            )
    return blocks


def generate_daily_plan(
    db: Session,
    user_id: str,
    tz_name: str,
    target_date: date | None = None,
    recommendations: list[str] | None = None,
) -> DailyPlan:
    plan_date = target_date or local_today(tz_name)
    pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user_id))
    break_mins = pref.break_duration if pref else 15
    wake_t = parse_hhmm(pref.wake_up_time) if pref else time(6, 0)
    sleep_t = parse_hhmm(pref.sleep_time) if pref else time(22, 30)

    zone = get_zone(tz_name)
    day_window_start = datetime.combine(plan_date, wake_t, tzinfo=zone).astimezone(timezone.utc)
    day_window_end = datetime.combine(plan_date, sleep_t, tzinfo=zone).astimezone(timezone.utc)

    fixed_blocks = _allocate_meals_and_events(db, user_id, plan_date, tz_name)

    # Build available windows excluding fixed blocks (calendar events + meals)
    busy = sorted(
        [
            (datetime.fromisoformat(b["start_time"]), datetime.fromisoformat(b["end_time"]))
            for b in fixed_blocks
        ],
        key=lambda x: x[0],
    )
    free_windows: list[list[datetime]] = []
    cursor = day_window_start
    for bs, be in busy:
        if bs > cursor:
            free_windows.append([cursor, min(bs, day_window_end)])
        cursor = max(cursor, be)
    if cursor < day_window_end:
        free_windows.append([cursor, day_window_end])

    # Load pending/overdue/scheduled tasks
    tasks = list(
        db.scalars(
            select(Task)
            .options(selectinload(Task.category))
            .where(
                Task.user_id == user_id,
                Task.parent_task_id.is_(None),
                Task.status.in_(["Pending", "Scheduled", "In Progress", "Overdue"]),
            )
        ).all()
    )
    # Refresh scores deterministically and sort descending
    for t in tasks:
        t.priority_score, _ = compute_priority_score(
            t.priority, t.deadline, t.estimated_duration_minutes, t.status, postponed_count=t.postponed_count
        )
    tasks.sort(key=lambda t: t.priority_score, reverse=True)

    scheduled_blocks = list(fixed_blocks)
    unscheduled: list[dict] = []
    total_task_minutes = 0
    # Reserve buffer: max 85% of free minutes to avoid overloading user
    total_free_mins = sum(int((w[1] - w[0]).total_seconds() // 60) for w in free_windows)
    max_allocatable = int(total_free_mins * 0.85)

    for task in tasks:
        dur = max(15, task.estimated_duration_minutes)
        if total_task_minutes + dur > max_allocatable:
            unscheduled.append(
                {
                    "id": task.id,
                    "title": task.title,
                    "priority": task.priority,
                    "estimated_duration_minutes": dur,
                    "reason": "Daily workload buffer limit reached (15% buffer preserved)",
                }
            )
            continue

        placed = False
        for window in free_windows:
            avail = int((window[1] - window[0]).total_seconds() // 60)
            if avail >= dur:
                start_dt = window[0]
                end_dt = start_dt + timedelta(minutes=dur)
                scheduled_blocks.append(
                    {
                        "block_type": "task",
                        "title": task.title,
                        "task_id": task.id,
                        "priority": task.priority,
                        "category": task.category.name if task.category else "General",
                        "start_time": start_dt.isoformat(),
                        "end_time": end_dt.isoformat(),
                        "duration_minutes": dur,
                        "reason": f"Priority {task.priority} (score {round(task.priority_score)})",
                    }
                )
                task.scheduled_start = start_dt
                task.scheduled_end = end_dt
                if task.status == "Pending":
                    task.status = "Scheduled"
                total_task_minutes += dur

                # Advance window cursor by task duration + break
                next_start = end_dt + timedelta(minutes=break_mins)
                if next_start < window[1] and break_mins > 0:
                    scheduled_blocks.append(
                        {
                            "block_type": "break",
                            "title": "Short Break",
                            "start_time": end_dt.isoformat(),
                            "end_time": next_start.isoformat(),
                            "duration_minutes": break_mins,
                            "reason": "Recovery break between focus blocks",
                        }
                    )
                window[0] = min(next_start, window[1])
                placed = True
                break

        if not placed:
            unscheduled.append(
                {
                    "id": task.id,
                    "title": task.title,
                    "priority": task.priority,
                    "estimated_duration_minutes": dur,
                    "reason": "No contiguous free slot large enough today",
                }
            )

    scheduled_blocks.sort(key=lambda b: b["start_time"])
    validation_errors = validate_schedule_blocks(scheduled_blocks)
    if validation_errors:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Schedule constraint validation failed: {validation_errors}",
        )

    recs = recommendations or build_deterministic_recommendations(tasks, unscheduled, total_task_minutes)

    existing = db.scalar(
        select(DailyPlan).where(DailyPlan.user_id == user_id, DailyPlan.plan_date == plan_date)
    )
    if existing:
        existing.generated_schedule = scheduled_blocks
        existing.unscheduled_tasks = unscheduled
        existing.ai_recommendations = recs
        existing.total_planned_minutes = total_task_minutes
        existing.status = "draft"
        plan = existing
    else:
        plan = DailyPlan(
            user_id=user_id,
            plan_date=plan_date,
            generated_schedule=scheduled_blocks,
            unscheduled_tasks=unscheduled,
            ai_recommendations=recs,
            total_planned_minutes=total_task_minutes,
            status="draft",
        )
        db.add(plan)

    db.commit()
    db.refresh(plan)
    return plan


def build_deterministic_recommendations(
    tasks: list[Task], unscheduled: list[dict], total_planned_minutes: int
) -> list[str]:
    recs: list[str] = []
    overdue = [t for t in tasks if t.status == "Overdue"]
    if overdue:
        recs.append(f"Prioritize your {len(overdue)} overdue task(s) first before taking on new work.")
    critical = [t for t in tasks if t.priority == "Critical" and t.status != "Completed"]
    if critical:
        recs.append(f"Focus block protected for Critical task: '{critical[0].title}'.")
    if unscheduled:
        recs.append(
            f"{len(unscheduled)} lower-priority task(s) were deferred to preserve recovery buffers."
        )
    if not recs:
        recs.append(
            f"Balanced plan ready with {total_planned_minutes} minutes of focused execution scheduled."
        )
    return recs


def get_daily_plan(db: Session, user_id: str, target_date: date) -> DailyPlan | None:
    return db.scalar(
        select(DailyPlan).where(DailyPlan.user_id == user_id, DailyPlan.plan_date == target_date)
    )


def approve_daily_plan(db: Session, user_id: str, plan_id: str) -> DailyPlan:
    plan = db.scalar(select(DailyPlan).where(DailyPlan.id == plan_id, DailyPlan.user_id == user_id))
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Daily plan not found")
    plan.status = "approved"
    db.commit()
    db.refresh(plan)
    return plan


def generate_weekly_plan(
    db: Session, user_id: str, tz_name: str, start_date: date | None = None
) -> list[DailyPlan]:
    start = start_date or local_today(tz_name)
    return [generate_daily_plan(db, user_id, tz_name, start + timedelta(days=offset)) for offset in range(7)]


def reschedule_incomplete_tasks(db: Session, user_id: str, tz_name: str) -> DailyPlan:
    incomplete = db.scalars(
        select(Task).where(
            Task.user_id == user_id,
            Task.status.in_(["Overdue", "Pending", "Scheduled"]),
            Task.scheduled_end.is_not(None),
        )
    ).all()
    now = datetime.now(timezone.utc)
    for t in incomplete:
        end_dt = t.scheduled_end if t.scheduled_end.tzinfo else t.scheduled_end.replace(tzinfo=timezone.utc)
        if end_dt < now:
            t.postponed_count += 1
            t.scheduled_start = None
            t.scheduled_end = None
    db.commit()
    return generate_daily_plan(db, user_id, tz_name, local_today(tz_name))
