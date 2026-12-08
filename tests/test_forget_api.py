"""«Забыть меня»: эндпоинты (по токенам устройства и через суперадмина)."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app import main
from app.config import settings
from app.models import AnonymousOrder, Booking, BookingStatus

PHONE = "+48600111222"
SECRET = "test-admin-secret"


@pytest.fixture(autouse=True)
def _admin_secret(monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_SECRET", SECRET)


@pytest.fixture
def notified(monkeypatch):
    calls = []

    async def fake(db, provider_id, purpose, facts, **kw):
        calls.append((provider_id, purpose, facts))

    monkeypatch.setattr(main, "_notify_staff", fake)
    return calls


async def _booking(db, tenant, provider, service, *, status=BookingStatus.completed, days=-5, phone=PHONE):
    start = datetime.now(timezone.utc) + timedelta(days=days)
    row = Booking(
        id=uuid.uuid4(), tenant_id=tenant.id, provider_id=provider.id, service_id=service.id,
        client_name="Jan Kowalski", client_phone=phone, notes="Długa 5",
        start_at=start, end_at=start + timedelta(hours=1), status=status, manage_token=uuid.uuid4().hex,
    )
    db.add(row)
    await db.flush()
    return row


async def test_device_forget_deletes_only_orders_with_the_right_token(client, db_session, tenant, provider, service, notified):
    mine = await _booking(db_session, tenant, provider, service)
    other = await _booking(db_session, tenant, provider, service, days=-9)

    resp = await client.post(
        "/api/my-bookings/forget",
        json={"bookings": [{"id": str(mine.id), "token": mine.manage_token}, {"id": str(other.id), "token": "wrong"}]},
    )

    assert resp.status_code == 200 and resp.json() == {"deleted": 1}
    ids = set((await db_session.execute(select(Booking.id))).scalars().all())
    assert mine.id not in ids and other.id in ids
    assert len((await db_session.execute(select(AnonymousOrder))).scalars().all()) == 1


async def test_master_is_told_about_cancelled_active_order_without_client_data(
    client, db_session, tenant, provider, service, notified
):
    active = await _booking(db_session, tenant, provider, service, status=BookingStatus.confirmed, days=2)

    resp = await client.post(
        "/api/my-bookings/forget", json={"bookings": [{"id": str(active.id), "token": active.manage_token}]}
    )

    assert resp.json() == {"deleted": 1}
    assert len(notified) == 1
    provider_id, purpose, facts = notified[0]
    assert provider_id == provider.id
    text = f"{purpose} {facts}"
    assert "Kowalski" not in text and "600111222" not in text and "client_name" not in facts


async def test_admin_forget_by_phone_needs_admin_and_removes_all_orders(client, db_session, tenant, provider, service, notified):
    await _booking(db_session, tenant, provider, service)
    await _booking(db_session, tenant, provider, service, days=-8)
    await _booking(db_session, tenant, provider, service, days=-9, phone="+48700999888")

    assert (await client.post("/admin/forget-client", json={"phone": PHONE})).status_code in (401, 403)
    resp = await client.post("/admin/forget-client", json={"phone": PHONE}, headers={"X-Admin-Secret": SECRET})

    assert resp.json() == {"deleted": 2}
    left = (await db_session.execute(select(Booking))).scalars().all()
    assert [b.client_phone for b in left] == ["+48700999888"]
