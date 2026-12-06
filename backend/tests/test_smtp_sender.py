"""SMTP email sender unit and integration tests (all SMTP network calls mocked)."""

import smtplib
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from pymongo.database import Database

from app.database.mongo import to_doc
from app.integrations.smtp.client import send_via_smtp


def test_smtp_send_starttls_and_recipient_guard(
    client: TestClient, auth_headers: dict[str, str], db_session: Database
):
    user = to_doc(db_session["users"].find_one())
    assert user is not None

    # Unauthorized recipient rejected
    with pytest.raises(PermissionError):
        send_via_smtp(user, "stranger@example.com", "Subject", "<p>Body</p>")

    mock_server = MagicMock()
    with patch("app.integrations.smtp.client.get_settings") as mock_settings:
        mock_settings.return_value.SMTP_HOST = "smtp.gmail.com"
        mock_settings.return_value.SMTP_PORT = 587
        mock_settings.return_value.SMTP_USERNAME = "sender@example.com"
        mock_settings.return_value.SMTP_PASSWORD = "abcd efgh ijkl mnop"
        mock_settings.return_value.SMTP_FROM_EMAIL = "sender@example.com"
        mock_settings.return_value.SMTP_FROM_NAME = "Chronos AI"
        mock_settings.return_value.SMTP_USE_TLS = True
        mock_settings.return_value.SMTP_USE_SSL = False
        mock_settings.return_value.SMTP_TIMEOUT_SECONDS = 10

        with patch("app.integrations.smtp.client.smtplib.SMTP") as mock_smtp:
            mock_smtp.return_value.__enter__.return_value = mock_server
            msg_id = send_via_smtp(
                user, user.email, "Daily Briefing", "<p>Hello</p>", "Hello"
            )

    assert msg_id.startswith("<")
    mock_server.starttls.assert_called_once()
    mock_server.login.assert_called_once_with("sender@example.com", "abcdefghijklmnop")
    mock_server.send_message.assert_called_once()


def test_email_endpoint_dispatches_via_smtp_and_handles_failure(
    client: TestClient, auth_headers: dict[str, str]
):
    mock_server = MagicMock()
    with patch("app.services.email_service.get_settings") as svc_settings, patch(
        "app.integrations.smtp.client.get_settings"
    ) as cli_settings:
        for s in (svc_settings.return_value, cli_settings.return_value):
            s.EMAIL_PROVIDER = "smtp"
            s.FRONTEND_URL = "http://localhost:5173"
            s.SMTP_HOST = "smtp.gmail.com"
            s.SMTP_PORT = 587
            s.SMTP_USERNAME = "sender@example.com"
            s.SMTP_PASSWORD = "app-password-secret"
            s.SMTP_FROM_EMAIL = "sender@example.com"
            s.SMTP_FROM_NAME = "Chronos AI"
            s.SMTP_USE_TLS = True
            s.SMTP_USE_SSL = False
            s.SMTP_TIMEOUT_SECONDS = 10

        with patch("app.integrations.smtp.client.smtplib.SMTP") as mock_smtp:
            mock_smtp.return_value.__enter__.return_value = mock_server
            ok_res = client.post("/api/v1/emails/send-test", headers=auth_headers)
        assert ok_res.status_code == 200
        assert ok_res.json()["delivery_status"] == "sent"

        # Simulate SMTP auth failure -> safely marked failed without leaking password
        with patch(
            "app.integrations.smtp.client.smtplib.SMTP",
            side_effect=smtplib.SMTPAuthenticationError(535, b"Invalid credentials"),
        ):
            fail_res = client.post("/api/v1/emails/send-test", headers=auth_headers)
        assert fail_res.status_code == 200
        assert fail_res.json()["delivery_status"] == "failed"
        assert "app-password-secret" not in (fail_res.json()["error_message"] or "")
