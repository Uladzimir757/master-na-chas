import type { Page } from "@playwright/test";
import { buildTranslations } from "../lib/i18n";
import { toDateParam, warsawIso } from "../lib/format";

/** Shared fixture data + route-mocking helpers for the E2E suite. Every
 * spec mocks the backend by request *path* (page.route's "**" glob matches
 * regardless of origin) — none of this depends on what NEXT_PUBLIC_API_URL
 * actually resolved to at build time. */

// Этап 3 — every spec's page loads now fetch GET /api/translations before
// rendering any copy (see lib/LocaleContext.tsx). tests/fixtures.ts mocks
// this route for every test automatically using this exact fixture, so
// specs can keep asserting against `t.xxx` (imported from here, not from
// lib/i18n.ts directly — there's no static dictionary there any more).
// Arbitrary Russian test copy, kept only because it's easy for a human
// skimming a spec to tell apart from surrounding code — the real backend
// only ever seeds pl/en now (SUPPORTED_LANGS, scripts/seed_translations.py).
// Unrelated to whichever `lang` a test's page actually resolves to; the mock
// ignores the query param and always serves this one map, which is
// deliberately fine since a spec never asserts on which *language* is
// showing, only that some fixed, known text is. The language SWITCH itself
// (lib/locale.ts, components/LanguageSwitcher.tsx) is a separate, much
// smaller surface with no server round-trip to fake, so it isn't covered by
// this fixture at all.
export const TRANSLATIONS_FIXTURE: Record<string, string> = {
  loading: "Загрузка…",
  catalogLoadError: "Не удалось загрузить услуги. Проверьте связь и обновите страницу.",
  pickServiceTitle: "Выберите услугу",
  changeService: "← сменить услугу",
  durationMinutes: "{n} мин",
  slotsLoading: "Загрузка слотов…",
  slotsLoadError: "Не удалось загрузить свободные слоты.",
  noSlotsInRange: "На ближайшие {days} дней свободных слотов нет.",
  namePlaceholder: "Ваше имя",
  phonePlaceholder: "Телефон (для SMS о записи)",
  submitBooking: "Подтвердить запись",
  submitting: "Отправка…",
  slotTakenError: "Это время только что заняли. Выберите другой слот.",
  genericSubmitError: "Не удалось создать запись. Попробуйте ещё раз.",
  bookingCreatedTitle: "Запись создана",
  bookingPending: "Мастер подтвердит запись в ближайшее время.",
  bookingConfirmed: "Запись подтверждена.",
  bookAgain: "Записаться ещё раз",
  today: "Сегодня",
  tomorrow: "Завтра",
  priceFrom: "от {v} zł",
  priceRange: "{min}–{max} zł",
  callOutFeeLine: "+ выезд {fee} zł",
  pageTitle: "Мастер на час — запись",
  pageDescription: "Онлайн-запись на услуги мастера — слоты в реальном времени",
  defaultMasterName: "мастер",
  cabinetLink: "Кабинет мастера",
  homeWhereIsMaster: "Где мой мастер?",
  homeBookingPending: "ждёт подтверждения",
  homeBookingConfirmed: "подтверждён",
  homeCancelSure: "Да, отменить",
  homeKeepBooking: "Нет, оставить",
  homeHistoryTitle: "Мои заказы",
  homeBookingOpen: "Открыть",
  forgetMeButton: "Забыть меня",
  forgetMeConfirm: "Да, удалить мои данные",
  forgetMeDone: "Готово. Ваши данные удалены.",
  phoneInvalid: "Введите правильный номер, например 600 111 222 или +380 …",
  clientPhoneVisibleLabel: "Показать мой номер мастеру",
  masterPhone: "Телефон мастера",
  myPhoneTitle: "Мой номер для клиентов",
  myPhonePlaceholder: "например 600 111 222",
  myPhoneVisAlways: "Виден всегда (в списке мастеров)",
  myPhoneVisAfterBooking: "Виден после заказа",
  myPhoneVisAfterConfirm: "Виден после подтверждения",
  myPhoneSave: "Сохранить номер",
  myPhoneSaved: "Сохранено",
  myPhoneError: "Не удалось сохранить — проверьте номер",
  geoKeepAliveHint: "Некоторые телефоны (например Xiaomi) выключают геолокацию, если смахнуть приложение из недавних. Чтобы этого не было:",
  geoKeepAliveBattery: "Разрешить работу в фоне без ограничений",
  geoKeepAliveBatteryOk: "Батарея: без ограничений",
  geoKeepAliveAutostart: "Включить автозапуск",
  geoKeepAliveAutostartHint: "В открывшемся списке включите переключатель у этого приложения.",
  geoKeepAliveLock: "В недавних приложениях удерживайте это приложение и закрепите его (замок) — тогда смахивание его не закроет.",
  cabinetLoading: "Загрузка кабинета…",
  cabinetLoginTitle: "Вход для мастера",
  emailPlaceholder: "Email",
  passwordPlaceholder: "Пароль",
  showPassword: "Показать пароль",
  hidePassword: "Скрыть пароль",
  loginButton: "Войти",
  loggingIn: "Вход…",
  loginError: "Неверный email или пароль.",
  loginGenericError: "Не удалось войти. Проверьте связь и попробуйте ещё раз.",
  logoutButton: "Выйти",
  backToBooking: "← на страницу записи",
  cabinetTitle: "Кабинет — {name}",
  cabinetLoadError: "Не удалось загрузить данные кабинета. Обновите страницу.",
  settingsTitle: "Настройки",
  requiresConfirmationLabel: "Подтверждать брони вручную",
  requiresConfirmationHint:
    "Включено — новая запись сначала ждёт вашего подтверждения. Выключено — подтверждается сразу при создании.",
  settingsSaveError: "Не удалось сохранить настройку. Попробуйте ещё раз.",
  callOutFeeLabel: "Плата за выезд (zł)",
  callOutFeeHint: "Отдельная строка поверх цены услуги на странице записи. Оставьте пустым, если не берёте отдельно.",
  callOutFeePlaceholder: "Не задано",
  servicesOfferedTitle: "Мои услуги",
  servicesOfferedHint: "Отметьте, какие услуги вы оказываете — они появятся у клиентов на странице записи.",
  noActiveServices: "В каталоге пока нет активных услуг.",
  servicesSaveError: "Не удалось сохранить список услуг. Попробуйте ещё раз.",
  bookingsTitle: "Брони",
  noBookings: "Броней пока нет.",
  "bookingStatus.pending": "Ждёт подтверждения",
  "bookingStatus.confirmed": "Подтверждено",
  "bookingStatus.completed": "Завершено",
  "bookingStatus.cancelled": "Отменено",
  "bookingStatus.no_show": "Клиент не пришёл",
  confirmBookingButton: "Подтвердить",
  cancelBookingButton: "Отменить",
  bookingActionError: "Не удалось изменить статус брони. Попробуйте ещё раз.",
  shareLocationLabel: "Показывать клиентам моё местоположение",
  shareLocationHint:
    "Точка на карте видна клиентам, только пока эта страница открыта у вас в браузере и сейчас ваши рабочие часы.",
  locationSharingActive: "Местоположение транслируется",
  locationSharingWaiting: "Определяем ваше местоположение…",
  locationSharingDenied: "Нет доступа к геолокации — разрешите её в настройках браузера.",
  locationSharingUnsupported: "Этот браузер не поддерживает геолокацию.",
  locationSharingError: "Не удалось определить местоположение.",
  masterLocationTitle: "Мастер сейчас здесь",
  masterPhotoOpen: "Фото мастера",
  voiceStart: "Сказать голосом",
  voiceStop: "Остановить запись",
  voiceTranscribing: "Распознаём…",
  voiceBlockedBrowser: "Микрофон заблокирован. Нажмите на замок у адреса страницы → Микрофон → Разрешить.",
  voiceBlockedApp: "У приложения нет доступа к микрофону. Включите его в настройках приложения.",
  voiceOpenSettings: "Открыть настройки",
  voiceFailed: "Не удалось распознать — попробуйте ещё раз или введите текст.",
  voiceNothing: "Ничего не услышали — говорите чуть дольше и разборчиво.",
  voiceHoldHint: "Удерживайте кнопку и говорите. Двойное касание — запись без удержания.",
  voiceReleaseToStop: "Отпустите — и текст появится",
  voiceTapToStop: "Нажмите, чтобы закончить",
  bookingNotesPlaceholder: "Опишите, что нужно сделать (необязательно)",
  bookingNotesTitle: "Описание от клиента",
  reviewPhotoOpen: "Фото из отзыва",
  reviewPhotoPrev: "Предыдущее фото",
  reviewPhotoNext: "Следующее фото",
  masterProfileButton: "О мастере и отзывы",
  masterProfileClose: "Закрыть профиль",
  masterAboutTitle: "О мастере",
  masterReviewsTitle: "Отзывы",
  masterNoReviews: "У этого мастера пока нет отзывов.",
  masterReviewsLoadError: "Не удалось загрузить отзывы.",
  myAboutTitle: "О себе",
  myAboutHint: "Несколько слов о себе — клиенты увидят их в вашем профиле рядом с отзывами.",
  myCredTitle: "Лицензии, страховка, сертификаты",
  myCredHint: "Рекомендуем добавить лицензии (например, SEP), страховку OC и сертификаты — клиенты охотнее выбирают мастеров с подтверждённой квалификацией. Необязательно.",
  myCredNudge: "Квалификации пока не добавлены — стоит заполнить.",
  myCredDisclaimer: "Клиенты увидят их с пометкой, что вы указали их сами и платформа их не проверяет.",
  myCredKindLicense: "Лицензия",
  myCredKindInsurance: "Страховка",
  myCredKindCertificate: "Сертификат",
  myCredNamePlaceholder: "Название, например SEP до 1 кВ",
  myCredIssuerPlaceholder: "Кем выдано (необязательно)",
  myCredValidUntil: "Действует до (необязательно)",
  myCredAdd: "Добавить",
  myCredRemove: "Удалить",
  myCredMax: "Не больше 10 записей.",
  masterCredTitle: "Квалификация",
  masterCredNote: "Указано мастером, платформа не проверяет.",
  masterCredValidUntil: "действует до",
  myAboutPlaceholder: "например, 15 лет опыта, сантехника и мелкий ремонт, свой инструмент",
  distanceNoneHint: "Расстояние видно только у мастеров, которые сейчас передают местоположение.",
  addressInstead: "или введите адрес",
  addressPlaceholder: "например, Morska 10, Gdynia",
  addressCheck: "Проверить",
  addressNotFound: "Адрес не найден — допишите город.",
  addressLookupError: "Поиск адреса не отвечает, попробуйте чуть позже.",
  addressAttribution: "Адреса: © OpenStreetMap",
  showDistance: "Показать расстояние",
  hideDistance: "Скрыть расстояние",
  distanceLocating: "Определяем, где вы…",
  distanceError: "Не удалось определить ваше местоположение.",
  distanceAway: "~{d} от вас",
  nearestSlot: "Ближайшее свободное время: {when}",
  myAvatarTitle: "Фото профиля",
  settingsSave: "Сохранить настройку",
  myAvatarChoose: "Выбрать фото",
  myAvatarRemove: "Удалить фото",
  myAvatarError: "Не удалось сохранить фото.",
  changeLimitTitle: "До какого момента клиент может сам перенести или отменить заказ",
  changeLimitHint: "Позже — только позвонив вам.",
  changeLimitUntilStart: "До самого начала",
  changeLimitBefore: "за {n} мин",
  completeAfterStart: "Отметить выполненным можно с начала заказа.",
  rateMasterTitle: "Спасибо! Как вы оцениваете работу мастера?",
  rateMasterButton: "Оценить мастера",
  myBookingInProgress: "Идёт выполнение заказа — мастер уже должен быть у вас.",
  myBookingTimeOver: "Время заказа прошло. Когда мастер отметит работу выполненной, мы попросим вас подтвердить.",
  myBookingNoLocation: "Мастер сейчас не передаёт местоположение, поэтому показать его на карте не можем.",
  myBookingCallMaster: "Позвонить мастеру",
  mapFullscreen: "На весь экран",
  mapExitFullscreen: "Закрыть",
  orderSummaryTitle: "Ваш заказ",
  jobDoneQuestion: "Работа выполнена?",
  jobDoneConfirm: "Да, подтверждаю",
  jobDoneProblem: "Есть проблема",
  jobProblemPlaceholder: "Опишите, что не так (необязательно)",
  jobProblemSend: "Отправить",
  jobProblemSent: "Мы передали мастеру — он с вами свяжется.",
  jobAnswerError: "Не удалось отправить. Попробуйте ещё раз.",
  findBookingsTitle: "Уже есть заказ?",
  findBookingsHint: "Введите номер из заказа — пришлём SMS со ссылкой на ваши заказы.",
  findBookingsButton: "Прислать ссылку по SMS",
  findBookingsPhonePlaceholder: "Номер телефона из заказа",
  findBookingsSent: "Если на этот номер есть заказы, сейчас придёт SMS со ссылкой.",
  clientConfirmedJob: "Клиент подтвердил выполнение",
  clientReportedProblem: "Клиент сообщил о проблеме",
  summaryService: "Услуга",
  summaryMaster: "Мастер",
  summaryWhen: "Когда",
  summaryPrice: "Цена",
  priceToAgree: "по договорённости с мастером",
  masterLocationJustNow: "Только что",
  masterLocationMinutesAgo: "{n} мин назад",
  busyTitle: "Занят сейчас",
  busyHint:
    "Отметьте это, когда начинаете работу — часы в календаре закроются для новых записей, пока вы не нажмёте «Закончить».",
  startBusyButton: "Начать",
  finishBusyButton: "Закончить",
  busyStatusSince: "Вы заняты с {time}",
  busyUntilText: "Ориентировочно освободитесь в {time}",
  busyOpenEndedNote: "Без оценки времени часы останутся закрытыми, пока вы не нажмёте «Закончить».",
  busyEstimateLabel: "Предположительное время работы (мин.)",
  busyEstimateHint: "Укажите — и через это время плюс 30 минут часы снова откроются для записи.",
  busyEstimatePlaceholder: "например, 60",
  busyActionError: "Не удалось обновить статус. Попробуйте ещё раз.",
  changePasswordTitle: "Сменить пароль",
  currentPasswordPlaceholder: "Текущий пароль",
  newPasswordPlaceholder: "Новый пароль",
  confirmNewPasswordPlaceholder: "Повторите новый пароль",
  changePasswordButton: "Сменить пароль",
  changingPassword: "Сохранение…",
  changePasswordSuccess: "Пароль изменён.",
  changePasswordMismatchError: "Пароли не совпадают.",
  changePasswordTooShortError: "Новый пароль должен быть не короче 8 символов.",
  changePasswordWrongCurrentError: "Неверный текущий пароль.",
  changePasswordGenericError: "Не удалось сменить пароль. Попробуйте ещё раз.",
  pickMasterTitle: "Выберите мастера",
  masterListLoadError: "Не удалось загрузить список мастеров.",
  ratingValue: "★ {rating} ({count})",
  noRatingYet: "Пока нет оценок",
  reviewsCountOne: "{n} отзыв",
  reviewsCountFew: "{n} отзыва",
  reviewsCountMany: "{n} отзывов",
  newMaster: "Новый мастер",
  travelBack: "Назад",
  travelLateWarning: "Предыдущая работа заканчивается в {prev} — с дорогой будете у клиента в {arrive}, на {late} мин позже. Клиент увидит это время.",
  travelConfirmAnyway: "Всё равно подтвердить",
  myBookingLate: "Это примерно на {n} мин позже назначенного времени.",
  cityUseLocation: "По моему местоположению",
  cityLocating: "Определяем местоположение…",
  cityLocationError: "Не удалось определить местоположение — выберите город из списка.",
  cityNoMastersYet: "скоро",
  cityNoMasters: "В этом городе пока нет мастеров. Выберите другой город.",
  pushStatusTitle: "Уведомления на этом телефоне",
  pushStatusChecking: "Проверяем…",
  pushStatusOn: "Включены — новые заказы придут сюда уведомлениями.",
  pushStatusDenied: "Выключены в настройках телефона. Включите: Настройки → Приложения → ZR → Уведомления, потом нажмите кнопку ниже.",
  pushStatusUnavailable: "Эта версия приложения не умеет уведомления — установите новую.",
  pushStatusError: "Не удалось включить уведомления ({message}).",
  pushEnableButton: "Включить уведомления",
  busySaveEstimateButton: "Сохранить",
  cityPickTitle: "Выберите город",
  cityChange: "Сменить город",
  cityCurrent: "Город: {city}",
  taskSearchPlaceholder: "Что нужно сделать? Например, повесить полку",
  taskSearchButton: "Найти",
  taskSearching: "Ищем…",
  taskFound: "Подходит для задачи: {services}",
  taskNone: "Не нашли услугу под эту задачу. Выберите категорию или мастера из списка.",
  taskError: "Поиск сейчас не работает. Выберите категорию или мастера из списка.",
  taskShowAll: "Показать всех",
  taskServiceFits: "Подходит для задачи",
  noCities: "Пока нет доступных городов.",
  bookingConfirmWithin: "Мастер подтвердит заказ в течение {n} минут.",
  bookingConfirmAfter: "Мастер подтвердит заказ после {time}.",
  confirmCountdown: "На подтверждение осталось {time}",
  confirmWaitsForHours: "Отсчёт начнётся в {time}",
  confirmExpired: "Время на подтверждение вышло",
  confirmDeadlinePassedError: "Время на подтверждение вышло — заказ отменён.",
  travelPickTitle: "Сколько ехать до клиента?",
  travelMinutesChip: "{n} мин",
  travelInfo: "Доезд: {n} мин · выезд в {time}",
  myCitiesTitle: "Города, где я работаю",
  myCitiesHint: "Клиенты видят вас только в выбранных городах.",
  myCitiesSave: "Сохранить",
  myCitiesSaved: "Сохранено",
  myCitiesError: "Не удалось сохранить города.",
  myCitiesMinOne: "Выберите хотя бы один город.",
  myBookingTravel: "Мастер будет у вас в {arrive}. Выезжает около {depart} — ехать около {n} мин.",
  myBookingTrackingSoon: "С {time} здесь на карте будет видно, где мастер.",
  myBookingTimedOut: "Мастер не подтвердил заказ вовремя, и он отменён. Выберите другого мастера.",
  bookAnotherMaster: "Выбрать другого мастера",
  analyticsColTimedOut: "Не подтверждено вовремя",
  legalBack: "← На главную",
  footerTerms: "Регламент",
  footerPrivacy: "Политика конфиденциальности",
  consentPrefix: "Я принимаю",
  consentAnd: "и",
  consentRequired: "Отметьте согласие, чтобы записаться.",
  masterTermsTitle: "Регламент для мастеров",
  masterTermsText: "Чтобы пользоваться кабинетом, прочитайте регламент и политику конфиденциальности и подтвердите согласие.",
  masterTermsContinue: "Перейти в кабинет",
  tabClients: "Клиенты",
  clientsHint: "Карта клиента — ваши личные заметки. Больше их никто не видит.",
  clientsSearch: "Поиск по имени или номеру",
  clientsLoadError: "Не удалось загрузить клиентов.",
  clientsEmpty: "Клиентов пока нет. Они появятся после первых заказов.",
  clientBlacklistBadge: "Чёрный список",
  clientStatOrders: "Заказов",
  clientStatDone: "Выполнено",
  clientStatCancelled: "Отменено",
  clientStatNoShow: "Не пришёл",
  clientStatRevenue: "Оборот (zł)",
  clientLastOrder: "Последний заказ",
  clientBack: "← Клиенты",
  clientOnBlacklist: "Этот клиент в вашем чёрном списке",
  clientNoteTitle: "Заметки и предпочтения",
  clientNotePlaceholder: "Например: собака дома, звонить перед приездом, удобнее после обеда",
  clientNoteSave: "Сохранить заметку",
  clientNoteSaved: "Сохранено",
  clientSaveError: "Не удалось сохранить. Попробуйте ещё раз.",
  clientBlacklistTitle: "Чёрный список",
  clientBlacklistHint: "Это видите только вы. Новый заказ от этого клиента придёт с предупреждением, но не будет заблокирован.",
  clientBlacklistAdd: "Добавить в чёрный список",
  clientBlacklistRemove: "Убрать из чёрного списка",
  clientBlacklistReasonLabel: "Причина",
  clientReasonNoPayment: "Не заплатил",
  clientReasonNoAccess: "Не открыл дверь / не было дома",
  clientReasonRude: "Грубил или вёл себя агрессивно",
  clientReasonOther: "Другая причина",
  clientBlacklistCommentPlaceholder: "Комментарий (необязательно)",
  clientBlacklistConfirm: "Занести в чёрный список",
  clientBlacklistCancel: "Отмена",
  clientHistoryTitle: "История заказов",
  clientHistoryEmpty: "Заказов нет",
  clientWarningInOrder: "Внимание: клиент из вашего чёрного списка",
  clientNoteInOrder: "Ваша заметка о клиенте",
  permClientsManage: "Карты клиентов и чёрный список",
  chooseMasterButton: "Выбрать",
  backToMasters: "← выбрать другого мастера",
  masterServicesLoadError: "Не удалось загрузить услуги этого мастера.",
  noServicesOffered: "Этот мастер пока не выбрал ни одной услуги.",
  servicePriceMinPlaceholder: "Цена от",
  servicePriceMaxPlaceholder: "Цена до",
  serviceDescriptionPlaceholder: "Описание услуги (необязательно)",
  workingHoursTitle: "Мои рабочие часы",
  workingHoursHint: "Настройте недельный график — клиенты смогут бронировать только в эти часы.",
  workingHoursLoadError: "Не удалось загрузить рабочие часы. Обновите страницу.",
  weekdayMon: "Понедельник",
  weekdayTue: "Вторник",
  weekdayWed: "Среда",
  weekdayThu: "Четверг",
  weekdayFri: "Пятница",
  weekdaySat: "Суббота",
  weekdaySun: "Воскресенье",
  workingHoursDayOff: "Выходной",
  workingHoursFromLabel: "с",
  workingHoursToLabel: "до",
  workingHoursAddIntervalButton: "+ добавить интервал",
  workingHoursRemoveIntervalLabel: "Удалить интервал",
  workingHoursValidationHint:
    "Время окончания должно быть позже начала, а интервалы в один день не должны пересекаться.",
  workingHoursSaveButton: "Сохранить график",
  workingHoursSaving: "Сохранение…",
  workingHoursSaveError: "Не удалось сохранить график. Проверьте часы и попробуйте ещё раз.",
  workingHoursExceptionsTitle: "Особые дни",
  workingHoursExceptionsHint: "Исключения из обычного графика на конкретную дату — выходной или другие часы.",
  workingHoursNoExceptions: "Особых дней пока не запланировано.",
  workingHoursExceptionDayOffLabel: "Выходной",
  workingHoursReasonLabel: "Причина",
  workingHoursDeleteExceptionLabel: "Удалить",
  workingHoursExceptionDeleteError: "Не удалось удалить особый день. Попробуйте ещё раз.",
  workingHoursAddExceptionTitle: "Добавить особый день",
  workingHoursExceptionDateLabel: "Дата",
  workingHoursExceptionDayOffOption: "Выходной",
  workingHoursExceptionCustomHoursOption: "Другие часы",
  workingHoursExceptionReasonPlaceholder: "Причина (необязательно)",
  workingHoursAddExceptionButton: "Добавить",
  workingHoursSavingException: "Сохранение…",
  workingHoursExceptionSaveError: "Не удалось сохранить особый день. Проверьте часы и попробуйте ещё раз.",
};

export const t = buildTranslations(TRANSLATIONS_FIXTURE);

/** Explicit variant for a spec that wants to control the translations mock
 * itself (a custom/partial map, or a specific status code) instead of
 * relying on tests/fixtures.ts's automatic one. */
export async function mockTranslations(page: Page, map: Record<string, string> = TRANSLATIONS_FIXTURE) {
  await page.route("**/api/translations**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(map) }),
  );
}

/** CabinetDashboard.tsx now splits into tabs (Calendar/Services/Settings/
 * Password) instead of one long scrolling page — a spec that needs a
 * control outside the default Calendar tab switches to it first with this. */
export async function openTab(page: Page, name: string) {
  await page.getByRole("tab", { name }).click();
}

export const SERVICE = {
  id: "11111111-1111-1111-1111-111111111111",
  name: "Стрижка",
  duration_minutes: 60,
  price_min: 100,
  price_max: 150,
};

export interface ProviderLocationFixture {
  lat: number;
  lng: number;
  updated_at: string;
}

export const PROVIDER = {
  id: "22222222-2222-2222-2222-222222222222",
  name: "Владимир",
  // Manual stand-in for the not-yet-built reviews system — see
  // Provider.rating's docstring in app/models.py. Non-null by default so
  // most specs render MasterPicker's normal (rated) row; a spec testing the
  // "no rating yet" state passes rating: null explicitly.
  rating: 4.8 as number | null,
  rating_count: 12,
  call_out_fee: null as number | null,
  location: null as ProviderLocationFixture | null,
};

// This provider's own price/description for a service, as returned by GET
// /api/providers/{id}/services (master-picker flow, components/
// BookingFlow.tsx) — used once a master has been chosen. Defaults to
// SERVICE's own numbers with no note, so most specs never need to think
// about the master/service distinction.
export interface ProviderServiceOfferingFixture {
  id: string;
  name: string;
  duration_minutes: number;
  price_min: number | null;
  price_max: number | null;
  description: string | null;
}

export function providerServiceOffering(overrides: Partial<ProviderServiceOfferingFixture> = {}): ProviderServiceOfferingFixture {
  return {
    id: SERVICE.id,
    name: SERVICE.name,
    duration_minutes: SERVICE.duration_minutes,
    price_min: SERVICE.price_min,
    price_max: SERVICE.price_max,
    description: null,
    ...overrides,
  };
}

function makeSlot(isoStartUtc: string, durationMinutes = SERVICE.duration_minutes) {
  const start = new Date(isoStartUtc);
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  return { provider_id: PROVIDER.id, start_at: start.toISOString(), end_at: end.toISOString() };
}

// Fixed, far-future instants — deterministic regardless of when the suite
// runs. Specs read the *displayed* label back out of lib/format's own
// formatTime rather than hardcoding a wall-clock string, so they never need
// to hand-compute the Europe/Warsaw-local rendering of these.
export const SLOT_A = makeSlot("2027-06-07T07:00:00Z");
export const SLOT_B = makeSlot("2027-06-07T09:00:00Z");

// Города (docs/confirm-timer-travel-cities-task.md). One city by default:
// BookingFlow then picks it on its own, so specs that don't care about
// cities go straight to the master list as before.
export const GDYNIA = {
  id: "c1111111-1111-1111-1111-111111111111",
  slug: "gdynia",
  name_pl: "Gdynia",
  name_en: "Gdynia",
  lat: 54.5189,
  lng: 18.5305,
  has_masters: true,
};
export const SOPOT = {
  id: "c2222222-2222-2222-2222-222222222222",
  slug: "sopot",
  name_pl: "Sopot",
  name_en: "Sopot",
  lat: 54.4416,
  lng: 18.5601,
  has_masters: true,
};

export async function mockCatalog(
  page: Page,
  opts?: {
    cities?: (typeof GDYNIA)[];
    servicesStatus?: number;
    // GET /api/providers failure — the home page's very first fetch now
    // (MasterPicker), surfaced as t.masterListLoadError. Distinct from
    // servicesStatus above, which no component reads any more.
    providersStatus?: number;
    providers?: (typeof PROVIDER)[];
    // Per-provider offerings for GET /api/providers/{id}/services, keyed by
    // provider id. A provider with no entry here defaults to a single
    // offering matching SERVICE — same shape the old flat /api/services
    // list used to hand every spec, so BookingFlow auto-skips straight to
    // the slot calendar the instant that master is chosen (providerServices
    // .length === 1), just like before the master-picker step existed.
    providerServices?: Record<string, ProviderServiceOfferingFixture[]>;
    providerServicesStatus?: number;
  },
) {
  // "**" at the end, not just "**/api/services": listServices() now appends
  // ?lang= (Этап 3, lib/api.ts) — a query string after the path fails to
  // match a pattern with no trailing wildcard, same reason mockAvailability
  // below already needs one. (This route is vestigial — no component calls
  // api.listServices() any more since the master-first flow shipped — but
  // harmless to keep mocked for any spec that still imports it.)
  await page.route("**/api/services**", (route) =>
    route.fulfill({
      status: opts?.servicesStatus ?? 200,
      contentType: "application/json",
      body: JSON.stringify(opts?.servicesStatus ? { detail: "boom" } : [SERVICE]),
    }),
  );
  await page.route("**/api/cities", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(opts?.cities ?? [GDYNIA]) }),
  );
  // The client always picks a city first now; specs that don't care about
  // cities start as a returning client who already chose Gdynia.
  if (!opts?.cities) {
    await page.addInitScript(() => {
      try {
        if (!localStorage.getItem("zr_city")) localStorage.setItem("zr_city", "gdynia");
      } catch {
        /* ignore */
      }
    });
  }
  const providers = opts?.providers ?? [PROVIDER];
  // a regex, not "**/api/providers": the list now carries ?city=<slug>
  await page.route(/\/api\/providers(\?.*)?$/, (route) => {
    if (opts?.providersStatus && opts.providersStatus !== 200) {
      return route.fulfill({
        status: opts.providersStatus,
        contentType: "application/json",
        body: JSON.stringify({ detail: "boom" }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(providers) });
  });
  await page.route("**/api/providers/*/services**", (route) => {
    if (opts?.providerServicesStatus && opts.providerServicesStatus !== 200) {
      return route.fulfill({
        status: opts.providerServicesStatus,
        contentType: "application/json",
        body: JSON.stringify({ detail: "boom" }),
      });
    }
    const segments = new URL(route.request().url()).pathname.split("/");
    const providerId = segments[segments.length - 2]; // .../providers/{id}/services
    const offerings =
      opts?.providerServices?.[providerId] ?? (providers.some((p) => p.id === providerId) ? [providerServiceOffering()] : []);
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(offerings) });
  });
}

export async function mockAvailability(page: Page, slotsOrErrorStatus: Array<typeof SLOT_A> | number) {
  await page.route("**/api/availability**", (route) => {
    if (typeof slotsOrErrorStatus === "number") {
      return route.fulfill({
        status: slotsOrErrorStatus,
        contentType: "application/json",
        body: JSON.stringify({ detail: "boom" }),
      });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(slotsOrErrorStatus) });
  });
}

export function bookingResponse(status: "pending" | "confirmed", slot: typeof SLOT_A = SLOT_A) {
  return {
    id: "33333333-3333-3333-3333-333333333333",
    provider_id: slot.provider_id,
    service_id: SERVICE.id,
    client_name: "Иван",
    client_phone: null,
    start_at: slot.start_at,
    end_at: slot.end_at,
    status,
  };
}

/** `respond(callIndex)` decides what each successive POST /api/bookings gets
 * back — lets a test make the first attempt conflict (409) and a later one
 * succeed, for example. */
export async function mockCreateBooking(
  page: Page,
  respond: (callIndex: number) => { status: number; body: unknown },
) {
  let calls = 0;
  await page.route("**/api/bookings", (route) => {
    const { status, body } = respond(calls++);
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
}

// Личный кабинет мастера (/cabinet) — the session-cookie-authenticated
// master-only endpoints. GET /api/providers/me and PATCH
// /api/providers/me/settings are two different paths (not the same route
// with different verbs), same for GET /api/bookings vs. PATCH
// /api/bookings/{id}/status, which is why each gets its own route below
// rather than reusing mockCatalog/mockCreateBooking.

export type CabinetBookingStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

export interface CabinetBookingFixture {
  id: string;
  provider_id: string;
  service_id: string;
  client_name: string;
  client_phone: string;
  start_at: string;
  end_at: string;
  status: CabinetBookingStatus;
  confirm_deadline_at?: string | null;
  travel_minutes?: number | null;
  // личные отметки мастера о клиенте (карта клиента)
  client_blacklisted?: boolean;
  client_blacklist_reason?: string | null;
  client_blacklist_comment?: string | null;
  client_note?: string | null;
}

export function cabinetBooking(overrides: Partial<CabinetBookingFixture> = {}): CabinetBookingFixture {
  return { ..._cabinetBookingDefaults(), ...overrides };
}

/** "Today" (Europe/Warsaw) at a given wall-clock hour, as a tz-aware ISO
 * string — components/MasterCalendar.tsx (see mockMyCalendar below) defaults
 * to Day view anchored on `new Date()`, so a fixture booking/block meant to
 * actually render on that default view needs a start_at that falls within
 * *today*, not a fixed date like SLOT_A's 2027-06-07. */
export function todayAt(hour: number, minute = 0): string {
  return warsawIso(toDateParam(new Date()), hour, minute);
}

function _cabinetBookingDefaults(): CabinetBookingFixture {
  return {
    id: "44444444-4444-4444-4444-444444444444",
    provider_id: PROVIDER.id,
    service_id: SERVICE.id,
    client_name: "Иван",
    client_phone: "+48123456789",
    start_at: todayAt(9),
    end_at: todayAt(10),
    status: "pending",
  };
}

// Те же id, что в app/permissions.py: владелец получает все права.
export const ALL_PERMISSIONS = [
  "calendar_view",
  "bookings_status",
  "bookings_create",
  "blocks_manage",
  "services_edit",
  "hours_edit",
  "settings_edit",
  "analytics_view",
  "clients_manage",
  "staff_manage",
];

/** GET /auth/me — whether the session cookie (if any) is still valid.
 * Залогиненный — владелец со всеми правами (как отдаёт реальный бэкенд);
 * `permissions` позволяет сыграть сотрудника с урезанной ролью. */
export async function mockAuthMe(
  page: Page,
  opts: { loggedIn: boolean; role?: string; permissions?: string[] },
) {
  await page.route("**/auth/me", (route) =>
    route.fulfill(
      opts.loggedIn
        ? {
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              master_user_id: "master-1",
              name: null,
              role: opts.role ?? "owner",
              permissions: opts.permissions ?? ALL_PERMISSIONS,
            }),
          }
        : { status: 401, contentType: "application/json", body: JSON.stringify({ detail: "Not authenticated" }) },
    ),
  );
}

/** POST /auth/login. Defaults to success; pass a non-200 status to simulate
 * wrong credentials (401) or a server error (500). После успешного входа
 * сессия «появляется»: дашборд сам запрашивает /auth/me за правами, и он
 * должен отвечать как залогиненный (как реальный бэкенд). */
export async function mockLogin(page: Page, opts?: { status?: number; sessionPersists?: boolean }) {
  const status = opts?.status ?? 200;
  await page.route("**/auth/login", async (route) => {
    // sessionPersists: false — вход «проходит», но сессия не сохраняется
    // (Safari режет межсайтовые cookie): /auth/me остаётся 401.
    if (status === 200 && opts?.sessionPersists !== false) await mockAuthMe(page, { loggedIn: true });
    await route.fulfill(
      status === 200
        ? { status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }
        : { status, contentType: "application/json", body: JSON.stringify({ detail: "boom" }) },
    );
  });
}

/** POST /auth/logout — always succeeds, Cabinet.tsx treats it as best-effort
 * anyway. */
export async function mockLogout(page: Page) {
  await page.route("**/auth/logout", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }),
  );
}

/** POST /auth/change-password. Defaults to success; pass a non-200 status
 * to simulate a wrong current password (401) or a server error (500). */
export async function mockChangePassword(page: Page, opts?: { status?: number }) {
  const status = opts?.status ?? 200;
  await page.route("**/auth/change-password", (route) =>
    route.fulfill(
      status === 200
        ? { status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }
        : { status, contentType: "application/json", body: JSON.stringify({ detail: "boom" }) },
    ),
  );
}

/** GET /api/providers/me (settings) and PATCH /api/providers/me/settings
 * (toggle + call-out fee). The PATCH handler updates the values the GET
 * handler was returning, so a reload-less UI flow (toggle/blur -> re-render)
 * sees the new value, same as the real backend. */
export async function mockProviderSettings(
  page: Page,
  opts?: {
    requiresConfirmation?: boolean;
    callOutFee?: number | null;
    shareLocation?: boolean;
    patchStatus?: number;
    // "Занят сейчас" initial state + the status the three busy/* endpoints
    // below should answer with (defaults to success, same as patchStatus's
    // default above).
    busyStartedAt?: string | null;
    busyEstimatedMinutes?: number | null;
    busyUntil?: string | null;
    busyActionStatus?: number;
  },
) {
  let currentConfirmation = opts?.requiresConfirmation ?? true;
  let currentFee = opts?.callOutFee ?? null;
  let currentShareLocation = opts?.shareLocation ?? false;
  let busyStartedAt = opts?.busyStartedAt ?? null;
  let busyEstimatedMinutes = opts?.busyEstimatedMinutes ?? null;
  let busyUntil = opts?.busyUntil ?? null;

  const settingsBody = () =>
    JSON.stringify({
      id: PROVIDER.id,
      name: PROVIDER.name,
      requires_booking_confirmation: currentConfirmation,
      call_out_fee: currentFee,
      share_location: currentShareLocation,
      busy_started_at: busyStartedAt,
      busy_estimated_minutes: busyEstimatedMinutes,
      busy_until: busyUntil,
    });

  const busyBody = () =>
    JSON.stringify({
      busy_started_at: busyStartedAt,
      busy_estimated_minutes: busyEstimatedMinutes,
      busy_until: busyUntil,
    });

  const busyActionFailure = () =>
    opts?.busyActionStatus && opts.busyActionStatus !== 200
      ? { status: opts.busyActionStatus, contentType: "application/json", body: JSON.stringify({ detail: "boom" }) }
      : null;

  await page.route("**/api/providers/me", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: settingsBody() }),
  );
  await page.route("**/api/providers/me/settings", (route) => {
    if (opts?.patchStatus && opts.patchStatus !== 200) {
      return route.fulfill({
        status: opts.patchStatus,
        contentType: "application/json",
        body: JSON.stringify({ detail: "boom" }),
      });
    }
    const payload = JSON.parse(route.request().postData() ?? "{}");
    currentConfirmation = payload.requires_booking_confirmation;
    currentFee = payload.call_out_fee;
    currentShareLocation = payload.share_location;
    return route.fulfill({ status: 200, contentType: "application/json", body: settingsBody() });
  });

  // Fixed instant regardless of when the suite runs — specs read the
  // *displayed* label back out of lib/format's own formatTime rather than
  // hardcoding a wall-clock string, same convention as SLOT_A/SLOT_B above.
  await page.route("**/api/providers/me/busy/start", (route) => {
    const failure = busyActionFailure();
    if (failure) return route.fulfill(failure);
    busyStartedAt = "2027-06-07T10:00:00Z";
    busyEstimatedMinutes = null;
    busyUntil = null;
    return route.fulfill({ status: 200, contentType: "application/json", body: busyBody() });
  });
  await page.route("**/api/providers/me/busy/finish", (route) => {
    const failure = busyActionFailure();
    if (failure) return route.fulfill(failure);
    busyStartedAt = null;
    busyEstimatedMinutes = null;
    busyUntil = null;
    return route.fulfill({ status: 200, contentType: "application/json", body: busyBody() });
  });
  await page.route("**/api/providers/me/busy", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const failure = busyActionFailure();
    if (failure) return route.fulfill(failure);
    const payload = JSON.parse(route.request().postData() ?? "{}");
    busyEstimatedMinutes = payload.estimated_minutes;
    busyUntil =
      busyEstimatedMinutes != null && busyStartedAt != null
        ? new Date(new Date(busyStartedAt).getTime() + (busyEstimatedMinutes + 30) * 60_000).toISOString()
        : null;
    return route.fulfill({ status: 200, contentType: "application/json", body: busyBody() });
  });
}

/** PUT /api/providers/me/location — the cabinet's foreground geolocation
 * ping (lib/useLocationSharing.ts). Only needed by specs that actually grant
 * the browser geolocation permission; every other cabinet spec never
 * triggers it at all (share_location defaults to false). */
export async function mockUpdateMyLocation(page: Page) {
  await page.route("**/api/providers/me/location", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }),
  );
}

export interface WorkingHoursSlotFixture {
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface WorkingHoursExceptionFixture {
  id: string;
  date: string;
  is_available: boolean;
  start_time: string | null;
  end_time: string | null;
  reason: string | null;
}

let _exceptionIdCounter = 0;

/** GET/PUT /api/providers/me/working-hours (weekly template) and
 * PUT/DELETE /api/providers/me/working-hours/exceptions/{date} (per-date
 * overrides) — components/WorkingHoursEditor.tsx. Stateful, same convention
 * as mockMyServices above: PUT on the template applies the real backend's
 * replace semantics, and the exceptions route upserts-by-date / deletes-by-
 * date, keyed off the {date} path segment (mirrors app/main.py's
 * update_my_working_hours / upsert_working_hours_exception /
 * delete_working_hours_exception). */
export async function mockWorkingHours(
  page: Page,
  opts?: {
    slots?: WorkingHoursSlotFixture[];
    exceptions?: WorkingHoursExceptionFixture[];
    putStatus?: number;
    exceptionPutStatus?: number;
    exceptionDeleteStatus?: number;
  },
) {
  let slots = opts?.slots ?? [];
  let exceptions = opts?.exceptions ?? [];

  await page.route("**/api/providers/me/working-hours", (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ slots, exceptions }) });
    }
    // PUT — replace semantics
    if (opts?.putStatus && opts.putStatus !== 200) {
      return route.fulfill({
        status: opts.putStatus,
        contentType: "application/json",
        body: JSON.stringify({ detail: "boom" }),
      });
    }
    const payload = JSON.parse(route.request().postData() ?? "{}");
    slots = payload.slots ?? [];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ slots, exceptions }) });
  });

  await page.route("**/api/providers/me/working-hours/exceptions/*", (route) => {
    const segments = new URL(route.request().url()).pathname.split("/");
    const date = segments[segments.length - 1];
    const method = route.request().method();

    if (method === "DELETE") {
      if (opts?.exceptionDeleteStatus && opts.exceptionDeleteStatus !== 200) {
        return route.fulfill({
          status: opts.exceptionDeleteStatus,
          contentType: "application/json",
          body: JSON.stringify({ detail: "boom" }),
        });
      }
      const existed = exceptions.some((ex) => ex.date === date);
      exceptions = exceptions.filter((ex) => ex.date !== date);
      return route.fulfill({
        status: existed ? 200 : 404,
        contentType: "application/json",
        body: JSON.stringify(existed ? { ok: true } : { detail: "No exception for that date" }),
      });
    }

    // PUT — upsert by date
    if (opts?.exceptionPutStatus && opts.exceptionPutStatus !== 200) {
      return route.fulfill({
        status: opts.exceptionPutStatus,
        contentType: "application/json",
        body: JSON.stringify({ detail: "boom" }),
      });
    }
    const payload = JSON.parse(route.request().postData() ?? "{}");
    const updated: WorkingHoursExceptionFixture = {
      id: exceptions.find((ex) => ex.date === date)?.id ?? `exc-${++_exceptionIdCounter}`,
      date,
      is_available: payload.is_available,
      start_time: payload.is_available ? payload.start_time : null,
      end_time: payload.is_available ? payload.end_time : null,
      reason: payload.reason ?? null,
    };
    exceptions = [...exceptions.filter((ex) => ex.date !== date), updated];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(updated) });
  });
}

interface ServiceToggleFixture {
  service_id: string;
  name: string;
  duration_minutes: number;
  // This provider's own price/description if he's set one, else SERVICE's
  // reference range — see ServiceToggleOut's docstring in app/schemas.py.
  price_min: number | null;
  price_max: number | null;
  description: string | null;
  is_offered: boolean;
}

export function serviceToggle(overrides: Partial<ServiceToggleFixture> = {}): ServiceToggleFixture {
  return {
    service_id: SERVICE.id,
    name: SERVICE.name,
    duration_minutes: SERVICE.duration_minutes,
    price_min: SERVICE.price_min,
    price_max: SERVICE.price_max,
    description: null,
    is_offered: true,
    ...overrides,
  };
}

/** GET /api/providers/me/services (checklist) and PUT (save). PUT applies
 * replace semantics like the real backend: the posted `services` array
 * (each {service_id, price_min, price_max, description}) becomes is_offered
 * true with those values; every other row flips to is_offered false but
 * KEEPS its previously-stored price/description, same as the real
 * ProviderService row (app/main.py's update_my_services). */
export async function mockMyServices(page: Page, initial: ServiceToggleFixture[], opts?: { putStatus?: number }) {
  let current = initial;
  // Trailing "**": both getMyServices and updateMyServices now append
  // ?lang= (Этап 3, lib/api.ts) — see mockCatalog's own note above.
  await page.route("**/api/providers/me/services**", (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(current) });
    }
    // PUT
    if (opts?.putStatus && opts.putStatus !== 200) {
      return route.fulfill({
        status: opts.putStatus,
        contentType: "application/json",
        body: JSON.stringify({ detail: "boom" }),
      });
    }
    const payload = JSON.parse(route.request().postData() ?? "{}");
    const desiredEntries: Array<{ service_id: string; price_min: number | null; price_max: number | null; description: string | null }> =
      payload.services ?? [];
    const desired = new Map(desiredEntries.map((s) => [s.service_id, s]));
    current = current.map((s) => {
      const offer = desired.get(s.service_id);
      return offer
        ? { ...s, is_offered: true, price_min: offer.price_min, price_max: offer.price_max, description: offer.description }
        : { ...s, is_offered: false };
    });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(current) });
  });
}

/** GET /api/bookings — the master's own bookings list. Superseded by
 * mockMyCalendar below (components/MasterCalendar.tsx calls GET
 * /api/providers/me/calendar instead), kept only in case something else
 * still needs it. */
export async function mockMyBookings(page: Page, bookings: unknown[]) {
  await page.route("**/api/bookings", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(bookings) });
  });
}

/** GET /api/providers/me/calendar — the master calendar's combined
 * bookings+blocks read (components/MasterCalendar.tsx). See the comment on
 * mockMyBookings above for why this exists alongside it. */
export async function mockMyCalendar(
  page: Page,
  initial: { bookings?: CabinetBookingFixture[]; blocks?: unknown[] },
) {
  const current: { bookings: CabinetBookingFixture[]; blocks: unknown[] } = {
    bookings: initial.bookings ?? [],
    blocks: initial.blocks ?? [],
  };
  await page.route("**/api/providers/me/calendar**", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(current) });
  });
  return current;
}

/** PATCH /api/bookings/{id}/status — `respond` gets the booking id and the
 * requested status, and decides what comes back (so a test can simulate the
 * IDOR-fix rejecting another master's booking, or a transient failure). */
export async function mockBookingStatusUpdate(
  page: Page,
  respond: (bookingId: string, status: string, payload: Record<string, unknown>) => { status: number; body: unknown },
) {
  await page.route("**/api/bookings/*/status", (route) => {
    const segments = new URL(route.request().url()).pathname.split("/");
    const bookingId = segments[segments.length - 2];
    const payload = JSON.parse(route.request().postData() ?? "{}");
    const { status, body } = respond(bookingId, payload.status, payload);
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
}

// ----------------------------------------------------------------------------
// Admin panel (/admin) — separate session flag from the master cabinet above
// (see app/main.py's require_admin: X-Admin-Secret header OR
// session["is_admin"]).
// ----------------------------------------------------------------------------

interface AdminMasterFixture {
  master_user_id: string;
  provider_id: string;
  name: string;
  email: string;
  travel_buffer_minutes: number;
  is_active: boolean;
  telegram_linked: boolean;
  rating: number | null;
  rating_count: number;
  city_ids: string[];
}

export function adminMaster(overrides: Partial<AdminMasterFixture> = {}): AdminMasterFixture {
  return {
    master_user_id: "55555555-5555-5555-5555-555555555555",
    provider_id: PROVIDER.id,
    name: PROVIDER.name,
    email: "vladimir@example.com",
    travel_buffer_minutes: 30,
    is_active: true,
    telegram_linked: false,
    rating: PROVIDER.rating,
    rating_count: PROVIDER.rating_count,
    city_ids: [GDYNIA.id],
    ...overrides,
  };
}

/** PATCH /admin/masters/{id} — the manual rating stand-in (see
 * Provider.rating's docstring in app/models.py). Updates the in-memory
 * fixture the GET /admin/masters route in mockAdminMasters would have
 * served, mirroring the real endpoint's response shape. */
export async function mockUpdateMasterRating(page: Page, current: AdminMasterFixture, opts?: { status?: number }) {
  const status = opts?.status ?? 200;
  await page.route(`**/admin/masters/${current.master_user_id}`, (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    if (status !== 200) {
      return route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ detail: "boom" }) });
    }
    const payload = JSON.parse(route.request().postData() ?? "{}");
    const updated = { ...current, rating: payload.rating, rating_count: payload.rating_count };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(updated) });
  });
}

/** DELETE /admin/masters/{id}. `status: 409` simulates the "has bookings"
 * block (app/main.py::delete_master). */
export async function mockDeleteMaster(page: Page, current: AdminMasterFixture, opts?: { status?: number }) {
  const status = opts?.status ?? 200;
  await page.route(`**/admin/masters/${current.master_user_id}`, (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    if (status !== 200) {
      return route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ detail: "boom" }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
}

/** GET /admin/me — whether the admin session cookie (if any) is still
 * valid. Mirrors mockAuthMe's shape for the master session. */
export async function mockAdminMe(page: Page, opts: { isAdmin: boolean }) {
  await page.route("**/admin/me", (route) =>
    route.fulfill(
      opts.isAdmin
        ? { status: 200, contentType: "application/json", body: JSON.stringify({ is_admin: true }) }
        : { status: 403, contentType: "application/json", body: JSON.stringify({ detail: "Not admin" }) },
    ),
  );
}

/** POST /admin/login. Defaults to success; pass a non-200 status to
 * simulate a wrong password (401) or rate limiting (429). */
export async function mockAdminLogin(page: Page, opts?: { status?: number }) {
  const status = opts?.status ?? 200;
  await page.route("**/admin/login", (route) =>
    route.fulfill(
      status === 200
        ? { status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }
        : { status, contentType: "application/json", body: JSON.stringify({ detail: "boom" }) },
    ),
  );
}

export async function mockAdminLogout(page: Page) {
  await page.route("**/admin/logout", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }),
  );
}

/** GET /admin/masters (list) and POST /admin/masters (create) — POST
 * appends to the in-memory list the GET handler serves, so the panel's
 * "create then see it in the table" flow works without a page reload,
 * same as the real backend. `createStatus` simulates a duplicate-email
 * (409) or validation (422) failure instead. */
export async function mockAdminAnalytics(
  page: Page,
  report: { masters: unknown[]; services: unknown[] },
  opts?: { status?: number },
) {
  await page.route("**/admin/analytics?**", (route) =>
    route.fulfill({
      status: opts?.status ?? 200,
      contentType: "application/json",
      body: JSON.stringify({ date_from: "2026-09-11", date_to: "2026-10-10", ...report }),
    }),
  );
}

const ZERO_TOTALS = {
  orders: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0, timed_out: 0, no_show: 0,
  revenue: "0.00", priced_jobs: 0, avg_price: null, hours: 0, clients: 0, repeat_clients: 0,
  problems: 0, reviews: 0, avg_rating: null, completion_rate: null, cancel_rate: null, timeout_rate: null,
};

/** GET /admin/analytics/overview (страница /admin/analytics). Регистрировать
 * после mockAdminAnalytics: его шаблон "analytics?**" тоже цепляет этот путь. */
export async function mockAdminOverview(
  page: Page,
  totals: Record<string, unknown> = {},
  opts?: { status?: number; previous?: Record<string, unknown> },
) {
  await page.route("**/admin/analytics/overview?**", (route) =>
    route.fulfill({
      status: opts?.status ?? 200,
      contentType: "application/json",
      body: JSON.stringify({
        date_from: "2026-09-11",
        date_to: "2026-09-12",
        totals: { ...ZERO_TOTALS, ...totals },
        previous: { ...ZERO_TOTALS, ...(opts?.previous ?? {}) },
        days: [
          { day: "2026-09-11", orders: 2, completed: 1, cancelled: 1, revenue: "100.00" },
          { day: "2026-09-12", orders: 1, completed: 1, cancelled: 0, revenue: "50.00" },
        ],
        hours: Array.from({ length: 24 }, (_, key) => ({ key, orders: key === 9 ? 2 : 0 })),
        weekdays: Array.from({ length: 7 }, (_, key) => ({ key, orders: key === 0 ? 3 : 0 })),
        cities: [{ name: "Gdynia", orders: 3, completed: 2, revenue: "150.00" }],
      }),
    }),
  );
}

export interface AdminReviewFixture {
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

export function adminReview(overrides: Partial<AdminReviewFixture> = {}): AdminReviewFixture {
  return {
    id: "r1", provider_id: "p1", provider_name: "Владимир", rating: 5, text: "Super", photos: 0,
    client_name: "Jan", phone_tail: "1234", created_at: "2026-09-10T10:00:00Z",
    booking_created_at: "2026-09-10T09:50:00Z", booking_start_at: "2026-09-10T09:00:00Z",
    hidden: false, flags: [], ...overrides,
  };
}

/** GET /admin/reviews и POST /admin/reviews/{id}/hidden: скрытие отражается
 * в следующем GET, как на настоящем бэкенде. Возвращает журнал POST. */
export async function mockAdminReviews(page: Page, initial: AdminReviewFixture[]) {
  const current = initial.map((r) => ({ ...r }));
  const posts: { id: string; hidden: boolean }[] = [];
  await page.route("**/admin/reviews**", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const id = req.url().split("/admin/reviews/")[1].split("/")[0];
      const hidden = JSON.parse(req.postData() ?? "{}").hidden;
      posts.push({ id, hidden });
      const row = current.find((r) => r.id === id);
      if (row) row.hidden = hidden;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, hidden }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(current) });
  });
  return posts;
}

export async function mockAdminMasters(
  page: Page,
  initial: AdminMasterFixture[] = [],
  opts?: { createStatus?: number },
) {
  let current = [...initial];
  // блок «Аналитика» в панели всегда запрашивает отчёт; по умолчанию — пустой период
  await mockAdminAnalytics(page, { masters: [], services: [] });
  await mockAdminReviews(page, []);
  await page.route("**/admin/cities", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([GDYNIA, SOPOT].map((c, i) => ({ ...c, is_active: true, sort_order: i }))),
    }),
  );
  await page.route("**/admin/masters", (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(current) });
    }
    // POST
    if (opts?.createStatus && opts.createStatus !== 200) {
      return route.fulfill({
        status: opts.createStatus,
        contentType: "application/json",
        body: JSON.stringify({ detail: "boom" }),
      });
    }
    const payload = JSON.parse(route.request().postData() ?? "{}");
    const created = adminMaster({
      master_user_id: `created-${current.length + 1}`,
      provider_id: `created-provider-${current.length + 1}`,
      name: payload.name,
      email: payload.email,
      travel_buffer_minutes: payload.travel_buffer_minutes ?? 30,
      city_ids: payload.city_ids ?? [],
    });
    current = [...current, created];
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ provider_id: created.provider_id, master_user_id: created.master_user_id }),
    });
  });
}

/** POST /admin/masters/{id}/telegram-link. */
export async function mockTelegramLink(page: Page) {
  await page.route("**/admin/masters/*/telegram-link", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        deep_link: "https://t.me/test_bot?start=mock-token",
        token: "mock-token",
        expires_note: "одноразовый — сгорает после первого /start",
      }),
    }),
  );
}
