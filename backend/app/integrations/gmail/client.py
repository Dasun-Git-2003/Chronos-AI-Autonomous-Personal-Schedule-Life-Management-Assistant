"""Gmail API v1 email delivery client using minimal gmail.send scope (MongoDB)."""

import base64
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import httpx
from pymongo.database import Database

from app.database.mongo import Doc, to_doc
from app.integrations.google_oauth import get_valid_google_access_token

GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"


def build_raw_mime_message(recipient: str, subject: str, html_body: str, text_body: str = "") -> str:
    msg = MIMEMultipart("alternative")
    msg["To"] = recipient
    msg["Subject"] = subject
    plain = text_body or "Please view this Chronos AI briefing in an HTML-capable email client."
    msg.attach(MIMEText(plain, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))
    return base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")


def send_via_gmail(
    db: Database,
    user: Doc,
    recipient: str,
    subject: str,
    html_body: str,
    text_body: str = "",
) -> str:
    """Send an authorized email through Gmail API strictly to the verified user's email."""
    if recipient.lower() != user.email.lower():
        raise PermissionError("Automated emails may only be sent to the verified user's email address")

    account = to_doc(
        db["integration_accounts"].find_one(
            {"user_id": user.id, "provider": "google", "connection_status": "connected"}
        )
    )
    if not account:
        raise ValueError("Google account is not connected for Gmail delivery")

    access_token = get_valid_google_access_token(db, account)
    raw_msg = build_raw_mime_message(recipient, subject, html_body, text_body)

    with httpx.Client(timeout=15.0) as client:
        resp = client.post(
            GMAIL_SEND_URL,
            headers={"Authorization": f"Bearer {access_token}"},
            json={"raw": raw_msg},
        )
        if resp.status_code not in (200, 202):
            raise RuntimeError(f"Gmail API send failed ({resp.status_code}): {resp.text[:200]}")
        return str(resp.json().get("id", ""))
