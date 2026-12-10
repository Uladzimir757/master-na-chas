"""Удаление мастера (POST /admin/providers/{id}/forget)."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select, text

from app import main
from app.config import settings
from app.models import AnonymousOrder, Booking, BookingStatus, ClientNote, MasterUser, Provider, Review

SECRET = "test-admin-secret"
H = {"X-Admin-Secret": SECRET}


@pytest.fixture(autouse=True)
def _admin_secret(monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_SECRET", SECRET)


@pytest.fixture
def clients_told(monkeypatch):
    calls = []

    async def fake(**kw):
        calls.append(kw)

    monkeypatch.setattr(main, "notify_client", fake)
    return calls


async def _booking(db, tenant, provider, service, *, status, days, phone, by_master=False, name="Jan Kowalski"):
    start = datetime.now(timezone.utc) + timedelta(days=days)
    row = Booking(
        id=uuid.uuid4(), tenant_id=tenant.id, provider_id=provider.id, service_id=service.id,
        client_name=name, client_phone=phone, start_at=start, end_at=start + timedelta(hours=1),
        status=status, manage_token=uuid.uuid4().hex, created_by_master=by_master,
    )
    db.add(row)
    await db.flush()
    return row


async def test_master_deletion(client, db_session, tenant, provider, service, master_user, clients_told):
    provider.phone, provider.about = "+48500100200", "Jestem Piotr z Gdyni"
    provider.credentials = [{"kind": "license", "title": "SEP Piotr"}]
    await db_session.execute(text("update provider set email = 'm@example.com' where id = :i"), {"i": provider.id})
    future = await _booking(db_session, tenant, provider, service, status=BookingStatus.confirmed, days=3, phone="+48600111222")
    past = await _booking(db_session, tenant, provider, service, status=BookingStatus.completed, days=-4, phone="+48600111333")
    own = await _booking(db_session, tenant, provider, service, status=BookingStatus.completed, days=-6,
                         phone="+48600111444", by_master=True, name="Anna Nowak")
    db_session.add(ClientNote(provider_id=provider.id, client_phone="+48600111333", note="trudny klient"))
    db_session.add(Review(id=uuid.uuid4(), tenant_id=tenant.id, provider_id=provider.id, booking_id=past.id,
                          client_name="Ewa", rating=4, text="Pan Piotr świetny", photos=[]))
    await db_session.flush()
    pid, future_id, past_id, own_id = provider.id, future.id, past.id, own.id

    assert (await client.post(f"/admin/providers/{pid}/forget")).status_code in (401, 403)
    resp = await client.post(f"/admin/providers/{pid}/forget", headers=H)

    assert resp.json() == {"cancelled_for_clients": 1, "own_orders_anonymised": 1}
    # вход и сотрудники
    assert (await db_session.execute(select(MasterUser))).scalars().all() == []
    # профиль — метка без данных
    db_session.expire_all()
    p = await db_session.get(Provider, pid)
    assert p.is_active is False and p.phone is None and p.about is None and p.credentials is None
    assert "Piotr" not in p.name
    # заказы клиентов остаются, будущий отменён
    left = {b.id: b for b in (await db_session.execute(select(Booking))).scalars().all()}
    assert future_id in left and left[future_id].status == BookingStatus.cancelled
    assert past_id in left and own_id not in left
    assert len((await db_session.execute(select(AnonymousOrder))).scalars().all()) == 1
    # отзыв — только оценка
    r = (await db_session.execute(select(Review))).scalars().one()
    assert r.rating == 4 and r.text is None and r.client_name is None
    assert (await db_session.execute(select(ClientNote))).scalars().all() == []
    # клиенту сообщили, чужие данные не светились
    assert len(clients_told) == 1 and clients_told[0]["phone"] == "+48600111222"
    chunks = []
    for t in ("provider", "master_user", "review", "client_note", "anonymous_order"):
        chunks += (await db_session.execute(text(f'select t::text from "{t}" t'))).scalars().all()
    dump = "\n".join(chunks)
    for secret in ("48500100200", "m@example.com", "Piotr", "Anna", "Nowak", "48600111444", "trudny"):
        assert secret not in dump, secret


async def test_deleted_master_cannot_use_old_token(client, logged_in_client, master_user, db_session, provider, clients_told):
    token = (await logged_in_client.post(
        "/auth/login", json={"email": master_user.email, "password": "correct-horse-battery-staple"})).json()["token"]

    resp = await client.post(f"/admin/providers/{provider.id}/forget", headers=H)
    assert resp.status_code == 200

    logged_in_client.cookies.clear()
    assert (await logged_in_client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})).status_code == 401


async def test_unknown_provider_is_404(client):
    assert (await client.post(f"/admin/providers/{uuid.uuid4()}/forget", headers=H)).status_code == 404
