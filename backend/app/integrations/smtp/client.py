"""SMTP email delivery client supporting STARTTLS (587) and SSL (465)."""

import smtplib
import ssl
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid

from app.core.config import get_settings
from app.database.mongo import Doc


def build_smtp_mime_message(
    from_name: str,
    from_email: str,
    recipient: str,
    subject: str,
    html_body: str,
    text_body: str = "",
) -> MIMEMultipart:
    msg = MIMEMultipart("alternative")
    msg["From"] = formataddr((from_name, from_email))
    msg["Reply-To"] = from_email
    msg["To"] = recipient
    msg["Date"] = formatdate(localtime=True)
    msg["Subject"] = subject
    msg["Message-ID"] = make_msgid(domain=from_email.split("@")[-1] if "@" in from_email else "chronos.local")

    plain = text_body or "Please view this Chronos AI briefing in an HTML-capable email client."
    msg.attach(MIMEText(plain, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))
    return msg


def _resolve_smtp_credentials() -> tuple[str, str, str]:
    settings = get_settings()
    if not settings.SMTP_HOST:
        raise ValueError("SMTP_HOST is not configured")
    if not settings.SMTP_USERNAME or not settings.SMTP_PASSWORD:
        raise ValueError("SMTP_USERNAME and SMTP_PASSWORD must be configured when EMAIL_PROVIDER=smtp")

    password = (
        settings.SMTP_PASSWORD.replace(" ", "")
        if "gmail.com" in settings.SMTP_HOST.lower()
        else settings.SMTP_PASSWORD
    )
    from_email = settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME
    return settings.SMTP_USERNAME, password, from_email


def send_via_smtp(
    user: Doc,
    recipient: str,
    subject: str,
    html_body: str,
    text_body: str = "",
) -> str:
    """Send an authorized email via SMTP strictly to the verified user's email address."""
    if recipient.lower() != user.email.lower():
        raise PermissionError("Automated emails may only be sent to the verified user's email address")

    settings = get_settings()
    username, password, from_email = _resolve_smtp_credentials()
    msg = build_smtp_mime_message(
        from_name=settings.SMTP_FROM_NAME,
        from_email=from_email,
        recipient=recipient,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
    )
    message_id = str(msg["Message-ID"])
    tls_context = ssl.create_default_context()

    if settings.SMTP_USE_SSL:
        with smtplib.SMTP_SSL(
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            timeout=settings.SMTP_TIMEOUT_SECONDS,
            context=tls_context,
        ) as server:
            server.login(username, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            timeout=settings.SMTP_TIMEOUT_SECONDS,
        ) as server:
            server.ehlo()
            if settings.SMTP_USE_TLS:
                server.starttls(context=tls_context)
                server.ehlo()
            server.login(username, password)
            server.send_message(msg)

    return message_id


def verify_smtp_connection() -> dict[str, str | int | bool]:
    """Verify SMTP TLS handshake and login credentials without sending an email."""
    settings = get_settings()
    username, password, from_email = _resolve_smtp_credentials()
    tls_context = ssl.create_default_context()

    if settings.SMTP_USE_SSL:
        with smtplib.SMTP_SSL(
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            timeout=settings.SMTP_TIMEOUT_SECONDS,
            context=tls_context,
        ) as server:
            server.login(username, password)
            server.noop()
    else:
        with smtplib.SMTP(
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            timeout=settings.SMTP_TIMEOUT_SECONDS,
        ) as server:
            server.ehlo()
            if settings.SMTP_USE_TLS:
                server.starttls(context=tls_context)
                server.ehlo()
            server.login(username, password)
            server.noop()

    return {
        "ok": True,
        "host": settings.SMTP_HOST,
        "port": settings.SMTP_PORT,
        "from_email": from_email,
    }
