"""Authentication tests: user registration, password hashing, login, and credential isolation."""

import os

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app


def test_register_login_and_password_security(client: TestClient):
    client.cookies.clear()

    # 1. Reject weak password
    weak = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Jane Doe",
            "email": "jane.doe@example.com",
            "password": "weak",
            "timezone": "Asia/Colombo",
        },
    )
    assert weak.status_code == 422

    # 2. Register new account cleanly
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Jane Doe",
            "email": "jane.doe@example.com",
            "password": "ChronosPassword123",
            "timezone": "Asia/Colombo",
        },
    )
    assert reg.status_code == 201
    reg_data = reg.json()
    assert reg_data["access_token"]
    assert reg_data["user"]["email"] == "jane.doe@example.com"
    assert "password_hash" not in reg_data["user"]

    # 3. Duplicate registration rejected with 409
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Jane Doe",
            "email": "jane.doe@example.com",
            "password": "ChronosPassword123",
            "timezone": "Asia/Colombo",
        },
    )
    assert dup.status_code == 409

    # 4. Wrong password rejected with 401
    client.cookies.clear()
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "jane.doe@example.com", "password": "WrongPassword99"},
    )
    assert bad_login.status_code == 401

    # 5. Valid login succeeds and token accesses protected endpoints + default categories
    ok_login = client.post(
        "/api/v1/auth/login",
        json={"email": "jane.doe@example.com", "password": "ChronosPassword123"},
    )
    assert ok_login.status_code == 200
    token = ok_login.json()["access_token"]

    cats = client.get("/api/v1/tasks/categories", headers={"Authorization": f"Bearer {token}"})
    assert cats.status_code == 200
    assert len(cats.json()) == 9

    export_res = client.get("/api/v1/settings/export", headers={"Authorization": f"Bearer {token}"})
    assert export_res.status_code == 200
    assert "password_hash" not in export_res.json()["user"]


def test_cors_preflight_allows_normalized_frontend_url():
    prev = os.environ.get("FRONTEND_URL")
    os.environ["FRONTEND_URL"] = "https://chronos-ai-autonomous-personal-sche.vercel.app/"
    get_settings.cache_clear()
    try:
        app = create_app()
        with TestClient(app) as tc:
            resp = tc.options(
                "/api/v1/auth/register",
                headers={
                    "Origin": "https://chronos-ai-autonomous-personal-sche.vercel.app",
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "content-type,authorization",
                },
            )
            assert resp.status_code == 200
            assert (
                resp.headers.get("access-control-allow-origin")
                == "https://chronos-ai-autonomous-personal-sche.vercel.app"
            )
    finally:
        if prev is None:
            os.environ.pop("FRONTEND_URL", None)
        else:
            os.environ["FRONTEND_URL"] = prev
        get_settings.cache_clear()


def test_cors_preflight_allows_vercel_preview_deployments():
    app = create_app()
    preview_origin = "https://chronos-ai-autonomous-personal-schedule-life-managem-n3gbxzwcf.vercel.app"
    with TestClient(app) as tc:
        resp = tc.options(
            "/api/v1/auth/login",
            headers={
                "Origin": preview_origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type,authorization",
            },
        )
        assert resp.status_code == 200
        assert resp.headers.get("access-control-allow-origin") == preview_origin
