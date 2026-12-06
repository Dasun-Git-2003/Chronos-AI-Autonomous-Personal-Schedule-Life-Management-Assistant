"""Phase 5 tests: contacts, goals, analytics, evening summary, weekly report, and seed script."""

from fastapi.testclient import TestClient
from pymongo.database import Database

from app.database.mongo import to_doc
from app.services.email_service import send_evening_summary_for_user, send_weekly_report_for_user


def test_contacts_and_goals_crud(client: TestClient, auth_headers: dict[str, str]):
    c = client.post(
        "/api/v1/contacts",
        headers=auth_headers,
        json={
            "name": "Nimali Mercer",
            "relationship": "Mother",
            "birthday": "1972-03-12",
            "email": "nimali@example.com",
            "interests": "Gardening",
        },
    )
    assert c.status_code == 201
    cid = c.json()["id"]

    listed = client.get("/api/v1/contacts?search=Nimali", headers=auth_headers)
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    upd_c = client.patch(
        f"/api/v1/contacts/{cid}",
        headers=auth_headers,
        json={"notes": "Prefers orchids"},
    )
    assert upd_c.status_code == 200
    assert upd_c.json()["notes"] == "Prefers orchids"

    g = client.post(
        "/api/v1/goals",
        headers=auth_headers,
        json={"title": "Complete Capstone", "progress": 50},
    )
    assert g.status_code == 201
    gid = g.json()["id"]

    upd_g = client.patch(
        f"/api/v1/goals/{gid}",
        headers=auth_headers,
        json={"progress": 100},
    )
    assert upd_g.status_code == 200
    assert upd_g.json()["status"] == "completed"


def test_analytics_and_evening_weekly_emails(
    client: TestClient, auth_headers: dict[str, str], db_session: Database
):
    t1 = client.post(
        "/api/v1/tasks",
        headers=auth_headers,
        json={"title": "Task One", "priority": "High", "estimated_duration_minutes": 30},
    ).json()
    client.post(f"/api/v1/tasks/{t1['id']}/complete", headers=auth_headers, json={"actual_duration_minutes": 25})
    client.post(
        "/api/v1/tasks",
        headers=auth_headers,
        json={"title": "Task Two", "priority": "Medium", "estimated_duration_minutes": 45},
    )

    analytics = client.get("/api/v1/analytics/productivity", headers=auth_headers)
    assert analytics.status_code == 200
    weekly = analytics.json()["weekly"]
    assert weekly["total_tasks"] == 2
    assert weekly["completed_count"] == 1
    assert weekly["completion_rate"] == 50.0
    assert weekly["actual_minutes"] == 25

    user = to_doc(db_session["users"].find_one())
    assert user is not None
    ev_log = send_evening_summary_for_user(db_session, user)
    wk_log = send_weekly_report_for_user(db_session, user)
    assert ev_log.delivery_status == "mock_sent"
    assert wk_log.delivery_status == "mock_sent"
