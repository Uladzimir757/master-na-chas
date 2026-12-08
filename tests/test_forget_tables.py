"""Таблицы «Забыть меня»: схема и файл миграции совпадают, ограничения держат
обезличенность (месяц, а не точная дата; заказ переживает удаление мастера)."""

from __future__ import annotations

import uuid
from datetime import date
from pathlib import Path

import pytest
from sqlalchemy import delete, text
from sqlalchemy.exc import IntegrityError

from app.models import AnonymousOrder, BookingStatus, DeletionLog, DeletionReplay


def _order(tenant, **kw) -> AnonymousOrder:
    base = dict(
        token=uuid.uuid4().hex, tenant_id=tenant.id, service_category="plumbing",
        city_name="Gdynia", month=date(2026, 12, 1), status=BookingStatus.completed,
    )
    base.update(kw)
    return AnonymousOrder(**base)


def test_migration_is_idempotent_and_has_no_personal_columns():
    sql = Path("db/migrations/2026-12-forget-me-tables.sql").read_text(encoding="utf-8")
    assert sql.count("IF NOT EXISTS") >= 4
    for column in ("client_name", "client_phone", "notes", "manage_token", "booking_id uuid NOT NULL REFERENCES"):
        assert column not in sql.split("CREATE TABLE IF NOT EXISTS anonymous_order")[1].split("deletion_replay")[0]


async def test_anonymous_order_has_no_link_to_the_person_or_exact_time(db_session):
    cols = {
        r[0]
        for r in (
            await db_session.execute(
                text("select column_name from information_schema.columns where table_name='anonymous_order'")
            )
        ).all()
    }
    assert cols == {"id", "token", "tenant_id", "provider_id", "service_id", "service_category", "duration_minutes",
                "city_name", "month", "status", "price", "cancel_reason"}


async def test_month_must_be_first_day_of_month(db_session, tenant):
    db_session.add(_order(tenant, month=date(2026, 12, 14)))
    with pytest.raises(IntegrityError):
        await db_session.flush()


async def test_order_survives_master_deletion_without_provider(db_session, tenant, provider):
    row = _order(tenant, provider_id=provider.id)
    db_session.add(row)
    await db_session.flush()

    await db_session.execute(text("update anonymous_order set provider_id = provider_id"))
    await db_session.execute(delete(type(provider)).where(type(provider).id == provider.id))
    await db_session.flush()
    await db_session.refresh(row)

    assert row.provider_id is None


async def test_replay_list_and_log_take_rows(db_session):
    db_session.add(DeletionReplay(booking_id=uuid.uuid4(), keep_until=date(2026, 12, 8)))
    db_session.add(DeletionLog(month=date(2026, 12, 1), kind="client", orders=2))
    await db_session.flush()
    db_session.add(DeletionLog(month=date(2026, 12, 1), kind="visitor", orders=0))
    with pytest.raises(IntegrityError):
        await db_session.flush()
