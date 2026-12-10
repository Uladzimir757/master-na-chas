"""Pydantic request/response models."""

from __future__ import annotations

import uuid
from datetime import date, datetime, time
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_serializer, model_validator

from app.models import BookingStatus
from app.phone import normalize_phone


def _require_tz_aware(v: datetime) -> datetime:
    # Every timestamptz-bound field in this file (booking/block start_at and
    # end_at) goes through this — a naive value is ambiguous (client's local
    # time? server's? UTC?) and asyncpg rejects it outright once it reaches
    # the DB anyway; catching it here gives a clear 422 instead of an opaque
    # 500. Factored out once BookingCreate's original inline check needed to
    # be repeated for ManualBookingCreate/BookingRescheduleUpdate/
    # ProviderBlockCreate/ProviderBlockUpdate rather than copy-pasted five
    # times.
    if v.tzinfo is None:
        raise ValueError(
            "must include a timezone offset (e.g. '2026-09-08T09:00:00+02:00' or '...Z'), "
            "not a naive datetime"
        )
    return v


class BookingCreate(BaseModel):
    service_id: uuid.UUID
    start_at: datetime
    client_name: str = Field(min_length=1, max_length=200)
    client_phone: str | None = None
    # галочка «показать мой номер мастеру»; без неё мастер номера не видит
    # (SMS клиенту всё равно уходят)
    client_phone_visible: bool = True
    # галочка «принимаю Regulamin и Politykę prywatności»; время пишем в заказ
    terms_accepted: bool = False
    # «Opisz, co trzeba zrobić» — клиент пишет или надиктовывает (20.11.2026),
    # мастер видит в окне заказа и в уведомлении о новом заказе
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("notes")
    @classmethod
    def _notes(cls, v: str | None) -> str | None:
        return (v or "").strip() or None

    @field_validator("client_phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalize_phone(v)
    # None = "любой доступный мастер" (docs/mvp-task.md #3)
    provider_id: uuid.UUID | None = None
    # Город заказа (выбор клиента на главной). None — старый клиент без
    # выбора города; тогда проверки города нет.
    city_id: uuid.UUID | None = None

    @field_validator("start_at")
    @classmethod
    def start_at_must_be_tz_aware(cls, v: datetime) -> datetime:
        return _require_tz_aware(v)


class BookingOut(BaseModel):
    id: uuid.UUID
    provider_id: uuid.UUID
    service_id: uuid.UUID
    client_name: str
    client_phone: str | None
    start_at: datetime
    end_at: datetime
    status: BookingStatus
    price: Decimal | None = None
    city_id: uuid.UUID | None = None
    # Таймер подтверждения (app/confirm_timer.py): до какого момента мастер
    # должен подтвердить pending-заказ; None = таймера нет.
    confirm_deadline_at: datetime | None = None
    cancel_reason: str | None = None
    travel_minutes: int | None = None
    client_phone_visible: bool = True
    notes: str | None = None  # описание заказа от клиента
    # клиент после «выполнено»: 'confirmed' | 'problem' | None, и его текст
    client_confirmation: str | None = None
    client_problem: str | None = None
    # Личные отметки мастера о клиенте (app/clients.py): заметка и чёрный
    # список. Заполняются только в ответах кабинета, из ORM не берутся.
    client_blacklisted: bool = False
    client_blacklist_reason: str | None = None
    client_blacklist_comment: str | None = None
    client_note: str | None = None

    class Config:
        from_attributes = True

    @model_validator(mode="after")
    def _hide_phone(self):
        # клиент не разрешил показывать номер мастеру
        if not self.client_phone_visible:
            self.client_phone = None
        return self


class BookingCreatedOut(BookingOut):
    """Ответ на публичный POST /api/bookings: плюс секрет ссылки «моя запись»
    (его же получает клиент в SMS) — SMS пока может быть не подключён."""

    manage_token: str | None = None
    # телефон мастера, если его настройка разрешает показать после заказа
    provider_phone: str | None = None


# Когда клиент видит телефон мастера (настройка в кабинете).
PhoneVisibility = Literal["always", "after_booking", "after_confirm"]


# Время доезда до клиента, которое мастер выбирает при подтверждении заказа
# (чипы в кабинете, не свободный ввод).
TravelMinutes = Literal[15, 30, 45, 60, 90]


class ArrivalPreviewOut(BaseModel):
    """GET /api/bookings/{id}/arrival — что будет с приездом при выбранном
    времени доезда, до подтверждения: мастер видит опоздание заранее."""

    expected_arrival_at: datetime
    previous_end_at: datetime | None = None
    late_minutes: int = 0


class BookingStatusUpdate(BaseModel):
    status: BookingStatus
    # итоговая цена работы — при завершении (аналитика)
    price: Decimal | None = Field(default=None, ge=0, le=1_000_000)
    # обязательно при подтверждении (status=confirmed)
    travel_minutes: TravelMinutes | None = None

    @model_validator(mode="after")
    def _confirm_needs_travel_time(self) -> "BookingStatusUpdate":
        if self.status == BookingStatus.confirmed and self.travel_minutes is None:
            raise ValueError("travel_minutes is required to confirm a booking")
        return self


class ManualBookingCreate(BaseModel):
    """POST /api/providers/me/bookings body — the master adding an
    appointment himself from the calendar (a phone call, a walk-in, a job he
    already agreed on outside the app), as opposed to POST /api/bookings
    (a client booking himself, public, rate-limited, past-time and
    busy-toggle guarded). Deliberately more permissive than that endpoint,
    on the theory that this is the master's own record of his own calendar,
    not a public write:
      - no past-time check — recording a walk-in from earlier today (or
        backfilling an off-app job) is a legitimate use, not a bug;
      - no provider_offers_service / Service.is_active check — a master
        might log a one-off job outside his usual configured catalog;
      - no overlaps_provider_busy_range check — "занят сейчас" is a
        real-time state about right now, not a reason to refuse scheduling
        something for next week.
    What's still enforced (see app/main.py's create_manual_booking): the
    service must exist at all, end_at is computed from duration_minutes
    (service's own, or this override) and must land after start_at, the
    booking.EXCLUDE constraint still refuses two overlapping bookings for
    the same provider (same 409 path as the public endpoint), and a
    provider_block still refuses landing a booking on top of the master's
    own declared block (he can resize/delete the block first if he really
    means to override it)."""

    service_id: uuid.UUID
    start_at: datetime
    duration_minutes: int | None = Field(default=None, gt=0)
    client_name: str = Field(min_length=1, max_length=200)
    client_phone: str | None = None
    notes: str | None = None

    @field_validator("client_phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalize_phone(v)
    status: BookingStatus = BookingStatus.confirmed
    # время доезда — у ручной брони необязательно
    travel_minutes: TravelMinutes | None = None

    @field_validator("start_at")
    @classmethod
    def start_at_must_be_tz_aware(cls, v: datetime) -> datetime:
        return _require_tz_aware(v)


class BookingRescheduleUpdate(BaseModel):
    """PATCH /api/bookings/{id}/reschedule body — moving/resizing an existing
    booking on the calendar (drag-and-drop). Both ends are given explicitly
    rather than "new start_at, keep the old duration" so a resize (dragging
    just one edge) and a move (dragging the whole block) are the same
    request shape on the frontend."""

    start_at: datetime
    end_at: datetime

    @field_validator("start_at", "end_at")
    @classmethod
    def must_be_tz_aware(cls, v: datetime) -> datetime:
        return _require_tz_aware(v)

    @model_validator(mode="after")
    def _end_after_start(self) -> "BookingRescheduleUpdate":
        if self.end_at <= self.start_at:
            raise ValueError("end_at must be after start_at")
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ChangePasswordRequest(BaseModel):
    """POST /auth/change-password body — a logged-in master changing their
    own password (previously only the superadmin could ever set one, at
    creation time — see app/main.py's create_master). Requires the current
    password (not just an active session) so a browser left logged in on a
    shared computer can't have its password silently swapped by whoever
    walks up to it."""

    current_password: str
    new_password: str = Field(min_length=8)


class AdminLoginRequest(BaseModel):
    """Superadmin panel login (app/main.py's POST /admin/login) — checked
    against the same ADMIN_SECRET that /admin/* already accepts as an
    X-Admin-Secret header (docs/decisions.md: one superadmin, no separate
    password to keep in sync). Success sets session["is_admin"], so the
    panel doesn't have to hold the raw secret in browser JS for the rest of
    the visit — see require_admin in app/main.py."""

    password: str


class CreateMasterRequest(BaseModel):
    """Body for POST /admin/masters — replaces the old query-parameter
    shape (name/email/password were being read off the URL, which meant the
    password ended up in server/proxy access logs and browser history; see
    app/main.py's create_master)."""

    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    password: str = Field(min_length=8)
    travel_buffer_minutes: int = 30
    phone: str | None = Field(default=None, max_length=30, pattern=r"^[0-9+()\- ]*$")
    # города мастера; пусто — мастер не виден клиентам, пока не выберет сам
    city_ids: list[uuid.UUID] = []


class MasterOut(BaseModel):
    """One row of the admin panel's master list (GET /admin/masters) — just
    enough to tell masters apart and see who still needs a Telegram link,
    not a full provider dump."""

    master_user_id: uuid.UUID
    provider_id: uuid.UUID
    name: str
    email: str
    travel_buffer_minutes: int
    is_active: bool
    telegram_linked: bool
    rating: float | None = None
    rating_count: int = 0
    phone: str | None = None
    city_ids: list[uuid.UUID] = []


class AdminMasterUpdate(BaseModel):
    """PATCH /admin/masters/{master_user_id} body — the manual rating
    stand-in (see Provider.rating's docstring in app/models.py) and/or the
    master's phone. Each part changes only when sent: the panel saves the
    rating pair and the phone separately. Within a part, the always-send-
    the-full-value shape: null explicitly clears a rating back to "no
    rating" (same convention as ProviderSettingsUpdate.call_out_fee), and
    null or "" clears the phone."""

    rating: float | None = Field(default=None, ge=0, le=5)
    rating_count: int = Field(default=0, ge=0)
    phone: str | None = Field(default=None, max_length=30, pattern=r"^[0-9+()\- ]*$")


class TelegramLinkOut(BaseModel):
    deep_link: str
    token: str
    expires_note: str = "одноразовый — сгорает после первого /start"


class PushSubscribeRequest(BaseModel):
    endpoint: str
    p256dh: str
    auth: str


class DeviceTokenRequest(BaseModel):
    """FCM-токен нативного приложения (docs/mobile-app-task.md §4)."""

    fcm_token: str = Field(min_length=10, max_length=4096)
    platform: Literal["android", "ios"]


class DeviceTokenUnregister(BaseModel):
    fcm_token: str = Field(min_length=10, max_length=4096)


class ServiceOut(BaseModel):
    """Public — what a client picks from on the booking page. No tenant_id
    (single-tenant, docs/decisions.md) and no is_active (only active ones
    are ever listed)."""

    id: uuid.UUID
    name: str
    duration_minutes: int
    price_min: float | None = None
    price_max: float | None = None

    class Config:
        from_attributes = True


class ProviderLocationOut(BaseModel):
    """The public live-location dot (Этап 4) — only ever constructed by
    app/main.py's _resolve_provider_location once all three gates (opted in,
    fresh, within working hours) already passed, so its mere presence on a
    ProviderOut IS the "show the dot" signal; there's no separate boolean to
    check. `updated_at` is included so the client can show a relative "N мин
    назад" instead of pretending this is truly live."""

    lat: float
    lng: float
    updated_at: datetime


class DispatcherMasterOut(BaseModel):
    """For the dispatcher (a separate project, GET /api/dispatcher/masters):
    one master as its results card. Unlike ProviderOut the phone is given
    out here (docs/decisions.md, «Диспетчер»), null until the admin panel
    sets one. lat/lng only while the master shares
    his live location (same rule as ProviderOut.location); url is where the
    client books him."""

    id: uuid.UUID
    name: str
    phone: str | None = None
    address: str | None = None
    lat: float | None = None
    lng: float | None = None
    rating: float | None = None
    reviews: int = 0
    url: str


CredentialKind = Literal["license", "insurance", "certificate"]


class CredentialItem(BaseModel):
    """Лицензия / страховка / сертификат мастера — со слов мастера, не проверяется."""

    kind: CredentialKind
    title: str = Field(min_length=1, max_length=100)
    issuer: str | None = Field(default=None, max_length=100)
    valid_until: str | None = Field(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$")  # YYYY-MM

    @field_validator("title", "issuer", mode="before")
    @classmethod
    def _strip(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v


class ProviderOut(BaseModel):
    """Public — just enough for the master-picker screen and booking page:
    which master a slot belongs to, his rating (if any — see Provider.rating
    in app/models.py), and (once a client has picked a slot) his own
    call-out fee. No phone/email (docs/decisions.md: no client accounts, no
    reason to expose that here)."""

    id: uuid.UUID
    name: str
    rating: float | None = None
    rating_count: int = 0
    call_out_fee: float | None = None
    location: ProviderLocationOut | None = None
    # для фильтра/сортировки на странице выбора мастера
    price_from: float | None = None
    categories: list[str] = []
    # только если мастер выбрал «виден всегда»
    phone: str | None = None
    avatar: str | None = None  # фото мастера, data: URL
    about: str | None = None  # «O mnie» для профиля мастера
    credentials: list[CredentialItem] = []  # лицензии/страховка/сертификаты со слов мастера
    # до клиента, метры, округлено до 100 м — только если клиент прислал
    # lat/lng и точка мастера публична (_resolve_provider_location); иначе
    # поля в ответе нет вовсе (задание 15.11.2026, часть C)
    distance_m: int | None = None

    class Config:
        from_attributes = True

    @model_serializer(mode="wrap")
    def _drop_unknown_distance(self, handler):
        data = handler(self)
        if isinstance(data, dict) and data.get("distance_m") is None:
            data.pop("distance_m", None)
        return data


class ProviderSettingsOut(BaseModel):
    id: uuid.UUID
    name: str
    requires_booking_confirmation: bool
    call_out_fee: float | None = None
    share_location: bool
    phone: str | None = None
    phone_visibility: PhoneVisibility = "after_confirm"
    avatar: str | None = None
    about: str | None = None
    credentials: list[CredentialItem] = []
    client_change_min_minutes: int = 120
    # "Занят сейчас" — read-only here (see ProviderBusyOut/the dedicated
    # /api/providers/me/busy/* endpoints below for changing it); included on
    # the settings GET so the cabinet knows the current state on page load
    # without a second round trip.
    busy_started_at: datetime | None = None
    busy_estimated_minutes: int | None = None
    # Computed, not a column — see app/main.py's _busy_until. Only ever set
    # when an estimate has been given; open-ended busy (no estimate) has no
    # finite "until" to show.
    busy_until: datetime | None = None

    class Config:
        from_attributes = True


class MyPhoneUpdate(BaseModel):
    """PUT /api/providers/me/phone — свой номер мастера и когда его видит
    клиент. Пустой номер стирает его."""

    phone: str | None = None
    phone_visibility: PhoneVisibility

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalize_phone(v)


class ProviderSettingsUpdate(BaseModel):
    # Принимается от старых версий кабинета и игнорируется: подтверждение
    # теперь всегда ручное (app/main.py create_booking).
    requires_booking_confirmation: bool | None = None
    # Required (not Optional-with-a-default) so a PATCH always states the
    # full desired value explicitly — sending null clears a previously-set
    # fee back to "none", same as any other value would set it.
    call_out_fee: float | None
    # Same always-send-the-full-value shape — see Provider.share_location's
    # docstring in app/models.py.
    share_location: bool


class ProviderLocationUpdate(BaseModel):
    """PUT /api/providers/me/location body — one fresh GPS fix from the
    cabinet's foreground geolocation watch (web/lib/useLocationSharing.ts)."""

    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)

    @model_validator(mode="before")
    @classmethod
    def _accept_native_plugin_shape(cls, data):
        """В нативном приложении координаты POST'ит сам
        @capgo/background-geolocation (StartOptions.url) — своим телом
        Location: latitude/longitude (+accuracy, time, source…; лишнее
        игнорируется). Принимаем и его, чтобы не держать второй эндпоинт."""
        if isinstance(data, dict) and "lat" not in data and "latitude" in data:
            return {"lat": data.get("latitude"), "lng": data.get("longitude")}
        return data


class ProviderBusyOut(BaseModel):
    """Response for all three /api/providers/me/busy/* endpoints. Built
    manually by app/main.py (not from_attributes off the ORM row) because
    busy_until is computed, not a column — see app/slot_engine.py's
    provider_busy_range for how it's derived, and app/main.py's
    _busy_until. null busy_until with busy_started_at set means open-ended
    (no estimate given yet)."""

    busy_started_at: datetime | None
    busy_estimated_minutes: int | None
    busy_until: datetime | None = None


class BusyEstimateUpdate(BaseModel):
    """PATCH /api/providers/me/busy body. null explicitly clears a
    previously-set estimate (back to open-ended) — same
    always-send-the-full-value shape as ProviderSettingsUpdate."""

    estimated_minutes: int | None = Field(default=None, ge=1, le=24 * 60)


class ServiceToggleOut(BaseModel):
    """One row of 'which services do I currently offer' for the cabinet's
    services checklist — GET/PUT /api/providers/me/services. price_min/
    price_max/description are THIS provider's own values
    (ProviderService.price_min/max/description) when he has set them,
    falling back to Service's reference range when he hasn't yet — see
    app/main.py's get_my_services. is_offered=false rows can still carry a
    previously-set price/description (kept, not cleared, on toggle-off)."""

    service_id: uuid.UUID
    name: str
    duration_minutes: int
    price_min: float | None = None
    price_max: float | None = None
    description: str | None = None
    is_offered: bool
    # A master's own service (created or forked by renaming a standard one)
    # rather than a standard catalog one — see Service.owner_provider_id.
    is_custom: bool = False
    category: str | None = None


class ProviderServiceUpdateItem(BaseModel):
    """One entry of the PUT /api/providers/me/services payload — a service
    this provider now offers, with his own approximate price (optional —
    "цены приблизительные") and an optional free-text description."""

    service_id: uuid.UUID
    price_min: float | None = None
    price_max: float | None = None
    description: str | None = Field(default=None, max_length=2000)
    # свой срок выполнения (мин); None = по умолчанию для услуги
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)


ServiceCategory = Literal["electric", "plumbing", "assembly", "repair", "other"]


class OwnServiceCreate(BaseModel):
    """POST /api/providers/me/services/custom — a master's own service. It is
    offered (bookable) right away, same as ticking a standard one on."""

    name: str = Field(min_length=1, max_length=200)
    duration_minutes: int = Field(gt=0, le=1440)
    price_min: float | None = Field(default=None, ge=0)
    price_max: float | None = Field(default=None, ge=0)
    description: str | None = Field(default=None, max_length=2000)
    category: ServiceCategory = "other"

    @field_validator("name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name must not be blank")
        return v


class OwnServiceUpdate(BaseModel):
    """PATCH /api/providers/me/services/{id} — rename / recategorize. Price,
    duration and description keep going through the PUT checklist save."""

    name: str = Field(min_length=1, max_length=200)
    category: ServiceCategory | None = None

    @field_validator("name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name must not be blank")
        return v


class RemovedServiceOut(BaseModel):
    """A standard service this master removed from his list — restorable."""

    service_id: uuid.UUID
    name: str


class ProviderServicesUpdate(BaseModel):
    """PUT body for /api/providers/me/services — the full desired set of
    services this provider offers, each with his own price/description
    (replace semantics: any service not listed here gets turned off —
    nothing is inferred as "unchanged" — same as the previous service_ids
    shape, just carrying price/description alongside each id now)."""

    services: list[ProviderServiceUpdateItem]


class ProviderServiceOut(BaseModel):
    """Public — one service a specific master offers, for the booking flow
    once a master has been picked (GET /api/providers/{id}/services). Same
    price/description-with-fallback shape as ServiceToggleOut, just without
    is_offered (every row here is, by definition, offered)."""

    id: uuid.UUID
    name: str
    duration_minutes: int
    price_min: float | None = None
    price_max: float | None = None
    description: str | None = None


class AvailabilityQuery(BaseModel):
    service_id: uuid.UUID
    provider_id: uuid.UUID | None = None
    date_from: date
    date_to: date


# ============================================================================
# "Мои рабочие часы" — a master's own weekly template (WorkingHours) plus
# per-date overrides (WorkingHoursException), the same tables
# app/slot_engine.py has been reading from since day one for slot generation
# and the is_within_working_hours gate on the public location dot (Этап 4) —
# there was simply no way for a master to edit either one himself before
# this segment; only seed scripts / hand-written SQL ever touched them.
# ============================================================================


class WorkingHoursSlot(BaseModel):
    """One contiguous open window on a given weekday (0=Monday..6=Sunday,
    matches date.weekday() and db/schema.sql's CHECK). Multiple rows per
    weekday are allowed by the schema (e.g. 9-13 and 15-19, a lunch gap) —
    the shape here carries that through rather than collapsing to one
    window per day."""

    weekday: int = Field(ge=0, le=6)
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def _end_after_start(self) -> "WorkingHoursSlot":
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


class WorkingHoursUpdate(BaseModel):
    """PUT /api/providers/me/working-hours body — the FULL desired weekly
    template, replace semantics (same shape as ProviderServicesUpdate):
    every existing WorkingHours row for this provider is replaced with
    exactly what's posted here. Rejects windows that overlap each other on
    the same weekday — slot_engine.py's day_windows has no defined ordering
    for overlapping ranges, so this catches an ambiguous schedule at the API
    boundary instead of silently generating confusing/duplicate slots."""

    slots: list[WorkingHoursSlot]

    @field_validator("slots")
    @classmethod
    def _no_overlaps_per_weekday(cls, v: list[WorkingHoursSlot]) -> list[WorkingHoursSlot]:
        by_weekday: dict[int, list[WorkingHoursSlot]] = {}
        for slot in v:
            by_weekday.setdefault(slot.weekday, []).append(slot)
        for weekday, windows in by_weekday.items():
            windows = sorted(windows, key=lambda w: w.start_time)
            for a, b in zip(windows, windows[1:]):
                if b.start_time < a.end_time:
                    raise ValueError(f"overlapping working-hours windows on weekday {weekday}")
        return v


class WorkingHoursExceptionOut(BaseModel):
    id: uuid.UUID
    date: date
    is_available: bool
    start_time: time | None
    end_time: time | None
    reason: str | None

    class Config:
        from_attributes = True


class WorkingHoursExceptionUpsert(BaseModel):
    """PUT /api/providers/me/working-hours/exceptions/{date} body — one-off
    override for a specific date: a day off (is_available=False, no hours)
    or custom hours that day (is_available=True, start_time/end_time
    required). Upsert by date (db/schema.sql's UNIQUE (provider_id, date)),
    so posting again for a date already overridden just replaces it — no
    separate "edit" endpoint needed."""

    is_available: bool
    start_time: time | None = None
    end_time: time | None = None
    reason: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def _hours_required_when_available(self) -> "WorkingHoursExceptionUpsert":
        if self.is_available:
            if self.start_time is None or self.end_time is None:
                raise ValueError("start_time and end_time are required when is_available is true")
            if self.end_time <= self.start_time:
                raise ValueError("end_time must be after start_time")
        return self


class WorkingHoursOut(BaseModel):
    """GET/PUT /api/providers/me/working-hours response — the weekly
    template plus every upcoming exception (date >= today in
    app/slot_engine.py's BUSINESS_TZ; past ones aren't useful to a master
    editing his own schedule, so they're left out rather than growing this
    response forever)."""

    slots: list[WorkingHoursSlot]
    exceptions: list[WorkingHoursExceptionOut]


# ============================================================================
# Master calendar (Букси-style) — visual day/week/month view over the
# master's own bookings plus manual time blocks (ProviderBlock). See
# app/models.py's ProviderBlock docstring for how a block differs from
# WorkingHoursException and busy_started_at.
# ============================================================================


class ProviderBlockOut(BaseModel):
    id: uuid.UUID
    start_at: datetime
    end_at: datetime
    reason: str | None

    class Config:
        from_attributes = True


class ProviderBlockCreate(BaseModel):
    start_at: datetime
    end_at: datetime
    reason: str | None = Field(default=None, max_length=200)

    @field_validator("start_at", "end_at")
    @classmethod
    def must_be_tz_aware(cls, v: datetime) -> datetime:
        return _require_tz_aware(v)

    @model_validator(mode="after")
    def _end_after_start(self) -> "ProviderBlockCreate":
        if self.end_at <= self.start_at:
            raise ValueError("end_at must be after start_at")
        return self


class ProviderBlockUpdate(ProviderBlockCreate):
    """Same shape as creation — a block is moved/resized (drag-and-drop) by
    posting its new start_at/end_at, same as BookingRescheduleUpdate."""


class CalendarOut(BaseModel):
    """GET /api/providers/me/calendar response — everything the calendar UI
    needs for one date range in a single round trip, so switching
    day/week/month or paging to another week is one request, not two."""

    bookings: list[BookingOut]
    blocks: list[ProviderBlockOut]


# ============================================================================
# Translations (Этап 3) — admin-only management of translation_entry rows.
# See app/translations.py's module docstring for the draft/approve split.
# ============================================================================


class TranslationEntryOut(BaseModel):
    id: uuid.UUID
    namespace: str
    key: str
    lang: str
    text: str
    status: str

    class Config:
        from_attributes = True


class TranslationUpsert(BaseModel):
    """PUT /admin/translations body — upserts one (namespace, key, lang) row.
    Deliberately does NOT go live on its own (see app/translations.py) —
    `status` here just records where the row sits in the review pipeline;
    only a separate POST /admin/translations/approve makes it visible."""

    namespace: str = Field(min_length=1, max_length=100)
    key: str = Field(min_length=1, max_length=200)
    lang: str
    text: str = Field(min_length=1)
    status: str = "draft"

    @field_validator("lang")
    @classmethod
    def lang_supported(cls, v: str) -> str:
        from app.translations import SUPPORTED_LANGS

        if v not in SUPPORTED_LANGS:
            raise ValueError(f"lang must be one of {SUPPORTED_LANGS}")
        return v

    @field_validator("status")
    @classmethod
    def status_valid(cls, v: str) -> str:
        if v not in ("draft", "reviewed", "approved"):
            raise ValueError("status must be draft, reviewed, or approved")
        return v


class TranslationRef(BaseModel):
    namespace: str
    key: str
    lang: str


class TranslationApproveRequest(BaseModel):
    """POST /admin/translations/approve body — an explicit list of entries to
    approve, never "approve everything draft": a batch call can't accidentally
    publish something nobody actually reviewed."""

    entries: list[TranslationRef] = Field(min_length=1)


class ReviewInviteOut(BaseModel):
    """GET /api/reviews/invite/{booking_id}?token=... — just enough to show
    the review form a reasonable header without re-exposing full booking/
    client data to whoever has the link."""

    provider_name: str
    service_name: str
    start_at: datetime
    client_name: str
    # клиент уже ответил на «работа выполнена?» — страница сразу к отзыву
    client_confirmation: str | None = None


class ReviewCreate(BaseModel):
    token: str
    rating: int = Field(ge=1, le=5)
    text: str | None = Field(default=None, max_length=2000)
    # Data-URLs (base64), compressed client-side before sending — see
    # app/models.py's Review.photos docstring for why there's no separate
    # upload endpoint/storage here.
    photos: list[str] = Field(default_factory=list, max_length=3)

    @field_validator("photos")
    @classmethod
    def photos_look_like_data_urls(cls, v: list[str]) -> list[str]:
        for photo in v:
            if not photo.startswith("data:image/"):
                raise ValueError("each photo must be a data: URL (data:image/...)")
            # ~2MB source photo -> ~2.7MB base64; refuse anything wildly over
            # that instead of letting a client dump an unsanitized huge
            # string into the DB.
            if len(photo) > 4_000_000:
                raise ValueError("photo too large — compress before sending")
        return v


class ReviewOut(BaseModel):
    id: uuid.UUID
    provider_id: uuid.UUID
    client_name: str | None
    rating: int
    text: str | None
    photos: list[str]
    created_at: datetime

    class Config:
        from_attributes = True


# ---- Staff / roles / analytics ----------------------------------------------


class StaffOut(BaseModel):
    id: uuid.UUID
    name: str | None
    email: str
    role: str
    permissions: list[str]  # эффективные (с учётом роли)


class StaffCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=8, max_length=200)
    role: str
    permissions: list[str] | None = None


class StaffUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    role: str | None = None
    permissions: list[str] | None = None
    reset_permissions: bool = False  # true -> вернуть права роли по умолчанию
    new_password: str | None = Field(default=None, min_length=8, max_length=200)


class RolesMetaOut(BaseModel):
    roles: dict[str, list[str]]
    permissions: list[str]


class ReviewHiddenUpdate(BaseModel):
    hidden: bool


class ServiceStatOut(BaseModel):
    service_id: uuid.UUID
    name: str
    completed: int
    cancelled: int
    no_show: int
    # автоотмены: мастер не подтвердил вовремя (в cancelled не входят)
    timed_out: int = 0
    total_minutes: int
    avg_minutes: float
    revenue: Decimal
    priced_jobs: int
    avg_price: Decimal | None


class MasterStatOut(BaseModel):
    provider_id: uuid.UUID
    name: str
    completed: int
    cancelled: int
    no_show: int
    # автоотмены: мастер не подтвердил вовремя (в cancelled не входят)
    timed_out: int = 0
    total_minutes: int
    revenue: Decimal
    priced_jobs: int
    avg_price: Decimal | None


class AdminAnalyticsOut(BaseModel):
    date_from: date
    date_to: date
    services: list[ServiceStatOut]
    masters: list[MasterStatOut]


class AnalyticsOut(BaseModel):
    date_from: date
    date_to: date
    services: list[ServiceStatOut]


# ---- "Моя запись": публичная страница клиента по ссылке из SMS --------------


class MyBookingOut(BaseModel):
    id: uuid.UUID
    service_name: str
    provider_name: str
    start_at: datetime
    end_at: datetime
    status: BookingStatus
    can_change: bool          # можно ли ещё отменить/перенести
    change_deadline: datetime  # до какого момента можно
    travel_minutes: int | None = None     # время доезда мастера (после подтверждения)
    cancel_reason: str | None = None      # 'provider_timeout' — мастер не ответил вовремя
    confirm_deadline_at: datetime | None = None
    # с какого момента клиенту показывается живая точка мастера на карте
    # (start_at - TRACK_WINDOW_HOURS) — страница говорит об этом заранее
    tracking_from: datetime | None = None
    # расчётный приезд мастера: начало записи или «конец его предыдущей
    # работы в этот день + дорога», что позже (app/main.py _expected_arrival)
    expected_arrival_at: datetime | None = None
    location: ProviderLocationOut | None = None  # живая точка мастера (если можно показывать)
    provider_phone: str | None = None  # по настройке мастера (_visible_master_phone)
    # выполненный заказ: ответ клиента на «работа выполнена?», токен для
    # подтверждения/отзыва прямо со страницы и был ли уже отзыв
    client_confirmation: str | None = None
    review_token: str | None = None
    reviewed: bool = False


class MyBookingReschedule(BaseModel):
    token: str
    start_at: datetime

    @field_validator("start_at")
    @classmethod
    def _tz(cls, v: datetime) -> datetime:
        return _require_tz_aware(v)


class MyBookingHistoryItem(BaseModel):
    id: uuid.UUID
    service_name: str
    provider_name: str
    start_at: datetime
    status: BookingStatus
    price: Decimal | None = None
    # ссылка на этот заказ — клиент её сам предъявил (заказы бывают только те,
    # чьи токены есть на его устройстве)
    manage_token: str | None = None


class MyBookingRef(BaseModel):
    id: uuid.UUID
    token: str = Field(max_length=200)


class AdminForgetClientIn(BaseModel):
    """POST /admin/forget-client — удалить все данные клиента по номеру после
    проверки его личности (просьба родителя, письмо и т. п.)."""

    phone: str = Field(min_length=5, max_length=40)


class MyBookingsHistoryIn(BaseModel):
    """POST /api/my-bookings/history — заказы, чьи ссылки (id + токен) лежат на
    устройстве клиента. Сервер отвечает только по тем, чей токен подошёл: по
    номеру телефона чужие заказы не находятся."""

    bookings: list[MyBookingRef] = Field(max_length=50)


# ============================================================================
# Города (docs/confirm-timer-travel-cities-task.md)
# ============================================================================


class CityOut(BaseModel):
    id: uuid.UUID
    slug: str
    name_pl: str
    name_en: str
    lat: float | None = None
    lng: float | None = None

    class Config:
        from_attributes = True


class PublicCityOut(CityOut):
    """GET /api/cities: все активные города; has_masters=False — пока нет
    ни одного мастера (клиент видит пометку и может выбрать другой)."""

    has_masters: bool


class AdminCityOut(CityOut):
    is_active: bool
    sort_order: int


class MyCityOut(CityOut):
    """GET/PUT /api/providers/me/cities: все активные города + отмечен ли."""

    selected: bool


class MyCitiesUpdate(BaseModel):
    city_ids: list[uuid.UUID] = Field(min_length=1)


class AdminCityCreate(BaseModel):
    slug: str = Field(min_length=1, max_length=60, pattern=r"^[a-z0-9-]+$")
    name_pl: str = Field(min_length=1, max_length=100)
    name_en: str = Field(min_length=1, max_length=100)
    sort_order: int = 100
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


class AdminCityUpdate(BaseModel):
    name_pl: str | None = Field(default=None, min_length=1, max_length=100)
    name_en: str | None = Field(default=None, min_length=1, max_length=100)
    is_active: bool | None = None
    sort_order: int | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


class AdminMasterCitiesUpdate(BaseModel):
    city_ids: list[uuid.UUID]


class ClientConfirmationIn(BaseModel):
    """POST /api/reviews/invite/{booking_id}/confirm — клиент по ссылке из SMS
    после «выполнено» от мастера: подтверждает или сообщает о проблеме."""

    token: str
    ok: bool
    problem: str | None = Field(default=None, max_length=2000)


class MyBookingsLinkIn(BaseModel):
    """POST /api/my-bookings/link — клиент без ссылки вводит свой номер;
    ссылка на его заказы уходит SMS на этот номер, на экран — ничего."""

    phone: str = Field(max_length=40)


class MyAvatarUpdate(BaseModel):
    """PUT /api/providers/me/avatar — фото, уже сжатое на телефоне до
    квадрата ~256 px; null — убрать и вернуть инициалы."""

    avatar: str | None = Field(default=None, max_length=300_000)

    @field_validator("avatar")
    @classmethod
    def _image_data_url(cls, v: str | None) -> str | None:
        if v is not None and not v.startswith(("data:image/jpeg;", "data:image/png;", "data:image/webp;")):
            raise ValueError("avatar must be a JPEG/PNG/WebP data: URL")
        return v


class ClientChangeLimitUpdate(BaseModel):
    """PUT /api/providers/me/client-change-limit — за сколько минут до начала
    клиент ещё может сам отменить/перенести (максимум 3 часа)."""

    minutes: int = Field(ge=0, le=180)


class TaskMatchIn(BaseModel):
    """POST /api/task-match — «Co trzeba zrobić?» на главной: задача
    клиента своими словами (в теле — в журнал доступа не попадает)."""

    text: str = Field(min_length=2, max_length=300)
    city: str | None = None
    lang: str = "pl"


class TaskMatchService(BaseModel):
    id: uuid.UUID
    name: str


class TaskMatchOut(BaseModel):
    """by: "name" — текст совпал с именем мастера (без нейросети); "task" —
    нейросеть выбрала услуги; "none" — ни одна услуга не подходит.
    provider_ids — подходящие мастера в порядке общего списка (рейтинг)."""

    by: str
    services: list[TaskMatchService] = []
    provider_ids: list[uuid.UUID] = []


class GeocodeIn(BaseModel):
    """POST /api/geocode — адрес клиента для «расстояния до мастера», если он
    не дал геолокацию. В теле, не в URL: в журнал доступа не попадает."""

    address: str = Field(min_length=3, max_length=200)


class GeocodeOut(BaseModel):
    lat: float  # округлено до 3 знаков (~100 м)
    lng: float


class MyAboutUpdate(BaseModel):
    """PUT /api/providers/me/about — «O mnie» в профиле мастера; пусто — убрать."""

    about: str | None = Field(default=None, max_length=600)


class MyCredentialsUpdate(BaseModel):
    """PUT /api/providers/me/credentials — весь список целиком; пусто — убрать."""

    credentials: list[CredentialItem] = Field(default_factory=list, max_length=10)
