"""Optional Telegram Bot notification integration."""

import logging

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def send_telegram_message(text: str, chat_id: str | None = None) -> bool:
    settings = get_settings()
    target_chat = chat_id or settings.TELEGRAM_CHAT_ID
    if not settings.TELEGRAM_BOT_TOKEN or not target_chat:
        logger.info("Telegram not configured; skipping Telegram notification.")
        return False

    url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendMessage"
    with httpx.Client(timeout=10.0) as client:
        resp = client.post(url, json={"chat_id": target_chat, "text": text})
        resp.raise_for_status()
    return True
