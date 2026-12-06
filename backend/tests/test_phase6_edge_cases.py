"""Phase 6 edge-case tests: Dec->Jan transitions, Feb 29 birthdays, timezones, expired tokens, scheduler restarts."""

from datetime import UTC, date, datetime, timedelta
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from pymongo.database import Database

from app.database.mongo import to_doc
from app.integrations.google_oauth import get_valid_google_access_token, store_google_tokens
from app.scheduler.jobs import run_due_email_briefings, run_reminder_sweep
from app.services.reminder_service import generate_due_reminders_for_user
from app.utils.dates import calculate_next_occurrence, local_today


def test_dec_to_jan_and_timezone_boundaries():
    # 2026-12-31T20:00:00Z is 2027-01-01 01:30 in Asia/Colombo, but 2026-12-31 15:00 in America/New_York
    utc_moment = datetime(2026, 12, 31, 20, 0, tzinfo=UTC)
    assert local_today("Asia/Colombo", now_utc=utc_moment) == date(2027, 1, 1)
    assert local_today("America/New_York", now_utc=utc_moment) == date(2026, 12, 31)

    # Dec 28 checking Jan 2 annual event rolls over to 2027
    occ = calculate_next_occurrence("01-02", "yearly", reference_date=date(2026, 12, 28))
    assert occ == date(2027, 1, 2)


def test_feb29_birthday_across_leap_and_non_leap_years():
    # Non-leap 2027
    assert calculate_next_occurrence("2000-02-29", "yearly", "feb28", date(2027, 1, 15)) == date(2027, 2, 28)
    assert calculate_next_occurrence("2000-02-29", "yearly", "mar1", date(2027, 1, 15)) == date(2027, 3, 1)
    # After Feb 28 in 2027, next occurrence is 2028-02-29 (leap year!)
    assert calculate_next_occurrence("2000-02-29", "yearly", "feb28", date(2027, 3, 5)) == date(2028, 2, 29)


def test_expired_oauth_refresh_failure_marks_disconnected_status(
    client: TestClient, auth_headers: dict[str, str], db_session: Database
):
    user = to_doc(db_session["users"].find_one())
    assert user is not None
    acc = store_google_tokens(
        db=db_session,
        user=user,
        access_token="old-token",
        refresh_token="revoked-refresh",
        expires_in=60,
        scopes="openid email",
    )
    db_session["integration_accounts"].update_one(
        {"id": acc.id}, {"$set": {"token_expiry": datetime.now(UTC) - timedelta(hours=1)}}
    )
    acc["token_expiry"] = datetime.now(UTC) - timedelta(hours=1)

    bad_resp = MagicMock()
    bad_resp.status_code = 400

    with patch("app.integrations.google_oauth.httpx.Client") as mock_http:
        mock_http.return_value.__enter__.return_value.post.return_value = bad_resp
        with pytest.raises(ValueError):
            get_valid_google_access_token(db_session, acc)

    refreshed = db_session["integration_accounts"].find_one({"id": acc.id})
    assert refreshed is not None
    assert refreshed["connection_status"] == "expired"


def test_scheduler_restart_recovery_without_duplicate_emails_or_reminders(
    client: TestClient, auth_headers: dict[str, str], db_session: Database
):
    # Create an event happening today in Asia/Colombo
    colombo_today = local_today("Asia/Colombo")
    client.post(
        "/api/v1/special-events",
        headers=auth_headers,
        json={
            "title": "Today Milestone",
            "event_type": "milestone",
            "event_date": colombo_today.strftime("%m-%d"),
            "reminder_days": [0],
        },
    )
    user = to_doc(db_session["users"].find_one())
    assert user is not None

    # Simulate 06:15 Asia/Colombo (00:45 UTC) -> missed 06:00 briefing catch-up
    run_time_utc = datetime(
        colombo_today.year, colombo_today.month, colombo_today.day, 0, 45, tzinfo=UTC
    )

    first_run = run_due_email_briefings(db_session, now_utc=run_time_utc)
    # Simulate scheduler restart 5 minutes later
    second_run = run_due_email_briefings(
        db_session, now_utc=run_time_utc + timedelta(minutes=5)
    )
    assert first_run["daily"] == 1
    assert second_run["daily"] == 1  # Returns existing log idempotently, no duplicate email row created!

    logs = list(db_session["email_logs"].find({"user_id": user.id}))
    assert len(logs) == 1

    # Reminders across restart
    rems_1 = generate_due_reminders_for_user(db_session, user, reference_date=colombo_today)
    sent_1 = run_reminder_sweep(db_session, now_utc=run_time_utc + timedelta(hours=3))
    sent_2 = run_reminder_sweep(db_session, now_utc=run_time_utc + timedelta(hours=3, minutes=15))
    assert len(rems_1) >= 1
    assert sent_1 >= 1
    assert sent_2 == 0
