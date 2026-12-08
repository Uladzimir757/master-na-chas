-- Пуши клиенту — по заказу, а не по номеру телефона.
--
-- Дыра: POST /api/bookings принимает любой номер, а PUT /api/my-booking/{id}/
-- device-token записывал FCM-токен на номер заказа. Оформив заказ на чужой
-- номер, можно было подписать свой телефон на пуши этого человека (со ссылками
-- на его заказы). Теперь устройство привязывается к заказу, чей токен оно
-- предъявило, и пуш о заказе идёт только на такие устройства.
--
-- Старые строки device_push_token без связей остаются: им по-прежнему шлём по
-- номеру, пока приложение не перерегистрируется (оно делает это при открытии
-- страницы заказа). Применять к боевой базе — только с согласия владельца.
-- Идемпотентно.
CREATE TABLE IF NOT EXISTS device_push_booking (
    device_id   uuid NOT NULL REFERENCES device_push_token(id) ON DELETE CASCADE,
    booking_id  uuid NOT NULL REFERENCES booking(id) ON DELETE CASCADE,
    PRIMARY KEY (device_id, booking_id)
);

CREATE INDEX IF NOT EXISTS idx_device_push_booking_booking ON device_push_booking (booking_id);
