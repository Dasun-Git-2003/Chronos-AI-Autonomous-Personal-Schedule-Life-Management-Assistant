"""Phase 2 tests: planning, conflict detection, reminders, quiet hours, email idempotency, scheduler locks."""

from datetime import UTC, date, datetime, timedelta

from fastapi.testclient import TestClient
from pymongo.database import Database

from app.database.mongo import to_doc
from app.scheduler.jobs import run_due_email_briefings, run_reminder_sweep
from app.scheduler.locks import acquire_job_lock, release_job_lock
from app.services.calendar_service import detect_conflicts
from app.services.email_service import render_daily_briefing, send_daily_briefing_for_user
from app.services.planning_service import validate_schedule_blocks
from app.services.reminder_service import generate_due_reminders_for_user, is_in_quiet_hours


def test_free_slots_conflict_detection_and_daily_plan(client: TestClient, auth_headers: dict[str, str]):
    now = datetime.now(UTC)
    day_str = now.date().isoformat()

    # Create a calendar meeting 10:00 - 11:00 UTC
    s1 = datetime(now.year, now.month, now.day, 10, 0, tzinfo=UTC)
    e1 = s1 + timedelta(hours=1)
    ev = client.post(
        "/api/v1/calendar/events",
        headers=auth_headers,
        json={"title": "Architecture Sync", "start_time": s1.isoformat(), "end_time": e1.isoformat()},
    )
    assert ev.status_code == 201

    # Add two tasks
    for idx in range(2):
        t = client.post(
            "/api/v1/tasks",
            headers=auth_headers,
            json={"title": f"Deep Work {idx+1}", "priority": "High", "estimated_duration_minutes": 45},
        )
        assert t.status_code == 201

    slots = client.get(f"/api/v1/calendar/free-slots?date={day_str}", headers=auth_headers)
    assert slots.status_code == 200
    assert len(slots.json()) >= 1

    plan = client.post("/api/v1/plans/generate-daily", headers=auth_headers)
    assert plan.status_code == 200
    data = plan.json()
    assert len(data["generated_schedule"]) >= 3
    assert validate_schedule_blocks(data["generated_schedule"]) == []

    approved = client.post(f"/api/v1/plans/{data['id']}/approve", headers=auth_headers)
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"


def test_conflict_detector():
    t0 = datetime(2026, 12, 5, 9, 0, tzinfo=UTC)
    conflicts = detect_conflicts(
        [
            (t0, t0 + timedelta(hours=2), "Meeting A"),
            (t0 + timedelta(hours=1), t0 + timedelta(hours=3), "Meeting B"),
        ]
    )
    assert len(conflicts) == 1
    assert conflicts[0]["first"] == "Meeting A"


def test_email_rendering_and_idempotency(
    client: TestClient, auth_headers: dict[str, str], db_session: Database
):
    client.post(
        "/api/v1/tasks",
        headers=auth_headers,
        json={"title": "Prepare Demo Slides", "priority": "Critical", "estimated_duration_minutes": 60},
    )
    user = to_doc(db_session["users"].find_one())
    assert user is not None

    subject, html, txt = render_daily_briefing(db_session, user)
    assert "Your Daily Briefing" in subject
    assert "Chronos AI" in html
    assert "Prepare Demo Slides" in html
    assert "Prepare Demo Slides" in txt

    first = send_daily_briefing_for_user(db_session, user, target_date=date(2026, 12, 5))
    second = send_daily_briefing_for_user(db_session, user, target_date=date(2026, 12, 5))
    assert first.id == second.id  # Duplicate email prevented!
    assert first.delivery_status == "mock_sent"

    hist = client.get("/api/v1/emails/history", headers=auth_headers)
    assert hist.status_code == 200
    assert len(hist.json()) == 1


def test_reminder_deduplication_and_scheduler_lock(
    client: TestClient, auth_headers: dict[str, str], db_session: Database
):
    # Create a special event 7 days from today
    target_date = (datetime.now(UTC).date() + timedelta(days=7)).strftime("%m-%d")
    ev = client.post(
        "/api/v1/special-events",
        headers=auth_headers,
        json={
            "title": "Friend Birthday",
            "event_type": "birthday",
            "event_date": target_date,
            "reminder_days": [7, 1, 0],
        },
    )
    assert ev.status_code == 201

    user = to_doc(db_session["users"].find_one())
    assert user is not None
    r1 = generate_due_reminders_for_user(db_session, user)
    r2 = generate_due_reminders_for_user(db_session, user)
    assert len(r1) == 1
    assert len(r2) == 0  # Duplicate reminder prevented!

    # Quiet hours check (22:30 - 06:00 Asia/Colombo)
    quiet_utc = datetime(2026, 12, 5, 18, 0, tzinfo=UTC)  # 23:30 IST
    pref = db_session["user_preferences"].find_one({"user_id": user.id})
    assert is_in_quiet_hours(quiet_utc, "Asia/Colombo", pref) is True

    assert acquire_job_lock(db_session, "test_lock", ttl_seconds=60) is True
    release_job_lock(db_session, "test_lock")

    sweep_sent = run_reminder_sweep(db_session)
    assert sweep_sent >= 0
    briefings = run_due_email_briefings(db_session)
    assert "daily" in briefings
