"""Phase 1 unit and integration tests: auth, tasks, special events, dates, and settings."""

from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.services.priority_service import compute_priority_score
from app.utils.dates import (
    calculate_age,
    calculate_anniversary_year,
    calculate_next_occurrence,
    calculate_reminder_dates,
)


def test_health_and_ready(client: TestClient):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["ai_mode"] == "mock"

    ready = client.get("/api/v1/ready")
    assert ready.status_code == 200


def test_auth_protection_and_ownership_isolation(client: TestClient, auth_headers: dict[str, str]):
    client.cookies.clear()
    unauth = client.get("/api/v1/tasks")
    assert unauth.status_code == 401

    created = client.post(
        "/api/v1/tasks",
        headers=auth_headers,
        json={"title": "Private Task", "priority": "High", "estimated_duration_minutes": 30},
    )
    assert created.status_code == 201
    task_id = created.json()["id"]

    other_login = client.post(
        "/api/v1/auth/dev-login",
        json={"email": "other@example.com", "full_name": "Other User", "timezone": "UTC"},
    )
    other_headers = {"Authorization": f"Bearer {other_login.json()['access_token']}"}
    forbidden = client.get(f"/api/v1/tasks/{task_id}", headers=other_headers)
    assert forbidden.status_code == 404


def test_task_crud_subtasks_and_completion(client: TestClient, auth_headers: dict[str, str]):
    cats = client.get("/api/v1/tasks/categories", headers=auth_headers)
    assert cats.status_code == 200
    assert len(cats.json()) == 9
    edu_id = next(c["id"] for c in cats.json() if c["name"] == "Education")

    soon_deadline = (datetime.now(timezone.utc) + timedelta(hours=6)).isoformat()
    res = client.post(
        "/api/v1/tasks",
        headers=auth_headers,
        json={
            "title": "Finish Computer Vision Assignment",
            "category_id": edu_id,
            "priority": "High",
            "deadline": soon_deadline,
            "estimated_duration_minutes": 90,
        },
    )
    assert res.status_code == 201
    task = res.json()
    assert task["priority_score"] >= 80.0

    sub = client.post(
        "/api/v1/tasks",
        headers=auth_headers,
        json={
            "title": "Train YOLOv8 baseline",
            "parent_task_id": task["id"],
            "estimated_duration_minutes": 45,
        },
    )
    assert sub.status_code == 201

    fetched = client.get(f"/api/v1/tasks/{task['id']}", headers=auth_headers)
    assert fetched.status_code == 200
    assert len(fetched.json()["subtasks"]) == 1

    completed = client.post(
        f"/api/v1/tasks/{task['id']}/complete",
        headers=auth_headers,
        json={"actual_duration_minutes": 75},
    )
    assert completed.status_code == 200
    assert completed.json()["status"] == "Completed"
    assert completed.json()["actual_duration_minutes"] == 75


def test_priority_scoring_algorithm():
    now = datetime(2026, 12, 5, 9, 0, tzinfo=timezone.utc)
    urgent_score, urgent_label = compute_priority_score(
        priority="High",
        deadline=now + timedelta(hours=4),
        estimated_duration_minutes=60,
        status="Pending",
        postponed_count=2,
        now_utc=now,
    )
    low_score, low_label = compute_priority_score(
        priority="Low",
        deadline=now + timedelta(days=20),
        estimated_duration_minutes=60,
        status="Pending",
        now_utc=now,
    )
    assert urgent_score > low_score
    assert urgent_label == "Critical"
    assert low_label == "Low"


def test_special_dates_recurrence_leap_year_and_boundaries():
    # Dec -> Jan rollover
    next_new_year = calculate_next_occurrence("01-05", "yearly", reference_date=date(2026, 12, 20))
    assert next_new_year == date(2027, 1, 5)

    # Leap-year Feb 29 policies in non-leap year 2027
    feb28 = calculate_next_occurrence("2000-02-29", "yearly", "feb28", reference_date=date(2026, 12, 5))
    mar1 = calculate_next_occurrence("2000-02-29", "yearly", "mar1", reference_date=date(2026, 12, 5))
    assert feb28 == date(2027, 2, 28)
    assert mar1 == date(2027, 3, 1)

    # Leap year 2028 keeps Feb 29
    leap_2028 = calculate_next_occurrence("2000-02-29", "yearly", "feb28", reference_date=date(2028, 1, 1))
    assert leap_2028 == date(2028, 2, 29)

    # Age & unknown birth year
    assert calculate_age(1998, "1998-03-12", date(2027, 3, 12)) == 29
    assert calculate_age(None, "03-12", date(2027, 3, 12)) is None
    assert calculate_anniversary_year(2001, "2001-12-18", date(2026, 12, 18)) == 25

    reminders = calculate_reminder_dates(date(2026, 12, 18), [7, 3, 1, 0])
    assert reminders == [
        (7, date(2026, 12, 11)),
        (3, date(2026, 12, 15)),
        (1, date(2026, 12, 17)),
        (0, date(2026, 12, 18)),
    ]


def test_special_events_and_settings_endpoints(client: TestClient, auth_headers: dict[str, str]):
    bday = client.post(
        "/api/v1/special-events",
        headers=auth_headers,
        json={
            "title": "Mother's Birthday",
            "event_type": "birthday",
            "person_name": "Nimali",
            "relationship": "Mother",
            "event_date": "03-12",
            "recurrence_rule": "yearly",
            "reminder_days": [7, 3, 1, 0],
        },
    )
    assert bday.status_code == 201
    assert bday.json()["turning_age"] is None

    anniv = client.post(
        "/api/v1/special-events",
        headers=auth_headers,
        json={
            "title": "Parents' Anniversary",
            "event_type": "wedding_anniversary",
            "event_date": "2001-12-18",
            "original_year": 2001,
            "recurrence_rule": "yearly",
        },
    )
    assert anniv.status_code == 201
    assert anniv.json()["anniversary_year"] is not None

    patch_settings = client.patch(
        "/api/v1/settings",
        headers=auth_headers,
        json={"daily_email_time": "07:00", "theme": "light"},
    )
    assert patch_settings.status_code == 200
    assert patch_settings.json()["preferences"]["daily_email_time"] == "07:00"
    assert patch_settings.json()["preferences"]["theme"] == "light"
