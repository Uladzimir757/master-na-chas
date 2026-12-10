-- Лицензии, страховка и сертификаты мастера в профиле (10.12.2026): список
-- {kind, title, issuer?, valid_until?} со слов мастера, платформа не проверяет.
-- Идемпотентно.
ALTER TABLE provider ADD COLUMN IF NOT EXISTS credentials jsonb;
