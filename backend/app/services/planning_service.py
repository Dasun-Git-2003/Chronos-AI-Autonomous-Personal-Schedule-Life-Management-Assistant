"""Deterministic daily & weekly schedule generation, conflict validation, and rescheduling (MongoDB)."""

from datetime import UTC, date, datetime, time, timedelta

from fastapi import HTTPException, status
from pymongo.database import Database

from app.database.mongo import Doc, encode_date, ensure_utc, new_id, to_doc, utcnow
from app.services.calendar_service import detect_conflicts, list_calendar_events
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
    db: Database, user_id: str, target_date: date, tz_name: str
) -> list[dict]:
    day_start, day_end = local_day_bounds_utc(target_date, tz_name)
    events = list_calendar_events(db, user_id, day_start, day_end)
    blocks: list[dict] = []

    for ev in events:
        if ev.get("all_day"):
            continue
        s = ensure_utc(ev["start_time"])
        e = ensure_utc(ev["end_time"])
        if not s or not e:
            continue
        mins = max(1, int((e - s).total_seconds() // 60))
        blocks.append(
            {
                "block_type": "calendar_event",
                "title": ev["title"],
                "start_time": s.isoformat(),
                "end_time": e.isoformat(),
                "duration_minutes": mins,
                "category": ev.get("category") or "Calendar",
                "reason": "Existing calendar commitment",
            }
        )

    zone = get_zone(tz_name)
    for meal_name, m_start, m_end in [
        ("Lunch Break", time(12, 30), time(13, 15)),
        ("Dinner Break", time(19, 30), time(20, 15)),
    ]:
        ms = datetime.combine(target_date, m_start, tzinfo=zone).astimezone(UTC)
        me = datetime.combine(target_date, m_end, tzinfo=zone).astimezone(UTC)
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
    db: Database,
    user_id: str,
    tz_name: str,
    target_date: date | None = None,
    recommendations: list[str] | None = None,
) -> Doc:
    plan_date = target_date or local_today(tz_name)
    pref = db["user_preferences"].find_one({"user_id": user_id})
    break_mins = int(pref["break_duration"]) if pref else 15
    wake_t = parse_hhmm(pref["wake_up_time"]) if pref else time(6, 0)
    sleep_t = parse_hhmm(pref["sleep_time"]) if pref else time(22, 30)

    zone = get_zone(tz_name)
    day_window_start = datetime.combine(plan_date, wake_t, tzinfo=zone).astimezone(UTC)
    day_window_end = datetime.combine(plan_date, sleep_t, tzinfo=zone).astimezone(UTC)

    fixed_blocks = _allocate_meals_and_events(db, user_id, plan_date, tz_name)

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

    cat_map = {c["id"]: c["name"] for c in db["categories"].find({"user_id": user_id})}
    tasks = list(
        db["tasks"].find(
            {
                "user_id": user_id,
                "parent_task_id": None,
                "status": {"$in": ["Pending", "Scheduled", "In Progress", "Overdue"]},
            }
        )
    )
    for t in tasks:
        score, _ = compute_priority_score(
            t.get("priority", "Medium"),
            ensure_utc(t.get("deadline")),
            int(t.get("estimated_duration_minutes", 45)),
            t.get("status", "Pending"),
            postponed_count=int(t.get("postponed_count", 0)),
        )
        t["priority_score"] = score
    tasks.sort(key=lambda t: t["priority_score"], reverse=True)

    scheduled_blocks = list(fixed_blocks)
    unscheduled: list[dict] = []
    total_task_minutes = 0
    total_free_mins = sum(int((w[1] - w[0]).total_seconds() // 60) for w in free_windows)
    max_allocatable = int(total_free_mins * 0.85)

    for task in tasks:
        dur = max(15, int(task.get("estimated_duration_minutes", 45)))
        if total_task_minutes + dur > max_allocatable:
            unscheduled.append(
                {
                    "id": task["id"],
                    "title": task["title"],
                    "priority": task.get("priority", "Medium"),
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
                        "title": task["title"],
                        "task_id": task["id"],
                        "priority": task.get("priority", "Medium"),
                        "category": cat_map.get(task.get("category_id"), "General"),
                        "start_time": start_dt.isoformat(),
                        "end_time": end_dt.isoformat(),
                        "duration_minutes": dur,
                        "reason": f"Priority {task.get('priority', 'Medium')} (score {round(task['priority_score'])})",
                    }
                )
                new_status = "Scheduled" if task.get("status") == "Pending" else task.get("status")
                db["tasks"].update_one(
                    {"id": task["id"]},
                    {
                        "$set": {
                            "scheduled_start": start_dt,
                            "scheduled_end": end_dt,
                            "status": new_status,
                            "priority_score": task["priority_score"],
                            "updated_at": utcnow(),
                        }
                    },
                )
                total_task_minutes += dur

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
                    "id": task["id"],
                    "title": task["title"],
                    "priority": task.get("priority", "Medium"),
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

    plan_date_str = encode_date(plan_date)
    now = utcnow()
    existing = db["daily_plans"].find_one({"user_id": user_id, "plan_date": plan_date_str})
    if existing:
        db["daily_plans"].update_one(
            {"id": existing["id"]},
            {
                "$set": {
                    "generated_schedule": scheduled_blocks,
                    "unscheduled_tasks": unscheduled,
                    "ai_recommendations": recs,
                    "total_planned_minutes": total_task_minutes,
                    "status": "draft",
                    "updated_at": now,
                }
            },
        )
        return to_doc(db["daily_plans"].find_one({"id": existing["id"]}))  # type: ignore[return-value]

    pid = new_id()
    doc = {
        "_id": pid,
        "id": pid,
        "user_id": user_id,
        "plan_date": plan_date_str,
        "generated_schedule": scheduled_blocks,
        "unscheduled_tasks": unscheduled,
        "ai_recommendations": recs,
        "total_planned_minutes": total_task_minutes,
        "status": "draft",
        "created_at": now,
        "updated_at": now,
    }
    db["daily_plans"].insert_one(doc)
    return to_doc(doc)  # type: ignore[return-value]


def build_deterministic_recommendations(
    tasks: list[dict], unscheduled: list[dict], total_planned_minutes: int
) -> list[str]:
    recs: list[str] = []
    overdue = [t for t in tasks if t.get("status") == "Overdue"]
    if overdue:
        recs.append(f"Prioritize your {len(overdue)} overdue task(s) first before taking on new work.")
    critical = [t for t in tasks if t.get("priority") == "Critical" and t.get("status") != "Completed"]
    if critical:
        recs.append(f"Focus block protected for Critical task: '{critical[0]['title']}'.")
    if unscheduled:
        recs.append(
            f"{len(unscheduled)} lower-priority task(s) were deferred to preserve recovery buffers."
        )
    if not recs:
        recs.append(
            f"Balanced plan ready with {total_planned_minutes} minutes of focused execution scheduled."
        )
    return recs


def get_daily_plan(db: Database, user_id: str, target_date: date) -> Doc | None:
    return to_doc(
        db["daily_plans"].find_one({"user_id": user_id, "plan_date": encode_date(target_date)})
    )


def approve_daily_plan(db: Database, user_id: str, plan_id: str) -> Doc:
    plan = db["daily_plans"].find_one({"id": plan_id, "user_id": user_id})
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Daily plan not found")
    db["daily_plans"].update_one(
        {"id": plan_id}, {"$set": {"status": "approved", "updated_at": utcnow()}}
    )
    return to_doc(db["daily_plans"].find_one({"id": plan_id}))  # type: ignore[return-value]


def generate_weekly_plan(
    db: Database, user_id: str, tz_name: str, start_date: date | None = None
) -> list[Doc]:
    start = start_date or local_today(tz_name)
    return [generate_daily_plan(db, user_id, tz_name, start + timedelta(days=offset)) for offset in range(7)]


def reschedule_incomplete_tasks(db: Database, user_id: str, tz_name: str) -> Doc:
    incomplete = db["tasks"].find(
        {
            "user_id": user_id,
            "status": {"$in": ["Overdue", "Pending", "Scheduled"]},
            "scheduled_end": {"$ne": None},
        }
    )
    now = utcnow()
    for t in incomplete:
        end_dt = ensure_utc(t.get("scheduled_end"))
        if end_dt and end_dt < now:
            db["tasks"].update_one(
                {"id": t["id"]},
                {
                    "$inc": {"postponed_count": 1},
                    "$set": {"scheduled_start": None, "scheduled_end": None, "updated_at": now},
                },
            )
    return generate_daily_plan(db, user_id, tz_name, local_today(tz_name))
