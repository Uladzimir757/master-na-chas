"""«Забыть меня»: сервис удаления данных клиента (app/forget.py)."""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select, text

from app.forget import forget_bookings, purge_expired_replay
from app.models import (
    AnonymousOrder,
    Booking,
    BookingStatus,
    ClientNote,
    DeletionLog,
    DeletionReplay,
    DevicePushToken,
    Review,
)

PHONE = "+48600111222"
NAME = "Jan Kowalski"
NOTE = "dzwonić po 18, dom z psem"


async def _booking(db, tenant, provider, service, *, status=BookingStatus.completed, day=3, phone=PHONE, price=150):
    start = datetime(2026, 11, day, 10, 17, tzinfo=timezone.utc)
    row = Booking(
        id=uuid.uuid4(), tenant_id=tenant.id, provider_id=provider.id, service_id=service.id,
        client_name=NAME, client_phone=phone, notes="cieknie kran na Długiej 5",
        start_at=start, end_at=start + timedelta(hours=1), status=status, price=price,
        manage_token=uuid.uuid4().hex,
    )
    db.add(row)
    await db.flush()
    return row


async def _dump_all_text(db) -> str:
    """Все строковые значения всех таблиц одним текстом — искать утечки."""
    tables = (await db.execute(text("select table_name from information_schema.tables where table_schema='public'"))).scalars().all()
    chunks = []
    for t in tables:
        rows = (await db.execute(text(f'select t::text from "{t}" t'))).scalars().all()
        chunks.extend(rows)
    return "\n".join(chunks)


async def test_completed_order_becomes_anonymous_and_leaves_no_trace(db_session, tenant, provider, service):
    b = await _booking(db_session, tenant, provider, service)
    old_id, old_token = str(b.id), b.manage_token
    db_session.add(ClientNote(provider_id=provider.id, client_phone=PHONE, note=NOTE))
    db_session.add(DevicePushToken(id=uuid.uuid4(), client_phone=PHONE, platform="android", fcm_token="fcm-secret-1", updated_at=datetime.now(timezone.utc)))
    await db_session.flush()

    res = await forget_bookings(db_session, [b.id])

    assert res.orders == 1 and res.cancelled_active == []
    anon = (await db_session.execute(select(AnonymousOrder))).scalars().one()
    assert anon.month == date(2026, 11, 1) and anon.status == BookingStatus.completed
    assert anon.price == 150 and anon.provider_id == provider.id and anon.duration_minutes == 60
    assert str(anon.id) != old_id and anon.token != old_token

    dump = await _dump_all_text(db_session)
    for secret in (NAME, "Kowalski", "600111222", "Długiej", NOTE, "fcm-secret-1", old_token):
        assert secret not in dump, secret
    # старый id есть только в списке повторного удаления
    assert old_id in dump
    assert (await db_session.execute(select(DeletionReplay.booking_id))).scalars().all() == [uuid.UUID(old_id)]
    where = [line for line in dump.splitlines() if old_id in line]
    assert len(where) == 1  # одна строка (deletion_replay)


async def test_active_order_is_cancelled_and_reported_without_client_data(db_session, tenant, provider, service):
    b = await _booking(db_session, tenant, provider, service, status=BookingStatus.confirmed, price=None)

    res = await forget_bookings(db_session, [b.id])

    assert len(res.cancelled_active) == 1
    c = res.cancelled_active[0]
    assert c.provider_id == provider.id and c.service_name == service.name
    anon = (await db_session.execute(select(AnonymousOrder))).scalars().one()
    assert anon.status == BookingStatus.cancelled


async def test_review_keeps_only_the_rating(db_session, tenant, provider, service):
    b = await _booking(db_session, tenant, provider, service)
    db_session.add(
        Review(id=uuid.uuid4(), tenant_id=tenant.id, provider_id=provider.id, booking_id=b.id,
               client_name=NAME, rating=5, text="super, Pan Piotr", photos=["data:image/png;base64,AAAA"])
    )
    await db_session.flush()

    await forget_bookings(db_session, [b.id])

    r = (await db_session.execute(select(Review))).scalars().one()
    assert r.rating == 5 and r.client_name is None and r.text is None and r.photos == [] and r.booking_id is None


async def test_note_and_devices_stay_while_the_number_has_other_orders(db_session, tenant, provider, service):
    first = await _booking(db_session, tenant, provider, service, day=3)
    await _booking(db_session, tenant, provider, service, day=5)
    db_session.add(ClientNote(provider_id=provider.id, client_phone=PHONE, note=NOTE))
    await db_session.flush()

    await forget_bookings(db_session, [first.id])

    assert (await db_session.execute(select(ClientNote))).scalars().one().note == NOTE
    assert len((await db_session.execute(select(Booking))).scalars().all()) == 1


async def test_log_has_month_and_count_only_and_other_numbers_untouched(db_session, tenant, provider, service):
    mine = await _booking(db_session, tenant, provider, service, day=3)
    other = await _booking(db_session, tenant, provider, service, day=20, phone="+48700999888")

    await forget_bookings(db_session, [mine.id])

    log = (await db_session.execute(select(DeletionLog))).scalars().one()
    assert log.kind == "client" and log.orders == 1 and log.month.day == 1
    assert (await db_session.get(Booking, other.id)) is not None


async def test_replay_rows_expire(db_session, tenant, provider, service):
    b = await _booking(db_session, tenant, provider, service)
    await forget_bookings(db_session, [b.id])

    assert await purge_expired_replay(db_session, date.today()) == 0
    assert await purge_expired_replay(db_session, date.today() + timedelta(days=30)) == 1


async def test_analytics_still_counts_forgotten_orders_for_whole_months(db_session, tenant, provider, service):
    from app.main import _collect_analytics

    b = await _booking(db_session, tenant, provider, service, day=3, price=200)
    await forget_bookings(db_session, [b.id])

    services, masters = await _collect_analytics(db_session, date(2026, 11, 1), date(2026, 11, 30), provider.id)
    assert services[0].completed == 1 and services[0].revenue == 200 and services[0].total_minutes == 60
    assert masters[0].completed == 1

    # неполный месяц: точной даты у заказа нет, поэтому не считаем
    services, masters = await _collect_analytics(db_session, date(2026, 11, 2), date(2026, 11, 30), provider.id)
    assert services == [] and masters == []


async def test_timer_purges_expired_replay_rows(db_session, tenant, provider, service):
    from app import main
    from app.models import DeletionReplay

    db_session.add(DeletionReplay(booking_id=uuid.uuid4(), keep_until=date.today() - timedelta(days=1)))
    db_session.add(DeletionReplay(booking_id=uuid.uuid4(), keep_until=date.today() + timedelta(days=1)))
    await db_session.flush()

    await main._run_confirm_timer(db_session)

    left = (await db_session.execute(select(DeletionReplay))).scalars().all()
    assert len(left) == 1 and left[0].keep_until > date.today()
