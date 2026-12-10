/**
 * Every user-facing string is now served by the backend's translation_entry
 * table (Этап 3, docs/ai-and-reviews.md §1) — this file is just the shape
 * `t` has, and how a raw {key: text} map (from GET /api/translations, see
 * lib/LocaleContext.tsx) turns into that shape. No hardcoded copy lives
 * here any more; the pl/ru/ru seed data lives in
 * scripts/seed_translations.py in the backend repo.
 *
 * A key missing from the fetched map (a lang whose translation hasn't been
 * filled in, or a genuinely new key not seeded yet) falls back to the key
 * name itself — visibly wrong rather than a crash, so a gap is easy to spot
 * without taking the page down.
 */

export type TranslationMap = Record<string, string>;

function interpolate(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, name) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

function pick(map: TranslationMap, key: string): string {
  return map[key] ?? key;
}

export interface Translations {
  brandName: string;
  heroTitle: string;
  heroSubtitle: string;
  timeOfDayMorning: string;
  timeOfDayAfternoon: string;
  timeOfDayEvening: string;
  continueToFormButton: string;
  loading: string;
  catalogLoadError: string;
  pickServiceTitle: string;
  changeService: string;
  durationMinutes: (n: number) => string;
  slotsLoading: string;
  slotsLoadError: string;
  noSlotsInRange: (days: number) => string;
  namePlaceholder: string;
  phonePlaceholder: string;
  submitBooking: string;
  submitting: string;
  slotTakenError: string;
  genericSubmitError: string;
  bookingCreatedTitle: string;
  bookingPending: string;
  bookingConfirmed: string;
  bookAgain: string;
  today: string;
  tomorrow: string;
  priceFrom: (v: number) => string;
  priceRange: (min: number, max: number) => string;
  callOutFeeLine: (fee: number) => string;
  pageTitle: string;
  pageDescription: string;
  defaultMasterName: string;

  cabinetLink: string;
  homeWhereIsMaster: string;
  homeBookingPending: string;
  homeBookingConfirmed: string;
  homeCancelSure: string;
  homeKeepBooking: string;
  homeHistoryTitle: string;
  homeBookingOpen: string;
  phoneInvalid: string;
  clientPhoneVisibleLabel: string;
  masterPhone: string;
  myPhoneTitle: string;
  myPhonePlaceholder: string;
  myPhoneVisAlways: string;
  myPhoneVisAfterBooking: string;
  myPhoneVisAfterConfirm: string;
  myPhoneSave: string;
  myPhoneSaved: string;
  myPhoneError: string;
  geoKeepAliveHint: string;
  geoKeepAliveBattery: string;
  geoKeepAliveBatteryOk: string;
  geoKeepAliveAutostart: string;
  geoKeepAliveAutostartHint: string;
  geoKeepAliveLock: string;
  cabinetLoading: string;
  cabinetLoginTitle: string;
  emailPlaceholder: string;
  passwordPlaceholder: string;
  showPassword: string;
  hidePassword: string;
  loginButton: string;
  loggingIn: string;
  loginError: string;
  loginGenericError: string;
  logoutButton: string;
  backToBooking: string;
  cabinetTitle: (providerName: string) => string;
  cabinetLoadError: string;
  settingsTitle: string;
  requiresConfirmationLabel: string;
  requiresConfirmationHint: string;
  settingsSaveError: string;
  callOutFeeLabel: string;
  callOutFeeHint: string;
  callOutFeePlaceholder: string;
  servicesOfferedTitle: string;
  servicesOfferedHint: string;
  noActiveServices: string;
  servicesSaveError: string;
  // Свои услуги мастера (components/CabinetDashboard.tsx, вкладка «Moje usługi»).
  serviceEditButton: string;
  serviceDeleteButton: string;
  serviceDeleteConfirm: string;
  serviceNameLabel: string;
  serviceCategoryLabel: string;
  serviceSaveButton: string;
  serviceCancelButton: string;
  serviceCustomBadge: string;
  serviceRenameStandardHint: string;
  serviceAddTitle: string;
  serviceAddButton: string;
  serviceAddError: string;
  servicesRemovedTitle: string;
  serviceRestoreButton: string;
  bookingsTitle: string;
  noBookings: string;
  bookingStatusLabel: Record<string, string>;
  confirmBookingButton: string;
  cancelBookingButton: string;
  bookingActionError: string;

  // Этап 4 — live location dot.
  shareLocationLabel: string;
  shareLocationHint: string;
  locationSharingActive: string;
  locationSharingWaiting: string;
  locationSharingDenied: string;
  locationSharingUnsupported: string;
  locationSharingError: string;
  // Нативное приложение (lib/useLocationSharing.ts): фоновая передача.
  shareLocationHintApp: string;
  locationSharingDeniedApp: string;
  locationNotificationTitle: string;
  locationNotificationText: string;
  locationAlwaysHint: string;
  locationAlwaysButton: string;
  masterLocationTitle: string;
  masterPhotoOpen: string;
  voiceStart: string;
  voiceStop: string;
  voiceTranscribing: string;
  voiceBlockedBrowser: string;
  voiceBlockedApp: string;
  voiceOpenSettings: string;
  voiceFailed: string;
  voiceNothing: string;
  voiceHoldHint: string;
  voiceReleaseToStop: string;
  voiceTapToStop: string;
  bookingNotesPlaceholder: string;
  bookingNotesTitle: string;
  reviewPhotoOpen: string;
  reviewPhotoPrev: string;
  reviewPhotoNext: string;
  masterProfileButton: string;
  masterProfileClose: string;
  masterAboutTitle: string;
  masterReviewsTitle: string;
  masterNoReviews: string;
  masterReviewsLoadError: string;
  myAboutTitle: string;
  myAboutHint: string;
  myAboutPlaceholder: string;
  myCredTitle: string;
  myCredHint: string;
  myCredNudge: string;
  myCredDisclaimer: string;
  myCredKindLicense: string;
  myCredKindInsurance: string;
  myCredKindCertificate: string;
  myCredNamePlaceholder: string;
  myCredIssuerPlaceholder: string;
  myCredValidUntil: string;
  myCredAdd: string;
  myCredRemove: string;
  myCredMax: string;
  masterCredTitle: string;
  masterCredNote: string;
  masterCredValidUntil: string;
  distanceNoneHint: string;
  addressInstead: string;
  addressPlaceholder: string;
  addressCheck: string;
  addressNotFound: string;
  addressLookupError: string;
  addressAttribution: string;
  showDistance: string;
  hideDistance: string;
  distanceLocating: string;
  distanceError: string;
  distanceAway: (d: string) => string;
  nearestSlot: (when: string) => string;
  myAvatarTitle: string;
  settingsSave: string;
  myAvatarChoose: string;
  myAvatarRemove: string;
  myAvatarError: string;
  changeLimitTitle: string;
  changeLimitHint: string;
  changeLimitUntilStart: string;
  changeLimitBefore: (n: number) => string;
  completeAfterStart: string;
  rateMasterTitle: string;
  rateMasterButton: string;
  myBookingInProgress: string;
  myBookingTimeOver: string;
  myBookingNoLocation: string;
  myBookingCallMaster: string;
  mapFullscreen: string;
  mapExitFullscreen: string;
  // клиент подтверждает выполнение (app/review) и ищет заказы по номеру
  jobDoneQuestion: string;
  jobDoneConfirm: string;
  jobDoneProblem: string;
  jobProblemPlaceholder: string;
  jobProblemSend: string;
  jobProblemSent: string;
  jobAnswerError: string;
  findBookingsTitle: string;
  findBookingsHint: string;
  findBookingsButton: string;
  findBookingsPhonePlaceholder: string;
  findBookingsSent: string;
  clientConfirmedJob: string;
  clientReportedProblem: string;
  // components/OrderSummary.tsx
  orderSummaryTitle: string;
  summaryService: string;
  summaryMaster: string;
  summaryWhen: string;
  summaryPrice: string;
  priceToAgree: string;
  masterLocationJustNow: string;
  masterLocationMinutesAgo: (n: number) => string;

  // "Занят сейчас" — general busy toggle, see components/CabinetDashboard.tsx.
  busyTitle: string;
  busyHint: string;
  startBusyButton: string;
  finishBusyButton: string;
  busyStatusSince: (time: string) => string;
  busyUntilText: (time: string) => string;
  busyOpenEndedNote: string;
  busyEstimateLabel: string;
  busyEstimateHint: string;
  busyEstimatePlaceholder: string;
  busySaveEstimateButton: string;
  busyActionError: string;

  // Master changing their own password — components/CabinetDashboard.tsx.
  changePasswordTitle: string;
  currentPasswordPlaceholder: string;
  newPasswordPlaceholder: string;
  confirmNewPasswordPlaceholder: string;
  changePasswordButton: string;
  changingPassword: string;
  changePasswordSuccess: string;
  changePasswordMismatchError: string;
  changePasswordTooShortError: string;
  changePasswordWrongCurrentError: string;
  changePasswordGenericError: string;

  // Master picker — the home page now opens on a list of masters (sorted
  // by rating) instead of jumping straight into the calendar, see
  // components/MasterPicker.tsx.
  pickMasterTitle: string;
  masterListLoadError: string;
  ratingValue: (rating: number, count: number) => string;
  noRatingYet: string;
  /** «12 opinii» / «12 reviews» — master card in the warm client theme. */
  reviewsCount: (n: number) => string;
  newMaster: string;
  chooseMasterButton: string;
  backToMasters: string;
  masterServicesLoadError: string;
  noServicesOffered: string;

  // Per-service price/description, set by the master —
  // components/CabinetDashboard.tsx's services checklist.
  servicePriceMinPlaceholder: string;
  servicePriceMaxPlaceholder: string;
  serviceDescriptionPlaceholder: string;

  // "Мои рабочие часы" — components/WorkingHoursEditor.tsx. Weekly template
  // (multiple intervals per day allowed, e.g. a lunch gap) + per-date
  // exceptions (day off / custom hours on a specific date).
  workingHoursTitle: string;
  workingHoursHint: string;
  workingHoursLoadError: string;
  weekdayLabels: string[]; // index 0=Monday .. 6=Sunday, matches WorkingHoursSlot.weekday
  workingHoursDayOff: string;
  workingHoursFromLabel: string;
  workingHoursToLabel: string;
  workingHoursAddIntervalButton: string;
  workingHoursRemoveIntervalLabel: string;
  workingHoursValidationHint: string;
  workingHoursSaveButton: string;
  workingHoursSaving: string;
  workingHoursSaveError: string;

  workingHoursExceptionsTitle: string;
  workingHoursExceptionsHint: string;
  workingHoursNoExceptions: string;
  workingHoursExceptionDayOffLabel: string;
  workingHoursReasonLabel: string;
  workingHoursDeleteExceptionLabel: string;
  workingHoursExceptionDeleteError: string;

  workingHoursAddExceptionTitle: string;
  workingHoursExceptionDateLabel: string;
  workingHoursExceptionDayOffOption: string;
  workingHoursExceptionCustomHoursOption: string;
  workingHoursExceptionReasonPlaceholder: string;
  workingHoursAddExceptionButton: string;
  workingHoursSavingException: string;
  workingHoursExceptionSaveError: string;

  installAppButton: string;
  installAppIosHint: string;

  // Master calendar (Booksy-style day/week/month grid) — components/MasterCalendar.tsx.
  calendarTitle: string;
  calendarViewDay: string;
  calendarViewWeek: string;
  calendarViewMonth: string;
  calendarPrevLabel: string;
  calendarNextLabel: string;
  calendarTodayButton: string;
  calendarAddLabel: string;
  closedPeriodTitle: string;
  closedPeriodHint: string;
  closedPeriodRestOfToday: string;
  closedPeriodTomorrow: string;
  closedPeriodWeek: string;
  closedPeriodFrom: string;
  closedPeriodTo: string;
  closedPeriodReason: string;
  closedPeriodSave: string;
  closedPeriodRemove: string;
  closedPeriodInvalid: string;
  closedPeriodError: string;
  serviceDurationLabel: string;
  servicePriceMinLabel: string;
  servicePriceMaxLabel: string;
  serviceDescriptionLabel: string;
  myBookingTitle: string;
  myBookingLoadError: string;
  myBookingCancelButton: string;
  myBookingCancelled: string;
  myBookingRescheduleButton: string;
  myBookingPickNewTime: string;
  myBookingNoSlots: string;
  myBookingConfirmMove: string;
  myBookingMoved: string;
  myBookingActionError: string;
  myBookingTooLate: string;
  myBookingTooLateCall: string;
  myBookingMasterOnWay: string;
  myBookingHistoryTitle: string;
  myBookingHistoryEmpty: string;
  forgetMeButton: string;
  forgetMeWarning: string;
  forgetMeConfirm: string;
  forgetMeCancel: string;
  forgetMeDone: string;
  forgetMeError: string;
  pickMasterSearch: string;
  taskSearchPlaceholder: string;
  taskSearchButton: string;
  taskSearching: string;
  taskNone: string;
  taskError: string;
  taskShowAll: string;
  taskServiceFits: string;
  taskFound: (services: string) => string;
  pickMasterSortLabel: string;
  pickMasterSortRating: string;
  pickMasterSortPrice: string;
  pickMasterSortName: string;
  pickMasterAllCategories: string;
  pickMasterNone: string;
  pickMasterPriceFrom: string;
  catElectric: string;
  catPlumbing: string;
  catAssembly: string;
  catRepair: string;
  catOther: string;
  serviceDurationPlaceholder: string;
  completeJobButton: string;
  jobPriceLabel: string;
  jobPriceShort: string;
  tabTeam: string;
  tabAnalytics: string;
  tabClients: string;
  clientsHint: string;
  clientsSearch: string;
  clientsLoadError: string;
  clientsEmpty: string;
  clientBlacklistBadge: string;
  clientStatOrders: string;
  clientStatDone: string;
  clientStatCancelled: string;
  clientStatNoShow: string;
  clientStatRevenue: string;
  clientLastOrder: string;
  clientBack: string;
  clientOnBlacklist: string;
  clientNoteTitle: string;
  clientNotePlaceholder: string;
  clientNoteSave: string;
  clientNoteSaved: string;
  clientSaveError: string;
  clientBlacklistTitle: string;
  clientBlacklistHint: string;
  clientBlacklistAdd: string;
  clientBlacklistRemove: string;
  clientBlacklistReasonLabel: string;
  clientReasonNoPayment: string;
  clientReasonNoAccess: string;
  clientReasonRude: string;
  clientReasonOther: string;
  clientBlacklistCommentPlaceholder: string;
  clientBlacklistConfirm: string;
  clientBlacklistCancel: string;
  clientHistoryTitle: string;
  clientHistoryEmpty: string;
  clientWarningInOrder: string;
  clientNoteInOrder: string;
  permClientsManage: string;
  staffAddTitle: string;
  staffNameLabel: string;
  staffEmailLabel: string;
  staffPasswordLabel: string;
  staffRoleLabel: string;
  staffPermissionsLabel: string;
  staffResetPerms: string;
  staffCreateButton: string;
  staffDeleteButton: string;
  staffSaveError: string;
  staffOwnerFixed: string;
  roleWorkerLimited: string;
  roleWorker: string;
  roleManager: string;
  roleOwner: string;
  permCalendarView: string;
  permBookingsStatus: string;
  permBookingsCreate: string;
  permBlocksManage: string;
  permServicesEdit: string;
  permHoursEdit: string;
  permSettingsEdit: string;
  permAnalyticsView: string;
  permStaffManage: string;
  analyticsTitle: string;
  analyticsFrom: string;
  analyticsTo: string;
  analyticsApply: string;
  analyticsEmpty: string;
  analyticsColJob: string;
  analyticsColDone: string;
  analyticsColCancelled: string;
  analyticsColNoShow: string;
  analyticsColHours: string;
  analyticsColAvgTime: string;
  analyticsColRevenue: string;
  analyticsColAvgCheck: string;
  analyticsNote: string;
  calendarMoreEvents: (n: number) => string;
  calendarLoadError: string;
  calendarChooseActionTitle: string;
  calendarAddBookingButton: string;
  calendarBlockTimeButton: string;
  calendarCloseButton: string;
  calendarNewBookingTitle: string;
  calendarServiceLabel: string;
  calendarTimeLabel: string;
  calendarEndTimeLabel: string;
  calendarDurationLabel: string;
  calendarClientNameLabel: string;
  calendarClientNamePlaceholder: string;
  calendarClientPhoneLabel: string;
  calendarClientPhonePlaceholder: string;
  calendarNotesLabel: string;
  calendarNotesPlaceholder: string;
  calendarCreatingBooking: string;
  calendarCreateBookingButton: string;
  calendarCreateBookingError: string;
  calendarConflictError: string;
  calendarNewBlockTitle: string;
  calendarBlockReasonLabel: string;
  calendarBlockReasonPlaceholder: string;
  calendarCreatingBlock: string;
  calendarCreateBlockButton: string;
  calendarCreateBlockError: string;
  calendarDeleteBlockError: string;
  calendarEditTimeButton: string;
  calendarBlockDetailsTitle: string;
  calendarDeletingBlock: string;
  calendarDeleteBlockButton: string;
  calendarRescheduleError: string;
  calendarSavingTime: string;
  calendarSaveTimeButton: string;

  reviewPageTitle: string;
  reviewPageSubtitle: (
    provider: string,
    service: string,
    date: string,
  ) => string;
  reviewRatingLabel: string;
  reviewTextPlaceholder: string;
  reviewPhotosLabel: string;
  reviewSubmitButton: string;
  reviewSubmitting: string;
  reviewThankYou: string;
  reviewInviteLoadError: string;
  reviewAlreadySubmitted: string;
  reviewSubmitError: string;
  reviewRatingRequired: string;
  reviewPhotoTooBig: string;
  reviewPhotosMax: string;
  reviewRemovePhoto: string;
  reviewsSectionTitle: string;
  reviewsEmpty: string;
  reviewsLoadError: string;
  travelBack: string;
  travelLateWarning: (prev: string, arrive: string, late: number) => string;
  travelConfirmAnyway: string;
  myBookingLate: (n: number) => string;
  cityUseLocation: string;
  cityLocating: string;
  cityLocationError: string;
  cityNoMastersYet: string;
  cityNoMasters: string;
  pushStatusTitle: string;
  pushStatusChecking: string;
  pushStatusOn: string;
  pushStatusDenied: string;
  pushStatusUnavailable: string;
  pushStatusError: (message: string) => string;
  pushEnableButton: string;
  cityPickTitle: string;
  cityChange: string;
  cityCurrent: (city: string) => string;
  noCities: string;
  bookingConfirmWithin: (n: number) => string;
  bookingConfirmAfter: (time: string) => string;
  confirmCountdown: (time: string) => string;
  confirmWaitsForHours: (time: string) => string;
  confirmExpired: string;
  confirmDeadlinePassedError: string;
  travelPickTitle: string;
  travelMinutesChip: (n: number) => string;
  travelInfo: (n: number, time: string) => string;
  myCitiesTitle: string;
  myCitiesHint: string;
  myCitiesSave: string;
  myCitiesSaved: string;
  myCitiesError: string;
  myCitiesMinOne: string;
  myBookingTravel: (n: number, arrive: string, depart: string) => string;
  myBookingTrackingSoon: (time: string) => string;
  myBookingTimedOut: string;
  bookAnotherMaster: string;
  analyticsColTimedOut: string;
  legalBack: string;
  footerTerms: string;
  footerPrivacy: string;
  consentPrefix: string;
  consentAnd: string;
  consentRequired: string;
  masterTermsTitle: string;
  masterTermsText: string;
  masterTermsContinue: string;
}

export function buildTranslations(map: TranslationMap): Translations {
  return {
    brandName: pick(map, "brandName"),
    heroTitle: pick(map, "heroTitle"),
    heroSubtitle: pick(map, "heroSubtitle"),
    timeOfDayMorning: pick(map, "timeOfDayMorning"),
    timeOfDayAfternoon: pick(map, "timeOfDayAfternoon"),
    timeOfDayEvening: pick(map, "timeOfDayEvening"),
    continueToFormButton: pick(map, "continueToFormButton"),
    loading: pick(map, "loading"),
    catalogLoadError: pick(map, "catalogLoadError"),
    pickServiceTitle: pick(map, "pickServiceTitle"),
    changeService: pick(map, "changeService"),
    durationMinutes: (n) => interpolate(pick(map, "durationMinutes"), { n }),
    slotsLoading: pick(map, "slotsLoading"),
    slotsLoadError: pick(map, "slotsLoadError"),
    noSlotsInRange: (days) =>
      interpolate(pick(map, "noSlotsInRange"), { days }),
    namePlaceholder: pick(map, "namePlaceholder"),
    phonePlaceholder: pick(map, "phonePlaceholder"),
    submitBooking: pick(map, "submitBooking"),
    submitting: pick(map, "submitting"),
    slotTakenError: pick(map, "slotTakenError"),
    genericSubmitError: pick(map, "genericSubmitError"),
    bookingCreatedTitle: pick(map, "bookingCreatedTitle"),
    bookingPending: pick(map, "bookingPending"),
    bookingConfirmed: pick(map, "bookingConfirmed"),
    bookAgain: pick(map, "bookAgain"),
    today: pick(map, "today"),
    tomorrow: pick(map, "tomorrow"),
    priceFrom: (v) => interpolate(pick(map, "priceFrom"), { v }),
    priceRange: (min, max) =>
      interpolate(pick(map, "priceRange"), { min, max }),
    callOutFeeLine: (fee) => interpolate(pick(map, "callOutFeeLine"), { fee }),
    pageTitle: pick(map, "pageTitle"),
    pageDescription: pick(map, "pageDescription"),
    defaultMasterName: pick(map, "defaultMasterName"),

    cabinetLink: pick(map, "cabinetLink"),
    homeWhereIsMaster: pick(map, "homeWhereIsMaster"),
    homeBookingPending: pick(map, "homeBookingPending"),
    homeBookingConfirmed: pick(map, "homeBookingConfirmed"),
    homeCancelSure: pick(map, "homeCancelSure"),
    homeKeepBooking: pick(map, "homeKeepBooking"),
    homeHistoryTitle: pick(map, "homeHistoryTitle"),
    homeBookingOpen: pick(map, "homeBookingOpen"),
    phoneInvalid: pick(map, "phoneInvalid"),
    clientPhoneVisibleLabel: pick(map, "clientPhoneVisibleLabel"),
    masterPhone: pick(map, "masterPhone"),
    myPhoneTitle: pick(map, "myPhoneTitle"),
    myPhonePlaceholder: pick(map, "myPhonePlaceholder"),
    myPhoneVisAlways: pick(map, "myPhoneVisAlways"),
    myPhoneVisAfterBooking: pick(map, "myPhoneVisAfterBooking"),
    myPhoneVisAfterConfirm: pick(map, "myPhoneVisAfterConfirm"),
    myPhoneSave: pick(map, "myPhoneSave"),
    myPhoneSaved: pick(map, "myPhoneSaved"),
    myPhoneError: pick(map, "myPhoneError"),
    geoKeepAliveHint: pick(map, "geoKeepAliveHint"),
    geoKeepAliveBattery: pick(map, "geoKeepAliveBattery"),
    geoKeepAliveBatteryOk: pick(map, "geoKeepAliveBatteryOk"),
    geoKeepAliveAutostart: pick(map, "geoKeepAliveAutostart"),
    geoKeepAliveAutostartHint: pick(map, "geoKeepAliveAutostartHint"),
    geoKeepAliveLock: pick(map, "geoKeepAliveLock"),
    cabinetLoading: pick(map, "cabinetLoading"),
    cabinetLoginTitle: pick(map, "cabinetLoginTitle"),
    emailPlaceholder: pick(map, "emailPlaceholder"),
    passwordPlaceholder: pick(map, "passwordPlaceholder"),
    showPassword: pick(map, "showPassword"),
    hidePassword: pick(map, "hidePassword"),
    loginButton: pick(map, "loginButton"),
    loggingIn: pick(map, "loggingIn"),
    loginError: pick(map, "loginError"),
    loginGenericError: pick(map, "loginGenericError"),
    logoutButton: pick(map, "logoutButton"),
    backToBooking: pick(map, "backToBooking"),
    cabinetTitle: (providerName) =>
      interpolate(pick(map, "cabinetTitle"), { name: providerName }),
    cabinetLoadError: pick(map, "cabinetLoadError"),
    settingsTitle: pick(map, "settingsTitle"),
    requiresConfirmationLabel: pick(map, "requiresConfirmationLabel"),
    requiresConfirmationHint: pick(map, "requiresConfirmationHint"),
    settingsSaveError: pick(map, "settingsSaveError"),
    callOutFeeLabel: pick(map, "callOutFeeLabel"),
    callOutFeeHint: pick(map, "callOutFeeHint"),
    callOutFeePlaceholder: pick(map, "callOutFeePlaceholder"),
    servicesOfferedTitle: pick(map, "servicesOfferedTitle"),
    servicesOfferedHint: pick(map, "servicesOfferedHint"),
    noActiveServices: pick(map, "noActiveServices"),
    servicesSaveError: pick(map, "servicesSaveError"),
    serviceEditButton: pick(map, "serviceEditButton"),
    serviceDeleteButton: pick(map, "serviceDeleteButton"),
    serviceDeleteConfirm: pick(map, "serviceDeleteConfirm"),
    serviceNameLabel: pick(map, "serviceNameLabel"),
    serviceCategoryLabel: pick(map, "serviceCategoryLabel"),
    serviceSaveButton: pick(map, "serviceSaveButton"),
    serviceCancelButton: pick(map, "serviceCancelButton"),
    serviceCustomBadge: pick(map, "serviceCustomBadge"),
    serviceRenameStandardHint: pick(map, "serviceRenameStandardHint"),
    serviceAddTitle: pick(map, "serviceAddTitle"),
    serviceAddButton: pick(map, "serviceAddButton"),
    serviceAddError: pick(map, "serviceAddError"),
    servicesRemovedTitle: pick(map, "servicesRemovedTitle"),
    serviceRestoreButton: pick(map, "serviceRestoreButton"),
    bookingsTitle: pick(map, "bookingsTitle"),
    noBookings: pick(map, "noBookings"),
    bookingStatusLabel: {
      pending: pick(map, "bookingStatus.pending"),
      confirmed: pick(map, "bookingStatus.confirmed"),
      completed: pick(map, "bookingStatus.completed"),
      cancelled: pick(map, "bookingStatus.cancelled"),
      no_show: pick(map, "bookingStatus.no_show"),
    },
    confirmBookingButton: pick(map, "confirmBookingButton"),
    cancelBookingButton: pick(map, "cancelBookingButton"),
    bookingActionError: pick(map, "bookingActionError"),

    shareLocationLabel: pick(map, "shareLocationLabel"),
    shareLocationHint: pick(map, "shareLocationHint"),
    locationSharingActive: pick(map, "locationSharingActive"),
    locationSharingWaiting: pick(map, "locationSharingWaiting"),
    locationSharingDenied: pick(map, "locationSharingDenied"),
    locationSharingUnsupported: pick(map, "locationSharingUnsupported"),
    locationSharingError: pick(map, "locationSharingError"),
    shareLocationHintApp: pick(map, "shareLocationHintApp"),
    locationSharingDeniedApp: pick(map, "locationSharingDeniedApp"),
    locationNotificationTitle: pick(map, "locationNotificationTitle"),
    locationNotificationText: pick(map, "locationNotificationText"),
    locationAlwaysHint: pick(map, "locationAlwaysHint"),
    locationAlwaysButton: pick(map, "locationAlwaysButton"),
    masterLocationTitle: pick(map, "masterLocationTitle"),
    masterPhotoOpen: pick(map, "masterPhotoOpen"),
    voiceStart: pick(map, "voiceStart"),
    voiceStop: pick(map, "voiceStop"),
    voiceTranscribing: pick(map, "voiceTranscribing"),
    voiceBlockedBrowser: pick(map, "voiceBlockedBrowser"),
    voiceBlockedApp: pick(map, "voiceBlockedApp"),
    voiceOpenSettings: pick(map, "voiceOpenSettings"),
    voiceFailed: pick(map, "voiceFailed"),
    voiceNothing: pick(map, "voiceNothing"),
    voiceHoldHint: pick(map, "voiceHoldHint"),
    voiceReleaseToStop: pick(map, "voiceReleaseToStop"),
    voiceTapToStop: pick(map, "voiceTapToStop"),
    bookingNotesPlaceholder: pick(map, "bookingNotesPlaceholder"),
    bookingNotesTitle: pick(map, "bookingNotesTitle"),
    reviewPhotoOpen: pick(map, "reviewPhotoOpen"),
    reviewPhotoPrev: pick(map, "reviewPhotoPrev"),
    reviewPhotoNext: pick(map, "reviewPhotoNext"),
    masterProfileButton: pick(map, "masterProfileButton"),
    masterProfileClose: pick(map, "masterProfileClose"),
    masterAboutTitle: pick(map, "masterAboutTitle"),
    masterReviewsTitle: pick(map, "masterReviewsTitle"),
    masterNoReviews: pick(map, "masterNoReviews"),
    masterReviewsLoadError: pick(map, "masterReviewsLoadError"),
    myAboutTitle: pick(map, "myAboutTitle"),
    myAboutHint: pick(map, "myAboutHint"),
    myAboutPlaceholder: pick(map, "myAboutPlaceholder"),
    myCredTitle: pick(map, "myCredTitle"),
    myCredHint: pick(map, "myCredHint"),
    myCredNudge: pick(map, "myCredNudge"),
    myCredDisclaimer: pick(map, "myCredDisclaimer"),
    myCredKindLicense: pick(map, "myCredKindLicense"),
    myCredKindInsurance: pick(map, "myCredKindInsurance"),
    myCredKindCertificate: pick(map, "myCredKindCertificate"),
    myCredNamePlaceholder: pick(map, "myCredNamePlaceholder"),
    myCredIssuerPlaceholder: pick(map, "myCredIssuerPlaceholder"),
    myCredValidUntil: pick(map, "myCredValidUntil"),
    myCredAdd: pick(map, "myCredAdd"),
    myCredRemove: pick(map, "myCredRemove"),
    myCredMax: pick(map, "myCredMax"),
    masterCredTitle: pick(map, "masterCredTitle"),
    masterCredNote: pick(map, "masterCredNote"),
    masterCredValidUntil: pick(map, "masterCredValidUntil"),
    distanceNoneHint: pick(map, "distanceNoneHint"),
    addressInstead: pick(map, "addressInstead"),
    addressPlaceholder: pick(map, "addressPlaceholder"),
    addressCheck: pick(map, "addressCheck"),
    addressNotFound: pick(map, "addressNotFound"),
    addressLookupError: pick(map, "addressLookupError"),
    addressAttribution: pick(map, "addressAttribution"),
    showDistance: pick(map, "showDistance"),
    hideDistance: pick(map, "hideDistance"),
    distanceLocating: pick(map, "distanceLocating"),
    distanceError: pick(map, "distanceError"),
    distanceAway: (d) => interpolate(pick(map, "distanceAway"), { d }),
    nearestSlot: (when) => interpolate(pick(map, "nearestSlot"), { when }),
    myAvatarTitle: pick(map, "myAvatarTitle"),
    settingsSave: pick(map, "settingsSave"),
    myAvatarChoose: pick(map, "myAvatarChoose"),
    myAvatarRemove: pick(map, "myAvatarRemove"),
    myAvatarError: pick(map, "myAvatarError"),
    changeLimitTitle: pick(map, "changeLimitTitle"),
    changeLimitHint: pick(map, "changeLimitHint"),
    changeLimitUntilStart: pick(map, "changeLimitUntilStart"),
    changeLimitBefore: (n) => interpolate(pick(map, "changeLimitBefore"), { n }),
    completeAfterStart: pick(map, "completeAfterStart"),
    rateMasterTitle: pick(map, "rateMasterTitle"),
    rateMasterButton: pick(map, "rateMasterButton"),
    myBookingInProgress: pick(map, "myBookingInProgress"),
    myBookingTimeOver: pick(map, "myBookingTimeOver"),
    myBookingNoLocation: pick(map, "myBookingNoLocation"),
    myBookingCallMaster: pick(map, "myBookingCallMaster"),
    mapFullscreen: pick(map, "mapFullscreen"),
    mapExitFullscreen: pick(map, "mapExitFullscreen"),
    jobDoneQuestion: pick(map, "jobDoneQuestion"),
    jobDoneConfirm: pick(map, "jobDoneConfirm"),
    jobDoneProblem: pick(map, "jobDoneProblem"),
    jobProblemPlaceholder: pick(map, "jobProblemPlaceholder"),
    jobProblemSend: pick(map, "jobProblemSend"),
    jobProblemSent: pick(map, "jobProblemSent"),
    jobAnswerError: pick(map, "jobAnswerError"),
    findBookingsTitle: pick(map, "findBookingsTitle"),
    findBookingsHint: pick(map, "findBookingsHint"),
    findBookingsButton: pick(map, "findBookingsButton"),
    findBookingsPhonePlaceholder: pick(map, "findBookingsPhonePlaceholder"),
    findBookingsSent: pick(map, "findBookingsSent"),
    clientConfirmedJob: pick(map, "clientConfirmedJob"),
    clientReportedProblem: pick(map, "clientReportedProblem"),
    orderSummaryTitle: pick(map, "orderSummaryTitle"),
    summaryService: pick(map, "summaryService"),
    summaryMaster: pick(map, "summaryMaster"),
    summaryWhen: pick(map, "summaryWhen"),
    summaryPrice: pick(map, "summaryPrice"),
    priceToAgree: pick(map, "priceToAgree"),
    masterLocationJustNow: pick(map, "masterLocationJustNow"),
    masterLocationMinutesAgo: (n) =>
      interpolate(pick(map, "masterLocationMinutesAgo"), { n }),

    busyTitle: pick(map, "busyTitle"),
    busyHint: pick(map, "busyHint"),
    startBusyButton: pick(map, "startBusyButton"),
    finishBusyButton: pick(map, "finishBusyButton"),
    busyStatusSince: (time) =>
      interpolate(pick(map, "busyStatusSince"), { time }),
    busyUntilText: (time) => interpolate(pick(map, "busyUntilText"), { time }),
    busyOpenEndedNote: pick(map, "busyOpenEndedNote"),
    busyEstimateLabel: pick(map, "busyEstimateLabel"),
    busyEstimateHint: pick(map, "busyEstimateHint"),
    busyEstimatePlaceholder: pick(map, "busyEstimatePlaceholder"),
    busySaveEstimateButton: pick(map, "busySaveEstimateButton"),
    busyActionError: pick(map, "busyActionError"),

    changePasswordTitle: pick(map, "changePasswordTitle"),
    currentPasswordPlaceholder: pick(map, "currentPasswordPlaceholder"),
    newPasswordPlaceholder: pick(map, "newPasswordPlaceholder"),
    confirmNewPasswordPlaceholder: pick(map, "confirmNewPasswordPlaceholder"),
    changePasswordButton: pick(map, "changePasswordButton"),
    changingPassword: pick(map, "changingPassword"),
    changePasswordSuccess: pick(map, "changePasswordSuccess"),
    changePasswordMismatchError: pick(map, "changePasswordMismatchError"),
    changePasswordTooShortError: pick(map, "changePasswordTooShortError"),
    changePasswordWrongCurrentError: pick(
      map,
      "changePasswordWrongCurrentError",
    ),
    changePasswordGenericError: pick(map, "changePasswordGenericError"),

    pickMasterTitle: pick(map, "pickMasterTitle"),
    masterListLoadError: pick(map, "masterListLoadError"),
    ratingValue: (rating, count) =>
      interpolate(pick(map, "ratingValue"), { rating, count }),
    noRatingYet: pick(map, "noRatingYet"),
    // Polish plural rules pick the form for both languages: en's strings for
    // "few" and "many" are the same plural, so they come out right too.
    reviewsCount: (n) =>
      interpolate(
        pick(
          map,
          (
            {
              one: "reviewsCountOne",
              few: "reviewsCountFew",
            } as Partial<Record<Intl.LDMLPluralRule, string>>
          )[new Intl.PluralRules("pl").select(n)] ?? "reviewsCountMany",
        ),
        { n },
      ),
    newMaster: pick(map, "newMaster"),
    chooseMasterButton: pick(map, "chooseMasterButton"),
    backToMasters: pick(map, "backToMasters"),
    masterServicesLoadError: pick(map, "masterServicesLoadError"),
    noServicesOffered: pick(map, "noServicesOffered"),

    servicePriceMinPlaceholder: pick(map, "servicePriceMinPlaceholder"),
    servicePriceMaxPlaceholder: pick(map, "servicePriceMaxPlaceholder"),
    serviceDescriptionPlaceholder: pick(map, "serviceDescriptionPlaceholder"),

    workingHoursTitle: pick(map, "workingHoursTitle"),
    workingHoursHint: pick(map, "workingHoursHint"),
    workingHoursLoadError: pick(map, "workingHoursLoadError"),
    weekdayLabels: [
      pick(map, "weekdayMon"),
      pick(map, "weekdayTue"),
      pick(map, "weekdayWed"),
      pick(map, "weekdayThu"),
      pick(map, "weekdayFri"),
      pick(map, "weekdaySat"),
      pick(map, "weekdaySun"),
    ],
    workingHoursDayOff: pick(map, "workingHoursDayOff"),
    workingHoursFromLabel: pick(map, "workingHoursFromLabel"),
    workingHoursToLabel: pick(map, "workingHoursToLabel"),
    workingHoursAddIntervalButton: pick(map, "workingHoursAddIntervalButton"),
    workingHoursRemoveIntervalLabel: pick(
      map,
      "workingHoursRemoveIntervalLabel",
    ),
    workingHoursValidationHint: pick(map, "workingHoursValidationHint"),
    workingHoursSaveButton: pick(map, "workingHoursSaveButton"),
    workingHoursSaving: pick(map, "workingHoursSaving"),
    workingHoursSaveError: pick(map, "workingHoursSaveError"),

    workingHoursExceptionsTitle: pick(map, "workingHoursExceptionsTitle"),
    workingHoursExceptionsHint: pick(map, "workingHoursExceptionsHint"),
    workingHoursNoExceptions: pick(map, "workingHoursNoExceptions"),
    workingHoursExceptionDayOffLabel: pick(
      map,
      "workingHoursExceptionDayOffLabel",
    ),
    workingHoursReasonLabel: pick(map, "workingHoursReasonLabel"),
    workingHoursDeleteExceptionLabel: pick(
      map,
      "workingHoursDeleteExceptionLabel",
    ),
    workingHoursExceptionDeleteError: pick(
      map,
      "workingHoursExceptionDeleteError",
    ),

    workingHoursAddExceptionTitle: pick(map, "workingHoursAddExceptionTitle"),
    workingHoursExceptionDateLabel: pick(map, "workingHoursExceptionDateLabel"),
    workingHoursExceptionDayOffOption: pick(
      map,
      "workingHoursExceptionDayOffOption",
    ),
    workingHoursExceptionCustomHoursOption: pick(
      map,
      "workingHoursExceptionCustomHoursOption",
    ),
    workingHoursExceptionReasonPlaceholder: pick(
      map,
      "workingHoursExceptionReasonPlaceholder",
    ),
    workingHoursAddExceptionButton: pick(map, "workingHoursAddExceptionButton"),
    workingHoursSavingException: pick(map, "workingHoursSavingException"),
    workingHoursExceptionSaveError: pick(map, "workingHoursExceptionSaveError"),

    installAppButton: pick(map, "installAppButton"),
    installAppIosHint: pick(map, "installAppIosHint"),

    calendarTitle: pick(map, "calendarTitle"),
    calendarViewDay: pick(map, "calendarViewDay"),
    calendarViewWeek: pick(map, "calendarViewWeek"),
    calendarViewMonth: pick(map, "calendarViewMonth"),
    calendarPrevLabel: pick(map, "calendarPrevLabel"),
    calendarNextLabel: pick(map, "calendarNextLabel"),
    calendarTodayButton: pick(map, "calendarTodayButton"),
    calendarAddLabel: pick(map, "calendarAddLabel"),
    closedPeriodTitle: pick(map, "closedPeriodTitle"),
    closedPeriodHint: pick(map, "closedPeriodHint"),
    closedPeriodRestOfToday: pick(map, "closedPeriodRestOfToday"),
    closedPeriodTomorrow: pick(map, "closedPeriodTomorrow"),
    closedPeriodWeek: pick(map, "closedPeriodWeek"),
    closedPeriodFrom: pick(map, "closedPeriodFrom"),
    closedPeriodTo: pick(map, "closedPeriodTo"),
    closedPeriodReason: pick(map, "closedPeriodReason"),
    closedPeriodSave: pick(map, "closedPeriodSave"),
    closedPeriodRemove: pick(map, "closedPeriodRemove"),
    closedPeriodInvalid: pick(map, "closedPeriodInvalid"),
    closedPeriodError: pick(map, "closedPeriodError"),
    serviceDurationLabel: pick(map, "serviceDurationLabel"),
    servicePriceMinLabel: pick(map, "servicePriceMinLabel"),
    servicePriceMaxLabel: pick(map, "servicePriceMaxLabel"),
    serviceDescriptionLabel: pick(map, "serviceDescriptionLabel"),
    myBookingTitle: pick(map, "myBookingTitle"),
    myBookingLoadError: pick(map, "myBookingLoadError"),
    myBookingCancelButton: pick(map, "myBookingCancelButton"),
    myBookingCancelled: pick(map, "myBookingCancelled"),
    myBookingRescheduleButton: pick(map, "myBookingRescheduleButton"),
    myBookingPickNewTime: pick(map, "myBookingPickNewTime"),
    myBookingNoSlots: pick(map, "myBookingNoSlots"),
    myBookingConfirmMove: pick(map, "myBookingConfirmMove"),
    myBookingMoved: pick(map, "myBookingMoved"),
    myBookingActionError: pick(map, "myBookingActionError"),
    myBookingTooLate: pick(map, "myBookingTooLate"),
    myBookingTooLateCall: pick(map, "myBookingTooLateCall"),
    myBookingMasterOnWay: pick(map, "myBookingMasterOnWay"),
    myBookingHistoryTitle: pick(map, "myBookingHistoryTitle"),
    myBookingHistoryEmpty: pick(map, "myBookingHistoryEmpty"),
    forgetMeButton: pick(map, "forgetMeButton"),
    forgetMeWarning: pick(map, "forgetMeWarning"),
    forgetMeConfirm: pick(map, "forgetMeConfirm"),
    forgetMeCancel: pick(map, "forgetMeCancel"),
    forgetMeDone: pick(map, "forgetMeDone"),
    forgetMeError: pick(map, "forgetMeError"),
    pickMasterSearch: pick(map, "pickMasterSearch"),
    taskSearchPlaceholder: pick(map, "taskSearchPlaceholder"),
    taskSearchButton: pick(map, "taskSearchButton"),
    taskSearching: pick(map, "taskSearching"),
    taskNone: pick(map, "taskNone"),
    taskError: pick(map, "taskError"),
    taskShowAll: pick(map, "taskShowAll"),
    taskServiceFits: pick(map, "taskServiceFits"),
    taskFound: (services) =>
      interpolate(pick(map, "taskFound"), { services }),
    pickMasterSortLabel: pick(map, "pickMasterSortLabel"),
    pickMasterSortRating: pick(map, "pickMasterSortRating"),
    pickMasterSortPrice: pick(map, "pickMasterSortPrice"),
    pickMasterSortName: pick(map, "pickMasterSortName"),
    pickMasterAllCategories: pick(map, "pickMasterAllCategories"),
    pickMasterNone: pick(map, "pickMasterNone"),
    pickMasterPriceFrom: pick(map, "pickMasterPriceFrom"),
    catElectric: pick(map, "catElectric"),
    catPlumbing: pick(map, "catPlumbing"),
    catAssembly: pick(map, "catAssembly"),
    catRepair: pick(map, "catRepair"),
    catOther: pick(map, "catOther"),
    serviceDurationPlaceholder: pick(map, "serviceDurationPlaceholder"),
    completeJobButton: pick(map, "completeJobButton"),
    jobPriceLabel: pick(map, "jobPriceLabel"),
    jobPriceShort: pick(map, "jobPriceShort"),
    tabTeam: pick(map, "tabTeam"),
    tabAnalytics: pick(map, "tabAnalytics"),
    tabClients: pick(map, "tabClients"),
    clientsHint: pick(map, "clientsHint"),
    clientsSearch: pick(map, "clientsSearch"),
    clientsLoadError: pick(map, "clientsLoadError"),
    clientsEmpty: pick(map, "clientsEmpty"),
    clientBlacklistBadge: pick(map, "clientBlacklistBadge"),
    clientStatOrders: pick(map, "clientStatOrders"),
    clientStatDone: pick(map, "clientStatDone"),
    clientStatCancelled: pick(map, "clientStatCancelled"),
    clientStatNoShow: pick(map, "clientStatNoShow"),
    clientStatRevenue: pick(map, "clientStatRevenue"),
    clientLastOrder: pick(map, "clientLastOrder"),
    clientBack: pick(map, "clientBack"),
    clientOnBlacklist: pick(map, "clientOnBlacklist"),
    clientNoteTitle: pick(map, "clientNoteTitle"),
    clientNotePlaceholder: pick(map, "clientNotePlaceholder"),
    clientNoteSave: pick(map, "clientNoteSave"),
    clientNoteSaved: pick(map, "clientNoteSaved"),
    clientSaveError: pick(map, "clientSaveError"),
    clientBlacklistTitle: pick(map, "clientBlacklistTitle"),
    clientBlacklistHint: pick(map, "clientBlacklistHint"),
    clientBlacklistAdd: pick(map, "clientBlacklistAdd"),
    clientBlacklistRemove: pick(map, "clientBlacklistRemove"),
    clientBlacklistReasonLabel: pick(map, "clientBlacklistReasonLabel"),
    clientReasonNoPayment: pick(map, "clientReasonNoPayment"),
    clientReasonNoAccess: pick(map, "clientReasonNoAccess"),
    clientReasonRude: pick(map, "clientReasonRude"),
    clientReasonOther: pick(map, "clientReasonOther"),
    clientBlacklistCommentPlaceholder: pick(map, "clientBlacklistCommentPlaceholder"),
    clientBlacklistConfirm: pick(map, "clientBlacklistConfirm"),
    clientBlacklistCancel: pick(map, "clientBlacklistCancel"),
    clientHistoryTitle: pick(map, "clientHistoryTitle"),
    clientHistoryEmpty: pick(map, "clientHistoryEmpty"),
    clientWarningInOrder: pick(map, "clientWarningInOrder"),
    clientNoteInOrder: pick(map, "clientNoteInOrder"),
    permClientsManage: pick(map, "permClientsManage"),
    staffAddTitle: pick(map, "staffAddTitle"),
    staffNameLabel: pick(map, "staffNameLabel"),
    staffEmailLabel: pick(map, "staffEmailLabel"),
    staffPasswordLabel: pick(map, "staffPasswordLabel"),
    staffRoleLabel: pick(map, "staffRoleLabel"),
    staffPermissionsLabel: pick(map, "staffPermissionsLabel"),
    staffResetPerms: pick(map, "staffResetPerms"),
    staffCreateButton: pick(map, "staffCreateButton"),
    staffDeleteButton: pick(map, "staffDeleteButton"),
    staffSaveError: pick(map, "staffSaveError"),
    staffOwnerFixed: pick(map, "staffOwnerFixed"),
    roleWorkerLimited: pick(map, "roleWorkerLimited"),
    roleWorker: pick(map, "roleWorker"),
    roleManager: pick(map, "roleManager"),
    roleOwner: pick(map, "roleOwner"),
    permCalendarView: pick(map, "permCalendarView"),
    permBookingsStatus: pick(map, "permBookingsStatus"),
    permBookingsCreate: pick(map, "permBookingsCreate"),
    permBlocksManage: pick(map, "permBlocksManage"),
    permServicesEdit: pick(map, "permServicesEdit"),
    permHoursEdit: pick(map, "permHoursEdit"),
    permSettingsEdit: pick(map, "permSettingsEdit"),
    permAnalyticsView: pick(map, "permAnalyticsView"),
    permStaffManage: pick(map, "permStaffManage"),
    analyticsTitle: pick(map, "analyticsTitle"),
    analyticsFrom: pick(map, "analyticsFrom"),
    analyticsTo: pick(map, "analyticsTo"),
    analyticsApply: pick(map, "analyticsApply"),
    analyticsEmpty: pick(map, "analyticsEmpty"),
    analyticsColJob: pick(map, "analyticsColJob"),
    analyticsColDone: pick(map, "analyticsColDone"),
    analyticsColCancelled: pick(map, "analyticsColCancelled"),
    analyticsColNoShow: pick(map, "analyticsColNoShow"),
    analyticsColHours: pick(map, "analyticsColHours"),
    analyticsColAvgTime: pick(map, "analyticsColAvgTime"),
    analyticsColRevenue: pick(map, "analyticsColRevenue"),
    analyticsColAvgCheck: pick(map, "analyticsColAvgCheck"),
    analyticsNote: pick(map, "analyticsNote"),
    calendarMoreEvents: (n) =>
      interpolate(pick(map, "calendarMoreEvents"), { n }),
    calendarLoadError: pick(map, "calendarLoadError"),
    calendarChooseActionTitle: pick(map, "calendarChooseActionTitle"),
    calendarAddBookingButton: pick(map, "calendarAddBookingButton"),
    calendarBlockTimeButton: pick(map, "calendarBlockTimeButton"),
    calendarCloseButton: pick(map, "calendarCloseButton"),
    calendarNewBookingTitle: pick(map, "calendarNewBookingTitle"),
    calendarServiceLabel: pick(map, "calendarServiceLabel"),
    calendarTimeLabel: pick(map, "calendarTimeLabel"),
    calendarEndTimeLabel: pick(map, "calendarEndTimeLabel"),
    calendarDurationLabel: pick(map, "calendarDurationLabel"),
    calendarClientNameLabel: pick(map, "calendarClientNameLabel"),
    calendarClientNamePlaceholder: pick(map, "calendarClientNamePlaceholder"),
    calendarClientPhoneLabel: pick(map, "calendarClientPhoneLabel"),
    calendarClientPhonePlaceholder: pick(map, "calendarClientPhonePlaceholder"),
    calendarNotesLabel: pick(map, "calendarNotesLabel"),
    calendarNotesPlaceholder: pick(map, "calendarNotesPlaceholder"),
    calendarCreatingBooking: pick(map, "calendarCreatingBooking"),
    calendarCreateBookingButton: pick(map, "calendarCreateBookingButton"),
    calendarCreateBookingError: pick(map, "calendarCreateBookingError"),
    calendarConflictError: pick(map, "calendarConflictError"),
    calendarNewBlockTitle: pick(map, "calendarNewBlockTitle"),
    calendarBlockReasonLabel: pick(map, "calendarBlockReasonLabel"),
    calendarBlockReasonPlaceholder: pick(map, "calendarBlockReasonPlaceholder"),
    calendarCreatingBlock: pick(map, "calendarCreatingBlock"),
    calendarCreateBlockButton: pick(map, "calendarCreateBlockButton"),
    calendarCreateBlockError: pick(map, "calendarCreateBlockError"),
    calendarDeleteBlockError: pick(map, "calendarDeleteBlockError"),
    calendarEditTimeButton: pick(map, "calendarEditTimeButton"),
    calendarBlockDetailsTitle: pick(map, "calendarBlockDetailsTitle"),
    calendarDeletingBlock: pick(map, "calendarDeletingBlock"),
    calendarDeleteBlockButton: pick(map, "calendarDeleteBlockButton"),
    calendarRescheduleError: pick(map, "calendarRescheduleError"),
    calendarSavingTime: pick(map, "calendarSavingTime"),
    calendarSaveTimeButton: pick(map, "calendarSaveTimeButton"),

    reviewPageTitle: pick(map, "reviewPageTitle"),
    reviewPageSubtitle: (provider, service, date) =>
      interpolate(pick(map, "reviewPageSubtitle"), { provider, service, date }),
    reviewRatingLabel: pick(map, "reviewRatingLabel"),
    reviewTextPlaceholder: pick(map, "reviewTextPlaceholder"),
    reviewPhotosLabel: pick(map, "reviewPhotosLabel"),
    reviewSubmitButton: pick(map, "reviewSubmitButton"),
    reviewSubmitting: pick(map, "reviewSubmitting"),
    reviewThankYou: pick(map, "reviewThankYou"),
    reviewInviteLoadError: pick(map, "reviewInviteLoadError"),
    reviewAlreadySubmitted: pick(map, "reviewAlreadySubmitted"),
    reviewSubmitError: pick(map, "reviewSubmitError"),
    reviewRatingRequired: pick(map, "reviewRatingRequired"),
    reviewPhotoTooBig: pick(map, "reviewPhotoTooBig"),
    reviewPhotosMax: pick(map, "reviewPhotosMax"),
    reviewRemovePhoto: pick(map, "reviewRemovePhoto"),
    reviewsSectionTitle: pick(map, "reviewsSectionTitle"),
    reviewsEmpty: pick(map, "reviewsEmpty"),
    reviewsLoadError: pick(map, "reviewsLoadError"),
    travelBack: pick(map, "travelBack"),
    travelLateWarning: (prev, arrive, late) =>
      interpolate(pick(map, "travelLateWarning"), { prev, arrive, late }),
    travelConfirmAnyway: pick(map, "travelConfirmAnyway"),
    myBookingLate: (n) =>
      interpolate(pick(map, "myBookingLate"), { n }),
    cityUseLocation: pick(map, "cityUseLocation"),
    cityLocating: pick(map, "cityLocating"),
    cityLocationError: pick(map, "cityLocationError"),
    cityNoMastersYet: pick(map, "cityNoMastersYet"),
    cityNoMasters: pick(map, "cityNoMasters"),
    pushStatusTitle: pick(map, "pushStatusTitle"),
    pushStatusChecking: pick(map, "pushStatusChecking"),
    pushStatusOn: pick(map, "pushStatusOn"),
    pushStatusDenied: pick(map, "pushStatusDenied"),
    pushStatusUnavailable: pick(map, "pushStatusUnavailable"),
    pushStatusError: (message) =>
      interpolate(pick(map, "pushStatusError"), { message }),
    pushEnableButton: pick(map, "pushEnableButton"),
    cityPickTitle: pick(map, "cityPickTitle"),
    cityChange: pick(map, "cityChange"),
    cityCurrent: (city) =>
      interpolate(pick(map, "cityCurrent"), { city }),
    noCities: pick(map, "noCities"),
    bookingConfirmWithin: (n) =>
      interpolate(pick(map, "bookingConfirmWithin"), { n }),
    bookingConfirmAfter: (time) =>
      interpolate(pick(map, "bookingConfirmAfter"), { time }),
    confirmCountdown: (time) =>
      interpolate(pick(map, "confirmCountdown"), { time }),
    confirmWaitsForHours: (time) =>
      interpolate(pick(map, "confirmWaitsForHours"), { time }),
    confirmExpired: pick(map, "confirmExpired"),
    confirmDeadlinePassedError: pick(map, "confirmDeadlinePassedError"),
    travelPickTitle: pick(map, "travelPickTitle"),
    travelMinutesChip: (n) =>
      interpolate(pick(map, "travelMinutesChip"), { n }),
    travelInfo: (n, time) =>
      interpolate(pick(map, "travelInfo"), { n, time }),
    myCitiesTitle: pick(map, "myCitiesTitle"),
    myCitiesHint: pick(map, "myCitiesHint"),
    myCitiesSave: pick(map, "myCitiesSave"),
    myCitiesSaved: pick(map, "myCitiesSaved"),
    myCitiesError: pick(map, "myCitiesError"),
    myCitiesMinOne: pick(map, "myCitiesMinOne"),
    myBookingTravel: (n, arrive, depart) =>
      interpolate(pick(map, "myBookingTravel"), { n, arrive, depart }),
    myBookingTrackingSoon: (time) =>
      interpolate(pick(map, "myBookingTrackingSoon"), { time }),
    myBookingTimedOut: pick(map, "myBookingTimedOut"),
    bookAnotherMaster: pick(map, "bookAnotherMaster"),
    analyticsColTimedOut: pick(map, "analyticsColTimedOut"),
    legalBack: pick(map, "legalBack"),
    footerTerms: pick(map, "footerTerms"),
    footerPrivacy: pick(map, "footerPrivacy"),
    consentPrefix: pick(map, "consentPrefix"),
    consentAnd: pick(map, "consentAnd"),
    consentRequired: pick(map, "consentRequired"),
    masterTermsTitle: pick(map, "masterTermsTitle"),
    masterTermsText: pick(map, "masterTermsText"),
    masterTermsContinue: pick(map, "masterTermsContinue"),
  };
}
