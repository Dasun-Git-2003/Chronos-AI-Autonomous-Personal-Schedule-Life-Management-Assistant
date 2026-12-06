"""Structured logging with automatic sensitive data redaction."""

import json
import logging
import re
from datetime import UTC, datetime
from typing import Any

SENSITIVE_PATTERNS = [
    re.compile(r"(Bearer\s+)[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE),
    re.compile(r"(token|secret|password|smtp_password|email_pw|api_key|access_token|refresh_token)=([^&\s]+)", re.IGNORECASE),
    re.compile(r"AIza[0-9A-Za-z\-_]{35}"),
    re.compile(r"(mongodb(?:\+srv)?://[^:\s]+:)([^@\s]+)(@)", re.IGNORECASE),
]


def redact_sensitive(text: str) -> str:
    """Redact credentials, tokens, and API keys from log strings."""
    result = text
    result = SENSITIVE_PATTERNS[0].sub(r"\1[REDACTED]", result)
    result = SENSITIVE_PATTERNS[1].sub(r"\1=[REDACTED]", result)
    result = SENSITIVE_PATTERNS[2].sub("[REDACTED_GOOGLE_KEY]", result)
    result = SENSITIVE_PATTERNS[3].sub(r"\1[REDACTED]\3", result)
    return result


class RedactingJsonFormatter(logging.Formatter):
    """JSON formatter that redacts secrets and structures log metadata."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_sensitive(record.getMessage()),
        }
        if record.exc_info:
            payload["exception"] = redact_sensitive(self.formatException(record.exc_info))
        return json.dumps(payload, default=str)


def configure_logging(level: str = "INFO") -> None:
    root = logging.getLogger()
    root.setLevel(getattr(logging, level.upper(), logging.INFO))
    handler = logging.StreamHandler()
    handler.setFormatter(RedactingJsonFormatter())
    root.handlers = [handler]
