"use client";

/**
 * «Забыть меня» (RODO ст. 17) на странице «моя запись». Предупреждение о
 * необратимости и одно подтверждение. Удаляются заказы, чьи ссылки лежат на
 * этом устройстве; затем устройство очищается. Заказы без ссылки на
 * устройстве удаляет суперадмин после проверки личности.
 */

import { useState } from "react";
import { api } from "@/lib/api";
import { useLocale } from "@/lib/LocaleContext";
import { CompactButton } from "@/components/ui";
import { forgetEverythingOnDevice, savedBookings } from "@/lib/myBookings";

export default function ForgetMeBlock({
  currentBooking,
  onDone,
}: {
  currentBooking?: { id: string; token: string };
  /** вызывается после удаления: родитель убирает показанный список */
  onDone?: () => void;
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  const run = async () => {
    setBusy(true);
    setError(false);
    try {
      const refs = [...savedBookings()];
      if (currentBooking && !refs.some((b) => b.id === currentBooking.id)) refs.push(currentBooking);
      if (refs.length > 0) await api.forgetMyBookings(refs);
      forgetEverythingOnDevice();
      setDone(true);
      onDone?.();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <p role="status" className="border-t border-line pt-3 text-sm text-ink-2">
        {t.forgetMeDone}
      </p>
    );
  }

  return (
    <div className="border-t border-line pt-3">
      {!open ? (
        <CompactButton
          variant="secondary"
          className="!border-danger !text-danger"
          onClick={() => setOpen(true)}
        >
          {t.forgetMeButton}
        </CompactButton>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-2">{t.forgetMeWarning}</p>
          <div className="flex flex-wrap gap-2">
            <CompactButton className="!bg-danger" disabled={busy} onClick={() => void run()}>
              {t.forgetMeConfirm}
            </CompactButton>
            <CompactButton variant="secondary" disabled={busy} onClick={() => setOpen(false)}>
              {t.forgetMeCancel}
            </CompactButton>
          </div>
          {error && <p className="text-sm text-danger">{t.forgetMeError}</p>}
        </div>
      )}
    </div>
  );
}
