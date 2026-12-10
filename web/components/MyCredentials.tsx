"use client";

/**
 * Лицензии, страховка и сертификаты в настройках кабинета (10.12.2026).
 * Рекомендация к заполнению профиля, необязательно: список записей
 * (тип + название, кем выдано, действует до), без файлов. Клиент видит их в
 * профиле мастера (components/MasterProfile.tsx) с пометкой «указано мастером,
 * платформа не проверяет». Явная кнопка «Zapisz».
 */

import { useEffect, useState } from "react";
import { api, type Credential, type CredentialKind } from "@/lib/api";
import { useLocale } from "@/lib/LocaleContext";
import { CompactButton, inputClass } from "@/components/ui";

const MAX_ITEMS = 10;

export default function MyCredentials() {
  const { t } = useLocale();
  const [items, setItems] = useState<Credential[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api
      .getMySettings()
      .then((s) => setItems(s.credentials ?? []))
      .catch(() => setItems([]));
  }, []);

  if (items === null) return null;

  const kindLabel: Record<CredentialKind, string> = {
    license: t.myCredKindLicense,
    insurance: t.myCredKindInsurance,
    certificate: t.myCredKindCertificate,
  };

  const change = (i: number, patch: Partial<Credential>) => {
    setMessage(null);
    setItems(items.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  };

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const clean = items
        .map((c) => ({
          kind: c.kind,
          title: c.title.trim(),
          issuer: c.issuer?.trim() || null,
          valid_until: c.valid_until || null,
        }))
        .filter((c) => c.title);
      const s = await api.updateMyCredentials(clean);
      setItems(s.credentials ?? []);
      setMessage({ ok: true, text: t.myPhoneSaved });
    } catch {
      setMessage({ ok: false, text: t.jobAnswerError });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 className="mb-1 text-sm font-medium text-ink-2">{t.myCredTitle}</h2>
      <p className="mb-2 text-sm text-ink-2">{t.myCredHint}</p>
      {items.length === 0 && <p className="mb-2 text-sm font-medium text-ink">{t.myCredNudge}</p>}
      <ul className="mb-2 space-y-3">
        {items.map((c, i) => (
          <li key={i} className="rounded-lg border border-line p-3">
            <div className="mb-2 flex gap-2">
              <select
                className={`${inputClass} flex-1`}
                value={c.kind}
                disabled={busy}
                aria-label={t.myCredTitle}
                onChange={(e) => change(i, { kind: e.target.value as CredentialKind })}
              >
                {(Object.keys(kindLabel) as CredentialKind[]).map((k) => (
                  <option key={k} value={k}>
                    {kindLabel[k]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="px-2 text-lg text-ink-2"
                aria-label={t.myCredRemove}
                disabled={busy}
                onClick={() => {
                  setMessage(null);
                  setItems(items.filter((_, j) => j !== i));
                }}
              >
                ✕
              </button>
            </div>
            <input
              className={`${inputClass} mb-2`}
              maxLength={100}
              placeholder={t.myCredNamePlaceholder}
              value={c.title}
              disabled={busy}
              onChange={(e) => change(i, { title: e.target.value })}
            />
            <input
              className={`${inputClass} mb-2`}
              maxLength={100}
              placeholder={t.myCredIssuerPlaceholder}
              value={c.issuer ?? ""}
              disabled={busy}
              onChange={(e) => change(i, { issuer: e.target.value })}
            />
            <label className="block text-xs text-ink-2">
              {t.myCredValidUntil}
              <input
                type="month"
                className={`${inputClass} mt-1`}
                value={c.valid_until ?? ""}
                disabled={busy}
                onChange={(e) => change(i, { valid_until: e.target.value || null })}
              />
            </label>
          </li>
        ))}
      </ul>
      <div className="mb-2 flex items-center gap-3">
        <CompactButton
          type="button"
          disabled={busy || items.length >= MAX_ITEMS}
          onClick={() => {
            setMessage(null);
            setItems([...items, { kind: "license", title: "" }]);
          }}
        >
          {t.myCredAdd}
        </CompactButton>
        {items.length >= MAX_ITEMS && <span className="text-xs text-ink-2">{t.myCredMax}</span>}
      </div>
      <p className="mb-3 text-xs text-ink-2">{t.myCredDisclaimer}</p>
      <div className="flex items-center gap-3">
        <CompactButton type="button" disabled={busy} onClick={save}>
          {t.settingsSave}
        </CompactButton>
        {message && (
          <span className={`text-sm ${message.ok ? "text-ink-2" : "text-danger"}`}>{message.text}</span>
        )}
      </div>
    </div>
  );
}
