"""Shared Pytest fixtures for Chronos AI backend tests (MongoDB via mongomock)."""

import os
from collections.abc import Generator

import mongomock
import pytest
from fastapi.testclient import TestClient
from pymongo.database import Database

from app.core.config import get_settings
from app.database.mongo import ensure_mongo_indexes
from app.database.session import get_db
from app.main import create_app

os.environ["APP_ENV"] = "test"
os.environ["AI_MODE"] = "mock"
os.environ["EMAIL_PROVIDER"] = "mock"
os.environ["CALENDAR_PROVIDER"] = "mock"
os.environ["ENABLE_DEV_AUTH"] = "true"
os.environ["ADMIN_EMAIL"] = "admin@chronos.ai"
os.environ["ADMIN_PASSWORD"] = "TestAdminPass123!"
os.environ["GOOGLE_CLIENT_ID"] = ""
os.environ["GOOGLE_CLIENT_SECRET"] = ""
get_settings.cache_clear()


@pytest.fixture()
def db_session() -> Generator[Database, None, None]:
    client = mongomock.MongoClient(tz_aware=True)
    db = client["chronos_test"]
    ensure_mongo_indexes(db)
    try:
        yield db  # type: ignore[misc]
    finally:
        client.close()


@pytest.fixture()
def client(db_session: Database) -> Generator[TestClient, None, None]:
    app = create_app()

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def auth_headers(client: TestClient) -> dict[str, str]:
    resp = client.post(
        "/api/v1/auth/dev-login",
        json={
            "email": "test.user@example.com",
            "full_name": "Test User",
            "timezone": "Asia/Colombo",
        },
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
