"""Итоговая проверка «Забыть меня»: клиент с заказами, отзывом, заметкой, устройством;
нажатие кнопки; в базе и логах не остаётся ничего, по чему можно найти человека."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, text

from app import main
from app.models import (AnonymousOrder, Booking, BookingStatus, ClientNote, DevicePushToken, Review)

PHONE, NAME, ADDR, NOTE = "+48601234567", "Zofia Wiśniewska", "ul. Świętojańska 12/4", "klucz u sąsiada Nowaka"
TOKEN_FCM = "fcm-final-check-token"


async def test_final_check(client, db_session, tenant, provider, service, monkeypatch, caplog):
    async def quiet(*a, **k):
        return None
    monkeypatch.setattr(main, "_notify_staff", quiet)
    caplog.set_level(logging.DEBUG)

    now = datetime.now(timezone.utc)
    made = []
    for days, status in ((-20, BookingStatus.completed), (-8, BookingStatus.completed), (4, BookingStatus.confirmed)):
        start = now + timedelta(days=days)
        b = Booking(id=uuid.uuid4(), tenant_id=tenant.id, provider_id=provider.id, service_id=service.id,
                    client_name=NAME, client_phone=PHONE, notes=f"{ADDR}, domofon 77", start_at=start,
                    end_at=start + timedelta(hours=1), status=status, price=180, manage_token=uuid.uuid4().hex)
        db_session.add(b)
        made.append(b)
    await db_session.flush()
    db_session.add(Review(id=uuid.uuid4(), tenant_id=tenant.id, provider_id=provider.id, booking_id=made[0].id,
                          client_name=NAME, rating=5, text=f"Pani {NAME} poleca", photos=["data:image/png;base64,QUJD"]))
    db_session.add(ClientNote(provider_id=provider.id, client_phone=PHONE, note=NOTE))
    db_session.add(DevicePushToken(id=uuid.uuid4(), client_phone=PHONE, platform="android",
                                   fcm_token=TOKEN_FCM, updated_at=now))
    await db_session.flush()
    old_ids = [str(b.id) for b in made]
    old_tokens = [b.manage_token for b in made]

    resp = await client.post("/api/my-bookings/forget",
                             json={"bookings": [{"id": str(b.id), "token": b.manage_token} for b in made]})
    assert resp.status_code == 200 and resp.json() == {"deleted": 3}

    tables = (await db_session.execute(text(
        "select table_name from information_schema.tables where table_schema='public'"))).scalars().all()
    rows = {}
    for t in tables:
        rows[t] = (await db_session.execute(text(f'select t::text from "{t}" t'))).scalars().all()
    dump = "\n".join(r for rs in rows.values() for r in rs)

    print("\n--- ЧТО ОСТАЛОСЬ ---")
    for t in ("anonymous_order", "review", "deletion_replay", "deletion_log"):
        for r in rows[t]:
            print(f"[{t}] {r}")
    print("client_note:", len(rows["client_note"]), "| booking:", len(rows["booking"]),
          "| device_push_token:", len(rows["device_push_token"]))

    for secret in (NAME, "Wiśniewska", "Zofia", PHONE, "601234567", ADDR, "Świętojańska", "domofon", NOTE, "Nowak",
                   TOKEN_FCM, "QUJD", *old_tokens):
        assert secret not in dump, f"в базе: {secret}"
    only_replay = [t for t, rs in rows.items() if any(i in r for r in rs for i in old_ids)]
    assert only_replay == ["deletion_replay"], only_replay

    logs = "\n".join(r.getMessage() for r in caplog.records)
    for secret in (NAME, PHONE, "601234567", ADDR, TOKEN_FCM, *old_tokens):
        assert secret not in logs, f"в логах: {secret}"

    rev = (await db_session.execute(select(Review))).scalars().one()
    assert rev.created_at.day == 1 and rev.created_at.hour == 0 and rev.created_at.minute == 0

    # повторный вход по старой ссылке ничего не даёт
    assert (await client.get(f"/api/bookings/{old_ids[0]}", params={"token": old_tokens[0]})).status_code in (403, 404)
    anon = (await db_session.execute(select(AnonymousOrder))).scalars().all()
    assert len(anon) == 3 and {a.token for a in anon}.isdisjoint(old_tokens)
