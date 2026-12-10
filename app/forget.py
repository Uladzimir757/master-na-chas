"""«Забыть меня» (RODO ст. 17): удаление данных клиента.

Клиенты без аккаунтов: личность = номер телефона + ссылки «моя запись».
`forget_bookings` обезличивает перечисленные заказы и убирает всё, что
связано с этим человеком. Функция работает в транзакции вызывающего и сама
не коммитит.

Что происходит с заказом:
- активный (pending/confirmed) отменяется; мастеру нужно сообщить об отмене
  без данных клиента — вызывающий получает список в `cancelled_active`;
- в `anonymous_order` кладётся строка без имени, телефона, описания и связи
  со старым id: новый случайный токен, месяц вместо даты, категория, город
  (название), статус, цена, длительность;
- сам заказ удаляется (каскадом уходят приглашение на отзыв и привязки
  устройств); его старый id записывается в `deletion_replay` на срок
  хранения резервных копий.

Остальное: отзыв остаётся только оценкой (без имени, текста, фото, связи с
заказом); заметки и чёрный список мастеров об этом номере удаляются; токены
устройств этого номера удаляются; карточка `client` удаляется. Всё это — для
номера, у которого не осталось других заказов.
"""

from __future__ import annotations

import secrets
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import delete, func, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import (
    AnonymousOrder,
    Booking,
    BookingStatus,
    City,
    Client,
    ClientNote,
    DeletionLog,
    DeletionReplay,
    DevicePushToken,
    MasterUser,
    Provider,
    ProviderBlock,
    ProviderCity,
    ProviderService,
    Review,
    Service,
    WorkingHours,
    WorkingHoursException,
)
from app.slot_engine import BUSINESS_TZ

_ACTIVE = (BookingStatus.pending, BookingStatus.confirmed)
PROVIDER_TIMEOUT = "provider_timeout"


@dataclass
class CancelledActive:
    """Что нужно знать мастеру об отменённом заказе: без данных клиента."""

    provider_id: uuid.UUID
    service_name: str
    start_at: datetime


@dataclass
class ForgetResult:
    orders: int = 0
    cancelled_active: list[CancelledActive] = field(default_factory=list)


def month_of(moment: datetime) -> date:
    return moment.astimezone(BUSINESS_TZ).date().replace(day=1)


async def bookings_of_phone(db: AsyncSession, phone: str) -> list[uuid.UUID]:
    """Все заказы номера — для удаления через суперадмина после проверки личности."""
    rows = await db.execute(select(Booking.id).where(Booking.client_phone == phone))
    return list(rows.scalars().all())


async def forget_bookings(
    db: AsyncSession, booking_ids: list[uuid.UUID], *, now: datetime | None = None
) -> ForgetResult:
    result = ForgetResult()
    ids = list(dict.fromkeys(booking_ids))
    if not ids:
        return result
    now = now or datetime.now(timezone.utc)

    rows = (
        await db.execute(
            select(Booking, Service, City.name_pl)
            .join(Service, Service.id == Booking.service_id)
            .outerjoin(City, City.id == Booking.city_id)
            .where(Booking.id.in_(ids))
            .with_for_update(of=Booking)
        )
    ).all()
    if not rows:
        return result

    phones: set[str] = set()
    client_ids: set[uuid.UUID] = set()
    for booking, service, city_name in rows:
        if booking.client_phone:
            phones.add(booking.client_phone)

        if booking.status in _ACTIVE:
            result.cancelled_active.append(
                CancelledActive(booking.provider_id, service.name, booking.start_at)
            )
            status = BookingStatus.cancelled
            cancel_reason = None
        else:
            status = booking.status
            cancel_reason = PROVIDER_TIMEOUT if booking.cancel_reason == PROVIDER_TIMEOUT else None

        db.add(
            AnonymousOrder(
                token=secrets.token_urlsafe(16),
                tenant_id=booking.tenant_id,
                provider_id=booking.provider_id,
                service_id=service.id,
                service_category=service.category,
                duration_minutes=int((booking.end_at - booking.start_at).total_seconds() // 60),
                city_name=city_name,
                month=month_of(booking.start_at),
                status=status,
                price=booking.price,
                cancel_reason=cancel_reason,
            )
        )
        result.orders += 1

    found_ids = [b.id for b, _, _ in rows]
    # booking.client_id есть в схеме, но не в модели Booking
    client_ids = set(
        (await db.execute(text("select client_id from booking where id = any(:ids) and client_id is not null"), {"ids": found_ids}))
        .scalars()
        .all()
    )

    # отзыв остаётся одной оценкой
    await db.execute(
        update(Review)
        .where(Review.booking_id.in_(found_ids))
        .values(
            client_name=None, text=None, photos=[], booking_id=None,
            # точное время по памяти мастера связало бы оценку с заказом
            created_at=func.date_trunc("month", Review.created_at),
        )
    )

    keep_until = now.date() + timedelta(days=settings.BACKUP_RETENTION_DAYS)
    for bid in found_ids:
        db.add(DeletionReplay(booking_id=bid, keep_until=keep_until))
    db.add(DeletionLog(month=month_of(now), kind="client", orders=result.orders))
    await db.flush()

    await db.execute(delete(Booking).where(Booking.id.in_(found_ids)))

    # номер, у которого не осталось заказов, забывается целиком
    for phone in phones:
        left = await db.scalar(select(func.count()).select_from(Booking).where(Booking.client_phone == phone))
        if left:
            continue
        await db.execute(delete(ClientNote).where(ClientNote.client_phone == phone))
        await db.execute(
            delete(DevicePushToken).where(
                DevicePushToken.client_phone == phone, DevicePushToken.master_user_id.is_(None)
            )
        )
        # устройство мастера с тем же номером остаётся, но без клиентской метки
        await db.execute(
            update(DevicePushToken)
            .where(DevicePushToken.client_phone == phone, DevicePushToken.master_user_id.is_not(None))
            .values(client_phone=None)
        )
    for cid in client_ids:
        left = await db.scalar(text("select count(*) from booking where client_id = :cid"), {"cid": cid})
        if not left:
            await db.execute(delete(Client).where(Client.id == cid))

    await db.flush()
    return result


async def purge_expired_replay(db: AsyncSession, today: date | None = None) -> int:
    """Убирает из списка старых id те, чьи резервные копии уже устарели."""
    today = today or datetime.now(timezone.utc).date()
    res = await db.execute(delete(DeletionReplay).where(DeletionReplay.keep_until < today))
    return res.rowcount or 0


DELETED_MASTER_NAME = "Usunięty mistrz / Master deleted"


@dataclass
class CancelledForClient:
    """Клиент, чей будущий заказ отменён из-за удаления мастера: ему нужно
    сообщить (он живой человек и ждал мастера)."""

    client_phone: str
    service_name: str
    start_at: datetime
    fcm_tokens: list[str]


@dataclass
class ForgetProviderResult:
    cancelled_for_clients: list[CancelledForClient] = field(default_factory=list)
    own_orders_anonymised: int = 0


async def forget_provider(
    db: AsyncSession,
    provider_id: uuid.UUID,
    *,
    fcm_lookup: Callable[[Booking], Awaitable[list[str]]] | None = None,
    now: datetime | None = None,
) -> ForgetProviderResult:
    """Удаление мастера. Профиль не стирается, а превращается в безымянную
    метку «мастер удалён»: прошлые заказы клиентов остаются со ссылкой на неё
    (история клиента не ломается), но телефона, почты, фото, описания,
    координат и входа у неё нет.

    - сотрудники и вход (master_user) удаляются: все сессии и токены гаснут
      сразу (require_master_user_id проверяет пользователя в базе), каскадом
      уходят устройства, Telegram и web-push;
    - активные заказы клиентов отменяются, список — для уведомления клиентов;
    - заказы, которые внёс сам мастер (клиент о них не знает), обезличиваются
      как при «Забыть меня»;
    - отзывы остаются только оценками;
    - расписание, услуги, города, блокировки и заметки мастера о клиентах
      удаляются; профиль выключается."""
    result = ForgetProviderResult()
    now = now or datetime.now(timezone.utc)
    provider = await db.get(Provider, provider_id)
    if provider is None:
        return result

    bookings = (
        await db.execute(
            select(Booking, Service.name).join(Service, Service.id == Booking.service_id).where(Booking.provider_id == provider_id)
        )
    ).all()

    own_ids: list[uuid.UUID] = []
    for booking, service_name in bookings:
        if booking.created_by_master:
            own_ids.append(booking.id)
            continue
        if booking.status in _ACTIVE:
            tokens = await fcm_lookup(booking) if fcm_lookup else []
            if booking.client_phone:
                result.cancelled_for_clients.append(
                    CancelledForClient(booking.client_phone, service_name, booking.start_at, tokens)
                )
            booking.status = BookingStatus.cancelled
    await db.flush()

    if own_ids:
        result.own_orders_anonymised = (await forget_bookings(db, own_ids, now=now)).orders

    await db.execute(
        update(Review)
        .where(Review.provider_id == provider_id)
        .values(client_name=None, text=None, photos=[])
    )
    for model in (WorkingHours, WorkingHoursException, ProviderBlock, ProviderService, ProviderCity, ClientNote):
        await db.execute(delete(model).where(model.provider_id == provider_id))
    await db.execute(delete(MasterUser).where(MasterUser.provider_id == provider_id))

    provider.name = DELETED_MASTER_NAME
    provider.phone = None
    # колонка email есть в схеме, но не в модели Provider
    await db.execute(text("update provider set email = NULL where id = :i"), {"i": provider_id})
    provider.avatar = None
    provider.about = None
    provider.credentials = None
    provider.location_lat = None
    provider.location_lng = None
    provider.location_updated_at = None
    provider.busy_started_at = None
    provider.share_location = False
    provider.is_active = False

    db.add(DeletionLog(month=month_of(now), kind="master", orders=result.own_orders_anonymised))
    await db.flush()
    return result
