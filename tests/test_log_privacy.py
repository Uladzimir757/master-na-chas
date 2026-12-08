"""Личные данные не должны попадать в журналы (Render хранит их и показывает
всем, у кого есть доступ к сервису): телефон клиента, токены ссылок, chat_id
Telegram, куски FCM-токенов."""

from __future__ import annotations

import logging
import sys
import types

import pytest

from app import notifications
from app.config import settings

PHONE = "+48600111222"
DIGITS = "600111222"


def test_access_log_hides_phone_search_and_link_tokens():
    from app.main import _HideClientCoords

    def line(path: str) -> str:
        record = logging.LogRecord(
            "uvicorn.access", logging.INFO, __file__, 0, '%s - "%s %s"', ("1.2.3.4", "GET", path), None
        )
        _HideClientCoords().filter(record)
        return record.getMessage()

    card = line("/api/providers/me/clients/card?phone=%2B48600111222&lang=pl")
    assert DIGITS not in card and "lang=pl" in card
    assert "Kowalski" not in line("/api/providers/me/clients?q=Kowalski&limit=20")
    link = line("/api/my-booking/fa8157c6-aadd-4fc3-b615-dfb0f3186f9d?token=SeCrEt-123&lang=pl")
    assert "SeCrEt-123" not in link and "lang=pl" in link


async def test_sms_and_client_notification_logs_carry_no_phone(caplog: pytest.LogCaptureFixture, monkeypatch):
    monkeypatch.setattr(settings, "SMS_ENABLED", False)
    monkeypatch.setattr(settings, "FCM_ENABLED", False)
    with caplog.at_level(logging.DEBUG):
        await notifications.send_sms(to_phone=PHONE, text="x")
        await notifications.notify_client(phone=PHONE, purpose="p")
    assert "sms_disabled" in caplog.text and "client_notification_skipped" in caplog.text
    assert DIGITS not in caplog.text


async def test_failed_sms_log_carries_no_phone(caplog: pytest.LogCaptureFixture, monkeypatch):
    class Boom(Exception):
        code, status = 21608, 400

    class FakeClient:
        def __init__(self, *a, **kw):
            self.messages = types.SimpleNamespace(create=self._create)

        def _create(self, **kw):
            raise Boom(f"unverified number {kw['to']}")

    fake = types.ModuleType("twilio.rest")
    fake.Client = FakeClient
    monkeypatch.setitem(sys.modules, "twilio.rest", fake)
    monkeypatch.setattr(settings, "SMS_ENABLED", True)
    with caplog.at_level(logging.DEBUG):
        await notifications.send_sms(to_phone=PHONE, text="x")
    assert "sms_send_failed code=21608" in caplog.text
    assert DIGITS not in caplog.text
