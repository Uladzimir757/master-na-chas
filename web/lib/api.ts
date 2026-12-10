/**
 * Thin typed wrapper over the FastAPI backend (separate repo/deploy —
 * docs/decisions.md: not merged with Garage System, and this frontend is
 * its own project too). No SDK, no codegen — the API surface is small
 * enough that hand-written types are the right amount of ceremony.
 */

import { getToken, kindForPath, setToken } from "@/lib/authToken";

// NEXT_PUBLIC_* is inlined at BUILD time, not read at runtime — a missing
// value here means every deployed visitor silently gets a dead API target
// with no error anywhere obvious to a developer. Falling back to the local
// dev backend is fine for `next dev`/`next build` run by hand without a
// .env.local (NODE_ENV is "development" then); a production build (Render,
// or anyone running `next build` directly) must fail loudly instead of
// shipping that fallback to real visitors.
//
// "localhost", not "127.0.0.1" — uvicorn's default dev bind (127.0.0.1) still
// accepts connections addressed as "localhost" (it resolves to the same
// loopback interface), but the *string* matters for the browser's own-cabinet
// login cookie: the frontend dev server is http://localhost:3000, and a
// cookie is only sent back on same-site fetches. "localhost" and "127.0.0.1"
// are different hostnames as far as that check is concerned, so mixing them
// would silently break local login even though every request still connects
// fine. See app/config.py's SESSION_COOKIE_SAME_SITE for the production side
// of this (a real cross-origin case, unlike local dev).
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "production"
    ? (() => {
        throw new Error(
          "NEXT_PUBLIC_API_URL is not set. It must be provided as a build-time environment " +
            "variable (e.g. in Render's service settings) — it cannot be set at runtime.",
        );
      })()
    : "http://localhost:8000");

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(status: number, detail: unknown) {
    super(typeof detail === "string" ? detail : JSON.stringify(detail));
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token =
    typeof window === "undefined" ? null : getToken(kindForPath(path));
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    // The public booking flow never needed this (no login involved), but the
    // master cabinet's session cookie won't be sent OR stored without it —
    // fetch() defaults to "same-origin", and the API is a different origin
    // from the frontend in both prod (separate onrender.com services) and
    // local dev (different port). Harmless for the anonymous endpoints.
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let detail: unknown;
    try {
      detail = (await res.json()).detail;
    } catch {
      detail = res.statusText;
    }
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export interface Service {
  id: string;
  name: string;
  duration_minutes: number;
  price_min: number | null;
  price_max: number | null;
}

// Этап 4 — the public live-location dot. Its mere presence on a Provider IS
// the "show the dot" signal: the backend (app/main.py's
// _resolve_provider_location) only ever includes this once share_location is
// on, the fix is fresh, and it's currently the provider's working hours — a
// client-side check is neither needed nor possible (see
// components/ProviderMap.tsx / SlotPicker.tsx).
export interface ProviderLocation {
  lat: number;
  lng: number;
  updated_at: string; // ISO 8601, tz-aware
}

export interface MyBooking {
  // выполненный заказ: ответ клиента, токен для подтверждения/отзыва, был ли отзыв
  client_confirmation?: "confirmed" | "problem" | null;
  review_token?: string | null;
  reviewed?: boolean;
  id: string;
  service_name: string;
  provider_name: string;
  start_at: string;
  end_at: string;
  status: BookingStatus;
  can_change: boolean;
  change_deadline: string;
  location: ProviderLocation | null;
  // время доезда мастера — после подтверждения
  travel_minutes?: number | null;
  // "provider_timeout" — мастер не подтвердил вовремя, заказ отменён сам
  cancel_reason?: string | null;
  confirm_deadline_at?: string | null;
  // с этого момента на странице видна живая точка мастера
  tracking_from?: string | null;
  // расчётный приезд: начало записи или «предыдущая работа + дорога»
  expected_arrival_at?: string | null;
  // телефон мастера — если его настройка разрешает
  provider_phone?: string | null;
}

export interface ArrivalPreview {
  expected_arrival_at: string;
  previous_end_at: string | null;
  late_minutes: number;
}

export interface MyBookingHistoryItem {
  id: string;
  service_name: string;
  provider_name: string;
  start_at: string;
  status: BookingStatus;
  price: string | null;
  // ссылка на этот заказ — та же, что уже лежит на устройстве
  manage_token?: string | null;
}

export type CredentialKind = "license" | "insurance" | "certificate";

/** Лицензия/страховка/сертификат — со слов мастера, платформа не проверяет. */
export interface Credential {
  kind: CredentialKind;
  title: string;
  issuer?: string | null;
  valid_until?: string | null; // YYYY-MM
}

export interface Provider {
  id: string;
  name: string;
  // Manual stand-in for the not-yet-built reviews system (set from the
  // admin panel) — null means no rating yet. Drives the sort order of
  // components/MasterPicker.tsx (best first, unrated last).
  rating: number | null;
  rating_count: number;
  // Flat "выезд" fee, own line shown once a slot with this provider is
  // picked (see components/SlotPicker.tsx) — null/0 means nothing shown.
  call_out_fee: number | null;
  location: ProviderLocation | null;
  price_from?: number | null;
  categories?: string[];
  // только если мастер выбрал «виден всегда»
  phone?: string | null;
  avatar?: string | null; // фото мастера, data: URL
  about?: string | null; // «O mnie» — профиль мастера
  credentials?: Credential[]; // лицензии/страховка/сертификаты со слов мастера
  distance_m?: number; // only when the client sent its point and the master's is public
}

// One service a specific master offers, with HIS OWN price/description —
// GET /api/providers/{id}/services, used once a master has been picked on
// the home page (components/MasterPicker.tsx -> components/BookingFlow.tsx).
export interface ProviderServiceOffering {
  id: string;
  name: string;
  duration_minutes: number;
  price_min: number | null;
  price_max: number | null;
  description: string | null;
}

export interface Slot {
  provider_id: string;
  start_at: string; // ISO 8601, tz-aware
  end_at: string;
}

export interface BookingCreate {
  service_id: string;
  provider_id: string;
  start_at: string;
  client_name: string;
  client_phone?: string;
  // галочка «показать мой номер мастеру»
  client_phone_visible?: boolean;
  terms_accepted?: boolean;
  notes?: string;
  city_id?: string;
}

// Когда клиент видит телефон мастера (настройка в кабинете).
export type PhoneVisibility = "always" | "after_booking" | "after_confirm";

// Города (docs/confirm-timer-travel-cities-task.md) — справочник ведёт
// суперадмин, названия не через translation_entry.
export interface City {
  id: string;
  slug: string;
  name_pl: string;
  name_en: string;
}

// GET /api/cities: все активные города; has_masters=false — пока пусто.
/** POST /api/task-match: by "name" (a master's name), "task" (services
 * picked by the model) or "none" (nothing fits). */
export type TaskMatch = {
  by: "name" | "task" | "none";
  services: { id: string; name: string }[];
  provider_ids: string[];
};

export interface PublicCity extends City {
  lat: number | null;
  lng: number | null;
  has_masters: boolean;
}

export interface MyCity extends City {
  selected: boolean;
}

export interface AdminCity extends City {
  is_active: boolean;
  sort_order: number;
}

export function cityName(city: City, locale: string): string {
  return locale === "en" ? city.name_en : city.name_pl;
}

// Время доезда, которое мастер выбирает при подтверждении заказа.
export const TRAVEL_MINUTES = [15, 30, 45, 60, 90] as const;
// Сколько у мастера минут на подтверждение (app/slot_engine.py CONFIRM_WINDOW).
export const CONFIRM_WINDOW_MINUTES = 15;

export type BookingStatus =
  "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

export interface Booking {
  id: string;
  provider_id: string;
  service_id: string;
  client_name: string;
  client_phone: string | null;
  start_at: string;
  end_at: string;
  status: BookingStatus;
  price?: string | null;
  city_id?: string | null;
  // таймер подтверждения: до какого момента мастер должен подтвердить
  confirm_deadline_at?: string | null;
  cancel_reason?: string | null;
  travel_minutes?: number | null;
  notes?: string | null; // описание заказа от клиента
  // клиент после «выполнено»: подтвердил / сообщил о проблеме
  client_confirmation?: "confirmed" | "problem" | null;
  client_problem?: string | null;
  // личные отметки мастера о клиенте (карта клиента, чёрный список)
  client_blacklisted?: boolean;
  client_blacklist_reason?: string | null;
  client_blacklist_comment?: string | null;
  client_note?: string | null;
}

export type BlockReason = "no_payment" | "no_access" | "rude" | "other";

export interface ClientRow {
  phone: string;
  name: string;
  orders: number;
  completed: number;
  cancelled: number;
  no_show: number;
  revenue: string;
  last_at: string;
  blocked: boolean;
  has_note: boolean;
}

export interface ClientCard {
  phone: string;
  name: string;
  orders: number;
  completed: number;
  cancelled: number;
  no_show: number;
  revenue: string;
  last_at: string | null;
  note: string | null;
  blocked: boolean;
  block_reason: BlockReason | null;
  block_comment: string | null;
  blocked_at: string | null;
  history: {
    id: string;
    start_at: string;
    service_name: string;
    status: BookingStatus;
    price: string | null;
  }[];
}

export interface StaffMember {
  id: string;
  name: string | null;
  email: string;
  role: string;
  permissions: string[];
}

export interface RolesMeta {
  roles: Record<string, string[]>;
  permissions: string[];
}

export interface ServiceStat {
  service_id: string;
  name: string;
  completed: number;
  cancelled: number;
  no_show: number;
  timed_out?: number;
  total_minutes: number;
  avg_minutes: number;
  revenue: string;
  priced_jobs: number;
  avg_price: string | null;
}

export interface Analytics {
  date_from: string;
  date_to: string;
  services: ServiceStat[];
}

export interface MasterStat {
  provider_id: string;
  name: string;
  completed: number;
  cancelled: number;
  no_show: number;
  timed_out?: number;
  total_minutes: number;
  revenue: string;
  priced_jobs: number;
  avg_price: string | null;
}

export interface AdminAnalytics {
  date_from: string;
  date_to: string;
  services: ServiceStat[];
  masters: MasterStat[];
}

export interface OverviewTotals {
  orders: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  timed_out: number;
  no_show: number;
  revenue: string;
  priced_jobs: number;
  avg_price: string | null;
  hours: number;
  clients: number;
  repeat_clients: number;
  problems: number;
  reviews: number;
  avg_rating: number | null;
  completion_rate: number | null;
  cancel_rate: number | null;
  timeout_rate: number | null;
}

export interface AdminOverview {
  date_from: string;
  date_to: string;
  totals: OverviewTotals;
  previous: OverviewTotals;
  days: {
    day: string;
    orders: number;
    completed: number;
    cancelled: number;
    revenue: string;
  }[];
  hours: { key: number; orders: number }[];
  weekdays: { key: number; orders: number }[];
  cities: { name: string; orders: number; completed: number; revenue: string }[];
}

export interface AdminReview {
  id: string;
  provider_id: string;
  provider_name: string;
  rating: number;
  text: string | null;
  photos: number;
  client_name: string | null;
  phone_tail: string | null;
  created_at: string;
  booking_created_at: string | null;
  booking_start_at: string;
  hidden: boolean;
  flags: string[];
}

export interface ProviderSettings {
  id: string;
  name: string;
  requires_booking_confirmation: boolean;
  call_out_fee: number | null;
  share_location: boolean;
  phone?: string | null;
  phone_visibility?: PhoneVisibility;
  avatar?: string | null;
  about?: string | null;
  credentials?: Credential[];
  // за сколько минут до начала клиент ещё сам отменяет/переносит (0–180)
  client_change_min_minutes?: number;
  // "Занят сейчас" — read-only here, changed via the busy* endpoints below.
  // See ProviderSettingsOut/ProviderBusyOut in app/schemas.py: busy_until is
  // computed (null means either not busy, or busy with no estimate yet —
  // distinguish using busy_started_at).
  busy_started_at: string | null;
  busy_estimated_minutes: number | null;
  busy_until: string | null;
}

// Response shape shared by all three busy* endpoints below — same fields as
// ProviderSettings' busy_* trio, so callers just spread it over the existing
// settings object rather than re-fetching everything.
export interface ProviderBusy {
  busy_started_at: string | null;
  busy_estimated_minutes: number | null;
  busy_until: string | null;
}

export interface UpdateProviderSettingsPayload {
  // Always sent explicitly (never omitted) — the backend replaces the full
  // value each PATCH, so `null` here really does clear a previously-set
  // fee rather than leaving it untouched. See ProviderSettingsUpdate in
  // app/schemas.py.
  call_out_fee: number | null;
  share_location: boolean;
}

// Admin panel (web/app/admin/page.tsx) — superadmin-only master management,
// see app/main.py's "Admin auth" / "Admin — master management" sections.
// Separate session flag (session["is_admin"]) from the master login above;
// a browser could in principle be logged in as both at once, harmless since
// they're read from different session keys.
export interface AdminMaster {
  master_user_id: string;
  provider_id: string;
  name: string;
  email: string;
  travel_buffer_minutes: number;
  is_active: boolean;
  telegram_linked: boolean;
  rating: number | null;
  rating_count: number;
  // only the dispatcher gets it (docs/decisions.md «Диспетчер»)
  phone: string | null;
  city_ids: string[];
}

export interface CreateMasterPayload {
  name: string;
  email: string;
  password: string;
  travel_buffer_minutes: number;
  phone: string | null;
  city_ids: string[];
}

export interface TelegramLink {
  deep_link: string;
  token: string;
  expires_note: string;
}

export interface ServiceToggle {
  service_id: string;
  name: string;
  duration_minutes: number;
  // This provider's own price/description if he's set one, else Service's
  // reference range as a prefill suggestion — see ServiceToggleOut's
  // docstring in app/schemas.py.
  price_min: number | null;
  price_max: number | null;
  description: string | null;
  is_offered: boolean;
  // The master's own service (created by him, or his renamed copy of a
  // standard one) — see Service.owner_provider_id in app/models.py.
  is_custom: boolean;
  category: ServiceCategory | null;
}

export type ServiceCategory =
  | "electric"
  | "plumbing"
  | "assembly"
  | "repair"
  | "other";

export interface NewOwnService {
  name: string;
  duration_minutes: number;
  price_min: number | null;
  price_max: number | null;
  category: ServiceCategory;
}

export interface RemovedService {
  service_id: string;
  name: string;
}

// PUT body for one entry — "цены приблизительные и должны устанавливаться
// мастером": price is optional (a master can turn a service on without
// pricing it yet), same for the free-text description.
export interface ServiceOffer {
  service_id: string;
  price_min: number | null;
  price_max: number | null;
  description: string | null;
  duration_minutes?: number | null;
}

// "Мои рабочие часы" — a master's own weekly template + per-date overrides.
// Both tables (WorkingHours/WorkingHoursException) already backed
// app/slot_engine.py's availability computation; this segment is the first
// time a master can edit either one himself from the cabinet rather than
// only via a seed script. weekday: 0=Monday..6=Sunday, matches Python's
// date.weekday() on the backend. Times are "HH:MM:SS" (no date, no tz —
// wall-clock local business hours, same as the backend's `time` columns).
export interface WorkingHoursSlot {
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface WorkingHoursException {
  id: string;
  date: string; // "YYYY-MM-DD"
  is_available: boolean;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
}

export interface WorkingHours {
  slots: WorkingHoursSlot[];
  exceptions: WorkingHoursException[];
}

// PUT body for one exception — day off (is_available=false, no hours) or
// custom hours that date (is_available=true, start_time/end_time required).
// Upsert by date: posting again for an already-overridden date replaces it.
export interface WorkingHoursExceptionUpsert {
  is_available: boolean;
  start_time?: string | null;
  end_time?: string | null;
  reason?: string | null;
}

// Букси-style master calendar — visual day/week/month view over the
// master's own bookings plus manual time blocks (see ProviderBlock in
// app/models.py). A block is NOT a booking: no service/client, just a time
// range the master carved out of his own calendar.
export interface CalendarBlock {
  id: string;
  start_at: string;
  end_at: string;
  reason: string | null;
}

export interface CalendarData {
  bookings: Booking[];
  blocks: CalendarBlock[];
}

// POST /api/providers/me/bookings — the master adding an appointment
// himself (phone call, walk-in), as opposed to BookingCreate above (a
// client booking himself, public). No provider_id (always the logged-in
// master's own) — see ManualBookingCreate in app/schemas.py for exactly how
// this is more permissive than the public flow (past times allowed,
// duration_minutes overridable, no catalog/busy-toggle checks).
export interface ManualBookingPayload {
  service_id: string;
  start_at: string;
  duration_minutes?: number;
  client_name: string;
  client_phone?: string;
  notes?: string;
  status?: BookingStatus;
}

export interface BlockPayload {
  start_at: string;
  end_at: string;
  reason?: string | null;
}

export interface ReviewInvite {
  provider_name: string;
  service_name: string;
  start_at: string; // ISO 8601, tz-aware
  client_name: string;
  client_confirmation?: "confirmed" | "problem" | null;
}

export interface ReviewSubmitPayload {
  token: string;
  rating: number; // 1..5
  text?: string | null;
  photos: string[]; // data: URLs, compressed client-side — see ReviewCreate in app/schemas.py
}

export interface Review {
  id: string;
  provider_id: string;
  client_name: string | null;
  rating: number;
  text: string | null;
  photos: string[];
  created_at: string;
}

export const api = {
  // lang (Этап 3) resolves Service.name server-side — see app/main.py's
  // _resolve_service_name. Not needed by getAvailability: slot times carry
  // no translatable text.
  listServices: (lang: string) =>
    request<Service[]>(`/api/services?lang=${encodeURIComponent(lang)}`),
  // Sorted by rating server-side (see app/main.py's list_providers) — the
  // master-picker screen renders this order as-is, no client-side re-sort.
  // pos — the client's own point (already rounded to ~100 m,
  // lib/clientPosition.ts): masters with a public location then carry
  // distance_m.
  listProviders: (city?: string, pos?: { lat: number; lng: number } | null) => {
    const q = new URLSearchParams();
    if (city) q.set("city", city);
    if (pos) {
      q.set("lat", String(pos.lat));
      q.set("lng", String(pos.lng));
    }
    const qs = q.toString();
    return request<Provider[]>(`/api/providers${qs ? `?${qs}` : ""}`);
  },
  listCities: () => request<PublicCity[]>("/api/cities"),
  // voice input: the recorded audio itself as the body, its own type
  // (Safari records audio/mp4) — the server answers {"text": ...}
  transcribeAudio: (audio: Blob) =>
    request<{ text: string }>("/api/transcribe", {
      method: "POST",
      body: audio,
      headers: { "Content-Type": audio.type || "audio/webm" },
    }),
  // «Co trzeba zrobić?»: the job in the client's words -> the masters doing it
  taskMatch: (text: string, city: string | undefined, lang: string) =>
    request<TaskMatch>("/api/task-match", {
      method: "POST",
      body: JSON.stringify({ text, city, lang }),
    }),
  // address -> point for «distance to the master» (OSM Nominatim, server side)
  geocode: (address: string) =>
    request<{ lat: number; lng: number }>("/api/geocode", {
      method: "POST",
      body: JSON.stringify({ address }),
    }),
  // One master's own offered services, for the booking flow once a master
  // has been picked (components/MasterPicker.tsx).
  listProviderServices: (providerId: string, lang: string) =>
    request<ProviderServiceOffering[]>(
      `/api/providers/${providerId}/services?lang=${encodeURIComponent(lang)}`,
    ),
  getAvailability: (params: {
    service_id: string;
    provider_id?: string;
    date_from: string;
    date_to: string;
  }) =>
    request<Slot[]>(
      `/api/availability?${new URLSearchParams(
        Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== undefined),
        ) as Record<string, string>,
      ).toString()}`,
    ),
  createBooking: (payload: BookingCreate) =>
    request<Booking & { manage_token?: string | null; provider_phone?: string | null }>("/api/bookings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  // Этап 3 — approved UI strings for one lang, see lib/LocaleContext.tsx.
  getTranslations: (lang: string) =>
    request<Record<string, string>>(
      `/api/translations?lang=${encodeURIComponent(lang)}`,
    ),

  // Личный кабинет мастера — every call below relies on the session cookie
  // set by login(); the API resolves "which provider" from that cookie, not
  // from anything the client sends (see app/main.py's _get_own_provider —
  // GET /api/bookings used to take an arbitrary provider_id and hand back
  // any client's name/phone, which is exactly the bug this shape avoids).
  login: async (email: string, password: string) => {
    const res = await request<{ ok: true; token?: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setToken("master", res.token);
    return res;
  },
  logout: async () => {
    try {
      return await request<{ ok: true }>("/auth/logout", { method: "POST" });
    } finally {
      setToken("master", null);
    }
  },
  // Every check also renews the saved token (the API hands back a fresh one),
  // and a 401 drops it — so the app's auto-open of the cabinet
  // (lib/autoOpenCabinet.ts) never loops on a dead token.
  acceptTerms: () => request<{ ok: boolean }>("/auth/accept-terms", { method: "POST" }),
  me: async () => {
    try {
      const res = await request<{
        master_user_id: string;
        name: string | null;
        role: string;
        permissions: string[];
        terms_accepted?: boolean;
        token?: string;
      }>("/auth/me");
      if (res.token) setToken("master", res.token);
      return res;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setToken("master", null);
      throw err;
    }
  },
  rolesMeta: () => request<RolesMeta>("/api/providers/me/roles"),
  listStaff: () => request<StaffMember[]>("/api/providers/me/staff"),
  createStaff: (body: {
    name: string;
    email: string;
    password: string;
    role: string;
    permissions?: string[] | null;
  }) =>
    request<StaffMember>("/api/providers/me/staff", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateStaff: (
    id: string,
    body: {
      name?: string;
      role?: string;
      permissions?: string[];
      reset_permissions?: boolean;
      new_password?: string;
    },
  ) =>
    request<StaffMember>(`/api/providers/me/staff/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteStaff: (id: string) =>
    request<{ ok: true }>(`/api/providers/me/staff/${id}`, {
      method: "DELETE",
    }),
  getAnalytics: (from: string, to: string, lang: string) =>
    request<Analytics>(
      `/api/providers/me/analytics?date_from=${from}&date_to=${to}&lang=${lang}`,
    ),
  // A logged-in master changing their own password — previously only the
  // superadmin could ever set one, at creation time (see AdminMaster's
  // createMaster below). 401 means the current password was wrong, 422
  // means the new one is too short — see ChangePasswordRequest in
  // app/schemas.py.
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: true }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    }),
  getMySettings: () => request<ProviderSettings>("/api/providers/me"),
  updateMyPhone: (phone: string | null, phone_visibility: PhoneVisibility) =>
    request<ProviderSettings>("/api/providers/me/phone", {
      method: "PUT",
      body: JSON.stringify({ phone, phone_visibility }),
    }),
  updateMyAvatar: (avatar: string | null) =>
    request<ProviderSettings>("/api/providers/me/avatar", {
      method: "PUT",
      body: JSON.stringify({ avatar }),
    }),
  updateMyCredentials: (credentials: Credential[]) =>
    request<ProviderSettings>("/api/providers/me/credentials", {
      method: "PUT",
      body: JSON.stringify({ credentials }),
    }),
  updateMyAbout: (about: string | null) =>
    request<ProviderSettings>("/api/providers/me/about", {
      method: "PUT",
      body: JSON.stringify({ about }),
    }),
  updateClientChangeLimit: (minutes: number) =>
    request<ProviderSettings>("/api/providers/me/client-change-limit", {
      method: "PUT",
      body: JSON.stringify({ minutes }),
    }),
  updateMySettings: (payload: UpdateProviderSettingsPayload) =>
    request<ProviderSettings>("/api/providers/me/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getMyServices: (lang: string) =>
    request<ServiceToggle[]>(
      `/api/providers/me/services?lang=${encodeURIComponent(lang)}`,
    ),
  // Replace semantics, matching the backend: pass the FULL set of services
  // this provider now offers (each with his own price/description), not a
  // delta — anything not listed here gets turned off.
  updateMyServices: (services: ServiceOffer[], lang: string) =>
    request<ServiceToggle[]>(
      `/api/providers/me/services?lang=${encodeURIComponent(lang)}`,
      {
        method: "PUT",
        body: JSON.stringify({ services }),
      },
    ),
  // Свои услуги мастера: создать, переименовать (стандартная — создаётся
  // его копия), удалить (стандартная — только из его списка), вернуть
  // удалённую стандартную. Все, кроме removed, отдают обновлённый список.
  createMyService: (service: NewOwnService, lang: string) =>
    request<ServiceToggle[]>(
      `/api/providers/me/services/custom?lang=${encodeURIComponent(lang)}`,
      { method: "POST", body: JSON.stringify(service) },
    ),
  renameMyService: (
    serviceId: string,
    name: string,
    category: ServiceCategory | null,
    lang: string,
  ) =>
    request<ServiceToggle[]>(
      `/api/providers/me/services/${serviceId}?lang=${encodeURIComponent(lang)}`,
      { method: "PATCH", body: JSON.stringify({ name, category }) },
    ),
  deleteMyService: (serviceId: string, lang: string) =>
    request<ServiceToggle[]>(
      `/api/providers/me/services/${serviceId}?lang=${encodeURIComponent(lang)}`,
      { method: "DELETE" },
    ),
  listMyRemovedServices: (lang: string) =>
    request<RemovedService[]>(
      `/api/providers/me/services/removed?lang=${encodeURIComponent(lang)}`,
    ),
  restoreMyService: (serviceId: string, lang: string) =>
    request<ServiceToggle[]>(
      `/api/providers/me/services/${serviceId}/restore?lang=${encodeURIComponent(lang)}`,
      { method: "POST" },
    ),
  listMyBookings: (statusFilter?: BookingStatus) =>
    request<Booking[]>(
      `/api/bookings${statusFilter ? `?status=${statusFilter}` : ""}`,
    ),
  // confirmed требует travel_minutes (иначе 422), completed — цена работы
  updateBookingStatus: (
    bookingId: string,
    status: BookingStatus,
    extra?: { price?: number; travel_minutes?: number },
  ) =>
    request<Booking>(`/api/bookings/${bookingId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, ...extra }),
    }),
  // перед подтверждением: успевает ли мастер после предыдущей работы
  arrivalPreview: (bookingId: string, travelMinutes: number) =>
    request<ArrivalPreview>(
      `/api/bookings/${bookingId}/arrival?travel_minutes=${travelMinutes}`,
    ),
  getMyCities: () => request<MyCity[]>("/api/providers/me/cities"),
  updateMyCities: (cityIds: string[]) =>
    request<MyCity[]>("/api/providers/me/cities", {
      method: "PUT",
      body: JSON.stringify({ city_ids: cityIds }),
    }),
  // Этап 4 — one fresh GPS fix from lib/useLocationSharing.ts's foreground
  // watch. Fire-and-forget from the caller's point of view: the backend
  // stores it unconditionally (app/main.py's update_my_location), whether
  // or not share_location happens to be on right now.
  updateMyLocation: (lat: number, lng: number) =>
    request<{ ok: true }>("/api/providers/me/location", {
      method: "PUT",
      body: JSON.stringify({ lat, lng }),
    }),

  // FCM-токен нативного приложения (lib/native.ts). Мастер — по входу,
  // клиент — по ссылке «моя запись» (manage_token), отписка — при выходе.
  registerDeviceToken: (fcmToken: string, platform: "android" | "ios") =>
    request<{ ok: true }>("/api/push/device-token", {
      method: "PUT",
      body: JSON.stringify({ fcm_token: fcmToken, platform }),
    }),
  registerClientDeviceToken: (
    bookingId: string,
    token: string,
    fcmToken: string,
    platform: "android" | "ios",
  ) =>
    request<{ ok: true }>(
      `/api/my-booking/${bookingId}/device-token?token=${encodeURIComponent(token)}`,
      { method: "PUT", body: JSON.stringify({ fcm_token: fcmToken, platform }) },
    ),
  unregisterDeviceToken: (fcmToken: string) =>
    request<{ ok: true }>("/api/push/device-token/unregister", {
      method: "POST",
      body: JSON.stringify({ fcm_token: fcmToken }),
    }),

  // "Занят сейчас" — a general override, not tied to any specific booking
  // (see app/main.py's start_busy/update_busy_estimate/finish_busy). start
  // 409s if already busy; the estimate PATCH 409s if not busy yet; finish
  // 409s if not busy. All three return the same ProviderBusy shape.
  startBusy: () =>
    request<ProviderBusy>("/api/providers/me/busy/start", { method: "POST" }),
  // null explicitly clears a previously-set estimate back to open-ended —
  // same always-send-the-full-value shape as updateMySettings.
  updateBusyEstimate: (estimatedMinutes: number | null) =>
    request<ProviderBusy>("/api/providers/me/busy", {
      method: "PATCH",
      body: JSON.stringify({ estimated_minutes: estimatedMinutes }),
    }),
  finishBusy: () =>
    request<ProviderBusy>("/api/providers/me/busy/finish", { method: "POST" }),

  // "Мои рабочие часы" — see app/main.py's working-hours section.
  getMyWorkingHours: () =>
    request<WorkingHours>("/api/providers/me/working-hours"),
  // Replace semantics, matching the backend: pass the FULL desired weekly
  // template, not a delta — anything not listed here is gone.
  updateMyWorkingHours: (slots: WorkingHoursSlot[]) =>
    request<WorkingHours>("/api/providers/me/working-hours", {
      method: "PUT",
      body: JSON.stringify({ slots }),
    }),
  // Upsert by date — posting again for an already-overridden date replaces
  // it (see WorkingHoursExceptionUpsert in app/schemas.py).
  upsertWorkingHoursException: (
    date: string,
    payload: WorkingHoursExceptionUpsert,
  ) =>
    request<WorkingHoursException>(
      `/api/providers/me/working-hours/exceptions/${date}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    ),
  deleteWorkingHoursException: (date: string) =>
    request<{ ok: true }>(
      `/api/providers/me/working-hours/exceptions/${date}`,
      { method: "DELETE" },
    ),

  // Букси-style calendar — see CalendarData's docstring above.
  getMyCalendar: (dateFrom: string, dateTo: string) =>
    request<CalendarData>(
      `/api/providers/me/calendar?date_from=${dateFrom}&date_to=${dateTo}`,
    ),
  createManualBooking: (payload: ManualBookingPayload) =>
    request<Booking>("/api/providers/me/bookings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  // Drag-and-drop move/resize — both ends given explicitly, see
  // BookingRescheduleUpdate's docstring in app/schemas.py.
  rescheduleBooking: (bookingId: string, startAt: string, endAt: string) =>
    request<Booking>(`/api/bookings/${bookingId}/reschedule`, {
      method: "PATCH",
      body: JSON.stringify({ start_at: startAt, end_at: endAt }),
    }),
  createBlock: (payload: BlockPayload) =>
    request<CalendarBlock>("/api/providers/me/blocks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateBlock: (blockId: string, payload: BlockPayload) =>
    request<CalendarBlock>(`/api/providers/me/blocks/${blockId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteBlock: (blockId: string) =>
    request<{ ok: true }>(`/api/providers/me/blocks/${blockId}`, {
      method: "DELETE",
    }),

  // Admin panel — session cookie set by adminLogin(), same require_admin
  // gate as the pre-existing X-Admin-Secret scripts (app/main.py).
  adminLogin: async (password: string) => {
    const res = await request<{ ok: true; token?: string }>("/admin/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    setToken("admin", res.token);
    return res;
  },
  adminLogout: async () => {
    try {
      return await request<{ ok: true }>("/admin/logout", { method: "POST" });
    } finally {
      setToken("admin", null);
    }
  },
  adminMe: () => request<{ is_admin: true }>("/admin/me"),
  adminAnalytics: (from: string, to: string, providerId?: string) =>
    request<AdminAnalytics>(
      `/admin/analytics?date_from=${from}&date_to=${to}${
        providerId ? `&provider_id=${providerId}` : ""
      }`,
    ),
  listClients: () => request<ClientRow[]>("/api/providers/me/clients"),
  getClientCard: (phone: string) =>
    request<ClientCard>(
      `/api/providers/me/clients/card?phone=${encodeURIComponent(phone)}`,
    ),
  saveClientNote: (phone: string, note: string) =>
    request<{ ok: true }>("/api/providers/me/clients/note", {
      method: "PUT",
      body: JSON.stringify({ phone, note }),
    }),
  setClientBlacklist: (
    phone: string,
    blocked: boolean,
    reason?: BlockReason,
    comment?: string,
  ) =>
    request<{ ok: true }>("/api/providers/me/clients/blacklist", {
      method: "PUT",
      body: JSON.stringify({ phone, blocked, reason, comment }),
    }),
  adminAnalyticsOverview: (from: string, to: string, providerId?: string) =>
    request<AdminOverview>(
      `/admin/analytics/overview?date_from=${from}&date_to=${to}${
        providerId ? `&provider_id=${providerId}` : ""
      }`,
    ),
  adminListReviews: (providerId?: string) =>
    request<AdminReview[]>(
      `/admin/reviews${providerId ? `?provider_id=${providerId}` : ""}`,
    ),
  adminSetReviewHidden: (id: string, hidden: boolean) =>
    request<{ ok: true; hidden: boolean }>(`/admin/reviews/${id}/hidden`, {
      method: "POST",
      body: JSON.stringify({ hidden }),
    }),
  listMasters: () => request<AdminMaster[]>("/admin/masters"),
  adminListCities: () => request<AdminCity[]>("/admin/cities"),
  adminCreateCity: (body: { slug: string; name_pl: string; name_en: string }) =>
    request<AdminCity>("/admin/cities", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUpdateCity: (
    cityId: string,
    body: Partial<Pick<AdminCity, "name_pl" | "name_en" | "is_active" | "sort_order">>,
  ) =>
    request<AdminCity>(`/admin/cities/${cityId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  setMasterCities: (masterUserId: string, cityIds: string[]) =>
    request<AdminMaster>(`/admin/masters/${masterUserId}/cities`, {
      method: "PUT",
      body: JSON.stringify({ city_ids: cityIds }),
    }),
  createMaster: (payload: CreateMasterPayload) =>
    request<{ provider_id: string; master_user_id: string }>("/admin/masters", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createTelegramLink: (masterUserId: string) =>
    request<TelegramLink>(`/admin/masters/${masterUserId}/telegram-link`, {
      method: "POST",
    }),
  // Manual stand-in for the not-yet-built reviews system — see
  // Provider.rating's docstring in app/models.py. null clears it back to
  // "no rating", same always-send-the-full-value shape as everywhere else.
  updateMasterRating: (
    masterUserId: string,
    rating: number | null,
    ratingCount: number,
  ) =>
    request<AdminMaster>(`/admin/masters/${masterUserId}`, {
      method: "PATCH",
      body: JSON.stringify({ rating, rating_count: ratingCount }),
    }),
  // Sends only the phone, so the rating stays as it is; null clears it.
  updateMasterPhone: (masterUserId: string, phone: string | null) =>
    request<AdminMaster>(`/admin/masters/${masterUserId}`, {
      method: "PATCH",
      body: JSON.stringify({ phone }),
    }),
  // 409 when the master has bookings — see app/main.py::delete_master's
  // docstring for why that's checked instead of a raw cascade.
  deleteMaster: (masterUserId: string) =>
    request<{ ok: true }>(`/admin/masters/${masterUserId}`, {
      method: "DELETE",
    }),

  // Отзывы (Этап 3) — публичные, верификация токеном из SMS-ссылки, см.
  // app/main.py's _issue_review_invite/get_review_invite/submit_review.
  // lang — название услуги на языке страницы (не внутреннее русское)
  getReviewInvite: (bookingId: string, token: string, lang: string) =>
    request<ReviewInvite>(
      `/api/reviews/invite/${bookingId}?token=${encodeURIComponent(token)}&lang=${encodeURIComponent(lang)}`,
    ),
  // «Работа выполнена?» — тот же токен, что у отзыва (app/main.py confirm_job_done)
  confirmJobDone: (bookingId: string, payload: { token: string; ok: boolean; problem?: string | null }, lang: string) =>
    request<ReviewInvite>(`/api/reviews/invite/${bookingId}/confirm?lang=${encodeURIComponent(lang)}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  // ссылка на заказы — SMS на введённый номер, ответ всегда одинаковый
  sendMyBookingsLink: (phone: string) =>
    request<{ ok: boolean }>(`/api/my-bookings/link`, {
      method: "POST",
      body: JSON.stringify({ phone }),
    }),
  submitReview: (bookingId: string, payload: ReviewSubmitPayload) =>
    request<Review>(`/api/reviews/invite/${bookingId}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  // «Моя запись» — публичная страница клиента по ссылке из SMS (manage_token).
  // lang везде — название услуги на языке страницы
  getMyBooking: (id: string, token: string, lang: string) =>
    request<MyBooking>(
      `/api/my-booking/${id}?token=${encodeURIComponent(token)}&lang=${encodeURIComponent(lang)}`,
    ),
  cancelMyBooking: (id: string, token: string, lang: string) =>
    request<MyBooking>(
      `/api/my-booking/${id}/cancel?token=${encodeURIComponent(token)}&lang=${encodeURIComponent(lang)}`,
      { method: "POST" },
    ),
  rescheduleMyBooking: (id: string, token: string, startAt: string, lang: string) =>
    request<MyBooking>(`/api/my-booking/${id}/reschedule?lang=${encodeURIComponent(lang)}`, {
      method: "POST",
      body: JSON.stringify({ token, start_at: startAt }),
    }),
  myBookingSlots: (id: string, token: string, from: string, to: string) =>
    request<Slot[]>(
      `/api/my-booking/${id}/slots?token=${encodeURIComponent(token)}&date_from=${from}&date_to=${to}`,
    ),
  // Заказы, чьи ссылки (id + токен) лежат на этом устройстве. По номеру
  // телефона чужие заказы не находятся; токены идут в теле, не в адресе.
  myBookingsHistory: (bookings: { id: string; token: string }[], lang: string) =>
    request<MyBookingHistoryItem[]>(`/api/my-bookings/history?lang=${encodeURIComponent(lang)}`, {
      method: "POST",
      body: JSON.stringify({ bookings }),
    }),
  // «Забыть меня»: удаляет заказы, чьи ссылки лежат на этом устройстве.
  forgetMyBookings: (bookings: { id: string; token: string }[]) =>
    request<{ deleted: number }>("/api/my-bookings/forget", {
      method: "POST",
      body: JSON.stringify({ bookings }),
    }),
  listProviderReviews: (providerId: string) =>
    request<Review[]>(`/api/providers/${providerId}/reviews`),
};
