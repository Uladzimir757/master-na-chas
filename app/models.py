"""SQLAlchemy models — mirrors db/schema.sql exactly. Keep the two in sync by hand;
there are few enough tables that a migration tool (alembic) is not worth the
ceremony yet at this scale (same "right complexity for current scale" call as
elsewhere in this project)."""

from __future__ import annotations

import enum
import uuid
from datetime import date, datetime, time, timezone
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, func, Integer, Numeric, SmallInteger, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import ENUM as PgEnum
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PgUUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

# All timestamptz columns in schema.sql must map through this, not bare
# `Mapped[datetime]` — SQLAlchemy otherwise infers a naive DateTime() and
# asyncpg then refuses any tz-aware Python datetime written to it (caught by
# an actual run, not by inspection — see the telegram_link_token.used_at fix
# this uncovered).
TZDateTime = DateTime(timezone=True)


class Base(DeclarativeBase):
    pass


def _uuid_col(*, primary_key: bool = False, fk: str | None = None):
    kwargs = {}
    if fk:
        return mapped_column(PgUUID(as_uuid=True), ForeignKey(fk), primary_key=primary_key, **kwargs)
    return mapped_column(PgUUID(as_uuid=True), primary_key=primary_key, default=uuid.uuid4)


class BookingStatus(str, enum.Enum):
    pending = "pending"
    confirmed = "confirmed"
    completed = "completed"
    cancelled = "cancelled"
    no_show = "no_show"


class Tenant(Base):
    __tablename__ = "tenant"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    slug: Mapped[str] = mapped_column(String, unique=True)
    name: Mapped[str] = mapped_column(String)


class Provider(Base):
    __tablename__ = "provider"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    tenant_id: Mapped[uuid.UUID] = _uuid_col(fk="tenant.id")
    name: Mapped[str] = mapped_column(String)
    travel_buffer_minutes: Mapped[int] = mapped_column(default=0)
    is_active: Mapped[bool] = mapped_column(default=True)
    # master's own on/off switch (Этап 2): true = new bookings start
    # `pending`, master confirms via PATCH /api/bookings/{id}/status before
    # it's real (current behavior, safe default). false = auto-confirm on
    # creation — no manual step. Per-provider, not global: each master
    # decides for themself, matches "у мастера есть график" — his booking,
    # his call.
    requires_booking_confirmation: Mapped[bool] = mapped_column(default=True)
    # Flat "выезд" fee shown as its own line on top of the service price
    # once a client has picked a slot with this provider (Провайдер, not
    # Service, because two providers can charge different travel costs for
    # the same service — see web/components/SlotPicker.tsx). Null/0 = no
    # separate line shown. Purely informational right now: the app has no
    # billing/payment flow at all, so this never changes what gets charged
    # anywhere — it only changes what text is displayed before booking.
    call_out_fee: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))

    # Live location dot on the public booking page (Этап 4). Master's own
    # on/off switch — default off, same "explicit opt-in" shape as
    # requires_booking_confirmation. This is deliberately foreground-only:
    # web/lib/useLocationSharing.ts posts a fresh fix to
    # PUT /api/providers/me/location roughly every 30s via
    # navigator.geolocation.watchPosition() while the cabinet tab stays open
    # — there is no background/native equivalent (iOS/Android both require a
    # real installed app with an OS-level "Always" permission for that; a
    # website, even one "added to home screen", cannot get it — see the
    # project's ai-and-reviews.md for why this was decided against building
    # a companion app for a 2-master side business). The public
    # GET /api/providers response (app/main.py's _resolve_provider_location)
    # only ever surfaces a point when THREE things hold at once: this flag
    # is on, location_updated_at is within LOCATION_FRESHNESS
    # (app/slot_engine.py) of now, and it's currently this provider's
    # working hours (app/slot_engine.py's is_within_working_hours) — closing
    # the cabinet tab (or the working day ending) makes the dot disappear on
    # its own within that freshness window, nothing to remember to turn off.
    share_location: Mapped[bool] = mapped_column(default=False)
    # когда клиент видит телефон мастера: 'always' | 'after_booking' |
    # 'after_confirm' (app/main.py _visible_master_phone)
    phone_visibility: Mapped[str] = mapped_column(String, default="after_confirm")
    # фото мастера (data: URL, сжимается на телефоне) — без него инициалы
    avatar: Mapped[str | None] = mapped_column(Text)
    # «O mnie» — в профиле мастера рядом с отзывами (17.11.2026)
    about: Mapped[str | None] = mapped_column(Text)
    # лицензии, страховка, сертификаты — со слов мастера, платформа не проверяет
    # (список {kind, title, issuer?, valid_until?}, до 10 штук; 10.12.2026)
    credentials: Mapped[list | None] = mapped_column(JSONB)
    # за сколько минут до начала клиент ещё может сам отменить/перенести
    # (мастер выбирает, 0–180; решение 15.11.2026)
    client_change_min_minutes: Mapped[int] = mapped_column(SmallInteger, default=120)
    location_lat: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    location_lng: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    location_updated_at: Mapped[datetime | None] = mapped_column(TZDateTime)

    # "Занят сейчас" — a manual override the master flips on top of whatever
    # his actual bookings say, for when a job runs long or for off-app work
    # that was never booked through the site at all. Not null = currently
    # busy. See app/slot_engine.py's provider_busy_range for how this turns
    # into a blocked range: with no estimate it blocks every slot from
    # busy_started_at on with NO upper bound (safe-by-default — never show a
    # slot that might still be taken; nothing here auto-expires, the master
    # has to press "закончить" or add an estimate), with one it blocks until
    # busy_started_at + busy_estimated_minutes + BUSY_ESTIMATE_BUFFER.
    # POST /api/providers/me/busy/start sets busy_started_at (and clears any
    # leftover estimate); PATCH /api/providers/me/busy sets/clears the
    # estimate; POST .../busy/finish clears both.
    busy_started_at: Mapped[datetime | None] = mapped_column(TZDateTime)
    busy_estimated_minutes: Mapped[int | None] = mapped_column(Integer)

    # Foundation for the planned reviews system (docs/ai-and-reviews.md —
    # rating + text + photos, verified via a completed booking + SMS link):
    # that collection flow isn't built yet, so for now these are set by hand
    # from the admin panel (PATCH /admin/masters/{id}) — a manual stand-in,
    # not a fake average. NULL = no rating yet, sorts last on the public
    # master-picker screen (see app/main.py's list_providers), never 0 (0
    # would misleadingly outrank "no rating" below it).
    rating: Mapped[Decimal | None] = mapped_column(Numeric(2, 1))
    rating_count: Mapped[int] = mapped_column(Integer, default=0)
    # Set from the admin panel. Only the dispatcher gets it (GET
    # /api/dispatcher/masters, docs/decisions.md «Диспетчер») — the public
    # pages still show no phone.
    phone: Mapped[str | None] = mapped_column(String)

    working_hours: Mapped[list["WorkingHours"]] = relationship(back_populates="provider")
    master_users: Mapped[list["MasterUser"]] = relationship(back_populates="provider")


class Service(Base):
    __tablename__ = "service"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    tenant_id: Mapped[uuid.UUID] = _uuid_col(fk="tenant.id")
    name: Mapped[str] = mapped_column(String)
    duration_minutes: Mapped[int] = mapped_column(CheckConstraint("duration_minutes > 0"))
    # A *reference* range, not what a client is actually shown any more —
    # since the real service catalog (this segment), the price a client
    # sees comes from ProviderService.price_min/price_max, set by whichever
    # master offers the service (docs: "мастер сам устанавливает цену").
    # These stay as the suggested starting point the cabinet prefills when a
    # master first ticks a service on (see app/main.py's get_my_services),
    # and as the fallback shown here if a master hasn't set his own yet.
    price_min: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    price_max: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    is_active: Mapped[bool] = mapped_column(default=True)
    # Категория для фильтра мастеров: electric | plumbing | assembly | repair | other (NULL = без категории).
    category: Mapped[str | None] = mapped_column(String)
    # Per-locale display name (Этап 3, docs/ai-and-reviews.md §1 — dedicated
    # columns, not translation_entry: domain data, not a UI string, the same
    # split Garage System uses for its own Service.display_name_pl/_en).
    # `name` above stays the internal/canonical value (Russian today — what
    # app/main.py's _notify_new_booking sends the two masters, who both read
    # Russian); name_pl/name_ru/name_uk are what a *client* sees, resolved by
    # requested lang with name_ru -> name as the fallback chain — see
    # app/main.py's _resolve_service_name.
    name_pl: Mapped[str | None] = mapped_column(String)
    name_ru: Mapped[str | None] = mapped_column(String)
    name_uk: Mapped[str | None] = mapped_column(String)
    # en (this segment) — ru/uk are turned off (see SUPPORTED_LANGS in
    # app/translations.py) but their columns/data stay, unused, rather than
    # being dropped.
    name_en: Mapped[str | None] = mapped_column(String)
    # NULL = standard catalog service (every master sees it in his cabinet).
    # Set = a master's own service — created in his cabinet, or forked from a
    # standard one when he renamed it there. Visible/bookable only for him;
    # never listed in the public /api/services catalog.
    owner_provider_id: Mapped[uuid.UUID | None] = _uuid_col(fk="provider.id")


class City(Base):
    """Город, где работают мастера (docs/confirm-timer-travel-cities-task.md).
    Клиент сначала выбирает город и видит только его мастеров. Справочник
    ведёт суперадмин; названия здесь, не в translation_entry."""

    __tablename__ = "city"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    slug: Mapped[str] = mapped_column(String, unique=True)
    name_pl: Mapped[str] = mapped_column(String)
    name_en: Mapped[str] = mapped_column(String)
    is_active: Mapped[bool] = mapped_column(default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    # центр города — выбор «по моей локации» на главной; NULL = не участвует
    lat: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    lng: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))


class ProviderCity(Base):
    """Города мастера (несколько). Мастер без городов публично не виден."""

    __tablename__ = "provider_city"

    provider_id: Mapped[uuid.UUID] = _uuid_col(primary_key=True, fk="provider.id")
    city_id: Mapped[uuid.UUID] = _uuid_col(primary_key=True, fk="city.id")


class ProviderService(Base):
    """Which provider offers which service — now toggleable per-master from
    the cabinet (PUT /api/providers/me/services), not just seed-script-only.

    is_active flips instead of the row being deleted on toggle-off: keeps
    the row's identity stable (no repeated insert/delete churn from a master
    clicking a checkbox on and off), and is the "правильно" call over
    delete-and-recreate — see docs/decisions.md discussion. Every read that
    decides whether a provider can actually be booked for a service MUST
    filter on is_active — see app/slot_engine.py's list_providers_for_service
    and get_availability, and app/main.py's create_booking.

    price_min/price_max/description (real service catalog segment): the
    master's OWN approximate price and free-text note for this service —
    "цены приблизительные и должны устанавливаться мастером". Deliberately
    per (provider, service), not on Service itself: two masters offering the
    same service can charge differently, same reasoning as
    Provider.call_out_fee living per-provider rather than per-service. Left
    NULL when the master hasn't set his own price yet — see app/main.py's
    get_my_services for the fallback-to-Service.price_min/max prefill, and
    same fallback on the public per-provider services listing. price/
    description survive a toggle-off (is_active=False) so re-enabling a
    service later restores what was there before, instead of losing it."""

    __tablename__ = "provider_service"

    provider_id: Mapped[uuid.UUID] = _uuid_col(primary_key=True, fk="provider.id")
    service_id: Mapped[uuid.UUID] = _uuid_col(primary_key=True, fk="service.id")
    is_active: Mapped[bool] = mapped_column(default=True)
    price_min: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    price_max: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    description: Mapped[str | None] = mapped_column(Text)
    # Свой срок выполнения у мастера; NULL = срок услуги по умолчанию (Service.duration_minutes).
    duration_minutes: Mapped[int | None] = mapped_column(Integer)
    # Мастер удалил стандартную услугу из своего списка (в каталоге она
    # остаётся для остальных, вернуть можно). Всегда вместе с is_active=False.
    is_removed: Mapped[bool] = mapped_column(default=False)


class WorkingHours(Base):
    __tablename__ = "working_hours"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    provider_id: Mapped[uuid.UUID] = _uuid_col(fk="provider.id")
    weekday: Mapped[int]  # 0=Monday .. 6=Sunday, matches date.weekday()
    start_time: Mapped[time]
    end_time: Mapped[time]

    provider: Mapped["Provider"] = relationship(back_populates="working_hours")


class WorkingHoursException(Base):
    __tablename__ = "working_hours_exception"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    provider_id: Mapped[uuid.UUID] = _uuid_col(fk="provider.id")
    date: Mapped[date]
    is_available: Mapped[bool]
    start_time: Mapped[time | None]
    end_time: Mapped[time | None]
    # Free-text note the master can attach (e.g. "отпуск", "болезнь") — this
    # column has been in db/schema.sql since the table was first created,
    # but was missing here (models.py's own docstring: "mirrors
    # db/schema.sql exactly" — this one drifted). Confirmed present on the
    # live Neon table already (`reason text NULL`), so no migration is
    # needed, only this mapping.
    reason: Mapped[str | None] = mapped_column(Text)


class ProviderBlock(Base):
    """A manual time-off block the master carves out directly in his
    calendar (Букси-style "заблокировать время") — see the matching comment
    in db/schema.sql for how this differs from WorkingHoursException (whole
    day) and Provider.busy_started_at (real-time only, no future
    scheduling). app/slot_engine.py treats an active block exactly like an
    existing booking when computing public availability, and app/main.py
    checks it as a 409 guard on both manual-booking creation and rescheduling
    (a master shouldn't accidentally double-book himself over his own
    block) — but does NOT check it for provider_busy_range-style real-time
    "занят сейчас" purposes, since those are unrelated concepts."""

    __tablename__ = "provider_block"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    provider_id: Mapped[uuid.UUID] = _uuid_col(fk="provider.id")
    start_at: Mapped[datetime] = mapped_column(TZDateTime)
    end_at: Mapped[datetime] = mapped_column(TZDateTime)
    reason: Mapped[str | None] = mapped_column(Text)


class Client(Base):
    __tablename__ = "client"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    tenant_id: Mapped[uuid.UUID] = _uuid_col(fk="tenant.id")
    name: Mapped[str] = mapped_column(String)
    phone: Mapped[str | None] = mapped_column(String)
    email: Mapped[str | None] = mapped_column(String)


class Booking(Base):
    __tablename__ = "booking"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    tenant_id: Mapped[uuid.UUID] = _uuid_col(fk="tenant.id")
    provider_id: Mapped[uuid.UUID] = _uuid_col(fk="provider.id")
    service_id: Mapped[uuid.UUID] = _uuid_col(fk="service.id")
    client_name: Mapped[str] = mapped_column(String)
    client_phone: Mapped[str | None] = mapped_column(String)
    start_at: Mapped[datetime] = mapped_column(TZDateTime)
    end_at: Mapped[datetime] = mapped_column(TZDateTime)
    status: Mapped[BookingStatus] = mapped_column(
        PgEnum(BookingStatus, name="booking_status", create_type=False),
        default=BookingStatus.pending,
    )
    notes: Mapped[str | None] = mapped_column(Text)
    # Итоговая цена работы — мастер/сотрудник вводит при завершении; нужна
    # аналитике по работам. NULL = не указана (в выручку не входит).
    price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    # Секрет ссылки «моя запись» (отмена/перенос/история/трекинг) из SMS клиенту.
    manage_token: Mapped[str | None] = mapped_column(String, unique=True)
    city_id: Mapped[uuid.UUID | None] = _uuid_col(fk="city.id")
    # Таймер подтверждения (app/confirm_timer.py). NULL = таймера нет.
    confirm_deadline_at: Mapped[datetime | None] = mapped_column(TZDateTime)
    # 0 = уведомление о заказе ещё не ушло (ждёт рабочих часов), 1 = ушло,
    # 2 и 3 = первое и второе напоминание.
    confirm_notices_sent: Mapped[int] = mapped_column(SmallInteger, default=0)
    cancel_reason: Mapped[str | None] = mapped_column(String)
    # Время доезда до клиента — мастер выбирает при подтверждении.
    travel_minutes: Mapped[int | None] = mapped_column(SmallInteger)
    # клиент разрешил показать свой номер мастеру (галочка в форме заказа)
    client_phone_visible: Mapped[bool] = mapped_column(default=True)
    # клиент поставил галочку «Regulamin и Polityka prywatności» (26.11.2026)
    terms_accepted_at: Mapped[datetime | None] = mapped_column(TZDateTime)
    # Клиент после «выполнено» от мастера: 'confirmed' | 'problem' | None
    # (POST /api/reviews/invite/{id}/confirm).
    client_confirmation: Mapped[str | None] = mapped_column(String)
    client_confirmation_at: Mapped[datetime | None] = mapped_column(TZDateTime)
    client_problem: Mapped[str | None] = mapped_column(Text)
    # Заказ внёс сам мастер в календаре — по нему отзыв не приглашаем.
    created_by_master: Mapped[bool] = mapped_column(default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(TZDateTime, server_default=func.now())


class MasterUser(Base):
    """Login for a provider. Deliberately minimal — see docs/mvp-task.md #4:
    this is the right size for 2 users, not the final architecture."""

    __tablename__ = "master_user"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    provider_id: Mapped[uuid.UUID] = _uuid_col(fk="provider.id")
    email: Mapped[str] = mapped_column(String, unique=True)
    password_hash: Mapped[str] = mapped_column(String)
    # мастер принял регламент (экран при входе в кабинет), NULL = ещё нет
    terms_accepted_at: Mapped[datetime | None] = mapped_column(TZDateTime)
    # nullable, filled only by the /telegram/webhook deep-link handshake —
    # never set by hand, never in config. See TelegramLinkToken below.
    telegram_chat_id: Mapped[str | None] = mapped_column(String)
    # Роли/права (app/permissions.py): у провайдера может быть несколько
    # сотрудников; permissions NULL = права роли по умолчанию.
    name: Mapped[str | None] = mapped_column(String)
    role: Mapped[str] = mapped_column(String, default="owner", server_default="owner")
    permissions: Mapped[list | None] = mapped_column(JSONB)

    provider: Mapped["Provider"] = relationship(back_populates="master_users")


class TelegramLinkToken(Base):
    """One-shot token for the no-hardcode Telegram linking flow (mvp-task.md #5):
    superadmin creates a row, hands the master `t.me/<bot>?start=<token>`; the
    webhook consumes it and writes chat_id onto MasterUser itself."""

    __tablename__ = "telegram_link_token"

    token: Mapped[str] = mapped_column(String, primary_key=True)
    master_user_id: Mapped[uuid.UUID] = _uuid_col(fk="master_user.id")
    used_at: Mapped[datetime | None] = mapped_column(TZDateTime)


class WebPushSubscription(Base):
    __tablename__ = "web_push_subscription"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    master_user_id: Mapped[uuid.UUID] = _uuid_col(fk="master_user.id")
    endpoint: Mapped[str] = mapped_column(Text, unique=True)
    p256dh: Mapped[str] = mapped_column(String)
    auth: Mapped[str] = mapped_column(String)


class DevicePushToken(Base):
    """FCM-токен нативного приложения (docs/mobile-app-task.md §4) — отдельно
    от web_push_subscription: другой транспорт (FCM HTTP v1, а не VAPID) и
    другой адресат. master_user_id (вошедший мастер) и/или client_phone
    (клиент открыл в приложении «мою запись» — у клиентов нет аккаунтов,
    телефон и есть их идентичность, как в истории записей). Обе роли сразу —
    норма: приложение одно, и телефон мастера может держать и его
    собственные заказы как клиента. Токен уникален: каждая регистрация
    переписывает только свою роль (main._upsert_device_token)."""

    __tablename__ = "device_push_token"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    master_user_id: Mapped[uuid.UUID | None] = _uuid_col(fk="master_user.id")
    client_phone: Mapped[str | None] = mapped_column(String)
    platform: Mapped[str] = mapped_column(String)
    fcm_token: Mapped[str] = mapped_column(Text, unique=True)
    updated_at: Mapped[datetime] = mapped_column(TZDateTime)


class DevicePushBooking(Base):
    """Какие заказы привязаны к устройству клиента (какому телефону слать пуши
    о них). Раньше пуши шли по номеру телефона — любой, кто оформил заказ на
    чужой номер, подписывал на пуши этого клиента свой телефон. Теперь пуш о
    заказе уходит только на устройства, которые предъявили токен именно этого
    заказа (PUT /api/my-booking/{id}/device-token)."""

    __tablename__ = "device_push_booking"

    device_id: Mapped[uuid.UUID] = _uuid_col(fk="device_push_token.id", primary_key=True)
    booking_id: Mapped[uuid.UUID] = _uuid_col(fk="booking.id", primary_key=True)


class AnonymousOrder(Base):
    """Заказ после «Забыть меня»: без имени, телефона, описания и связи с
    booking/client. token — новая случайная строка, не выводится из старого id.
    Дата огрублена до месяца, города нет в виде ссылки (только название)."""

    __tablename__ = "anonymous_order"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    token: Mapped[str] = mapped_column(Text, unique=True)
    tenant_id: Mapped[uuid.UUID] = _uuid_col(fk="tenant.id")
    provider_id: Mapped[uuid.UUID | None] = _uuid_col(fk="provider.id")
    service_id: Mapped[uuid.UUID | None] = _uuid_col(fk="service.id")
    service_category: Mapped[str | None] = mapped_column(Text)
    duration_minutes: Mapped[int | None] = mapped_column(Integer)
    city_name: Mapped[str | None] = mapped_column(Text)
    month: Mapped[date] = mapped_column()
    status: Mapped[BookingStatus] = mapped_column(PgEnum(BookingStatus, name="booking_status", create_type=False))
    price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    cancel_reason: Mapped[str | None] = mapped_column(Text)


class DeletionReplay(Base):
    """Старые id удалённых заказов: после восстановления базы из копии их
    удаляют снова. Не связана с AnonymousOrder.token. Живёт до keep_until."""

    __tablename__ = "deletion_replay"

    booking_id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    keep_until: Mapped[date] = mapped_column()


class DeletionLog(Base):
    """Журнал удалений без персональных данных: месяц, вид, число заказов."""

    __tablename__ = "deletion_log"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    month: Mapped[date] = mapped_column()
    kind: Mapped[str] = mapped_column(Text)
    orders: Mapped[int] = mapped_column(Integer, default=0)


class TranslationEntry(Base):
    """UI-string translations (Этап 3, docs/ai-and-reviews.md §1) —
    deliberately NOT in-code dictionaries: that's the exact trap already hit
    once on Garage System (~10k lines of `{% if lang %}` blocks scattered
    through templates, documented as unmanageable there). Domain data
    (service names) does NOT go through this table either — see
    Service.name_pl/name_ru/name_uk; that split is intentional, not
    half-measured (see the model above and _resolve_service_name in
    app/main.py).

    Only status='approved' rows are ever served to a visitor — via
    app/translations.py's in-memory TranslationCache, populated at app
    startup and refreshed ONLY by POST /admin/translations/approve. A plain
    PUT /admin/translations upsert deliberately does not touch the cache —
    mirrors Garage System's own documented /approve-not-/update discipline
    (their /update saves to DB but forgets to call refresh(), so an edit
    looks live to whoever made it but isn't, for anyone else, until someone
    remembers to hit /approve separately). Editing a draft must never be
    observable to a real visitor before an explicit approve."""

    __tablename__ = "translation_entry"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    namespace: Mapped[str] = mapped_column(String)
    key: Mapped[str] = mapped_column(String)
    lang: Mapped[str] = mapped_column(String)
    text: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String, default="draft")
    updated_at: Mapped[datetime] = mapped_column(TZDateTime, default=lambda: datetime.now(timezone.utc))

    __table_args__ = (UniqueConstraint("namespace", "key", "lang"),)


class ReviewInvite(Base):
    """Одноразовая SMS-ссылка на отзыв, выданная после PATCH
    .../status → 'completed' (см. app/main.py:update_booking_status). Токен
    хранится как есть (не хэш) — тот же уровень доверия, что у
    TelegramLinkToken выше: одноразовый, короткоживущий, не учётные данные."""

    __tablename__ = "review_invite"

    token: Mapped[str] = mapped_column(String, primary_key=True)
    booking_id: Mapped[uuid.UUID] = _uuid_col(fk="booking.id")
    expires_at: Mapped[datetime] = mapped_column(TZDateTime)
    created_at: Mapped[datetime] = mapped_column(TZDateTime, default=lambda: datetime.now(timezone.utc))
    used_at: Mapped[datetime | None] = mapped_column(TZDateTime)

    __table_args__ = (UniqueConstraint("booking_id"),)


class Review(Base):
    """Отзыв клиента — ровно один на завершённую бронь (booking_id UNIQUE),
    что и есть защита от накрутки (см. ReviewInvite выше). Фото хранятся как
    data-URL прямо в jsonb-колонке — нет файлового хранилища в проекте, см.
    комментарий у review в db/schema.sql."""

    __tablename__ = "review"

    id: Mapped[uuid.UUID] = _uuid_col(primary_key=True)
    tenant_id: Mapped[uuid.UUID] = _uuid_col(fk="tenant.id")
    provider_id: Mapped[uuid.UUID] = _uuid_col(fk="provider.id")
    # NULL после «Забыть меня»: оценка остаётся, связь с человеком — нет
    booking_id: Mapped[uuid.UUID | None] = _uuid_col(fk="booking.id")
    client_name: Mapped[str | None] = mapped_column(String)
    rating: Mapped[int] = mapped_column(SmallInteger)
    text: Mapped[str | None] = mapped_column(Text)
    photos: Mapped[list[str]] = mapped_column(JSONB, default=list)
    # Скрыт суперадмином (подозрение на накрутку): не виден и не в рейтинге.
    hidden: Mapped[bool] = mapped_column(default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(TZDateTime, default=lambda: datetime.now(timezone.utc))

    __table_args__ = (
        UniqueConstraint("booking_id"),
        CheckConstraint("rating BETWEEN 1 AND 5", name="review_rating_range"),
    )


class ClientNote(Base):
    """Карта клиента у мастера: личные заметки и личный чёрный список.
    Видит только этот мастер и его сотрудники с правом clients_manage.
    Ключ — телефон клиента в E.164 (booking.client_phone). Чёрный список —
    только предупреждение, заказы не блокирует."""

    __tablename__ = "client_note"

    provider_id: Mapped[uuid.UUID] = _uuid_col(primary_key=True, fk="provider.id")
    client_phone: Mapped[str] = mapped_column(String, primary_key=True)
    note: Mapped[str | None] = mapped_column(Text)
    blocked: Mapped[bool] = mapped_column(default=False, server_default="false")
    block_reason: Mapped[str | None] = mapped_column(String)
    block_comment: Mapped[str | None] = mapped_column(Text)
    blocked_at: Mapped[datetime | None] = mapped_column(TZDateTime)
    updated_at: Mapped[datetime] = mapped_column(TZDateTime, server_default=func.now())
