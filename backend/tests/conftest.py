"""Shared Pytest fixtures for Chronos AI backend tests (MongoDB via mongomock)."""

import os
from collections.abc import Generator

import mongomock
import pytest
from fastapi.testclient import TestClient
from pymongo.database import Database

os.environ["APP_ENV"] = "test"
os.environ.setdefault("AI_MODE", "mock")
os.environ.setdefault("EMAIL_PROVIDER", "mock")
os.environ.setdefault("CALENDAR_PROVIDER", "mock")
os.environ.setdefault("ENABLE_DEV_AUTH", "true")

from app.database.mongo import ensure_mongo_indexes
from app.database.session import get_db
from app.main import create_app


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
