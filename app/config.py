"""
Settings — everything that's genuinely platform-level configuration (secrets,
connection strings, one bot token for the whole project) lives here, loaded
from env vars. Per-master data (telegram_chat_id, push subscriptions) is
explicitly NOT here — see docs/mvp-task.md #5, "никакого хардкода".
"""

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    DATABASE_URL: str = "postgresql+asyncpg://postgres@localhost/master_na_chas"

    SESSION_SECRET: str = "change-me-in-prod"  # itsdangerous signing key for the session cookie
    ADMIN_SECRET: str = "change-me-in-prod"  # shared secret for /admin/* — you're the only superadmin
    # POST /internal/tick (app/confirm_timer.py): напоминания мастеру о
    # неподтверждённом заказе. Render free tier засыпает, поэтому тик раз в
    # минуту дёргает внешний пингер с заголовком X-Tick-Secret. Пусто = тик
    # выключен (403).
    TICK_SECRET: str = ""
    # GET /api/dispatcher/masters отдаёт телефоны мастеров — только диспетчеру
    # (zlecai), с заголовком `Authorization: Bearer <ключ>`. Тот же ключ у
    # zlecai-api в env OWN_MASTERS_API_KEY. Пусто = эндпоинт закрыт (401).
    OWN_MASTERS_API_KEY: str = ""
    # Без тика таймер подтверждения прогоняется попутно после обычных
    # запросов, не чаще раза в столько секунд (app/main.py
    # _maybe_sweep_confirm_timer). 0 = выключено.
    CONFIRM_SWEEP_SECONDS: int = 30

    # The master's login cookie (app/main.py's SessionMiddleware). Local dev
    # keeps the browser default (Lax, not Secure) because `npm run dev`'s
    # frontend and `uvicorn`'s backend share the hostname "localhost" (only
    # the port differs), which browsers treat as the same site — Lax cookies
    # are sent on same-site fetches just fine.
    #
    # Production is NOT the same site: the frontend and API are two separate
    # *.onrender.com services, i.e. two different sites for cookie purposes
    # (different subdomain, and onrender.com itself is the kind of shared
    # hosting domain browsers refuse to treat as one registrable domain — the
    # same reason *.github.io or *.vercel.app apps are cookie-isolated from
    # each other). A Lax cookie set by the API in response to the frontend's
    # login fetch() would never be sent back on the frontend's later fetch()
    # calls — logins would silently "succeed" and then look logged-out on
    # the very next request. SESSION_COOKIE_SAME_SITE=none (with ...HTTPS_ONLY
    # forced on alongside it — see the validator below, browsers drop
    # SameSite=None cookies outright if they aren't also Secure) is what the
    # Render env vars for master-na-chas-api must set; both onrender.com
    # services are HTTPS-only so Secure is never a problem there.
    SESSION_COOKIE_SAME_SITE: str = "lax"
    SESSION_COOKIE_HTTPS_ONLY: bool = False

    @model_validator(mode="after")
    def _validate_session_cookie_config(self) -> "Settings":
        if self.SESSION_COOKIE_SAME_SITE == "none" and not self.SESSION_COOKIE_HTTPS_ONLY:
            raise ValueError(
                "SESSION_COOKIE_SAME_SITE=none requires SESSION_COOKIE_HTTPS_ONLY=true — "
                "browsers silently drop SameSite=None cookies that aren't also Secure, which "
                "would otherwise fail exactly the way this setting exists to prevent."
            )
        if self.SESSION_COOKIE_HTTPS_ONLY and "change-me-in-prod" in (self.ADMIN_SECRET, self.SESSION_SECRET):
            import logging

            logging.getLogger(__name__).critical(
                "ADMIN_SECRET/SESSION_SECRET still have the default value on an HTTPS deployment — "
                "anyone can open /admin. Set real secrets in the environment."
            )
        return self

    # Telegram — one bot for the whole platform. chat_id per master lives in
    # master_user.telegram_chat_id (DB), filled via the /telegram/webhook
    # deep-link handshake, never here.
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_BOT_USERNAME: str = ""  # for building the t.me/<username>?start=<token> deep link

    # Web Push — VAPID keypair for the whole platform (not per-master).
    WEB_PUSH_VAPID_PRIVATE_KEY: str = ""
    WEB_PUSH_VAPID_PUBLIC_KEY: str = ""
    WEB_PUSH_SUBJECT: str = "mailto:admin@example.com"
    WEB_PUSH_ENABLED: bool = False

    # FCM — push в нативное приложение (docs/mobile-app-task.md §4): Android
    # напрямую, iOS через APNs-ключ, загруженный в тот же Firebase-проект.
    # FCM_SERVICE_ACCOUNT_JSON — содержимое JSON-ключа сервисного аккаунта
    # Firebase целиком (Render env var, одной строкой); project_id берётся
    # из него же.
    FCM_SERVICE_ACCOUNT_JSON: str = ""
    FCM_ENABLED: bool = False
    # Заголовок пуша клиенту (мастеру заголовок пишет LLM). Временный бренд.
    PUSH_APP_TITLE: str = "ZR"

    # Twilio — platform account credentials + the Alphanumeric Sender ID
    # (see docs/mvp-task.md #6 for why Twilio, not a Polish SMS gateway, for now)
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_SENDER_ID: str = "MasterNaChas"  # <=11 latin chars, decide the real brand name later
    # «Забыть меня»: сколько дней живут резервные копии базы (список старых id
    # для повторного удаления хранится столько же) и сколько лет хранятся
    # счета и налоговые данные (закрытое хранилище, пока не внедрено).
    BACKUP_RETENTION_DAYS: int = 1
    INVOICE_RETENTION_YEARS: int = 5

    SMS_ENABLED: bool = False

    # Тексты уведомлений (SMS клиенту, Telegram/push мастеру) пишет LLM в
    # момент отправки — в коде нет ни одного готового текста (app/llm_text.py).
    # Без ключа уведомление просто не уходит (лог warning), запасного текста нет.
    # Провайдер переключается переменной окружения, без правок кода: пока
    # расходуется баланс OpenAI — "openai", потом "anthropic".
    NOTIFICATION_LLM_PROVIDER: str = "openai"
    OPENAI_API_KEY: str = ""
    NOTIFICATION_OPENAI_MODEL: str = "gpt-4o-mini"
    # Голосовой ввод клиента (app/speech.py, 20.11.2026): распознаёт OpenAI.
    # Суточный бюджет вызовов на весь сервис + лимиты по IP на эндпоинте.
    TRANSCRIBE_MODEL: str = "gpt-4o-mini-transcribe"
    DAILY_TRANSCRIBE_CALLS: int = 1500
    RATE_VOICE_PER_MIN: int = 10
    RATE_VOICE_PER_DAY: int = 100
    # «Co trzeba zrobić?» на главной (app/task_match.py, 21.11.2026): та же
    # переключалка провайдера, но быстрая модель и короткий таймаут — клиент
    # ждёт на странице. Суточный бюджет на весь сервис + лимиты по IP.
    TASK_MATCH_ANTHROPIC_MODEL: str = "claude-haiku-5-5"
    TASK_MATCH_TIMEOUT_SECONDS: float = 15.0
    DAILY_TASK_MATCH_CALLS: int = 2000
    RATE_TASK_MATCH_PER_MIN: int = 20
    RATE_TASK_MATCH_PER_DAY: int = 300
    ANTHROPIC_API_KEY: str = ""
    NOTIFICATION_LLM_MODEL: str = "claude-opus-5-5"
    # Серверный fallback на случай отказа классификатора безопасности; пустая
    # строка выключает (нужно, если модель выше его не поддерживает).
    NOTIFICATION_LLM_FALLBACK_MODEL: str = "claude-opus-4-8"
    NOTIFICATION_LLM_TIMEOUT_SECONDS: float = 60.0
    # Язык сообщений мастеру (клиенту язык выбирается по коду страны номера).
    NOTIFICATION_MASTER_LANGUAGE: str = "Russian"

    # Публичный адрес веб-фронтенда — для ссылки на форму отзыва, которую
    # SMS-сообщение шлёт клиенту после завершённой брони (см.
    # app/main.py:update_booking_status). Без схемы/слеша на конце.
    WEB_PUBLIC_URL: str = "http://localhost:3000"

    # Где работают мастера — для GET /api/dispatcher/masters: диспетчеру
    # (отдельный проект) мастера отдаются, только если запрос внутри этого
    # круга (или, без координат, назван один из SERVICE_AREA_CITIES).
    SERVICE_AREA_LAT: float = 54.45
    SERVICE_AREA_LNG: float = 18.56
    SERVICE_AREA_RADIUS_KM: float = 35.0
    SERVICE_AREA_CITIES: str = "gdynia,gdansk,gdańsk,sopot,rumia,reda,trojmiasto,trójmiasto,tricity"

    # Геокодер адреса клиента (OSM Nominatim, app/geocode.py): политика
    # требует узнаваемый User-Agent, не библиотечный по умолчанию.
    GEOCODER_USER_AGENT: str = "ZlotaRaczka-booking/1.0 (+https://master-na-chas-web.onrender.com)"

    # За сколько до начала клиент ещё сам отменяет/переносит — теперь
    # настройка мастера, Provider.client_change_min_minutes (15.11.2026).
    # Живая точка мастера на странице записи показывается за N часов до начала.
    TRACK_WINDOW_HOURS: int = 2

    # Этап 2: the Next.js frontend is a separate deploy (separate origin), so
    # the browser enforces CORS on every fetch() it makes to this API.
    # Comma-separated list, no trailing slashes. localhost:3000 by default so
    # `npm run dev` works out of the box; add the real frontend URL once it's
    # deployed (Render env var, not a code change).
    CORS_ALLOWED_ORIGINS: str = "http://localhost:3000"

    # Root logging level for the whole app (see app/main.py's logging.basicConfig
    # call, which reads this). INFO by default — set to DEBUG via the Render env
    # var when you actually need to see the "channel disabled" notices from
    # app/notifications.py, no code change needed.
    LOG_LEVEL: str = "INFO"

    # Нагрузка (docs/load-readiness.md). Пул SQLAlchemy на процесс uvicorn:
    # при --workers N соединений до Neon будет N * (POOL_SIZE + MAX_OVERFLOW);
    # через пулер Neon (-pooler в DATABASE_URL) это не упирается в
    # max_connections самой базы.
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 10
    # Кэш публичного каталога (app/public_cache.py), секунды; 0 = выключен.
    PUBLIC_CACHE_SECONDS: int = 60
    # Запросы дольше этого порога логируются как WARNING (app/main.py).
    SLOW_REQUEST_MS: int = 1000

    @property
    def cors_allowed_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ALLOWED_ORIGINS.split(",") if o.strip()]


settings = Settings()
