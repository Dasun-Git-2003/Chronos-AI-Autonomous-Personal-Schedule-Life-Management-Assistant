"""Role-based access control and administrator management/analytics tests."""

from fastapi.testclient import TestClient


def test_admin_role_based_login_user_management_and_analytics(client: TestClient):
    client.cookies.clear()

    # 1. Register a regular user
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Regular User",
            "email": "regular@example.com",
            "password": "UserPassword123",
            "timezone": "Asia/Colombo",
        },
    )
    assert reg.status_code == 201
    reg_body = reg.json()
    assert reg_body["user"]["role"] == "user"
    user_id = reg_body["user"]["id"]
    user_headers = {"Authorization": f"Bearer {reg_body['access_token']}"}

    # Regular user is blocked from admin endpoints (403)
    assert client.get("/api/v1/admin/users", headers=user_headers).status_code == 403
    assert client.get("/api/v1/admin/analytics", headers=user_headers).status_code == 403

    # Create a task for regular user so admin analytics aggregates it
    task_res = client.post(
        "/api/v1/tasks",
        headers=user_headers,
        json={"title": "Review quarterly plan", "priority": "High", "estimated_duration_minutes": 45},
    )
    assert task_res.status_code == 201

    # 2. Admin logs in via standard /auth/login using configured test admin credentials
    client.cookies.clear()
    admin_login = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@chronos.ai", "password": "TestAdminPass123!"},
    )
    assert admin_login.status_code == 200
    admin_body = admin_login.json()
    assert admin_body["user"]["role"] == "admin"
    admin_id = admin_body["user"]["id"]
    admin_headers = {"Authorization": f"Bearer {admin_body['access_token']}"}

    # 3. Admin lists users & sees regular user's task count
    users_res = client.get("/api/v1/admin/users", headers=admin_headers)
    assert users_res.status_code == 200
    users_list = users_res.json()
    target = next((u for u in users_list if u["id"] == user_id), None)
    assert target is not None
    assert target["tasks_count"] == 1
    assert target["role"] == "user"

    # 4. Admin cannot suspend or delete self
    self_suspend = client.patch(
        f"/api/v1/admin/users/{admin_id}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert self_suspend.status_code == 400
    self_delete = client.delete(f"/api/v1/admin/users/{admin_id}", headers=admin_headers)
    assert self_delete.status_code == 400

    # 5. Admin suspends regular user -> regular user's token is rejected (401)
    suspend = client.patch(
        f"/api/v1/admin/users/{user_id}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert suspend.status_code == 200
    assert suspend.json()["is_active"] is False
    assert client.get("/api/v1/tasks", headers=user_headers).status_code == 401

    # 6. Admin analytics aggregates platform users & tasks
    analytics = client.get("/api/v1/admin/analytics", headers=admin_headers)
    assert analytics.status_code == 200
    stats = analytics.json()
    assert stats["total_users"] >= 2
    assert stats["inactive_users"] >= 1
    assert stats["total_tasks"] >= 1
    assert len(stats["activity_by_domain"]) >= 5

    # 7. Admin deletes regular user -> cascades user-owned records
    deleted = client.delete(f"/api/v1/admin/users/{user_id}", headers=admin_headers)
    assert deleted.status_code == 204
    after_users = client.get("/api/v1/admin/users", headers=admin_headers).json()
    assert all(u["id"] != user_id for u in after_users)
