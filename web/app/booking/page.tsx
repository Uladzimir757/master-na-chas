"use client";

/**
 * «Моя запись» — публичная страница по ссылке из SMS клиенту
 * (/booking/?id=…&token=…, query-параметры — тот же статический экспорт, что
 * и у /review/). Здесь клиент видит запись, может отменить или перенести её
 * (пока не закрылось окно, см. CLIENT_CHANGE_MIN_HOURS на бэкенде), видит
 * живую точку мастера по пути и историю своих прошлых заказов.
 */

import { rememberBooking, savedBookings } from "@/lib/myBookings";
import VoiceButton, { appendDictation } from "@/components/VoiceButton";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  api,
  ApiError,
  type MyBooking,
  type MyBookingHistoryItem,
  type Slot,
} from "@/lib/api";
import { toDateParam, addDays } from "@/lib/format";
import { registerNativePush } from "@/lib/native";
import { useLocale } from "@/lib/LocaleContext";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ForgetMeBlock from "@/components/ForgetMeBlock";
import ProviderMap from "@/components/ProviderMap";
import { backButtonClass, Card, Centered, CompactButton, inputClass } from "@/components/ui";

const SLOT_DAYS = 7;
const POLL_MS = 30_000;

export default function MyBookingPage() {
  const { t, ready, locale } = useLocale();
  const [id, setId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [booking, setBooking] = useState<MyBooking | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [history, setHistory] = useState<MyBookingHistoryItem[]>([]);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<Slot | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // «обновлено N мин назад» — время тикает вместе с опросом, а не читается
  // из Date.now() прямо при рендере (react-hooks/purity)
  const [now, setNow] = useState(() => Date.now());

  const tag = locale === "pl" ? "pl-PL" : "en-GB";
  const fmt = (iso: string) =>
    new Intl.DateTimeFormat(tag, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Warsaw",
    }).format(new Date(iso));
  const fmtTime = (iso: string) =>
    new Intl.DateTimeFormat(tag, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Warsaw",
    }).format(new Date(iso));

  // расчётный приезд с учётом предыдущей работы мастера (сервер сверил
  // время доезда с его календарём)
  const arrivalAt = booking ? (booking.expected_arrival_at ?? booking.start_at) : "";
  // Where the job stands right now (tester 15.11.2026: at 11:32 the page
  // still said «the master will be at yours at 11:00, leaves at 10:30»).
  const isActive = booking?.status === "pending" || booking?.status === "confirmed";
  const startMs = booking ? new Date(booking.start_at).getTime() : 0;
  const endMs = booking ? new Date(booking.end_at).getTime() : 0;
  const jobInProgress = isActive && now >= startMs && now < endMs;
  const jobTimeOver = isActive && now >= endMs;
  const lateMinutes = booking
    ? Math.round((new Date(arrivalAt).getTime() - new Date(booking.start_at).getTime()) / 60_000)
    : 0;

  const load = useCallback(async (bid: string, tok: string) => {
    try {
      setBooking(await api.getMyBooking(bid, tok, locale));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [locale]);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const bid = p.get("id");
    const tok = p.get("token");
    let timer: ReturnType<typeof setInterval> | undefined;
    // setState внутри async-IIFE — как в LocaleContext/WorkingHoursEditor
    // (react-hooks/set-state-in-effect режет прямые вызовы в теле эффекта)
    (async () => {
      setId(bid);
      setToken(tok);
      if (!bid || !tok) {
        setLoadFailed(true);
        return;
      }
      void load(bid, tok);
      // запомнить на устройстве — кнопка «Где мой мастер?» на главной
      rememberBooking(bid, tok);
      // В приложении — пуши об этой и следующих записях на этот телефон
      // (no-op в браузере; неверная ссылка просто отклоняется сервером).
      void registerNativePush({ kind: "client", bookingId: bid, token: tok });
      api
        .myBookingsHistory(savedBookings(), locale)
        .then(setHistory)
        .catch(() => setHistory([]));
      // живая точка мастера обновляется раз в полминуты
      timer = setInterval(() => {
        setNow(Date.now());
        void load(bid, tok);
      }, POLL_MS);
    })();
    return () => clearInterval(timer);
    // locale: смена языка перезагружает названия услуг на новом языке
  }, [load, locale]);

  const startPicking = async () => {
    if (!id || !token) return;
    setPicking(true);
    setChosen(null);
    setError(null);
    try {
      const today = new Date();
      setSlots(
        await api.myBookingSlots(
          id,
          token,
          toDateParam(today),
          toDateParam(addDays(today, SLOT_DAYS)),
        ),
      );
    } catch {
      setSlots([]);
    }
  };

  // «Zmień termin» с главной (MyBookingCard) — сразу открыть выбор слота
  const autoPicked = useRef(false);
  useEffect(() => {
    if (autoPicked.current || !booking?.can_change) return;
    if (new URLSearchParams(window.location.search).get("do") !== "reschedule") return;
    autoPicked.current = true;
    (async () => {
      await startPicking();
    })();
    // startPicking читает id/token, которые уже выставлены к этому моменту
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking]);

  const slotsByDay = useMemo(() => {
    const out = new Map<string, Slot[]>();
    for (const s of slots ?? []) {
      const day = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Warsaw",
      }).format(new Date(s.start_at));
      out.set(day, [...(out.get(day) ?? []), s]);
    }
    return Array.from(out.entries());
  }, [slots]);

  const run = async (fn: () => Promise<MyBooking>, okMsg: string) => {
    setBusy(true);
    setError(null);
    try {
      setBooking(await fn());
      setMessage(okMsg);
      setPicking(false);
    } catch {
      setError(t.myBookingActionError);
    } finally {
      setBusy(false);
    }
  };

  const minutesAgo = (iso: string) =>
    Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));

  return (
    <main className="theme-warm flex min-h-screen flex-col items-center gap-4 px-0 py-6 sm:px-4 sm:py-10">
      <div className="flex w-full max-w-md items-center justify-between gap-3 px-3">
        {ready ? (
          <Link href="/" className={backButtonClass}>
            {t.backToBooking}
          </Link>
        ) : (
          <span />
        )}
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-md">
        <Card surface>
          {!ready && <Centered>{""}</Centered>}
          {ready && loadFailed && <Centered>{t.myBookingLoadError}</Centered>}
          {ready && !loadFailed && !booking && <Centered>{t.loading}</Centered>}
          {ready && booking && (
            <div className="flex flex-col gap-4">
              <h1 className="text-lg font-bold">{t.myBookingTitle}</h1>
              <div>
                <div className="text-xl font-bold">{booking.service_name}</div>
                <div className="mt-1 text-base font-medium text-ink">
                  {booking.provider_name} · {fmt(booking.start_at)}–
                  {fmtTime(booking.end_at)}
                </div>
                {booking.provider_phone && (
                  <div className="mt-1 text-sm">
                    {t.masterPhone}:{" "}
                    <a
                      className="font-semibold text-accent underline"
                      href={`tel:${booking.provider_phone}`}
                    >
                      {booking.provider_phone}
                    </a>
                  </div>
                )}
                <span className="mt-2 inline-block rounded-full bg-bg px-3 py-1 text-sm font-medium">
                  {t.bookingStatusLabel[booking.status] ?? booking.status}
                </span>
                {jobInProgress && (
                  <p className="mt-2 text-base font-medium text-ink" role="status">
                    {t.myBookingInProgress}
                  </p>
                )}
                {jobTimeOver && (
                  <p className="mt-2 text-base text-ink" role="status">
                    {t.myBookingTimeOver}
                  </p>
                )}
                {booking.status === "confirmed" && booking.travel_minutes && !jobInProgress && !jobTimeOver && (
                  <p className="mt-2 text-base text-ink">
                    {t.myBookingTravel(
                      booking.travel_minutes,
                      fmtTime(arrivalAt),
                      fmtTime(
                        new Date(
                          new Date(arrivalAt).getTime() -
                            booking.travel_minutes * 60_000,
                        ).toISOString(),
                      ),
                    )}
                    {lateMinutes > 0 && <> {t.myBookingLate(lateMinutes)}</>}
                  </p>
                )}
                {(booking.status === "pending" ||
                  booking.status === "confirmed") &&
                  !booking.location &&
                  booking.tracking_from &&
                  now < new Date(booking.tracking_from).getTime() && (
                    <p className="mt-2 text-base text-ink">
                      {t.myBookingTrackingSoon(fmt(booking.tracking_from))}
                    </p>
                  )}
              </div>

              {booking.status === "cancelled" &&
                booking.cancel_reason === "provider_timeout" && (
                  <p className="text-sm">{t.myBookingTimedOut}</p>
                )}

              {/* Tracking window open but no point: the master isn't sharing
                  (or the phone lost GPS) — say so instead of an empty page. */}
              {isActive &&
                !booking.location &&
                booking.tracking_from &&
                now >= new Date(booking.tracking_from).getTime() &&
                now < endMs && (
                  <p className="rounded-xl border border-line bg-bg p-3 text-base text-ink">
                    {t.myBookingNoLocation}
                    {booking.provider_phone && (
                      <>
                        {" "}
                        <a
                          className="font-semibold text-accent underline"
                          href={`tel:${booking.provider_phone}`}
                        >
                          {t.myBookingCallMaster}
                        </a>
                      </>
                    )}
                  </p>
                )}

              {booking.location && (
                <div>
                  <p className="mb-1.5 text-sm font-medium">
                    {t.myBookingMasterOnWay}
                  </p>
                  <ProviderMap
                    lat={booking.location.lat}
                    lng={booking.location.lng}
                  />
                  <p className="mt-1 text-xs text-ink-2">
                    {minutesAgo(booking.location.updated_at) < 1
                      ? t.masterLocationJustNow
                      : t.masterLocationMinutesAgo(
                          minutesAgo(booking.location.updated_at),
                        )}
                  </p>
                </div>
              )}

              {message && <p className="text-sm text-accent-2">{message}</p>}
              {error && <p className="text-sm text-danger">{error}</p>}

              {booking.status === "completed" && id && (
                <JobDoneBlock
                  bookingId={id}
                  reviewToken={booking.review_token ?? null}
                  answer={booking.client_confirmation ?? null}
                  reviewed={booking.reviewed ?? false}
                />
              )}

              {/* Отменённая/прошедшая запись — не тупик: сразу записаться снова. */}
              {(booking.status === "cancelled" ||
                booking.status === "completed" ||
                booking.status === "no_show") && (
                <Link
                  href="/"
                  className="inline-flex min-h-12 items-center justify-center self-start rounded-full bg-accent px-6 py-2 text-base font-semibold text-on-accent transition hover:bg-accent-2"
                >
                  {booking.cancel_reason === "provider_timeout"
                    ? t.bookAnotherMaster
                    : t.bookAgain}
                </Link>
              )}

              {booking.can_change && !picking && (
                <>
                  <p className="text-sm text-ink-2">
                    {t.myBookingTooLate} {fmt(booking.change_deadline)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <CompactButton disabled={busy} onClick={startPicking}>
                      {t.myBookingRescheduleButton}
                    </CompactButton>
                    <CompactButton
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        id &&
                        token &&
                        run(
                          () => api.cancelMyBooking(id, token, locale),
                          t.myBookingCancelled,
                        )
                      }
                    >
                      {t.myBookingCancelButton}
                    </CompactButton>
                  </div>
                </>
              )}
              {!booking.can_change &&
                (booking.status === "pending" ||
                  booking.status === "confirmed") && (
                  <p className="text-base text-ink">
                    {t.myBookingTooLateCall}
                  </p>
                )}

              {picking && (
                <div>
                  <p className="mb-2 text-sm font-medium">
                    {t.myBookingPickNewTime}
                  </p>
                  {slots === null && (
                    <p className="text-sm text-ink-2">{t.loading}</p>
                  )}
                  {slots !== null && slotsByDay.length === 0 && (
                    <p className="text-sm text-ink-2">{t.myBookingNoSlots}</p>
                  )}
                  <div className="flex max-h-72 flex-col gap-3 overflow-y-auto">
                    {slotsByDay.map(([day, list]) => (
                      <div key={day}>
                        <div className="mb-1 text-xs capitalize text-ink-2">
                          {new Intl.DateTimeFormat(tag, {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                            timeZone: "Europe/Warsaw",
                          }).format(new Date(list[0].start_at))}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {list.map((s) => (
                            <button
                              key={s.start_at}
                              type="button"
                              onClick={() => setChosen(s)}
                              className={`rounded-md border px-3 py-1.5 text-sm ${
                                chosen?.start_at === s.start_at
                                  ? "border-accent bg-accent text-on-accent"
                                  : "border-line hover:border-accent"
                              }`}
                            >
                              {fmtTime(s.start_at)}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {chosen && (
                    <div className="mt-3">
                      <CompactButton
                        disabled={busy}
                        onClick={() =>
                          id &&
                          token &&
                          run(
                            () =>
                              api.rescheduleMyBooking(
                                id,
                                token,
                                chosen.start_at,
                                locale,
                              ),
                            t.myBookingMoved,
                          )
                        }
                      >
                        {t.myBookingConfirmMove}
                      </CompactButton>
                    </div>
                  )}
                </div>
              )}

              <div className="border-t border-line pt-3">
                <h2 className="mb-1 text-base font-bold">
                  {t.myBookingHistoryTitle}
                </h2>
                {history.length <= 1 ? (
                  <p className="text-sm text-ink-2">
                    {t.myBookingHistoryEmpty}
                  </p>
                ) : (
                  // One booking per row, top to bottom: a two-column row
                  // squeezed long service names into 4 lines (14.11.2026).
                  <ul className="flex flex-col divide-y divide-line">
                    {history
                      .filter((h) => h.id !== booking.id)
                      .map((h) => (
                        <li key={h.id} className="py-2.5">
                          <div className="text-base font-semibold">
                            {h.service_name}
                          </div>
                          <div className="mt-0.5 text-base text-ink-2">
                            {h.provider_name} · {fmt(h.start_at)}
                            {h.price
                              ? ` · ${Number(h.price).toFixed(0)} zł`
                              : ""}
                          </div>
                          <span className="mt-1 inline-block rounded-full bg-bg px-2.5 py-0.5 text-sm">
                            {t.bookingStatusLabel[h.status] ?? h.status}
                          </span>
                        </li>
                      ))}
                  </ul>
                )}
              </div>

              <ForgetMeBlock currentBooking={id && token ? { id, token } : undefined} />
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}


// Выполненный заказ прямо на странице клиента (тестер 15.11.2026: у клиента
// не было кнопки, а SMS со ссылкой пока не уходят): «работа выполнена?» —
// подтвердить или сообщить о проблеме, затем «Oceń mistrza».
function JobDoneBlock({
  bookingId,
  reviewToken,
  answer: initialAnswer,
  reviewed,
}: {
  bookingId: string;
  reviewToken: string | null;
  answer: "confirmed" | "problem" | null;
  reviewed: boolean;
}) {
  const { t, locale } = useLocale();
  const [answer, setAnswer] = useState(initialAnswer);
  const [problemOpen, setProblemOpen] = useState(false);
  const [problemText, setProblemText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (reviewed) {
    return <p className="rounded-xl border border-line bg-bg p-3 text-base">{t.reviewThankYou}</p>;
  }
  if (!reviewToken) return null;

  const send = async (ok: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.confirmJobDone(
        bookingId,
        { token: reviewToken, ok, problem: ok ? null : problemText.trim() || null },
        locale,
      );
      setAnswer(res.client_confirmation ?? (ok ? "confirmed" : "problem"));
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setAnswer(ok ? "confirmed" : "problem");
      else setError(t.jobAnswerError);
    } finally {
      setBusy(false);
    }
  };

  const reviewHref = `/review/?booking_id=${bookingId}&token=${encodeURIComponent(reviewToken)}`;

  return (
    <section
      aria-labelledby="job-done-title"
      className="flex flex-col gap-3 rounded-2xl border border-accent/40 bg-accent/5 p-4"
    >
      {answer === null ? (
        <>
          <h2 id="job-done-title" className="text-lg font-bold">
            {t.jobDoneQuestion}
          </h2>
          {!problemOpen ? (
            <div className="flex flex-wrap gap-2">
              <CompactButton disabled={busy} onClick={() => void send(true)}>
                {t.jobDoneConfirm}
              </CompactButton>
              <CompactButton variant="secondary" disabled={busy} onClick={() => setProblemOpen(true)}>
                {t.jobDoneProblem}
              </CompactButton>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-start gap-2">
                <textarea
                  className={`${inputClass} flex-1`}
                  rows={3}
                  placeholder={t.jobProblemPlaceholder}
                  value={problemText}
                  onChange={(e) => setProblemText(e.target.value)}
                  maxLength={2000}
                />
                <VoiceButton onText={(x) => setProblemText((v) => appendDictation(v, x).slice(0, 2000))} />
              </div>
              <div className="flex flex-wrap gap-2">
                <CompactButton disabled={busy} onClick={() => void send(false)}>
                  {t.jobProblemSend}
                </CompactButton>
                <CompactButton variant="secondary" disabled={busy} onClick={() => setProblemOpen(false)}>
                  {t.travelBack}
                </CompactButton>
              </div>
            </div>
          )}
          {error && <p className="text-sm text-danger">{error}</p>}
        </>
      ) : (
        <>
          <h2 id="job-done-title" className="text-lg font-bold">
            {answer === "problem" ? t.jobProblemSent : t.rateMasterTitle}
          </h2>
          <Link
            href={reviewHref}
            className="inline-flex min-h-12 items-center justify-center self-start rounded-full bg-accent px-6 py-2 text-base font-semibold text-on-accent transition hover:bg-accent-2"
          >
            {t.rateMasterButton}
          </Link>
        </>
      )}
    </section>
  );
}
