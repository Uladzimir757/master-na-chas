-- «Забыть меня» (RODO ст. 17): таблицы для обезличенных заказов и журнала.
--
-- anonymous_order: то, что остаётся от заказа после удаления клиента. Нет
-- ни имени, ни телефона, ни описания, ни ссылки на booking/client. token —
-- новая случайная строка (secrets.token_urlsafe), не вычисляется из старого
-- id и нигде не сопоставлена с ним. Дата огрублена до месяца (мастеров мало:
-- точное время + сумма однозначно указывают на человека), город — название
-- текстом, без связи с клиентом. created_at сознательно нет.
-- provider_id при удалении мастера обнуляется: заказ остаётся в истории.
--
-- deletion_replay: список старых id удалённых заказов для повторного удаления
-- после восстановления базы из резервной копии. Не связан с token. Строка
-- живёт до keep_until (дата удаления + срок хранения резервных копий) и потом
-- удаляется. ВАЖНО: восстановление копии откатит и эту таблицу, поэтому
-- настоящий список должен храниться вне базы (см. docs, шаг 10); эта таблица
-- — рабочий экземпляр, из которого его выгружают.
--
-- deletion_log: журнал «что и когда удалено» без персональных данных: месяц,
-- вид (client | master), сколько заказов обезличено.
--
-- Применять к боевой базе — только с согласия владельца. Идемпотентно.
CREATE TABLE IF NOT EXISTS anonymous_order (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token            text NOT NULL UNIQUE,
    tenant_id        uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
    provider_id      uuid REFERENCES provider(id) ON DELETE SET NULL,
    service_id       uuid REFERENCES service(id) ON DELETE SET NULL,
    service_category text,
    duration_minutes int,
    city_name        text,
    month            date NOT NULL CHECK (month = date_trunc('month', month)::date),
    status           booking_status NOT NULL,
    price            numeric(10,2),
    cancel_reason    text          -- только 'provider_timeout' (метрика мастера), иначе NULL
);

CREATE INDEX IF NOT EXISTS idx_anonymous_order_provider ON anonymous_order (provider_id, month);

CREATE TABLE IF NOT EXISTS deletion_replay (
    booking_id  uuid PRIMARY KEY,
    keep_until  date NOT NULL
);

CREATE TABLE IF NOT EXISTS deletion_log (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    month       date NOT NULL CHECK (month = date_trunc('month', month)::date),
    kind        text NOT NULL CHECK (kind IN ('client', 'master')),
    orders      int NOT NULL DEFAULT 0
);

-- Отзыв после удаления клиента остаётся только оценкой: имя, текст и фото
-- стираются, связь с заказом обрывается (booking_id обнуляется). UNIQUE
-- допускает несколько NULL.
ALTER TABLE review ALTER COLUMN booking_id DROP NOT NULL;
ALTER TABLE review DROP CONSTRAINT IF EXISTS review_booking_id_fkey;
ALTER TABLE review ADD CONSTRAINT review_booking_id_fkey
    FOREIGN KEY (booking_id) REFERENCES booking(id) ON DELETE SET NULL;
