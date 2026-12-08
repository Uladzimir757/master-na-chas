"""FCM-пуши нативного приложения (docs/mobile-app-task.md §4).

Два слоя: app/notifications.py (send_fcm/notify_* с FCM-каналом — сеть
замокана, как в tests/test_notifications.py) и HTTP-эндпоинты регистрации
токенов (мастер по сессии, клиент по manage_token из SMS-ссылки) против
настоящего Postgres. Плюс приём координат от нативного плагина фоновой
геолокации — тот же эндпоинт, что и для браузера, другое тело.
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, time, timedelta

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import notifications
from app.config import settings
from app.models import Booking, BookingStatus, DevicePushToken, MasterUser, Provider, Service
from app.slot_engine import BUSINESS_TZ
from tests.conftest import NEXT_MONDAY

FCM_TOKEN = "fcm-token-" + "x" * 40


# ----------------------------------------------------------------------------
# app/notifications.py
# ----------------------------------------------------------------------------


@pytest.fixture
def fcm_enabled(monkeypatch: pytest.MonkeyPatch):
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    monkeypatch.setattr(settings, "FCM_ENABLED", True)
    monkeypatch.setattr(
        settings,
        "FCM_SERVICE_ACCOUNT_JSON",
        json.dumps({"project_id": "zr-test", "client_email": "sa@zr-test.iam", "private_key": pem}),
    )
    monkeypatch.setattr(notifications, "_fcm_access_token", None)


def _mock_fcm(monkeypatch: pytest.MonkeyPatch, send_status: int) -> list[httpx.Request]:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.host == "oauth2.googleapis.com":
            return httpx.Response(200, json={"access_token": "at", "expires_in": 3600})
        return httpx.Response(send_status, json={})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        notifications.httpx, "AsyncClient", lambda *a, **kw: real_client(transport=httpx.MockTransport(handler))
    )
    return seen


async def test_fcm_disabled_does_not_touch_network(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(settings, "FCM_ENABLED", False)
    seen = _mock_fcm(monkeypatch, 200)

    assert await notifications.send_fcm(token=FCM_TOKEN, title="t", body="b") is True
    assert seen == []


async def test_fcm_sends_v1_message_with_oauth_token(fcm_enabled, monkeypatch: pytest.MonkeyPatch):
    seen = _mock_fcm(monkeypatch, 200)

    assert await notifications.send_fcm(token=FCM_TOKEN, title="T", body="B", data={"url": "/x"}) is True

    token_req, send_req = seen
    assert token_req.url.host == "oauth2.googleapis.com"
    assert send_req.url.path == "/v1/projects/zr-test/messages:send"
    assert send_req.headers["authorization"] == "Bearer at"
    message = json.loads(send_req.content)["message"]
    assert message["token"] == FCM_TOKEN
    assert message["notification"] == {"title": "T", "body": "B"}
    assert message["data"] == {"url": "/x"}


async def test_fcm_unregistered_token_reported_dead(fcm_enabled, monkeypatch: pytest.MonkeyPatch):
    _mock_fcm(monkeypatch, 404)

    assert await notifications.send_fcm(token=FCM_TOKEN, title="T", body="B") is False


async def test_fcm_other_failure_is_swallowed_and_token_kept(fcm_enabled, monkeypatch: pytest.MonkeyPatch):
    _mock_fcm(monkeypatch, 500)

    assert await notifications.send_fcm(token=FCM_TOKEN, title="T", body="B") is True


def _mock_fcm_sequence(monkeypatch: pytest.MonkeyPatch, outcomes: list) -> list[httpx.Request]:
    """FCM send answers in turn: an int is a status, an exception class is
    raised as if the network failed. OAuth always succeeds."""
    seen: list[httpx.Request] = []
    left = list(outcomes)

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "oauth2.googleapis.com":
            return httpx.Response(200, json={"access_token": "at", "expires_in": 3600})
        seen.append(request)
        outcome = left.pop(0)
        if isinstance(outcome, type):
            raise outcome("boom", request=request)
        return httpx.Response(outcome, json={})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        notifications.httpx, "AsyncClient", lambda *a, **kw: real_client(transport=httpx.MockTransport(handler))
    )
    return seen


@pytest.mark.parametrize("first", [503, 429, httpx.ConnectError, httpx.ReadTimeout])
async def test_fcm_retries_temporary_failure(fcm_enabled, monkeypatch: pytest.MonkeyPatch, first):
    seen = _mock_fcm_sequence(monkeypatch, [first, 200])

    assert await notifications.send_fcm(token=FCM_TOKEN, title="T", body="B") is True
    assert len(seen) == 2
    # a retry after a timeout may duplicate — the same tag makes Android replace it
    tags = {json.loads(r.content)["message"]["android"]["notification"]["tag"] for r in seen}
    assert len(tags) == 1


async def test_fcm_gives_up_after_three_attempts(fcm_enabled, monkeypatch: pytest.MonkeyPatch):
    seen = _mock_fcm_sequence(monkeypatch, [500, 500, 500])

    assert await notifications.send_fcm(token=FCM_TOKEN, title="T", body="B") is True
    assert len(seen) == 3


async def test_fcm_does_not_retry_client_error(fcm_enabled, monkeypatch: pytest.MonkeyPatch):
    seen = _mock_fcm_sequence(monkeypatch, [404])

    assert await notifications.send_fcm(token=FCM_TOKEN, title="T", body="B") is False
    assert len(seen) == 1


async def test_fcm_ttl_drops_stale_push(fcm_enabled, monkeypatch: pytest.MonkeyPatch):
    seen = _mock_fcm_sequence(monkeypatch, [200, 200])

    await notifications.send_fcm(token=FCM_TOKEN, title="T", body="B", ttl_seconds=900)
    await notifications.send_fcm(token=FCM_TOKEN, title="T", body="B")

    with_ttl, without = (json.loads(r.content)["message"] for r in seen)
    assert with_ttl["android"]["ttl"] == "900s"
    assert "apns-expiration" in with_ttl["apns"]["headers"]
    assert "ttl" not in without["android"] and "headers" not in without["apns"]


def _mock_telegram(monkeypatch: pytest.MonkeyPatch, outcomes: list) -> list[httpx.Request]:
    seen: list[httpx.Request] = []
    left = list(outcomes)

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        outcome = left.pop(0)
        if isinstance(outcome, type):
            raise outcome("boom", request=request)
        return httpx.Response(outcome, json={"ok": True})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(
        notifications.httpx, "AsyncClient", lambda *a, **kw: real_client(transport=httpx.MockTransport(handler))
    )
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", "123:abc")
    return seen


@pytest.mark.parametrize("first", [502, 429, httpx.ConnectError])
async def test_telegram_retries_when_message_surely_not_sent(monkeypatch: pytest.MonkeyPatch, first):
    seen = _mock_telegram(monkeypatch, [first, 200])
    await notifications.send_telegram_message("42", "hi")
    assert len(seen) == 2


async def test_telegram_no_retry_after_read_timeout(monkeypatch: pytest.MonkeyPatch):
    """The message may already be in the chat — a retry would post it twice."""
    seen = _mock_telegram(monkeypatch, [httpx.ReadTimeout, 200])
    await notifications.send_telegram_message("42", "hi")
    assert len(seen) == 1


async def test_notify_master_fcm_only_channel_and_prunes_dead(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", "")
    monkeypatch.setattr(settings, "WEB_PUSH_ENABLED", False)
    monkeypatch.setattr(settings, "FCM_ENABLED", True)
    sent: list[tuple] = []
    pruned: list[list[str]] = []

    async def fake_compose(**kwargs):
        return "Tytuł\n\nTreść"

    async def fake_send_fcm(*, token, title, body, data=None, ttl_seconds=None):
        sent.append((token, title, body, data))
        return token != "dead"

    async def on_dead(tokens):
        pruned.append(tokens)

    monkeypatch.setattr(notifications, "compose_message", fake_compose)
    monkeypatch.setattr(notifications, "send_fcm", fake_send_fcm)

    await notifications.notify_master(
        telegram_chat_id=None, push_subscriptions=[], purpose="p", fcm_tokens=["alive", "dead"], on_dead_fcm_tokens=on_dead
    )

    assert [s[:3] for s in sent] == [("alive", "Tytuł", "Treść"), ("dead", "Tytuł", "Treść")]
    assert pruned == [["dead"]]


async def test_notify_client_push_carries_link(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(settings, "SMS_ENABLED", False)
    monkeypatch.setattr(settings, "FCM_ENABLED", True)
    sent: list[tuple] = []

    async def fake_compose(**kwargs):
        return "Text https://zr/booking"

    async def fake_send_fcm(*, token, title, body, data=None, ttl_seconds=None):
        sent.append((token, title, body, data))
        return True

    monkeypatch.setattr(notifications, "compose_message", fake_compose)
    monkeypatch.setattr(notifications, "send_fcm", fake_send_fcm)

    await notifications.notify_client(
        phone="+48600111222", purpose="p", must_include="https://zr/booking", fcm_tokens=[FCM_TOKEN]
    )

    assert sent == [(FCM_TOKEN, settings.PUSH_APP_TITLE, "Text https://zr/booking", {"url": "https://zr/booking"})]


# ----------------------------------------------------------------------------
# HTTP: регистрация токенов
# ----------------------------------------------------------------------------


async def _tokens(db: AsyncSession) -> list[DevicePushToken]:
    return list((await db.execute(select(DevicePushToken))).scalars().all())


async def test_master_registers_and_reregisters_same_device(
    logged_in_client: AsyncClient, db_session: AsyncSession, master_user: MasterUser
):
    body = {"fcm_token": FCM_TOKEN, "platform": "android"}
    assert (await logged_in_client.put("/api/push/device-token", json=body)).status_code == 200
    assert (await logged_in_client.put("/api/push/device-token", json={**body, "platform": "ios"})).status_code == 200

    rows = await _tokens(db_session)
    assert len(rows) == 1
    assert rows[0].master_user_id == master_user.id and rows[0].client_phone is None and rows[0].platform == "ios"


async def test_master_token_requires_login(client: AsyncClient):
    r = await client.put("/api/push/device-token", json={"fcm_token": FCM_TOKEN, "platform": "android"})
    assert r.status_code == 401


async def test_unregister_removes_token(logged_in_client: AsyncClient, db_session: AsyncSession):
    await logged_in_client.put("/api/push/device-token", json={"fcm_token": FCM_TOKEN, "platform": "android"})
    r = await logged_in_client.post("/api/push/device-token/unregister", json={"fcm_token": FCM_TOKEN})
    assert r.status_code == 200
    assert await _tokens(db_session) == []


async def _client_booking(
    db: AsyncSession, provider: Provider, service: Service, phone: str, tok: str, hour: int = 10
) -> Booking:
    start = datetime.combine(NEXT_MONDAY, time(hour, 0), tzinfo=BUSINESS_TZ)
    booking = Booking(
        id=uuid.uuid4(), tenant_id=provider.tenant_id, provider_id=provider.id, service_id=service.id,
        client_name="K", client_phone=phone, start_at=start, end_at=start + timedelta(hours=1),
        status=BookingStatus.confirmed, manage_token=tok,
    )
    db.add(booking)
    await db.commit()
    return booking


async def test_one_phone_is_both_master_and_client(
    logged_in_client: AsyncClient, db_session: AsyncSession, provider: Provider, service: Service,
    master_user: MasterUser,
):
    """20.11.2026: the client registration on the master's own phone took the
    token away from the master — his push about the client's reschedule
    never came. Each registration now keeps the other role."""
    booking = await _client_booking(db_session, provider, service, "+48600111222", "tok-1")
    body = {"fcm_token": FCM_TOKEN, "platform": "android"}

    bad = await logged_in_client.put(f"/api/my-booking/{booking.id}/device-token?token=wrong", json=body)
    assert bad.status_code == 404

    await logged_in_client.put("/api/push/device-token", json=body)
    r = await logged_in_client.put(f"/api/my-booking/{booking.id}/device-token?token=tok-1", json=body)
    assert r.status_code == 200
    await logged_in_client.put("/api/push/device-token", json=body)  # the cabinet re-registers on open

    rows = await _tokens(db_session)
    assert len(rows) == 1
    assert rows[0].master_user_id == master_user.id and rows[0].client_phone == "+48600111222"

    # a newer order from another number on this phone moves only the client role
    other = await _client_booking(db_session, provider, service, "+48600333444", "tok-2", hour=12)
    await logged_in_client.put(f"/api/my-booking/{other.id}/device-token?token=tok-2", json=body)
    await db_session.refresh(rows[0])
    assert rows[0].master_user_id == master_user.id and rows[0].client_phone == "+48600333444"

    # master logs out: the phone still gets the client's pushes
    await logged_in_client.post("/api/push/device-token/unregister", json={"fcm_token": FCM_TOKEN})
    await db_session.refresh(rows[0])
    assert rows[0].master_user_id is None and rows[0].client_phone == "+48600333444"


async def test_push_goes_only_to_devices_that_showed_this_bookings_token(
    client: AsyncClient, db_session: AsyncSession, provider: Provider, service: Service
):
    """Номер на заказе вводится без проверки. Раньше устройство записывалось на
    номер, и заказ на чужой номер подписывал свой телефон на пуши этого
    человека (вместе со ссылками на его заказы)."""
    from app.main import _client_fcm_tokens

    victim = await _client_booking(db_session, provider, service, "+48600111222", "victim-tok", hour=10)
    attacker = await _client_booking(db_session, provider, service, "+48600111222", "attacker-tok", hour=12)

    ok = await client.put(
        f"/api/my-booking/{victim.id}/device-token?token=victim-tok",
        json={"fcm_token": "victim-device-" + "v" * 30, "platform": "android"},
    )
    assert ok.status_code == 200
    ok = await client.put(
        f"/api/my-booking/{attacker.id}/device-token?token=attacker-tok",
        json={"fcm_token": "attacker-device-" + "a" * 30, "platform": "android"},
    )
    assert ok.status_code == 200

    assert await _client_fcm_tokens(db_session, victim) == ["victim-device-" + "v" * 30]
    assert await _client_fcm_tokens(db_session, attacker) == ["attacker-device-" + "a" * 30]


async def test_one_device_can_hold_several_bookings_and_old_rows_still_work(
    client: AsyncClient, db_session: AsyncSession, provider: Provider, service: Service
):
    from app.main import _client_fcm_tokens

    first = await _client_booking(db_session, provider, service, "+48600111222", "t-1", hour=10)
    second = await _client_booking(db_session, provider, service, "+48600111222", "t-2", hour=12)
    third = await _client_booking(db_session, provider, service, "+48600111222", "t-3", hour=14)
    device = {"fcm_token": FCM_TOKEN, "platform": "android"}

    await client.put(f"/api/my-booking/{first.id}/device-token?token=t-1", json=device)
    await client.put(f"/api/my-booking/{second.id}/device-token?token=t-2", json=device)
    await client.put(f"/api/my-booking/{second.id}/device-token?token=t-2", json=device)  # повтор не дублирует

    assert await _client_fcm_tokens(db_session, first) == [FCM_TOKEN]
    assert await _client_fcm_tokens(db_session, second) == [FCM_TOKEN]
    assert await _client_fcm_tokens(db_session, third) == []  # его токен устройство не предъявляло

    # строка, записанная до миграции (номер есть, привязок к заказам нет), шлёт по номеру
    db_session.add(
        DevicePushToken(
            id=uuid.uuid4(), fcm_token="legacy-" + "l" * 40, client_phone="+48600111222", platform="ios",
            updated_at=datetime.now(),
        )
    )
    await db_session.commit()
    assert await _client_fcm_tokens(db_session, third) == ["legacy-" + "l" * 40]


# ----------------------------------------------------------------------------
# Координаты от нативного плагина фоновой геолокации
# ----------------------------------------------------------------------------


async def test_native_plugin_location_post_is_stored(logged_in_client: AsyncClient, db_session: AsyncSession, provider: Provider):
    r = await logged_in_client.post(
        "/api/providers/me/location",
        json={"latitude": 52.23, "longitude": 21.01, "accuracy": 12.5, "time": 1, "source": "native"},
    )
    assert r.status_code == 200, r.text

    await db_session.refresh(provider)
    assert float(provider.location_lat) == pytest.approx(52.23)
    assert float(provider.location_lng) == pytest.approx(21.01)


async def test_native_plugin_location_out_of_range_rejected(logged_in_client: AsyncClient):
    r = await logged_in_client.post("/api/providers/me/location", json={"latitude": 123, "longitude": 21})
    assert r.status_code == 422
