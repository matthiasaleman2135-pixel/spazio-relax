import {
  cashAmount,
  netAmount,
  withPaymentFee,
  PAYMENT_FEES,
  createAppointment,
  createGiftCard,
  createGiftCardSaleEntry,
  saleDiscount,
  findGiftCard,
  generateGiftCardCode,
  giftCardBalance,
  giftCardUsed,
  splitGiftCardPayment,
  addDaysISO,
  createCoupon,
  createCouponSaleEntry,
  createCouponTemplate,
  couponRemaining,
  couponSessionsLeft,
  createDepositEntry,
  depositAmount,
  isPrepaidExpired,
  prepaidExpiry,
  PREPAID_VALID_DAYS,
  createExpenseEntry,
  completeServiceSale,
  escapeHTML,
  findClientProfile,
  findSlotConflict as findOverlap,
  getServiceProfessionals,
  minutesToTime,
  normalizeDuration,
  newClientKey,
  normalizePhone,
  parseAmountInput,
  profileKey,
  readAppointments,
  readClientProfiles,
  readFinancialEntries,
  setAppointmentStatus,
  summarizeFinancialEntries,
  timeToMinutes,
  normalizeTimeOff,
  timeOffCoversDate,
  timeOffWindow,
  findTimeOff,
  appointmentsDuringTimeOff,
  upsertClientProfile,
  writeAppointments,
  writeClientProfiles,
  writeFinancialEntries,
} from './domain.mjs';
import { createDemoAppointments, defaultDiscounts, professionals, services, TEAM_VERSION } from './data.mjs';
import { SHARED } from './config.mjs';
import { createSupabaseClient, isSupabaseConfigured } from './supabase.mjs';
import { createSync } from './sync.mjs';

const esc = escapeHTML;

// Con la base compartida configurada, todo el equipo ve los mismos datos.
const sharedMode = isSupabaseConfigured(SHARED);
const KEY_SUFFIX = sharedMode ? '-shared' : '';
let sync = null;
let supabaseClient = null;

const STORAGE_KEY = `spazio-relax-demo-appointments-v1${KEY_SUFFIX}`;
const CLIENTS_STORAGE_KEY = `spazio-relax-demo-clients-v1${KEY_SUFFIX}`;
const FINANCIAL_STORAGE_KEY = `spazio-relax-demo-financial-entries-v1${KEY_SUFFIX}`;
const DELETED_CLIENTS_STORAGE_KEY = `spazio-relax-demo-deleted-clients-v1${KEY_SUFFIX}`;
const TICKETS_STORAGE_KEY = `spazio-relax-demo-tickets-v1${KEY_SUFFIX}`;
const SERVICES_STORAGE_KEY = `spazio-relax-service-settings-v1${KEY_SUFFIX}`;
const DISCOUNTS_STORAGE_KEY = `spazio-relax-discounts-v1${KEY_SUFFIX}`;
const CATALOG_STORAGE_KEY = `spazio-relax-service-catalog-v1${KEY_SUFFIX}`;
const GIFTCARDS_STORAGE_KEY = `spazio-relax-gift-cards-v1${KEY_SUFFIX}`;
const TIMEOFF_STORAGE_KEY = `spazio-relax-time-off-v1${KEY_SUFFIX}`;
const BUSINESS_NAME = 'Spazio Relax';
// Abre directo la ventana para dejar una reseña de Spazio Relax (Comercio 2509, Montevideo) en Google Maps.
const GOOGLE_REVIEW_URL_DEFAULT = 'https://search.google.com/local/writereview?placeid=ChIJc0hqKACBn5URmwibZK6hy48';
// Abre Google Maps con el camino hasta el local (para el mensaje de la gift card).
// Link corto a la ficha de Spazio Relax en Google Maps (el mismo lugar del link que pasó Mónica).
// WhatsApp muestra la vista previa con el nombre del local y al tocarlo abre Maps para ver cómo llegar.
const GOOGLE_MAPS_PLACE_URL_DEFAULT = 'https://maps.app.goo.gl/hMU9X3MFVEA1SvG17';
const LOGO_URL = 'assets/logo-spazio-relax.jpg';
// Horario de atención (se cambia en Ajustes): por defecto 09:00 a 20:00, último turno 19:00.
let DAY_START = 9 * 60;
let DAY_END = 20 * 60;
let LAST_SLOT = 19 * 60;

const pageRoot = document.querySelector('#page-root');
// Pantalla de computadora: menú a la izquierda, agenda con una columna por profesional y semana a lo ancho.
const WIDE_MQ = typeof window !== 'undefined' ? window.matchMedia?.('(min-width: 1000px) and (min-height: 560px)') : null;
function isWide() { return Boolean(WIDE_MQ?.matches); }
const sheet = document.querySelector('#sheet');
const sheetBody = document.querySelector('#sheet-body');
const toast = document.querySelector('#toast');

// ---------- Íconos ----------
const ICON = {
  ticket: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z"/><path d="M14 7v10" stroke-dasharray="2 2"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  search: '<svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  searchPlain: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>',
  gift: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-1.5-3.5-5-4-5.5-2S9 8 12 8zm0 0c1.5-3.5 5-4 5.5-2S15 8 12 8z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  chevron: '<svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
};

// ---------- Fechas y formatos ----------
const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateFromKey(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function shiftDate(dateKey, amount) {
  const date = dateFromKey(dateKey);
  date.setDate(date.getDate() + amount);
  return localDateKey(date);
}

function weekStart(dateKey) {
  const date = dateFromKey(dateKey);
  return shiftDate(dateKey, -((date.getDay() + 6) % 7));
}

function capitalize(value) {
  return value ? value[0].toLocaleUpperCase('es-UY') + value.slice(1) : '';
}

function formatLongDate(dateKey) {
  const date = dateFromKey(dateKey);
  return `${DAY_NAMES[date.getDay()]}, ${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
}

// "19 de diciembre" (con el año solo si no es el actual), para usar dentro de una frase.
function formatPlainDate(dateKey) {
  const date = dateFromKey(dateKey);
  return `${date.getDate()} de ${MONTHS[date.getMonth()]}${date.getFullYear() !== dateFromKey(today).getFullYear() ? ` de ${date.getFullYear()}` : ''}`;
}

function formatDayMonthLong(dateKey) {
  const date = dateFromKey(dateKey);
  return `${DAY_NAMES[date.getDay()].toLocaleLowerCase('es-UY')}, ${date.getDate()} de ${MONTHS[date.getMonth()]}`;
}

function formatShortDate(dateKey) {
  const date = dateFromKey(dateKey);
  return `${DAY_SHORT[date.getDay()].toLocaleLowerCase('es-UY')}, ${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}.`;
}

function formatMoney(value) {
  const number = Number(value) || 0;
  const [whole, cents] = Math.abs(number).toFixed(2).split('.');
  // Sin decimales cuando el monto es redondo ($ 2.000); con centavos solo si los tiene.
  return `${number < 0 ? '-' : ''}$ ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${cents === '00' ? '' : `,${cents}`}`;
}

function formatMoneyShort(value) {
  return formatMoney(value).replace(/,00$/, '');
}

function formatDuration(minutes) {
  const total = normalizeDuration(minutes);
  if (total < 60) return `${total} min`;
  const rest = total % 60;
  return `${Math.floor(total / 60)} h${rest ? ` ${rest}` : ''}`;
}

function firstName(name) {
  return String(name ?? '').trim().split(/\s+/)[0] ?? '';
}

function initials(name) {
  return String(name ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toLocaleUpperCase('es-UY')).join('') || '·';
}

function normalizeName(value) {
  return String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es-UY');
}

function highlightMatch(name, query) {
  const plain = normalizeName(name);
  const index = query ? plain.indexOf(query) : -1;
  if (index < 0) return esc(name);
  return `${esc(name.slice(0, index))}<mark>${esc(name.slice(index, index + query.length))}</mark>${esc(name.slice(index + query.length))}`;
}

// ---------- Catálogo: precio y duración editables ----------
let serviceSettings = [];
// Descuentos editables: se guardan solo los cambios (los borrados quedan marcados para no reaparecer).
let discountSettings = [];
// Servicios agregados, editados o borrados desde la app (los borrados quedan marcados: los turnos viejos siguen mostrando su nombre).
let catalogOverrides = [];

function allServices() {
  const byId = new Map(services.map((service) => [service.id, { ...service }]));
  for (const item of catalogOverrides) {
    const base = byId.get(item.id);
    const merged = { ...base, ...item };
    // Servicio editado antes de sumar a alguien nuevo al equipo: se agrega igual como sugerida.
    if (base && Array.isArray(item.professionalIds) && (Number(item.teamVersion) || 1) < TEAM_VERSION) {
      const version = Number(item.teamVersion) || 1;
      const added = (base.professionalIds ?? []).filter((id) => !item.professionalIds.includes(id) && (getProfessional(id)?.since ?? 1) > version);
      if (added.length) merged.professionalIds = [...added, ...item.professionalIds];
    }
    byId.set(item.id, merged);
  }
  return [...byId.values()].filter((service) => service.name);
}

function activeServices() {
  return allServices().filter((service) => !service.deleted);
}

function serviceCategories() {
  return [...new Set(activeServices().map((service) => service.category))];
}

function getService(serviceId) {
  return allServices().find((service) => service.id === serviceId);
}

function getProfessional(professionalId) {
  // Incluye a las profesionales desactivadas en Ajustes (para el historial).
  return ALL_PROFESSIONALS.find((person) => person.id === professionalId) ?? professionals.find((person) => person.id === professionalId);
}

function proClass(professionalId) {
  return getProfessional(professionalId) ? `pro-${professionalId}` : 'pro-none';
}

function serviceSetting(serviceId) {
  return serviceSettings.find((item) => item.serviceId === serviceId);
}

function getServicePrice(serviceId) {
  return Number(serviceSetting(serviceId)?.price ?? getService(serviceId)?.price ?? 0);
}

// Promo amigas: el precio es por las 2 clientas. Se cobra completo a la primera que viene;
// la segunda ya queda paga.
function isPairPromo(serviceId) {
  return Boolean(getService(serviceId)?.pairPromo);
}

function chargePrice(serviceId) {
  return getServicePrice(serviceId);
}

// Estado de cobro de la promo para un turno: su amiga, si vienen el mismo día y cómo pagó la amiga.
function promoChargeInfo(appointment) {
  if (!appointment?.promoPair || !isPairPromo(appointment.serviceId)) return null;
  const partner = appointments.find((item) => item.id !== appointment.id && item.promoPair === appointment.promoPair && item.status !== 'cancelled');
  if (!partner) return { partner: null };
  const partnerEntry = financialEntries.find((entry) => entry.type === 'income' && entry.appointmentId === partner.id);
  return {
    partner,
    sameDay: partner.date === appointment.date,
    partnerPaid: Boolean(partnerEntry) || Boolean(partner.paidByPromo),
    partnerSplit: Boolean(partnerEntry?.promoSplit),
  };
}

// Si su amiga ya pagó la promo entera (todo junto), devuelve el turno de la amiga.
function promoPaidBy(appointment) {
  const info = promoChargeInfo(appointment);
  if (!info?.partner || !info.partnerPaid || info.partnerSplit || info.partner.paidByPromo) return null;
  return info.partner;
}

// Precio que se propone al cobrar: la promo entera, o la mitad si pagan por separado y la amiga ya pagó su parte.
function appointmentChargePrice(item) {
  const price = getServicePrice(item.serviceId);
  const info = promoChargeInfo(item);
  return info?.partnerSplit ? Math.round((price / 2) * 100) / 100 : price;
}

function promoPayHTML(items) {
  const item = items.find((candidate) => promoChargeInfo(candidate)?.partner);
  if (!item) return '';
  const info = promoChargeInfo(item);
  const friend = esc(String(info.partner.clientName).trim());
  const full = getServicePrice(item.serviceId);
  if (info.partnerSplit) {
    return `<div class="group promo-pay"><span class="label">💅 Promo amigas</span><p class="promo-paid-note">Pagan por separado: ${friend} ya pagó su mitad. A ${esc(firstName(item.clientName))} le toca la otra mitad (${esc(formatMoney(Math.round((full / 2) * 100) / 100))}).</p></div>`;
  }
  if (!info.sameDay) {
    return `<div class="group promo-pay"><span class="label">💅 Promo amigas</span><p class="promo-paid-note">Su amiga ${friend} viene otro día (${esc(formatShortDate(info.partner.date))}), así que se cobra la promo completa (${esc(formatMoney(full))}). Cuando venga ${friend} ya va a estar pago.</p></div>`;
  }
  return `<div class="group promo-pay"><span class="label">💅 Promo amigas con ${friend}</span>
      <input type="hidden" name="promoMode" value="joint"><input type="hidden" name="promoItem" value="${esc(item.id)}">
      <div class="chips"><button type="button" class="chip" data-promo-mode="joint" ${pressed(true)}>Paga todo junto</button><button type="button" class="chip" data-promo-mode="split" ${pressed(false)}>Pagan por separado</button></div>
      <span class="hint" id="promo-pay-hint">${esc(firstName(item.clientName))} paga los ${esc(formatMoney(full))} y lo de ${friend} ya queda pago.</span>
    </div>`;
}

function setPromoMode(button) {
  const form = button.closest('form');
  const mode = button.dataset.promoMode;
  form.elements.promoMode.value = mode;
  form.querySelectorAll('[data-promo-mode]').forEach((chip) => chip.setAttribute('aria-pressed', String(chip === button)));
  const itemId = form.elements.promoItem.value;
  const item = appointments.find((candidate) => candidate.id === itemId);
  const info = promoChargeInfo(item);
  const full = getServicePrice(item.serviceId);
  const half = Math.round((full / 2) * 100) / 100;
  const input = form.querySelector(`[data-charge-price="${CSS.escape(itemId)}"]`);
  if (input) input.value = String(mode === 'split' ? half : full).replace('.', ',');
  const friend = String(info.partner.clientName).trim();
  form.querySelector('#promo-pay-hint').textContent = mode === 'split'
    ? `Cada una paga su mitad: ${firstName(item.clientName)} ${formatMoney(half)} ahora y ${friend} ${formatMoney(full - half)} cuando la cobres.`
    : `${firstName(item.clientName)} paga los ${formatMoney(full)} y lo de ${friend} ya queda pago.`;
  updateDiscountUI();
}

function finishPromoPrepaid(id) {
  const appointment = appointments.find((item) => item.id === id);
  const partner = promoPaidBy(appointment);
  if (!appointment || !partner) return;
  appointments = appointments.map((item) => (item.id === id ? { ...item, status: 'completed', paymentPending: false, paidByPromo: partner.id, updatedAt: new Date().toISOString() } : item));
  saveAppointments();
  closeSheet();
  renderApp();
  showToast(`${String(appointment.clientName).trim()} terminó su turno. Ya estaba pago con la promo de ${String(partner.clientName).trim()}.`);
}

function openPromoPrepaidSheet(id) {
  const appointment = enrichAppointments(appointments.filter((item) => item.id === id))[0];
  const partner = promoPaidBy(appointment);
  if (!appointment || !partner) return;
  const entry = financialEntries.find((item) => item.type === 'income' && item.appointmentId === partner.id);
  const html = `${sheetHead('Promo amigas', appointment.clientName, esc(`${appointment.serviceName} · ${formatShortDate(appointment.date)} ${appointment.time} h`), { line: false })}
    <div class="sheet-scroll">
      <div class="entry-amount is-in promo-paid-box"><strong>Ya está pago</strong></div>
      <p class="promo-paid-note">💅 La promo la pagó su amiga <b>${esc(String(partner.clientName).trim())}</b>${entry ? ` el ${esc(formatShortDate(entry.date))} (${esc(formatMoney(Number(entry.subtotal || entry.amount || 0)))} por las dos)` : ''}. A ${esc(firstName(appointment.clientName))} no se le cobra nada.</p>
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn" data-action="close-sheet">Volver</button><button type="button" class="btn btn-gold grow" data-promo-finish="${esc(id)}">Finalizar turno</button></div>`;
  openSheet('promo-paid', html, { data: { id } });
}

// Cómo se muestra el precio: "desde $ 750", "Según evaluación" o el precio fijo.
function servicePriceLabel(serviceId, short = false) {
  const service = getService(serviceId);
  const price = getServicePrice(serviceId);
  if (!(price > 0)) return service?.onEvaluation ? 'Según evaluación' : (short ? formatMoneyShort(0) : formatMoney(0));
  return `${service?.priceFrom ? 'desde ' : ''}${short ? formatMoneyShort(price) : formatMoney(price)}${service?.pairPromo ? ' las 2' : ''}`;
}

function getServiceDuration(serviceId) {
  return normalizeDuration(serviceSetting(serviceId)?.durationMin ?? getService(serviceId)?.durationMin ?? 60);
}

function appointmentDuration(item) {
  return item?.durationMin ? normalizeDuration(item.durationMin) : getServiceDuration(item?.serviceId);
}

// ---------- Datos ----------
let deletedClientPhones = new Set();

function saveDeletedClientPhones() {
  try { storage?.setItem(DELETED_CLIENTS_STORAGE_KEY, JSON.stringify([...deletedClientPhones])); } catch { /* sin almacenamiento */ }
}

function forgetDeletedClient(phone) {
  const key = normalizePhone(phone);
  if (key && deletedClientPhones.delete(key)) saveDeletedClientPhones();
}

function profilesFromAppointments(items) {
  const profilesByPhone = new Map();
  for (const appointment of items) {
    const phoneKey = normalizePhone(appointment.phone);
    if (!phoneKey || profilesByPhone.has(phoneKey) || deletedClientPhones.has(phoneKey)) continue;
    const createdAt = appointment.createdAt ?? new Date().toISOString();
    profilesByPhone.set(phoneKey, {
      id: `client-${phoneKey}`,
      name: appointment.clientName,
      phone: appointment.phone,
      allergies: '',
      observations: '',
      createdAt,
      updatedAt: createdAt,
    });
  }
  return [...profilesByPhone.values()];
}

function enrichAppointments(items = appointments) {
  return items.map((appointment) => {
    const clientProfile = findClientProfile(clientProfiles, appointment.phone);
    return {
      ...appointment,
      serviceName: getService(appointment.serviceId)?.name ?? 'Servicio no disponible',
      professionalName: getProfessional(appointment.professionalId)?.name ?? 'Sin asignar',
      allergies: clientProfile?.allergies ?? '',
      clientObservations: clientProfile?.observations ?? '',
      durationMin: appointmentDuration(appointment),
    };
  });
}

function getSafeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const today = localDateKey();
const storage = getSafeStorage();
const demoAppointments = sharedMode ? [] : createDemoAppointments(today);
let appointments = storage
  ? readAppointments(storage, STORAGE_KEY, demoAppointments)
  : demoAppointments;
try {
  const savedDeleted = JSON.parse(storage?.getItem(DELETED_CLIENTS_STORAGE_KEY) ?? '[]');
  if (Array.isArray(savedDeleted)) deletedClientPhones = new Set(savedDeleted.map(String));
} catch { deletedClientPhones = new Set(); }
let clientProfiles = storage
  ? readClientProfiles(storage, CLIENTS_STORAGE_KEY, profilesFromAppointments(appointments))
  : profilesFromAppointments(appointments);
let financialEntries = storage
  ? readFinancialEntries(storage, FINANCIAL_STORAGE_KEY, [])
  : [];
serviceSettings = storage ? readAppointments(storage, SERVICES_STORAGE_KEY, []) : [];
discountSettings = storage ? readAppointments(storage, DISCOUNTS_STORAGE_KEY, []) : [];
catalogOverrides = storage ? readAppointments(storage, CATALOG_STORAGE_KEY, []) : [];
// En la tabla de gift cards también se guardan las cuponeras y sus modelos (campo kind).
let giftCards = [];
let coupons = [];
let couponTemplates = [];
setGiftStore(storage ? readAppointments(storage, GIFTCARDS_STORAGE_KEY, []) : []);
// Ausencias de las profesionales (días u horas en que no atienden).
let timeOffList = storage ? readAppointments(storage, TIMEOFF_STORAGE_KEY, []) : [];

// ---------- Ajustes del local (los cambia la dueña o el local; se comparten entre celulares) ----------
const SETTINGS_STORAGE_KEY = `spazio-relax-settings-v1${KEY_SUFFIX}`;
const FEES = { ...PAYMENT_FEES };
const BASE_PROFESSIONALS = professionals.map((person) => ({ ...person }));
let ALL_PROFESSIONALS = BASE_PROFESSIONALS.map((person) => ({ ...person }));
// Colores para profesionales nuevas.
const EXTRA_PRO_COLORS = [
  { color: '#6B7FB5', wash: '#E9EDF7', shine: 'linear-gradient(135deg, #c9d3ee 0%, #8d9fd0 30%, #6b7fb5 52%, #b3c0e6 74%, #6d80b6 100%)' },
  { color: '#4F8A72', wash: '#E4F1EB', shine: 'linear-gradient(135deg, #bfe3d2 0%, #7fb59c 30%, #4f8a72 52%, #a5d2bd 74%, #528c74 100%)' },
  { color: '#8A5BB0', wash: '#F1E8F8', shine: 'linear-gradient(135deg, #dcc6ee 0%, #ad86cf 30%, #8a5bb0 52%, #cbb0e3 74%, #8c5db2 100%)' },
  { color: '#C0703A', wash: '#FAEBDF', shine: 'linear-gradient(135deg, #f5c9a6 0%, #dd9a69 30%, #c0703a 52%, #edb68d 74%, #c2723c 100%)' },
  { color: '#3F8BA3', wash: '#E2F1F6', shine: 'linear-gradient(135deg, #b7dfeb 0%, #74b4c8 30%, #3f8ba3 52%, #9fcfde 74%, #418da5 100%)' },
  { color: '#A44A4A', wash: '#F7E6E6', shine: 'linear-gradient(135deg, #ecbcbc 0%, #cc7f7f 30%, #a44a4a 52%, #e0a3a3 74%, #a64c4c 100%)' },
];
const DEFAULT_SETTINGS = Object.freeze({
  id: 'general',
  fees: { ...PAYMENT_FEES },
  open: '09:00',
  close: '20:00',
  birthday: { type: 'percent', percent: 10, days: 30, serviceId: '' },
  team: {},
  extraTeam: [],
  closedDays: [],
  deposit: { options: [30, 50], tolerance: 15 },
  stamps: { size: 10, welcome: 2, prize: '' },
  nudge: { days: 30, snooze: 14 },
  business: { address: 'Comercio 2509, Montevideo', mapsUrl: 'https://maps.app.goo.gl/hMU9X3MFVEA1SvG17', reviewUrl: 'https://search.google.com/local/writereview?placeid=ChIJc0hqKACBn5URmwibZK6hy48' },
  messages: {},
});
const MESSAGE_KEYS = ['reminder', 'deposit', 'birthday', 'nudge'];
const intIn = (value, min, max, fallback) => { const n = Number(value); return Number.isInteger(n) && n >= min && n <= max ? n : fallback; };
const httpsUrl = (value, fallback) => (/^https:\/\/[^\s<>"']{4,300}$/.test(String(value ?? '').trim()) ? String(value).trim() : fallback);

function normalizeSettings(raw = {}) {
  const base = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  const out = { ...base, ...(raw && typeof raw === 'object' ? raw : {}), id: 'general' };
  out.fees = { ...base.fees };
  for (const key of Object.keys(PAYMENT_FEES)) {
    const value = Number(raw?.fees?.[key]);
    if (Number.isFinite(value) && value >= 0 && value <= 50) out.fees[key] = Math.round(value * 100) / 100;
  }
  const time = (value, fallback) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? '')) ? value : fallback);
  out.open = time(raw?.open, base.open);
  out.close = time(raw?.close, base.close);
  if (timeToMinutes(out.close) - timeToMinutes(out.open) < 120) { out.open = base.open; out.close = base.close; }
  const percent = Number(raw?.birthday?.percent);
  const days = Number(raw?.birthday?.days);
  out.birthday = {
    percent: Number.isFinite(percent) && percent >= 0 && percent <= 100 ? Math.round(percent) : base.birthday.percent,
    days: Number.isFinite(days) && days >= 1 && days <= 90 ? Math.round(days) : base.birthday.days,
    serviceId: /^[\w-]{1,80}$/.test(String(raw?.birthday?.serviceId ?? '')) ? raw.birthday.serviceId : '',
  };
  // Tipo de regalo: % de descuento, un servicio de regalo, o solo el saludo.
  const giftType = raw?.birthday?.type;
  out.birthday.type = ['percent', 'service', 'none'].includes(giftType) ? giftType : (out.birthday.percent > 0 ? 'percent' : 'none');
  if (out.birthday.type === 'percent' && !(out.birthday.percent > 0)) out.birthday.type = 'none';
  if (out.birthday.type === 'service' && !out.birthday.serviceId) out.birthday.type = 'none';
  out.team = {};
  for (const [id, value] of Object.entries(raw?.team ?? {})) {
    if (!/^[a-z0-9-]{1,40}$/.test(id) || !value || typeof value !== 'object') continue;
    out.team[id] = {
      ...(value.name ? { name: String(value.name).trim().slice(0, 30) } : {}),
      ...(value.role ? { role: String(value.role).trim().slice(0, 60) } : {}),
      active: value.active !== false,
    };
  }
  out.extraTeam = (Array.isArray(raw?.extraTeam) ? raw.extraTeam : [])
    .filter((person) => person && /^[a-z0-9-]{1,40}$/.test(person.id) && !BASE_PROFESSIONALS.some((base) => base.id === person.id) && String(person.name ?? '').trim())
    .slice(0, 12)
    .map((person, index) => ({ id: person.id, name: String(person.name).trim().slice(0, 30), role: String(person.role ?? '').trim().slice(0, 60), colorIndex: Number.isInteger(person.colorIndex) ? person.colorIndex % EXTRA_PRO_COLORS.length : index % EXTRA_PRO_COLORS.length }));
  // Días que el local no abre (0 = domingo … 6 = sábado). Siempre queda al menos un día abierto.
  out.closedDays = [...new Set((Array.isArray(raw?.closedDays) ? raw.closedDays : []).map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort();
  if (out.closedDays.length >= 7) out.closedDays = [];
  const options = [...new Set((Array.isArray(raw?.deposit?.options) ? raw.deposit.options : base.deposit.options).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 100))].sort((a, b) => a - b).slice(0, 3);
  out.deposit = { options: options.length ? options : base.deposit.options, tolerance: intIn(raw?.deposit?.tolerance, 0, 120, base.deposit.tolerance) };
  const size = [5, 10, 15, 20].includes(Number(raw?.stamps?.size)) ? Number(raw.stamps.size) : base.stamps.size;
  out.stamps = { size, welcome: intIn(raw?.stamps?.welcome, 0, size - 1, Math.min(base.stamps.welcome, size - 1)), prize: String(raw?.stamps?.prize ?? '').trim().slice(0, 80) };
  out.nudge = { days: intIn(raw?.nudge?.days, 7, 365, base.nudge.days), snooze: intIn(raw?.nudge?.snooze, 1, 180, base.nudge.snooze) };
  out.business = {
    address: String(raw?.business?.address ?? '').trim().slice(0, 80) || base.business.address,
    mapsUrl: httpsUrl(raw?.business?.mapsUrl, base.business.mapsUrl),
    reviewUrl: httpsUrl(raw?.business?.reviewUrl, base.business.reviewUrl),
  };
  out.messages = {};
  for (const key of MESSAGE_KEYS) {
    const text = String(raw?.messages?.[key] ?? '').replace(/\r\n/g, '\n').trim().slice(0, 1500);
    if (text) out.messages[key] = text;
  }
  return out;
}

let appSettings = normalizeSettings((() => { try { return JSON.parse(storage?.getItem(SETTINGS_STORAGE_KEY) || '{}'); } catch { return {}; } })());

// Pone en marcha los ajustes: comisiones, horario y equipo.
function applySettings() {
  Object.assign(FEES, appSettings.fees);
  DAY_START = timeToMinutes(appSettings.open);
  DAY_END = timeToMinutes(appSettings.close);
  LAST_SLOT = Math.max(DAY_START, DAY_END - 60);
  ALL_PROFESSIONALS = [
    ...BASE_PROFESSIONALS.map((person) => {
      const over = appSettings.team[person.id] ?? {};
      const name = over.name || person.name;
      return { ...person, name, role: over.role || person.role, initials: name.charAt(0).toLocaleUpperCase('es-UY'), active: over.active !== false };
    }),
    ...appSettings.extraTeam.map((person) => {
      const palette = EXTRA_PRO_COLORS[person.colorIndex] ?? EXTRA_PRO_COLORS[0];
      const over = appSettings.team[person.id] ?? {};
      return { id: person.id, name: over.name || person.name, role: over.role || person.role || 'Profesional', initials: (over.name || person.name).charAt(0).toLocaleUpperCase('es-UY'), color: palette.color, wash: palette.wash, extra: true, active: over.active !== false };
    }),
  ];
  // La lista que usan los selectores: solo las activas (las desactivadas siguen en el historial).
  professionals.splice(0, professionals.length, ...ALL_PROFESSIONALS.filter((person) => person.active || person.id === myProfessionalIdSafe()));
  // Colores de las profesionales nuevas (hoja de estilos armada por código: la política de seguridad no deja <style> sueltos).
  if (typeof document !== 'undefined' && typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in document) {
    try {
      if (!applySettings.sheet) { applySettings.sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, applySettings.sheet]; }
      applySettings.sheet.replaceSync(appSettings.extraTeam.map((person) => {
        const palette = EXTRA_PRO_COLORS[person.colorIndex] ?? EXTRA_PRO_COLORS[0];
        return `.pro-${person.id} { --pro: ${palette.color}; --pro-wash: ${palette.wash}; --pro-shine: ${palette.shine}; }`;
      }).join('\n'));
    } catch { /* sin colores propios: se ve con el color neutro */ }
  }
}

function myProfessionalIdSafe() {
  try { return myProfessionalId; } catch { return null; }
}

// Los ajustes del local los cambia solo Mónica (la dueña de la cuenta). Sin base compartida, quien usa el celular.
function canEditSettings() {
  if (!sharedMode) return !isProUser();
  try { return isOwner; } catch { return false; }
}

function settingsBlockedToast() {
  showToast('Los ajustes del local los cambia solo Mónica.');
}

function saveSettings(next) {
  if (!canEditSettings()) { settingsBlockedToast(); return false; }
  appSettings = normalizeSettings({ ...appSettings, ...next });
  try { storage?.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(appSettings)); } catch { /* respaldo local */ }
  applySettings();
  pushSync('settings', [appSettings]);
  return true;
}
applySettings();

// Lo que se cambia en Ajustes (con los valores de siempre si no se tocó).
function loyaltySize() { return appSettings?.stamps?.size ?? LOYALTY_SIZE_DEFAULT; }
function loyaltyGift() { return appSettings?.stamps?.welcome ?? LOYALTY_GIFT_DEFAULT; }
function nudgeDays() { return appSettings?.nudge?.days ?? NUDGE_DAYS_DEFAULT; }
function nudgeSnooze() { return appSettings?.nudge?.snooze ?? NUDGE_SNOOZE_DEFAULT; }
function reviewUrl() { return appSettings?.business?.reviewUrl ?? GOOGLE_REVIEW_URL_DEFAULT; }
function mapsUrl() { return appSettings?.business?.mapsUrl ?? GOOGLE_MAPS_PLACE_URL_DEFAULT; }
function businessAddress() { return appSettings?.business?.address ?? 'Comercio 2509, Montevideo'; }
function dayPlural(day) {
  const name = DAY_NAMES[day].toLowerCase();
  return name.endsWith('s') ? name : `${name}s`;
}

function isClosedDay(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey || '')) return false;
  return (appSettings?.closedDays ?? []).includes(dateFromKey(dateKey).getDay());
}


function setGiftStore(items) {
  const list = Array.isArray(items) ? items : [];
  giftCards = list.filter((item) => !item.kind);
  coupons = list.filter((item) => item.kind === 'cuponera');
  couponTemplates = list.filter((item) => item.kind === 'cuponera-modelo');
}

function giftStore() {
  return [...giftCards, ...coupons, ...couponTemplates];
}

// ---------- Estado de pantalla ----------
let currentView = 'agenda';
let agendaMode = 'day';
let selectedDate = today;
let currentStatus = 'all';
let currentProfessional = 'all';
// Usuario profesional (ej. Yamila): solo consulta + confirmar/cancelar y anotar en SUS turnos.
// La base de datos es la que lo hace cumplir; la app esconde y bloquea lo que no puede hacer.
let myProfessionalId = null;
let currentClient = 'all';
let searchOpen = false;
let clientQuery = '';
let clientFilter = 'all'; // 'all' | 'nudge' (las que hace mucho no vienen)
let reportMode = 'month';
let reportAnchor = today;
let reportPro = 'all';
let financeMode = 'month';
let financeAnchor = today;
let financeTypeFilter = 'all';
let sheetState = null;
let dayClientsCache = [];
let typeaheadMatches = [];
let typeaheadActive = -1;
let toastTimer;
let syncState = sharedMode ? 'syncing' : 'local';
let currentUserEmail = '';

const statusLabels = {
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  completed: 'Finalizado',
  cancelled: 'Cancelado',
};

const sourceLabels = {
  whatsapp: 'WhatsApp',
  phone: 'Teléfono',
  'in-person': 'En el local',
};

const paymentMethodLabels = {
  cash: 'Efectivo',
  debit: 'Débito',
  credit: 'Crédito',
  debit_credit: 'Débito / crédito',
  transfer: 'Transferencia',
  mercadopago: 'Mercado Pago',
  giftcard: 'Gift card',
  cuponera: 'Cuponera',
  sena: 'Seña',
};

// Las que no son dinero (se usan aparte al cobrar).
const PREPAID_METHODS = new Set(['giftcard', 'cuponera', 'sena']);
// Formas de pago que se pueden elegir hoy ('debit_credit' es solo de cobros viejos).
const PICKABLE_METHODS = Object.keys(paymentMethodLabels).filter((value) => !PREPAID_METHODS.has(value) && value !== 'debit_credit');

function methodChipLabel(value) {
  const fee = FEES[value];
  return fee ? `${paymentMethodLabels[value]} · ${String(fee).replace('.', ',')}%` : paymentMethodLabels[value];
}

// Formas de pago con dinero (la gift card se elige aparte al cobrar).
function payChips(selected = 'cash', withFees = true) {
  return PICKABLE_METHODS
    .map((value) => `<button type="button" class="chip" data-pay-pick="${value}" ${pressed(value === selected)}>${esc(withFees ? methodChipLabel(value) : paymentMethodLabels[value])}</button>`).join('');
}

const expenseCategoryLabels = {
  alquiler: 'Alquiler',
  luz: 'Luz',
  agua: 'Agua',
  insumos: 'Insumos',
  otros: 'Otros',
  devolucion: 'Devolución de seña',
};

function getDiscounts() {
  const byId = new Map(defaultDiscounts.map((item) => [item.id, { ...item }]));
  for (const item of discountSettings) byId.set(item.id, { ...byId.get(item.id), ...item });
  return [...byId.values()]
    .filter((item) => !item.deleted && item.name)
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name, 'es-UY'));
}

function getDiscount(id) {
  if (id === 'cumple') {
    const gift = activeBirthdayGift(profileForAppointment(appointments.find((item) => item.id === sheetState?.id)));
    if (gift?.type === 'service') {
      // Servicio de regalo: se descuenta el precio de ese servicio (si está entre lo que se cobra).
      const form = document.querySelector('#income-form');
      const line = (form ? selectedCharges(form) : []).find((charge) => appointments.find((item) => item.id === charge.id)?.serviceId === gift.serviceId);
      return { id: 'cumple', name: `Regalo de cumpleaños: ${gift.serviceName || birthdayGiftLabel(gift)}`, type: 'amount', value: line?.price ?? 0 };
    }
    return { id: 'cumple', name: 'Regalo de cumpleaños', type: 'percent', value: gift?.percent ?? appSettings.birthday.percent };
  }
  return getDiscounts().find((item) => item.id === id);
}

function discountName(id) {
  if (id === 'other') return 'Descuento';
  return getDiscount(id)?.name ?? discountSettings.find((item) => item.id === id)?.name ?? 'Descuento';
}

function formatDiscountValue(item) {
  return item.type === 'amount' ? formatMoneyShort(item.value) : `${String(item.value).replace('.', ',')} %`;
}

// ---------- Guardado ----------
function pushSync(kind, items) {
  // La profesional solo puede guardar sus ausencias (la base controla que sean suyas).
  if (!sync || (isProUser() && kind !== 'timeoff')) return;
  setSyncState('syncing');
  sync.push(kind, items).then(() => setSyncState(sync.status), () => setSyncState('offline'));
}

function saveAppointments() {
  if (!storage) {
    showToast('El almacenamiento del navegador no está disponible.');
    return false;
  }
  try {
    writeAppointments(storage, STORAGE_KEY, appointments);
    pushSync('appointments', appointments);
    scheduleAppointmentReminders();
    return true;
  } catch {
    showToast('No se pudo guardar en este dispositivo.');
    return false;
  }
}

function saveClientProfiles() {
  if (!storage) {
    showToast('El almacenamiento del navegador no está disponible.');
    return false;
  }
  try {
    writeClientProfiles(storage, CLIENTS_STORAGE_KEY, clientProfiles);
    pushSync('clients', clientProfiles);
    return true;
  } catch {
    showToast('No se pudo guardar la ficha en este dispositivo.');
    return false;
  }
}

function saveFinancialEntries() {
  if (!storage) {
    showToast('El almacenamiento del navegador no está disponible.');
    return false;
  }
  try {
    writeFinancialEntries(storage, FINANCIAL_STORAGE_KEY, financialEntries);
    pushSync('finances', financialEntries);
    return true;
  } catch {
    showToast('No se pudieron guardar los movimientos en este dispositivo.');
    return false;
  }
}

function saveDiscountSettings() {
  try {
    storage?.setItem(DISCOUNTS_STORAGE_KEY, JSON.stringify(discountSettings));
    pushSync('discounts', discountSettings);
    return true;
  } catch {
    showToast('No se pudo guardar el descuento en este dispositivo.');
    return false;
  }
}

function saveGiftCards() {
  try {
    storage?.setItem(GIFTCARDS_STORAGE_KEY, JSON.stringify(giftStore()));
    pushSync('giftcards', giftStore());
    return true;
  } catch {
    showToast('No se pudo guardar la gift card en este dispositivo.');
    return false;
  }
}

function saveTimeOff() {
  try {
    storage?.setItem(TIMEOFF_STORAGE_KEY, JSON.stringify(timeOffList));
  } catch { /* la copia local es solo un respaldo */ }
  // Cargada mientras la base todavía no tenía la tabla: se manda cuando exista.
  if (sync?.isMissing?.('timeoff')) {
    try { storage?.setItem(`${TIMEOFF_STORAGE_KEY}-sin-enviar`, '1'); } catch { /* nada */ }
  }
  pushSync('timeoff', timeOffList);
  return true;
}

function saveCatalog() {
  try {
    storage?.setItem(CATALOG_STORAGE_KEY, JSON.stringify(catalogOverrides));
    pushSync('catalog', catalogOverrides);
    return true;
  } catch {
    showToast('No se pudo guardar el servicio en este dispositivo.');
    return false;
  }
}

function saveServiceSettings() {
  try {
    storage?.setItem(SERVICES_STORAGE_KEY, JSON.stringify(serviceSettings));
    pushSync('services', serviceSettings);
    return true;
  } catch {
    showToast('No se pudo guardar el servicio en este dispositivo.');
    return false;
  }
}

// ---------- Avisos ----------
function showToast(message) {
  // Dentro de una hoja abierta el aviso tiene que ir arriba de ella (capa superior).
  const host = sheet.open ? sheet : document.body;
  if (toast.parentElement !== host) host.append(toast);
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), Math.max(2700, String(message).length * 55));
}

// Confirmación de dos toques: el primer toque pide confirmar en el mismo botón.
function needsSecondTap(button, question) {
  if (button.dataset.armed === 'true') {
    clearTimeout(Number(button.dataset.armTimer));
    return false;
  }
  button.dataset.armed = 'true';
  button.dataset.originalLabel = button.innerHTML;
  button.classList.add('is-armed');
  button.textContent = question;
  button.dataset.armTimer = String(setTimeout(() => {
    button.dataset.armed = 'false';
    button.classList.remove('is-armed');
    button.innerHTML = button.dataset.originalLabel;
  }, 4000));
  return true;
}

// ---------- Piezas comunes ----------
function clientKeyOf(item) {
  const phoneKey = normalizePhone(item?.phone);
  return phoneKey || `n:${normalizeName(item?.clientName ?? item?.name)}`;
}

function isUnpaid(item) {
  return item?.status === 'completed' && Boolean(item?.paymentPending);
}

function statusPillFor(item) {
  if (isUnpaid(item)) return '<span class="status-pill st-unpaid">Por cobrar</span>';
  return statusPill(item.status);
}

function statusPill(status) {
  return `<span class="status-pill st-${esc(status)}">${esc(statusLabels[status] ?? 'Sin estado')}</span>`;
}

function emptyState(title, detail) {
  return `<div class="empty"><span class="empty-seal" aria-hidden="true">SR</span><strong>${esc(title)}</strong><p>${esc(detail)}</p></div>`;
}

function pressed(on) {
  return `aria-pressed="${on ? 'true' : 'false'}"`;
}

function sheetHead(eyebrow, title, sub = '', { eyebrowClass = '', titleClass = '', line = true } = {}) {
  return `<div class="sheet-head ${line ? '' : 'no-line'}"><div>
      <p class="eyebrow ${eyebrowClass}">${esc(eyebrow)}</p>
      <h2 id="sheet-title" class="${titleClass}">${esc(title)}</h2>
      ${sub ? `<p class="sheet-sub">${sub}</p>` : ''}
    </div><button type="button" class="sheet-close" data-action="close-sheet" aria-label="Cerrar">${ICON.close}</button></div>`;
}

// ---------- Agenda ----------
function dayAppointments(dateKey) {
  return enrichAppointments(appointments.filter((item) => item.date === dateKey))
    .sort((a, b) => a.time.localeCompare(b.time));
}

function agendaHeader() {
  const active = appointments.filter((item) => item.date === selectedDate && item.status !== 'cancelled' && (!isProUser() || item.professionalId === myProfessionalId)).length;
  const eyebrow = agendaMode === 'week'
    ? 'Vista semanal'
    : agendaMode === 'month' ? 'Vista mensual'
    : selectedDate === today ? `Hoy · ${active} ${active === 1 ? 'turno' : 'turnos'}` : DAY_NAMES[dateFromKey(selectedDate).getDay()];
  return `<section class="page-head-row">
    <div><p class="eyebrow">${esc(eyebrow)}</p><h1 class="page-title">Agenda</h1></div>
    <div class="head-tools">
      ${agendaMode === 'day' ? `<button class="round-btn" type="button" data-action="toggle-search" aria-label="Buscar clienta" ${pressed(searchOpen)}>${ICON.searchPlain}</button>` : ''}
      <div class="segmented" role="group" aria-label="Vista de la agenda">
        <button type="button" data-agenda-mode="day" ${pressed(agendaMode === 'day')}>Día</button>
        <button type="button" data-agenda-mode="week" ${pressed(agendaMode === 'week')}>Semana</button>
        <button type="button" data-agenda-mode="month" ${pressed(agendaMode === 'month')}>Mes</button>
      </div>
    </div>
  </section>`;
}

function agendaSearch() {
  if (!searchOpen || agendaMode !== 'day') return '';
  const chosen = dayClientsCache.find((client) => client.key === currentClient);
  return `<div class="suggest-wrap agenda-search">
    <div class="search-box ${chosen ? 'has-value' : ''}">
      ${ICON.search}
      <input id="client-typeahead" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="client-suggestions" aria-label="Buscar clienta de este día" autocomplete="off" spellcheck="false" placeholder="Buscar clienta de este día…" value="${esc(chosen?.name ?? '')}">
      ${chosen ? `<button class="search-clear" type="button" data-action="clear-client" aria-label="Ver todas">${ICON.close}</button>` : ''}
    </div>
    <ul class="suggest-list" id="client-suggestions" role="listbox" hidden></ul>
  </div>`;
}

function weekStrip() {
  const start = weekStart(selectedDate);
  const days = Array.from({ length: 7 }, (_, index) => shiftDate(start, index));
  const busy = new Set(appointments.filter((item) => item.status !== 'cancelled').map((item) => item.date));
  const buttons = days.map((dateKey) => {
    const date = dateFromKey(dateKey);
    const selected = agendaMode === 'day' && dateKey === selectedDate;
    return `<button type="button" class="day-btn ${busy.has(dateKey) ? 'has-items' : ''} ${dateKey === today ? 'is-today' : ''}" data-date-pick="${dateKey}" ${selected ? 'aria-current="date"' : ''} aria-label="${esc(capitalize(formatDayMonthLong(dateKey)))}">
      <span class="d-letter">${esc(DAY_SHORT[date.getDay()])}</span><span class="d-num">${date.getDate()}</span><span class="d-dot"></span>
    </button>`;
  }).join('');
  const unit = agendaMode === 'day' ? 'Día' : 'Semana';
  return `<div class="week-strip">
    <button type="button" class="week-arrow" data-action="previous-day" aria-label="${unit} anterior">${ICON.left}</button>
    <div class="week-days">${buttons}</div>
    <button type="button" class="week-arrow" data-action="next-day" aria-label="${unit} siguiente">${ICON.right}</button>
  </div>`;
}

function proFilter() {
  if (isProUser()) return `<p class="pro-only-note"><span class="dot ${proClass(myProfessionalId)}"></span>Tu agenda · ${esc(getProfessional(myProfessionalId)?.name ?? '')} · solo consulta</p>`;
  const options = [{ id: 'all', name: 'Todas' }, ...professionals];
  return `<div class="pro-filter" role="group" aria-label="Filtrar por profesional">
    <span class="pro-filter-label">Equipo</span>
    ${options.map((person) => `<button type="button" class="pro-chip ${person.id === 'all' ? '' : proClass(person.id)}" data-pro-filter="${esc(person.id)}" ${pressed(currentProfessional === person.id)}>${person.id === 'all' ? '' : '<span class="dot"></span>'}${esc(person.name)}</button>`).join('')}
  </div>`;
}

function appointmentCard(appointment) {
  const id = esc(appointment.id);
  const end = minutesToTime(timeToMinutes(appointment.time) + appointment.durationMin);
  let primary = '';
  if (appointment.status === 'pending') {
    primary = `<button class="btn btn-wash" type="button" data-appointment-action="confirm" data-id="${id}">${ICON.check}Confirmar</button>`;
  } else if (appointment.status === 'confirmed') {
    primary = `<button class="btn btn-gold" type="button" data-appointment-action="complete" data-id="${id}">${promoPaidBy(appointment) ? 'Finalizar · ya pagó' : 'Cobrar y finalizar'}</button>
      <button class="wa-btn" type="button" data-appointment-action="remind" data-id="${id}" aria-label="Recordar por WhatsApp a ${esc(appointment.clientName)}">${ICON.whatsapp}</button>`;
  } else if (isUnpaid(appointment)) {
    primary = `<button class="btn btn-gold" type="button" data-appointment-action="complete" data-id="${id}">Registrar pago</button>`;
  } else if (appointment.status === 'completed' && appointment.paidByPromo) {
    primary = '<span class="promo-paid-pill">Pagó su amiga con la promo</span>';
  } else if (appointment.status === 'completed') {
    primary = `<button class="btn" type="button" data-appointment-action="receipt" data-id="${id}">Ver comprobante</button>`;
  }
  return `<article class="appt-card glass ${proClass(appointment.professionalId)} ${appointment.status === 'cancelled' ? 'is-cancelled' : ''}" data-open-appointment="${id}">
    <div class="appt-time"><strong>${esc(appointment.time)}</strong><small>${esc(formatDuration(appointment.durationMin))}</small></div>
    <div class="appt-body">
      <div class="appt-top"><h3 class="appt-name">${esc(appointment.clientName)}</h3>${statusPillFor(appointment)}</div>
      <div class="appt-service">${esc(appointment.serviceName)}</div>
      <div class="appt-meta">${esc(appointment.professionalName)} · ${esc(sourceLabels[appointment.source] ?? 'Carga manual')} · hasta ${esc(end)}</div>
      ${promoTagHTML(appointment)}
      ${appointment.depositDue && !appointment.depositEntryId && ['pending', 'confirmed'].includes(appointment.status) ? `<span class="deposit-due-tag">Seña pendiente · ${esc(formatMoneyShort(appointment.depositDue.amount))}</span>` : ''}
      ${appointment.allergies ? `<span class="allergy-pill">Alergia: ${esc(appointment.allergies)}</span>` : ''}
      ${appointment.notes ? `<p class="appt-notes">${esc(appointment.notes)}</p>` : ''}
      <div class="appt-actions">${primary}<button class="icon-btn more" type="button" data-appointment-action="open" data-id="${id}" aria-label="Más acciones">${ICON.more}</button></div>
    </div>
  </article>`;
}

function renderDayView() {
  const dayItems = dayAppointments(selectedDate);
  const clientsByKey = new Map();
  for (const appointment of dayItems) {
    const key = clientKeyOf(appointment);
    if (key && !clientsByKey.has(key)) clientsByKey.set(key, { key, name: appointment.clientName, time: appointment.time });
  }
  dayClientsCache = [...clientsByKey.values()].sort((a, b) => a.name.localeCompare(b.name, 'es-UY'));
  if (currentClient !== 'all' && !clientsByKey.has(currentClient)) currentClient = 'all';
  const filtered = dayItems
    .filter((item) => currentProfessional === 'all' || item.professionalId === currentProfessional)
    .filter((item) => currentClient === 'all' || clientKeyOf(item) === currentClient);
  const counts = { all: filtered.length, pending: 0, confirmed: 0, completed: 0, cancelled: 0, unpaid: 0 };
  for (const item of filtered) {
    counts[item.status] = (counts[item.status] ?? 0) + 1;
    if (isUnpaid(item)) counts.unpaid += 1;
  }
  const visible = filtered.filter((item) => currentStatus === 'all' || (currentStatus === 'unpaid' ? isUnpaid(item) : item.status === currentStatus));
  const useBoard = isWide() && currentProfessional === 'all' && !isProUser() && !isClosedDay(selectedDate);
  const chip = (value, label) => `<button class="chip status-chip" type="button" data-status-chip="${value}" ${pressed(currentStatus === value)}>${label}<span class="chip-count">${counts[value] ?? 0}</span></button>`;
  const list = visible.length
    ? `<div class="appt-list">${visible.map(appointmentCard).join('')}</div>`
    : dayItems.length
      ? emptyState('Ningún turno con estos filtros', 'Probá con otro estado, otra profesional u otra clienta.')
      : isClosedDay(selectedDate) ? '' : emptyState('Día libre, por ahora', 'Cuando una clienta pida un turno para este día, cargalo con “Nueva agenda”.');
  return `${agendaSearch()}
    ${weekStrip()}
    <div class="date-line">
      <label class="date-pick">${ICON.calendar}<span>${esc(capitalize(formatDayMonthLong(selectedDate)))}</span><input id="date-filter" type="date" value="${esc(selectedDate)}" aria-label="Elegir fecha"></label>
      ${selectedDate !== today ? '<button class="today-btn" type="button" data-action="today">Volver a hoy</button>' : ''}
      <button class="off-add" type="button" data-action="new-timeoff" aria-label="Marcar que una profesional no atiende">${isProUser() ? 'No puedo' : 'Ausencia'}</button>
    </div>
    <div class="chips-scroll" role="group" aria-label="Filtrar por estado">
      ${chip('all', 'Todos')}${chip('pending', 'Pendientes')}${chip('confirmed', 'Confirmados')}${chip('completed', 'Finalizados')}${chip('unpaid', 'Por cobrar')}${chip('cancelled', 'Cancelados')}
    </div>
    ${proFilter()}
    ${isClosedDay(selectedDate) ? `<div class="closed-card"><strong>El local no abre los ${esc(dayPlural(dateFromKey(selectedDate).getDay()))}</strong><small>No se pueden agendar turnos este día. Se cambia en Ajustes → Horario y días.</small></div>` : ''}
    ${useBoard ? dayBoardHTML(visible) : `${timeOffCardsHTML(selectedDate)}${list}`}
    ${sharedMode ? '' : '<p class="note">Los turnos se guardan en este celular. Se comparten con el equipo al conectar la base de datos.</p>'}`;
}

// Computadora: una columna por profesional, con sus turnos y sus ausencias.
// Computadora: en el mes, cada día muestra sus primeros turnos con el color de la profesional.
function monthCellItems(items) {
  const list = enrichAppointments(items).sort((a, b) => a.time.localeCompare(b.time));
  const shown = list.slice(0, 3).map((item) => `<span class="mc-item ${proClass(item.professionalId)}"><b>${esc(item.time)}</b> ${esc(firstName(item.clientName))}</span>`).join('');
  const more = list.length > 3 ? `<span class="mc-more">y ${list.length - 3} más</span>` : '';
  return `<span class="mc-list">${shown}${more}</span>`;
}

function dayBoardHTML(visible) {
  const ids = professionals.map((person) => person.id);
  for (const item of visible) if (!ids.includes(item.professionalId)) ids.push(item.professionalId);
  const columns = ids.map((id) => {
    const person = getProfessional(id);
    const items = visible.filter((item) => item.professionalId === id);
    const offs = timeOffCardsHTML(selectedDate, id);
    const initials = person?.initials ?? (person?.name ?? '?').slice(0, 1);
    return `<section class="board-col ${proClass(id)}" aria-label="${esc(person?.name ?? 'Sin asignar')}">
      <header class="board-head"><span class="pro-avatar">${esc(initials)}</span><span><strong>${esc(person?.name ?? 'Sin asignar')}</strong><small>${items.length ? `${items.length} ${items.length === 1 ? 'turno' : 'turnos'}` : 'Sin turnos'}</small></span></header>
      ${offs}
      ${items.length ? items.map(appointmentCard).join('') : offs ? '' : '<p class="board-empty">Libre</p>'}
    </section>`;
  }).join('');
  return `<div class="day-board">${columns}</div>`;
}

// Computadora: la semana a lo ancho, un día por columna.
function weekBoardHTML(days) {
  const columns = days.map((dateKey) => {
    const date = dateFromKey(dateKey);
    const list = enrichAppointments(appointments.filter((item) => item.date === dateKey && item.status !== 'cancelled'
      && (currentProfessional === 'all' || item.professionalId === currentProfessional)))
      .sort((a, b) => a.time.localeCompare(b.time));
    const offs = timeOffForDay(dateKey, currentProfessional);
    const items = list.map((item) => `<button type="button" class="wk-item ${proClass(item.professionalId)} ${item.status === 'pending' ? 'is-pending' : ''}" data-open-appointment="${esc(item.id)}">
        <b>${esc(item.time)}</b><span>${esc(item.clientName)}</span><small>${esc(item.serviceName)} · ${esc(item.professionalName ?? '')}</small>
      </button>`).join('');
    const offItems = offs.map((off) => `<button type="button" class="wk-off ${proClass(off.professionalId)}" data-timeoff-open="${esc(off.id)}">${esc(getProfessional(off.professionalId)?.name ?? '')} no atiende${off.allDay === false ? ` · ${esc(off.from)}–${esc(off.to)}` : ''}</button>`).join('');
    return `<section class="wk-col ${dateKey === today ? 'is-today' : ''} ${isClosedDay(dateKey) ? 'is-closed' : ''}">
      <button type="button" class="wk-head" data-date-open="${dateKey}"><small>${esc(DAY_SHORT[date.getDay()])}</small><strong>${date.getDate()}</strong><em>${list.length ? `${list.length} ${list.length === 1 ? 'turno' : 'turnos'}` : isClosedDay(dateKey) ? 'Cerrado' : 'Libre'}</em></button>
      ${offItems}${items}
    </section>`;
  }).join('');
  return `<div class="week-board">${columns}</div>`;
}

function renderWeekView() {
  const start = weekStart(selectedDate);
  const days = Array.from({ length: 7 }, (_, index) => shiftDate(start, index));
  let total = 0;
  const rows = days.map((dateKey) => {
    const date = dateFromKey(dateKey);
    const list = appointments.filter((item) => item.date === dateKey && item.status !== 'cancelled'
      && (currentProfessional === 'all' || item.professionalId === currentProfessional));
    total += list.length;
    const pending = list.filter((item) => item.status === 'pending').length;
    const offs = timeOffForDay(dateKey, currentProfessional);
    const offText = offs.length ? offs.map((off) => `${getProfessional(off.professionalId)?.name ?? ''}${off.allDay === false ? ` ${off.from}–${off.to}` : ''}`).join(', ') : '';
    const ticks = list.map((item) => {
      const from = Math.max(DAY_START, Math.min(DAY_END, timeToMinutes(item.time)));
      const to = Math.max(from, Math.min(DAY_END, timeToMinutes(item.time) + appointmentDuration(item)));
      const left = ((from - DAY_START) / (DAY_END - DAY_START)) * 100;
      const width = Math.max(1.5, ((to - from) / (DAY_END - DAY_START)) * 100);
      return `<span class="${proClass(item.professionalId)}" data-left="${left.toFixed(2)}" data-width="${width.toFixed(2)}"></span>`;
    }).join('');
    return `<button type="button" class="week-row ${dateKey === today ? 'is-today' : ''}" data-date-open="${dateKey}">
      <span class="week-row-day"><small>${esc(DAY_SHORT[date.getDay()])}</small><strong>${date.getDate()}</strong></span>
      <span class="week-row-main">
        <span class="week-row-top"><span>${list.length ? `${list.length} ${list.length === 1 ? 'turno' : 'turnos'}` : 'Sin turnos'}</span>${pending ? `<em>${pending} por confirmar</em>` : ''}</span>
        ${isClosedDay(dateKey) ? '<span class="week-off">Cerrado</span>' : offText ? `<span class="week-off">No atiende: ${esc(offText)}</span>` : ''}
        <span class="week-bar">${ticks}</span>
      </span>
    </button>`;
  }).join('');
  const startDate = dateFromKey(start);
  if (isWide()) {
    return `${weekStrip()}
    ${proFilter()}
    <div class="week-head"><span>Semana del ${startDate.getDate()} de ${esc(MONTHS[startDate.getMonth()])}</span><span>${total} ${total === 1 ? 'turno' : 'turnos'}</span></div>
    ${weekBoardHTML(days)}`;
  }
  return `${weekStrip()}
    ${proFilter()}
    <div class="week-list">
      <div class="week-head"><span>Semana del ${startDate.getDate()} de ${esc(MONTHS[startDate.getMonth()])}</span><span>${total} ${total === 1 ? 'turno' : 'turnos'}</span></div>
      ${rows}
      <div class="legend">${professionals.map((person) => `<span class="${proClass(person.id)}"><i></i>${esc(person.name)}</span>`).join('')}</div>
    </div>`;
}

function renderMonthView() {
  const [year, month] = selectedDate.split('-').map(Number);
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const last = localDateKey(new Date(year, month, 0, 12));
  const start = weekStart(first);
  const cells = [];
  for (let day = start; cells.length < 42; day = shiftDate(day, 1)) {
    if (cells.length >= 35 && day > last) break;
    cells.push(day);
  }
  const visible = appointments.filter((item) => item.status !== 'cancelled'
    && (currentProfessional === 'all' || item.professionalId === currentProfessional));
  const byDay = new Map();
  for (const item of visible) {
    const info = byDay.get(item.date) ?? { total: 0, pending: 0, unpaid: 0, items: [] };
    info.total += 1;
    info.items.push(item);
    if (item.status === 'pending') info.pending += 1;
    if (isUnpaid(item)) info.unpaid += 1;
    byDay.set(item.date, info);
  }
  let monthTotal = 0; let monthPending = 0; let monthUnpaid = 0;
  for (const [day, info] of byDay) {
    if (day >= first && day <= last) { monthTotal += info.total; monthPending += info.pending; monthUnpaid += info.unpaid; }
  }
  const wide = isWide();
  const grid = cells.map((day) => {
    const info = byDay.get(day);
    const date = dateFromKey(day);
    const outside = day < first || day > last;
    return `<button type="button" class="month-cell ${outside ? 'is-other' : ''} ${day === today ? 'is-today' : ''} ${day === selectedDate ? 'is-selected' : ''}" data-date-open="${day}" aria-label="${esc(capitalize(formatDayMonthLong(day)))}${info ? `, ${info.total} turnos` : ''}">
      <span class="month-num">${date.getDate()}</span>
      ${info ? `<span class="month-count">${info.total}</span>` : '<span class="month-count is-empty"></span>'}
      ${wide && info ? monthCellItems(info.items) : ''}
      <span class="month-dots">${info?.pending ? '<i class="dot-pending"></i>' : ''}${info?.unpaid ? '<i class="dot-unpaid"></i>' : ''}${timeOffForDay(day, currentProfessional).length ? '<i class="dot-off"></i>' : ''}</span>
    </button>`;
  }).join('');
  const summary = [`${monthTotal} ${monthTotal === 1 ? 'turno' : 'turnos'}`, monthPending ? `${monthPending} por confirmar` : '', monthUnpaid ? `${monthUnpaid} por cobrar` : ''].filter(Boolean).join(' · ');
  return `<div class="month-nav">
      <button type="button" data-action="previous-day" aria-label="Mes anterior">${ICON.left}</button>
      <strong>${esc(capitalize(MONTHS[month - 1]))} ${year}</strong>
      <button type="button" data-action="next-day" aria-label="Mes siguiente">${ICON.right}</button>
    </div>
    ${proFilter()}
    <div class="month-grid" role="grid" aria-label="Calendario del mes">
      ${DAY_SHORT.slice(1).concat(DAY_SHORT[0]).map((name) => `<span class="month-head">${esc(name)}</span>`).join('')}
      ${grid}
    </div>
    <p class="note">${esc(summary)} · <i class="dot-pending"></i> por confirmar · <i class="dot-unpaid"></i> por cobrar · <i class="dot-off"></i> alguien no atiende. Tocá un día para ver sus turnos.</p>`;
}

function renderAgendaPage() {
  const views = { week: renderWeekView, month: renderMonthView };
  return agendaHeader() + overdueBannerHTML() + (isProUser() ? '' : birthdayBannerHTML()) + (views[agendaMode] ?? renderDayView)();
}

// ---------- Turnos de días anteriores sin cerrar (ni cobrados, ni cancelados) ----------
function overdueAppointments(beforeDate = today) {
  return enrichAppointments(appointments.filter((item) => (item.status === 'pending' || item.status === 'confirmed')
    && item.date < beforeDate
    && (!isProUser() || item.professionalId === myProfessionalId)))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

function overdueBannerHTML() {
  const list = overdueAppointments();
  if (!list.length) return '';
  return `<button type="button" class="overdue-banner" data-action="open-overdue">
    <span class="overdue-icon" aria-hidden="true">!</span>
    <span><strong>${list.length === 1 ? '1 turno de un día anterior sin cerrar' : `${list.length} turnos de días anteriores sin cerrar`}</strong>
    <small>No se ${list.length === 1 ? 'cobró, canceló ni modificó' : 'cobraron, cancelaron ni modificaron'}. Tocá para revisar${list.length === 1 ? 'lo' : 'los'}.</small></span>
    ${ICON.chevron}
  </button>`;
}

function openOverdueSheet() {
  const list = overdueAppointments();
  if (!list.length) { closeSheet(); return; }
  const rows = list.map((item) => `<button type="button" class="overdue-row ${proClass(item.professionalId)}" data-appointment-action="open" data-id="${esc(item.id)}">
      <span class="overdue-date">${esc(formatShortDate(item.date))}<b>${esc(item.time)}</b></span>
      <span class="overdue-main"><strong>${esc(item.clientName)}</strong><small>${esc(item.serviceName)} · ${esc(item.professionalName ?? '')} · ${item.status === 'pending' ? 'sin confirmar' : 'confirmado'}</small></span>
      ${ICON.chevron}
    </button>`).join('');
  const html = `${sheetHead('Para revisar', 'Turnos sin cerrar', `${list.length} ${list.length === 1 ? 'turno' : 'turnos'} de días anteriores`, { line: false })}
    <div class="sheet-scroll">
      <p class="hint">Ya pasó el día y siguen abiertos. Abrí cada uno para <b>cobrarlo</b> si vino, <b>cancelarlo</b> si no vino o <b>modificarlo</b> si se cambió de día.</p>
      <div class="overdue-list">${rows}</div>
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn" data-action="close-sheet">Cerrar</button></div>`;
  openSheet('overdue', html);
}

// ---------- Calendario propio (en lugar del calendario de Android) ----------
// Toma todos los <input type="date"> de la app: el campo queda invisible y en su lugar se ve un botón
// que abre un calendario con los colores de la app. Al elegir, se escribe el valor y se avisa con
// "input" y "change", así el resto del código sigue funcionando igual.
const DPICK_WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const VALUE_SETTER = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
const dpick = { input: null, layer: null, view: 'days', year: 0, month: 0 };

function dateButtonText(value, placeholder) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return placeholder;
  const date = dateFromKey(value);
  const year = date.getFullYear() !== new Date().getFullYear() ? ` ${date.getFullYear()}` : '';
  return `${DAY_SHORT[date.getDay()]} ${date.getDate()} de ${MONTHS[date.getMonth()]}${year}`;
}

function syncDateButton(input) {
  const button = input.previousElementSibling?.classList.contains('dpick-btn') ? input.previousElementSibling : null;
  if (!button) return;
  const value = VALUE_SETTER.get.call(input);
  button.querySelector('.dpick-val').textContent = dateButtonText(value, button.dataset.placeholder);
  button.classList.toggle('is-empty', !value);
}

function enhanceDateInputs(root = document) {
  root.querySelectorAll?.('input[type="date"]:not([data-dpick])').forEach((input) => {
    input.dataset.dpick = '1';
    input.tabIndex = -1;
    // Si el código cambia el valor, el botón se actualiza solo.
    Object.defineProperty(input, 'value', {
      configurable: true,
      get() { return VALUE_SETTER.get.call(this); },
      set(next) { VALUE_SETTER.set.call(this, next); syncDateButton(this); },
    });
    input.addEventListener('input', () => syncDateButton(input));
    input.addEventListener('change', () => syncDateButton(input));
    if (input.closest('.date-pick')) return; // la fecha de la agenda ya tiene su propio botón
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `dpick-btn ${input.classList.contains('input') ? 'is-compact' : ''}`;
    button.dataset.placeholder = input.getAttribute('placeholder') || 'Elegir fecha';
    button.setAttribute('aria-label', input.getAttribute('aria-label') || 'Elegir fecha');
    button.innerHTML = `${ICON.calendar}<span class="dpick-val"></span>`;
    input.before(button);
    syncDateButton(input);
  });
}

function dpickTitle(value) {
  if (!value) return 'Elegí un día';
  const date = dateFromKey(value);
  return `${DAY_SHORT[date.getDay()]}, ${date.getDate()} de ${MONTH_SHORT[date.getMonth()]}`;
}

function renderDatePicker() {
  const { input, layer } = dpick;
  if (!input || !layer) return;
  const value = VALUE_SETTER.get.call(input);
  const head = `<p class="dpick-year">${esc(value ? value.slice(0, 4) : String(dpick.year))}</p><p class="dpick-title">${esc(dpickTitle(value))}</p>`;
  let body = '';
  if (dpick.view === 'years') {
    const start = dpick.year - (((dpick.year % 12) + 12) % 12);
    body = `<div class="dpick-nav"><button type="button" data-dpick-move="-12" aria-label="Años anteriores">${ICON.chevron}</button><strong>${start} – ${start + 11}</strong><button type="button" data-dpick-move="12" aria-label="Años siguientes">${ICON.chevron}</button></div>
      <div class="dpick-grid is-3">${Array.from({ length: 12 }, (_, i) => start + i).map((year) => `<button type="button" data-dpick-year="${year}" ${pressed(year === dpick.year)} class="${year === new Date().getFullYear() ? 'is-today' : ''}">${year}</button>`).join('')}</div>`;
  } else if (dpick.view === 'months') {
    body = `<div class="dpick-nav"><button type="button" data-dpick-move="-12" aria-label="Año anterior">${ICON.chevron}</button><button type="button" class="dpick-label" data-dpick-view="years">${dpick.year}</button><button type="button" data-dpick-move="12" aria-label="Año siguiente">${ICON.chevron}</button></div>
      <div class="dpick-grid is-3">${MONTHS.map((name, index) => `<button type="button" data-dpick-month="${index}" ${pressed(index === dpick.month)}>${esc(capitalize(name.slice(0, 3)))}</button>`).join('')}</div>`;
  } else {
    const first = new Date(dpick.year, dpick.month, 1, 12);
    const blanks = (first.getDay() + 6) % 7;
    const days = new Date(dpick.year, dpick.month + 1, 0).getDate();
    const cells = Array.from({ length: blanks }, () => '<span></span>');
    for (let day = 1; day <= days; day += 1) {
      const key = `${dpick.year}-${String(dpick.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const weekend = (blanks + day - 1) % 7 === 6;
      cells.push(`<button type="button" data-dpick-day="${key}" class="${key === today ? 'is-today' : ''} ${weekend ? 'is-sunday' : ''}" ${pressed(key === value)}>${day}</button>`);
    }
    body = `<div class="dpick-nav"><button type="button" data-dpick-move="-1" aria-label="Mes anterior">${ICON.chevron}</button><button type="button" class="dpick-label" data-dpick-view="months">${esc(capitalize(MONTHS[dpick.month]))} ${dpick.year}</button><button type="button" data-dpick-move="1" aria-label="Mes siguiente">${ICON.chevron}</button></div>
      <div class="dpick-week">${DPICK_WEEK.map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="dpick-days">${cells.join('')}</div>`;
  }
  const optional = !input.required && input.id !== 'date-filter' && !['date'].includes(input.name);
  layer.querySelector('.dpick-pop').innerHTML = `<div class="dpick-head">${head}</div>${body}
    <div class="dpick-foot">${optional ? '<button type="button" class="btn" data-dpick-clear>Borrar</button>' : ''}<button type="button" class="btn" data-dpick-today>Hoy</button><button type="button" class="btn btn-gold grow" data-dpick-close>Cerrar</button></div>`;
}

function openDatePicker(input) {
  closeDatePicker();
  const host = input.closest('dialog') || document.body;
  const layer = document.createElement('div');
  layer.className = 'dpick-layer';
  layer.innerHTML = '<div class="dpick-scrim" data-dpick-close></div><div class="dpick-pop" role="dialog" aria-label="Elegir fecha"></div>';
  host.append(layer);
  const value = VALUE_SETTER.get.call(input);
  const base = dateFromKey(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : today);
  Object.assign(dpick, { input, layer, view: 'days', year: base.getFullYear(), month: base.getMonth() });
  renderDatePicker();
}

function closeDatePicker() {
  dpick.layer?.remove();
  dpick.layer = null;
  dpick.input = null;
}

function commitDate(value) {
  const { input } = dpick;
  if (!input) return;
  const changed = VALUE_SETTER.get.call(input) !== value;
  input.value = value;
  closeDatePicker();
  if (changed) {
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

// Devuelve true si el toque era del calendario.
function handleDatePickerClick(event) {
  const target = event.target;
  if (dpick.layer && dpick.layer.contains(target)) {
    const day = target.closest('[data-dpick-day]');
    if (day) { commitDate(day.dataset.dpickDay); return true; }
    const move = target.closest('[data-dpick-move]');
    if (move) {
      const step = Number(move.dataset.dpickMove);
      if (dpick.view === 'days') {
        const next = new Date(dpick.year, dpick.month + step, 1);
        dpick.year = next.getFullYear();
        dpick.month = next.getMonth();
      } else dpick.year += dpick.view === 'months' ? Math.sign(step) : step; // meses: de a 1 año · años: de a 12
      renderDatePicker();
      return true;
    }
    const view = target.closest('[data-dpick-view]');
    if (view) { dpick.view = view.dataset.dpickView; renderDatePicker(); return true; }
    const year = target.closest('[data-dpick-year]');
    if (year) { dpick.year = Number(year.dataset.dpickYear); dpick.view = 'months'; renderDatePicker(); return true; }
    const month = target.closest('[data-dpick-month]');
    if (month) { dpick.month = Number(month.dataset.dpickMonth); dpick.view = 'days'; renderDatePicker(); return true; }
    if (target.closest('[data-dpick-today]')) { commitDate(today); return true; }
    if (target.closest('[data-dpick-clear]')) { commitDate(''); return true; }
    if (target.closest('[data-dpick-close]')) { closeDatePicker(); return true; }
    return true;
  }
  const button = target.closest('.dpick-btn');
  const label = target.closest('label');
  const input = button?.nextElementSibling?.matches?.('input[data-dpick]') ? button.nextElementSibling
    : label?.querySelector('input[data-dpick]');
  if (!input) return false;
  // Que no se abra el calendario de Android.
  event.preventDefault();
  openDatePicker(input);
  return true;
}

document.addEventListener('click', (event) => {
  if (handleDatePickerClick(event)) event.stopImmediatePropagation();
}, true);

new MutationObserver((records) => {
  for (const record of records) record.addedNodes.forEach((node) => { if (node.nodeType === 1) enhanceDateInputs(node.matches?.('input') ? node.parentElement : node); });
}).observe(document.documentElement, { childList: true, subtree: true });
enhanceDateInputs();

// ---------- Selector de hora propio (en lugar del reloj de Android) ----------
// Un botón que abre una tarjeta con las horas y los minutos en los colores de la app.
// El valor queda en un <input type="hidden"> y se avisa con un evento "change", como un campo normal.
const CLOCK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';

function timePickerHTML({ name = '', id = '', value = '', label = 'Hora', placeholder = 'Elegir', minuteStep = 15, fromHour = 8, toHour = 21 } = {}) {
  const hours = Array.from({ length: toHour - fromHour + 1 }, (_, i) => String(fromHour + i).padStart(2, '0'));
  const minutes = Array.from({ length: 60 / minuteStep }, (_, i) => String(i * minuteStep).padStart(2, '0'));
  return `<div class="tpick" data-tpick data-placeholder="${esc(placeholder)}" data-label="${esc(label)}">
    <input type="hidden" ${name ? `name="${esc(name)}"` : ''} ${id ? `id="${esc(id)}"` : ''} value="${esc(value)}">
    <button type="button" class="tpick-btn ${value ? '' : 'is-empty'}" data-tpick-open aria-haspopup="dialog">${CLOCK_ICON}<span class="tpick-val">${esc(value || placeholder)}</span></button>
    <div class="tpick-layer" hidden>
      <div class="tpick-scrim" data-tpick-cancel></div>
      <div class="tpick-pop" role="dialog" aria-label="${esc(label)}">
        <p class="tpick-title">${esc(label)}</p>
        <p class="tpick-show"><span data-tpick-show-h>--</span><i>:</i><span data-tpick-show-m>--</span></p>
        <span class="tpick-label">Hora</span>
        <div class="tpick-hours">${hours.map((h) => `<button type="button" data-tpick-h="${h}">${h}</button>`).join('')}</div>
        <span class="tpick-label">Minutos</span>
        <div class="tpick-mins ${minutes.length > 6 ? 'is-many' : ''}">${minutes.map((m) => `<button type="button" data-tpick-m="${m}">${m}</button>`).join('')}</div>
        <div class="tpick-foot">
          <button type="button" class="btn" data-tpick-clear>Borrar</button>
          <button type="button" class="btn btn-gold grow" data-tpick-done>Listo</button>
        </div>
      </div>
    </div>
  </div>`;
}

// Cambia el valor desde el código (sin abrir la tarjeta).
function setTimePickerValue(input, value) {
  if (!input) return;
  input.value = value || '';
  const box = input.closest('[data-tpick]');
  const button = box?.querySelector('.tpick-btn');
  if (!button) return;
  button.querySelector('.tpick-val').textContent = value || box.dataset.placeholder;
  button.classList.toggle('is-empty', !value);
}

function paintTimePicker(box) {
  const [h, m] = (box.dataset.draft || '').split(':');
  box.querySelector('[data-tpick-show-h]').textContent = h || '--';
  box.querySelector('[data-tpick-show-m]').textContent = m || '--';
  box.querySelectorAll('[data-tpick-h]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.tpickH === h)));
  box.querySelectorAll('[data-tpick-m]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.tpickM === m)));
  box.querySelector('[data-tpick-done]').disabled = !(h && m);
}

function closeTimePicker(box) {
  const layer = box?.querySelector('.tpick-layer');
  if (layer) layer.hidden = true;
  box?.querySelector('.tpick-btn')?.focus({ preventScroll: true });
}

// Devuelve true si el toque era del selector de hora.
function handleTimePickerClick(target) {
  const box = target.closest('[data-tpick]');
  if (!box) return false;
  const input = box.querySelector('input[type=hidden]');
  if (target.closest('[data-tpick-open]')) {
    document.querySelectorAll('[data-tpick] .tpick-layer:not([hidden])').forEach((layer) => { layer.hidden = true; });
    box.dataset.draft = input.value;
    paintTimePicker(box);
    box.querySelector('.tpick-layer').hidden = false;
    box.querySelector(`[data-tpick-h="${(input.value || '').slice(0, 2)}"]`)?.scrollIntoView({ block: 'nearest' });
    return true;
  }
  const hour = target.closest('[data-tpick-h]');
  if (hour) {
    const [, m] = (box.dataset.draft || '').split(':');
    box.dataset.draft = `${hour.dataset.tpickH}:${m || '00'}`;
    paintTimePicker(box);
    return true;
  }
  const minute = target.closest('[data-tpick-m]');
  if (minute) {
    const [h] = (box.dataset.draft || '').split(':');
    if (!h) return true;
    box.dataset.draft = `${h}:${minute.dataset.tpickM}`;
    paintTimePicker(box);
    return true;
  }
  const done = target.closest('[data-tpick-done]');
  const clear = target.closest('[data-tpick-clear]');
  if (done || clear) {
    const value = done ? box.dataset.draft || '' : '';
    const changed = value !== input.value;
    setTimePickerValue(input, value);
    closeTimePicker(box);
    if (changed) input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  if (target.closest('[data-tpick-cancel]')) { closeTimePicker(box); return true; }
  return true;
}

// ---------- Hoja: Ajustes del local ----------
// Un menú con secciones; cada sección se abre en su propia hoja.
const SETTINGS_SECTIONS = [
  ['fees', 'Comisiones', () => `Débito ${pctText(appSettings.fees.debit)} · Crédito ${pctText(appSettings.fees.credit)} · MercadoPago ${pctText(appSettings.fees.mercadopago)}`],
  ['hours', 'Horario y días', () => `${appSettings.open} a ${appSettings.close}${appSettings.closedDays.length ? ` · Cerrado: ${appSettings.closedDays.map((d) => DAY_SHORT[d]).join(', ')}` : ' · Abre todos los días'}`],
  ['deposit', 'Seña y tolerancia', () => `Seña ${appSettings.deposit.options.map((n) => `${n}%`).join(' o ')} · Tolerancia ${appSettings.deposit.tolerance} min`],
  ['stamps', 'Tarjeta de sellos', () => `${appSettings.stamps.size} sellos · Premio: ${loyaltyPrize()}`],
  ['nudge', 'Clientas para avisar', () => `Después de ${appSettings.nudge.days} días sin venir`],
  ['birthday', 'Regalo de cumpleaños', () => (birthdayHasGift() ? `${appSettings.birthday.type === 'service' ? birthdayGiftLabel() : `${appSettings.birthday.percent}% de descuento`} · ${appSettings.birthday.days} días` : 'Solo el saludo')],
  ['business', 'Datos del local', () => appSettings.business.address],
  ['messages', 'Mensajes de WhatsApp', () => { const n = Object.keys(appSettings.messages).length; return n ? `${n} ${n === 1 ? 'cambiado' : 'cambiados'}` : 'Textos originales'; }],
  ['team', 'Profesionales', () => ALL_PROFESSIONALS.filter((p) => p.active).map((p) => p.name).join(', ')],
];

function pctText(value) {
  return `${String(value).replace('.', ',')}%`;
}

function openSettingsSheet(notice = '') {
  if (!canEditSettings()) { settingsBlockedToast(); return; }
  if (isProUser()) { proBlockedToast(); return; }
  const missing = sync?.isMissing?.('settings');
  const items = SETTINGS_SECTIONS.map(([id, title, summary]) => `<button type="button" class="set-item" data-settings-section="${id}">
      <span class="set-item-main"><strong>${esc(title)}</strong><small>${esc(summary())}</small></span>${ICON.chevron}
    </button>`).join('');
  const html = `${sheetHead('Ajustes del local', 'Ajustes', 'Lo que cambies acá vale para todo el equipo.', { line: false })}
    <div class="sheet-scroll">
      ${notice ? `<p class="callout">${esc(notice)}</p>` : ''}
      ${missing ? '<p class="alert">Falta activar los ajustes compartidos en la base (actualización v6): por ahora se guardan solo en este celular.</p>' : ''}
      <div class="set-list">${items}</div>
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn grow" data-action="open-account">Volver</button></div>`;
  openSheet('settings', html, { size: 'tall' });
}

function setField(name, label, value, suffix, opts = '') {
  return `<label class="field set-fee">${esc(label)}<span class="set-input"><input name="${name}" type="text" inputmode="${opts.includes('decimal') ? 'decimal' : 'numeric'}" maxlength="5" value="${esc(String(value).replace('.', ','))}"><b>${esc(suffix)}</b></span></label>`;
}

function openSettingsSection(section, notice = '') {
  if (!canEditSettings()) { settingsBlockedToast(); return; }
  if (isProUser()) { proBlockedToast(); return; }
  if (section === 'team') { openTeamSettings(notice); return; }
  if (section === 'messages') { openMessagesSettings(notice); return; }
  const s = appSettings;
  const title = SETTINGS_SECTIONS.find(([id]) => id === section)?.[1] ?? 'Ajustes';
  let body = '';
  if (section === 'fees') {
    body = `<div class="set-fees">${setField('fee_debit', 'Débito', s.fees.debit, '%', 'decimal')}${setField('fee_credit', 'Crédito', s.fees.credit, '%', 'decimal')}${setField('fee_mercadopago', 'MercadoPago', s.fees.mercadopago, '%', 'decimal')}</div>
      <p class="hint">Lo que cobra cada medio de pago. Se descuenta en Finanzas; a la clienta se le cobra y se le muestra el precio completo.</p>`;
  } else if (section === 'hours') {
    const order = [1, 2, 3, 4, 5, 6, 0];
    body = `<div class="off-dates">
        <div class="field"><span>Abre a las</span>${timePickerHTML({ name: 'open', value: s.open, label: 'Abre a las', minuteStep: 30, fromHour: 6, toHour: 14 })}</div>
        <div class="field"><span>Cierra a las</span>${timePickerHTML({ name: 'close', value: s.close, label: 'Cierra a las', minuteStep: 30, fromHour: 12, toHour: 23 })}</div>
      </div>
      <p class="hint">El último turno que ofrece la agenda empieza una hora antes del cierre.</p>
      <div class="group"><span class="label">Días que el local no abre</span>
        <div class="chip-row set-days">${order.map((day) => `<button type="button" class="chip" data-closed-day="${day}" ${pressed(s.closedDays.includes(day))}>${DAY_SHORT[day]}</button>`).join('')}</div>
        <input type="hidden" name="closedDays" value="${s.closedDays.join(',')}">
      </div>
      <p class="hint">Esos días no se pueden agendar turnos y la agenda muestra "Cerrado". Los turnos que ya estaban agendados no se tocan.</p>`;
  } else if (section === 'deposit') {
    body = `<label class="field">Porcentajes de seña que se ofrecen al agendar<input name="dep_options" type="text" inputmode="numeric" maxlength="14" value="${esc(s.deposit.options.join(', '))}" placeholder="Ej. 30, 50"><span class="hint">Hasta 3, separados por coma. Además siempre está "Sin seña" y se puede poner otro monto a mano.</span></label>
      <div class="set-fees">${setField('dep_tolerance', 'Tolerancia', s.deposit.tolerance, 'min')}</div>
      <p class="hint">Los minutos de tolerancia salen en el mensaje de condiciones de la seña.</p>`;
  } else if (section === 'stamps') {
    body = `<div class="group"><span class="label">Sellos para completar la tarjeta</span>
        <div class="chip-row">${[5, 10, 15, 20].map((n) => `<button type="button" class="chip" data-stamp-size="${n}" ${pressed(n === s.stamps.size)}>${n}</button>`).join('')}</div>
        <input type="hidden" name="st_size" value="${s.stamps.size}"></div>
      <div class="set-fees">${setField('st_welcome', 'De regalo al empezar', s.stamps.welcome, 'sellos')}</div>
      <label class="field">Premio al completarla<input name="st_prize" type="text" maxlength="80" value="${esc(loyaltyPrize() === LOYALTY_DEFAULT_PRIZE && !s.stamps.prize ? '' : loyaltyPrize())}" placeholder="Ej. un masaje relajante de regalo"></label>
      <p class="hint">Cada visita cobrada suma un sello. Si cambiás la cantidad, las tarjetas de todas las clientas se recalculan con la nueva cantidad.</p>`;
  } else if (section === 'nudge') {
    body = `<div class="set-fees">${setField('nu_days', 'Avisar después de', s.nudge.days, 'días')}${setField('nu_snooze', 'Volver a sugerir a los', s.nudge.snooze, 'días')}</div>
      <p class="hint">Las clientas de manicuría y pedicuría que no vienen hace más de esos días (y no tienen turno) aparecen en Clientas → "Para avisar". Después de avisarle, vuelve a aparecer recién a los días que pongas.</p>`;
  } else if (section === 'birthday') {
    const type = s.birthday.type;
    const chosen = getService(s.birthday.serviceId);
    const groups = new Map();
    for (const service of allServices().filter((item) => !item.hidden && !item.pairPromo)) {
      if (!groups.has(service.category)) groups.set(service.category, []);
      groups.get(service.category).push(service);
    }
    const picker = [...groups.entries()].map(([category, list]) => `<details class="bday-cat" ${chosen?.category === category ? 'open' : ''}><summary>${esc(category)}</summary>
        <div class="bday-svc-list">${list.map((service) => `<button type="button" class="bday-svc" data-bday-service="${esc(service.id)}" ${pressed(service.id === s.birthday.serviceId)}><span>${esc(service.name)}</span><small>${esc(formatMoneyShort(service.price))}</small></button>`).join('')}</div>
      </details>`).join('');
    body = `<div class="group"><span class="label">¿Qué le regalamos?</span>
        <div class="segmented set-gift-type" role="group" aria-label="Tipo de regalo">
          <button type="button" data-gift-type="percent" ${pressed(type === 'percent')}>Descuento</button>
          <button type="button" data-gift-type="service" ${pressed(type === 'service')}>Un servicio</button>
          <button type="button" data-gift-type="none" ${pressed(type === 'none')}>Solo saludo</button>
        </div>
        <input type="hidden" name="bday_type" value="${type}">
        <input type="hidden" name="bday_service" value="${esc(s.birthday.serviceId)}"></div>
      <div id="gift-percent" ${type === 'percent' ? '' : 'hidden'}><div class="set-fees">${setField('bday_percent', 'Descuento', s.birthday.percent || 10, '%')}</div>
        <p class="hint">Se aplica sobre lo que se le cobre en su próxima visita.</p></div>
      <div id="gift-service" ${type === 'service' ? '' : 'hidden'}>
        <p class="bday-chosen" id="gift-chosen">${chosen ? `Regalo: <b>${esc(chosen.name)}</b>` : 'Elegí el servicio de regalo:'}</p>
        <div class="bday-picker">${picker}</div>
        <p class="hint">Cuando se le cobra ese servicio, se descuenta solo (queda sin cargo). Si se hace otro servicio, no se aplica.</p></div>
      <div id="gift-days" ${type === 'none' ? 'hidden' : ''}><div class="set-fees">${setField('bday_days', 'Vale por', s.birthday.days, 'días')}</div></div>`;
  } else if (section === 'business') {
    body = `<label class="field">Dirección<input name="biz_address" type="text" maxlength="80" value="${esc(s.business.address)}"></label>
      <label class="field">Link de Google Maps (cómo llegar)<input name="biz_maps" type="url" maxlength="300" value="${esc(s.business.mapsUrl)}"></label>
      <label class="field">Link para dejar una reseña en Google<input name="biz_review" type="url" maxlength="300" value="${esc(s.business.reviewUrl)}"></label>
      <p class="hint">Salen en los mensajes de WhatsApp (gift cards, cuponeras, comprobantes, seña).</p>`;
  }
  const html = `<form id="settings-form" data-section="${section}" novalidate autocomplete="off">
    ${sheetHead('Ajustes', title)}
    <div class="sheet-scroll">
      ${notice ? `<p class="callout">${esc(notice)}</p>` : ''}
      ${body}
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="open-settings">Volver</button><button type="submit" class="btn btn-gold grow">Guardar</button></div></div>
  </form>`;
  openSheet('settings-section', html, { data: { section } });
}

function readPercent(value, label, max = 50) {
  const raw = String(value ?? '').trim().replace(',', '.');
  const number = Number(raw);
  if (raw === '' || !Number.isFinite(number) || number < 0 || number > max) throw new Error(`Revisá ${label}: tiene que ser un número entre 0 y ${max}.`);
  return Math.round(number * 100) / 100;
}

function readInt(value, label, min, max) {
  const number = Number(String(value ?? '').trim());
  if (!Number.isInteger(number) || number < min || number > max) throw new Error(`Revisá ${label}: tiene que ser un número entero entre ${min} y ${max}.`);
  return number;
}

function submitSettingsForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  const section = form.dataset.section;
  try {
    let next = {};
    if (section === 'fees') {
      next = { fees: { debit: readPercent(values.fee_debit, 'la comisión de débito'), credit: readPercent(values.fee_credit, 'la comisión de crédito'), mercadopago: readPercent(values.fee_mercadopago, 'la comisión de MercadoPago') } };
    } else if (section === 'hours') {
      if (!values.open || !values.close) throw new Error('Elegí a qué hora abre y a qué hora cierra.');
      if (timeToMinutes(values.close) - timeToMinutes(values.open) < 120) throw new Error('El cierre tiene que ser al menos 2 horas después de la apertura.');
      const closedDays = String(values.closedDays ?? '').split(',').filter(Boolean).map(Number);
      if (closedDays.length >= 7) throw new Error('Tiene que quedar al menos un día abierto.');
      next = { open: values.open, close: values.close, closedDays };
    } else if (section === 'deposit') {
      const parts = String(values.dep_options ?? '').split(/[,\s;]+/).filter(Boolean);
      if (!parts.length || parts.length > 3) throw new Error('Poné entre 1 y 3 porcentajes de seña, separados por coma.');
      const options = parts.map((part) => readInt(part.replace('%', ''), 'los porcentajes de seña', 1, 100));
      next = { deposit: { options: [...new Set(options)].sort((a, b) => a - b), tolerance: readInt(values.dep_tolerance, 'la tolerancia', 0, 120) } };
    } else if (section === 'stamps') {
      const size = Number(values.st_size);
      next = { stamps: { size, welcome: readInt(values.st_welcome, 'los sellos de regalo', 0, size - 1), prize: String(values.st_prize ?? '').trim().replace(/\s+/g, ' ').slice(0, 80) } };
    } else if (section === 'nudge') {
      next = { nudge: { days: readInt(values.nu_days, 'los días sin venir', 7, 365), snooze: readInt(values.nu_snooze, 'los días para volver a sugerir', 1, 180) } };
    } else if (section === 'birthday') {
      const type = values.bday_type;
      const percent = type === 'percent' ? Math.round(readPercent(values.bday_percent, 'el descuento de cumpleaños', 100)) : appSettings.birthday.percent;
      if (type === 'percent' && percent < 1) throw new Error('Poné un descuento de al menos 1 %, o elegí "Solo saludo".');
      if (type === 'service' && !getService(values.bday_service)) throw new Error('Elegí qué servicio le regalamos.');
      const days = type === 'none' ? appSettings.birthday.days : readInt(values.bday_days, 'los días del regalo', 1, 90);
      next = { birthday: { type, percent, days, serviceId: type === 'service' ? values.bday_service : appSettings.birthday.serviceId } };
    } else if (section === 'business') {
      const address = String(values.biz_address ?? '').trim().replace(/\s+/g, ' ');
      if (!address) throw new Error('Escribí la dirección.');
      const url = (value, label) => { const text = String(value ?? '').trim(); if (!/^https:\/\/\S{4,}$/.test(text)) throw new Error(`El ${label} tiene que empezar con https://`); return text; };
      next = { business: { address, mapsUrl: url(values.biz_maps, 'link de Google Maps'), reviewUrl: url(values.biz_review, 'link de reseñas') } };
    }
    saveSettings(next);
    renderApp();
    openSettingsSheet(sync?.isMissing?.('settings') ? 'Guardado en este celular.' : 'Guardado. Ya lo ve todo el equipo.');
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudieron guardar los ajustes.');
  }
}

function openTeamSettings(notice = '') {
  const team = ALL_PROFESSIONALS.map((person) => `<button type="button" class="set-pro ${proClass(person.id)} ${person.active ? '' : 'is-off'}" data-pro-edit="${esc(person.id)}">
      <span class="pro-avatar">${esc(person.initials)}</span>
      <span class="set-pro-main"><strong>${esc(person.name)}</strong><small>${esc(person.active ? person.role : 'No aparece para agendar')}</small></span>
      ${ICON.chevron}
    </button>`).join('');
  const html = `${sheetHead('Ajustes', 'Profesionales', 'Nombre, especialidad y quién atiende en el local.', { line: false })}
    <div class="sheet-scroll">
      ${notice ? `<p class="callout">${esc(notice)}</p>` : ''}
      <div class="set-team">${team}</div>
      <button type="button" class="btn btn-wash" data-pro-edit="__new">+ Agregar profesional</button>
      <p class="hint">Para decidir qué servicios hace cada una, entrá al servicio en Servicios.</p>
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn grow" data-action="open-settings">Volver</button></div>`;
  openSheet('settings-team', html, { size: 'tall' });
}

function openMessagesSettings(notice = '') {
  const rows = MESSAGE_KEYS.map((key) => `<button type="button" class="set-item" data-msg-edit="${key}">
      <span class="set-item-main"><strong>${esc(MESSAGE_DEFS[key].title)}</strong><small>${appSettings.messages[key] ? 'Texto cambiado' : 'Texto original'} · ${esc(MESSAGE_DEFS[key].hint)}</small></span>${ICON.chevron}
    </button>`).join('');
  const html = `${sheetHead('Ajustes', 'Mensajes de WhatsApp', 'Los textos que se mandan a las clientas.', { line: false })}
    <div class="sheet-scroll">
      ${notice ? `<p class="callout">${esc(notice)}</p>` : ''}
      <div class="set-list">${rows}</div>
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn grow" data-action="open-settings">Volver</button></div>`;
  openSheet('settings-messages', html, { size: 'tall' });
}

function openMessageEditor(key) {
  const def = MESSAGE_DEFS[key];
  if (!def) return;
  const text = messageTemplate(key);
  const chips = Object.entries(def.vars).map(([name, [label]]) => `<button type="button" class="chip msg-var" data-msg-var="${name}" title="${esc(label)}">{${name}}</button>`).join('');
  const legend = Object.entries(def.vars).map(([name, [label]]) => `<li><b>{${name}}</b> ${esc(label)}</li>`).join('');
  const html = `<form id="msg-form" data-key="${key}" novalidate autocomplete="off">
    ${sheetHead('Mensaje', def.title, esc(def.hint))}
    <div class="sheet-scroll">
      <label class="field">Texto<textarea id="msg-text" name="text" rows="9" maxlength="1500">${esc(text)}</textarea></label>
      <span class="label">Tocá para agregar un dato que se completa solo</span>
      <div class="chip-row msg-vars">${chips}</div>
      <details class="msg-legend"><summary>Qué es cada dato</summary><ul>${legend}</ul></details>
      <span class="label">Así le llega (con un ejemplo)</span>
      <div class="wa-preview"><p class="wa-bubble" id="msg-preview">${esc(sampleMessage(key, text))}</p></div>
      <p class="hint">Para negrita, poné el texto entre asteriscos: *así*. Si un dato no corresponde (por ejemplo, no pagó seña), ese renglón no sale.</p>
      <p class="alert" role="alert" hidden></p>
      <button type="button" class="btn" data-msg-reset="${key}">Volver al texto original</button>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-settings-section="messages">Volver</button><button type="submit" class="btn btn-gold grow">Guardar</button></div></div>
  </form>`;
  openSheet('msg-edit', html, { size: 'tall', data: { key } });
}

function updateMessagePreview() {
  const form = document.querySelector('#msg-form');
  if (!form) return;
  form.querySelector('#msg-preview').textContent = sampleMessage(form.dataset.key, form.elements.text.value);
}

function submitMessageForm(form) {
  const key = form.dataset.key;
  try {
    const text = String(form.elements.text.value ?? '').replace(/\r\n/g, '\n').trim();
    if (!text) throw new Error('El mensaje no puede quedar vacío. Para volver al original tocá "Volver al texto original".');
    const unknown = [...text.matchAll(/\{([^}\s]{1,30})\}/g)].map((m) => m[1].toLowerCase()).filter((name) => !(name in MESSAGE_DEFS[key].vars));
    if (unknown.length) throw new Error(`No existe el dato {${unknown[0]}}. Usá solo los de la lista.`);
    const messages = { ...appSettings.messages };
    if (text === MESSAGE_DEFS[key].text) delete messages[key]; else messages[key] = text;
    saveSettings({ messages });
    openMessagesSettings(`"${MESSAGE_DEFS[key].title}" guardado.`);
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo guardar el mensaje.');
  }
}

function openProEditSheet(id) {
  if (isProUser()) { proBlockedToast(); return; }
  const person = id === '__new' ? null : ALL_PROFESSIONALS.find((item) => item.id === id);
  if (id !== '__new' && !person) return;
  const nextColor = appSettings.extraTeam.length % EXTRA_PRO_COLORS.length;
  const colorIndex = person?.extra ? (appSettings.extraTeam.find((item) => item.id === person.id)?.colorIndex ?? 0) : nextColor;
  const colors = person && !person.extra ? '' : `<div class="group"><span class="label">Color en la agenda</span><input type="hidden" name="colorIndex" value="${colorIndex}"><div class="set-colors">${EXTRA_PRO_COLORS.map((palette, index) => `<button type="button" class="set-color set-color-${index}" data-pro-color="${index}" ${pressed(index === colorIndex)} aria-label="Color ${index + 1}"></button>`).join('')}</div></div>`;
  const busy = person ? appointments.filter((item) => item.professionalId === person.id && item.date >= today && (item.status === 'pending' || item.status === 'confirmed')).length : 0;
  const html = `<form id="pro-edit-form" novalidate autocomplete="off">
    ${sheetHead(person ? 'Profesional' : 'Nueva profesional', person ? person.name : 'Agregar al equipo')}
    <div class="sheet-scroll">
      <input type="hidden" name="proId" value="${esc(person?.id ?? '')}">
      <label class="field">Nombre<input name="name" type="text" maxlength="30" value="${esc(person?.name ?? '')}" placeholder="Ej. Lucía"></label>
      <label class="field">Qué hace<input name="role" type="text" maxlength="60" value="${esc(person?.role ?? '')}" placeholder="Ej. Manicuría · pestañas"></label>
      ${colors}
      ${person ? `<label class="set-switch"><input type="checkbox" name="active" ${person.active ? 'checked' : ''}><span><strong>Atiende en el local</strong><small>Si la desactivás, no aparece para agendar ni en los filtros. Sus turnos y cobros anteriores quedan.</small></span></label>
      ${busy ? `<p class="hint">Tiene ${busy === 1 ? '1 turno' : `${busy} turnos`} próximos agendados.</p>` : ''}` : '<p class="hint">Después elegí en Servicios qué servicios hace, así aparece al agendar.</p>'}
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-settings-section="team">Volver</button><button type="submit" class="btn btn-gold grow">Guardar</button></div></div>
  </form>`;
  openSheet('pro-edit', html, { data: { id } });
}

function proSlug(name) {
  return String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'profesional';
}

function submitProEditForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const name = String(values.name ?? '').trim().replace(/\s+/g, ' ');
    const role = String(values.role ?? '').trim().replace(/\s+/g, ' ');
    if (!name) throw new Error('Escribí el nombre.');
    const others = ALL_PROFESSIONALS.filter((person) => person.id !== values.proId);
    if (others.some((person) => person.name.toLocaleLowerCase('es-UY') === name.toLocaleLowerCase('es-UY'))) throw new Error('Ya hay alguien con ese nombre en el equipo.');
    const team = { ...appSettings.team };
    let extraTeam = [...appSettings.extraTeam];
    const colorIndex = Number(values.colorIndex) || 0;
    if (values.proId) {
      const current = ALL_PROFESSIONALS.find((person) => person.id === values.proId);
      const active = form.elements.active ? form.elements.active.checked : true;
      if (!active && ALL_PROFESSIONALS.filter((person) => person.active && person.id !== values.proId).length === 0) throw new Error('Tiene que quedar al menos una profesional activa.');
      team[values.proId] = { name, role: role || current.role, active };
      if (current.extra) extraTeam = extraTeam.map((person) => person.id === values.proId ? { ...person, colorIndex } : person);
    } else {
      let id = proSlug(name);
      let n = 2;
      while (ALL_PROFESSIONALS.some((person) => person.id === id)) id = `${proSlug(name)}-${n++}`;
      extraTeam.push({ id, name, role: role || 'Profesional', colorIndex });
    }
    saveSettings({ team, extraTeam });
    renderApp();
    openTeamSettings(values.proId ? `${name}: guardado.` : `${name} se sumó al equipo. Ahora elegí en Servicios qué servicios hace.`);
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo guardar.');
  }
}

// ---------- Ausencias de las profesionales ----------
// Días u horas en que una profesional no atiende (ej. "Yamila, lunes 30: acto del hijo").
// Cualquiera del equipo puede cargarlas, pero cada ausencia solo la cambia o la borra quien la cargó.
// En esos horarios no se le puede agendar.
function canEditTimeOff(off) {
  if (!off) return true;
  if (!sharedMode) return !isProUser() || off.professionalId === myProfessionalId;
  if (off.createdByEmail) return off.createdByEmail === currentUserEmail;
  // Ausencias cargadas antes de guardar el correo de quien las hizo: la profesional de esa ausencia o quien figura como autora.
  if (isProUser()) return off.professionalId === myProfessionalId;
  return Boolean(off.createdBy) && off.createdBy === accountName();
}

function timeOffAuthorBlockedToast(off) {
  const who = off?.createdBy && !['Este celular', 'Equipo'].includes(off.createdBy) ? off.createdBy : 'quien la cargó';
  showToast(`Esta ausencia solo la puede cambiar o borrar ${who}.`);
}

function timeOffForDay(dateKey, proId = 'all') {
  return timeOffList
    .filter((off) => timeOffCoversDate(off, dateKey) && (proId === 'all' || off.professionalId === proId))
    .sort((a, b) => (a.allDay === false ? timeToMinutes(a.from) : -1) - (b.allDay === false ? timeToMinutes(b.from) : -1));
}

function timeOffWhen(off) {
  const multi = off.endDate && off.endDate !== off.date;
  const days = multi ? `del ${formatPlainDate(off.date)} al ${formatPlainDate(off.endDate)}` : formatDayMonthLong(off.date);
  return off.allDay === false ? `${days}, de ${off.from} a ${off.to}` : multi ? days : `${days}, todo el día`;
}

// "Yamila no atiende el lunes, 30 de noviembre, todo el día (acto del hijo)"
function timeOffSentence(off) {
  const name = getProfessional(off.professionalId)?.name ?? 'La profesional';
  const multi = off.endDate && off.endDate !== off.date;
  return `${name} no atiende ${multi ? '' : 'el '}${timeOffWhen(off)}${off.reason ? ` (${off.reason})` : ''}`;
}

function timeOffCardsHTML(dateKey, proId = currentProfessional) {
  const list = timeOffForDay(dateKey, proId);
  return list.map((off) => `<button type="button" class="off-card ${proClass(off.professionalId)}" data-timeoff-open="${esc(off.id)}">
      <span class="off-icon" aria-hidden="true">✕</span>
      <span class="off-main"><strong>${esc(getProfessional(off.professionalId)?.name ?? '')} no atiende</strong>
      <small>${off.allDay === false ? `De ${esc(off.from)} a ${esc(off.to)}` : off.endDate && off.endDate !== off.date ? `Hasta el ${esc(formatPlainDate(off.endDate))}` : 'Todo el día'}${off.reason ? ` · ${esc(off.reason)}` : ''}</small></span>
      ${ICON.chevron}
    </button>`).join('');
}

function timeOffClashes(off) {
  return enrichAppointments(appointmentsDuringTimeOff(appointments, off, appointmentDuration))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

function openTimeOffSheet(id) {
  const off = timeOffList.find((item) => item.id === id);
  if (!off) { closeSheet(); return; }
  const name = getProfessional(off.professionalId)?.name ?? '';
  const clashes = timeOffClashes(off);
  const rows = clashes.map((item) => `<button type="button" class="overdue-row ${proClass(item.professionalId)}" data-appointment-action="open" data-id="${esc(item.id)}">
      <span class="overdue-date">${esc(formatShortDate(item.date))}<b>${esc(item.time)}</b></span>
      <span class="overdue-main"><strong>${esc(item.clientName)}</strong><small>${esc(item.serviceName)}</small></span>
      ${ICON.chevron}
    </button>`).join('');
  const html = `${sheetHead('Ausencia', `${name} no atiende`, esc(capitalize(timeOffWhen(off))), { line: false })}
    <div class="sheet-scroll">
      ${off.reason ? `<p class="off-reason">${esc(off.reason)}</p>` : ''}
      <p class="hint">En ese horario no se le pueden agendar turnos${off.createdBy && !['Este celular', 'Equipo'].includes(off.createdBy) ? `. Lo cargó ${esc(off.createdBy)}` : ''}.${canEditTimeOff(off) ? '' : ' Solo quien la cargó la puede cambiar o borrar.'}</p>
      ${clashes.length ? `<p class="alert">Ya ${clashes.length === 1 ? 'tiene 1 turno' : `tiene ${clashes.length} turnos`} en ese horario. Avisale a ${clashes.length === 1 ? 'la clienta' : 'las clientas'} y cambialo${clashes.length === 1 ? '' : 's'} de día, de hora o de profesional.</p><div class="overdue-list">${rows}</div>` : ''}
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn" data-action="close-sheet">Cerrar</button>${canEditTimeOff(off) ? `<button type="button" class="btn btn-gold grow" data-timeoff-edit="${esc(off.id)}">Modificar</button>` : ''}</div>`;
  openSheet('timeoff', html, { data: { id } });
}

function openTimeOffForm(id = null, preset = {}) {
  const off = id ? timeOffList.find((item) => item.id === id) : null;
  if (off && !canEditTimeOff(off)) { timeOffAuthorBlockedToast(off); return; }
  const proId = off?.professionalId ?? (isProUser() ? myProfessionalId : preset.professionalId ?? (currentProfessional !== 'all' ? currentProfessional : ''));
  const allDay = off ? off.allDay !== false : true;
  const date = off?.date ?? preset.date ?? selectedDate;
  const proPicker = isProUser()
    ? `<p class="pro-only-note"><span class="dot ${proClass(myProfessionalId)}"></span>${esc(getProfessional(myProfessionalId)?.name ?? '')}</p>`
    : `<div class="group"><span class="label">¿Quién no atiende?</span><div class="pro-grid">${professionals.map((person) => `<button type="button" class="pro-option ${proClass(person.id)}" data-timeoff-pro="${esc(person.id)}" ${pressed(person.id === proId)}><strong>${esc(person.name)}</strong><small>${esc(person.role.split(' · ')[0])}</small></button>`).join('')}</div></div>`;
  const html = `<form id="timeoff-form" novalidate autocomplete="off">
    ${sheetHead(off ? 'Modificar ausencia' : 'Nueva ausencia', 'No puede atender', 'Esos horarios quedan bloqueados para agendarle.')}
    <div class="sheet-scroll">
      <input type="hidden" name="offId" value="${esc(off?.id ?? '')}">
      <input type="hidden" name="professionalId" value="${esc(proId)}">
      <input type="hidden" name="allDay" value="${allDay}">
      ${proPicker}
      <div class="group">
        <span class="label">¿Cuánto tiempo?</span>
        <div class="segmented" role="group" aria-label="Cuánto tiempo">
          <button type="button" data-timeoff-mode="day" ${pressed(allDay)}>Todo el día</button>
          <button type="button" data-timeoff-mode="hours" ${pressed(!allDay)}>Algunas horas</button>
        </div>
      </div>
      <div class="off-dates">
        <label class="field"><span id="timeoff-date-label">${allDay ? 'Desde el día' : 'Día'}</span><input name="date" type="date" value="${esc(date)}" required></label>
        <label class="field" id="timeoff-end" ${allDay ? '' : 'hidden'}>Hasta el día<input name="endDate" type="date" value="${esc(off?.endDate && off.endDate !== off.date ? off.endDate : '')}"><span class="hint">Solo si son varios días seguidos.</span></label>
      </div>
      <div class="off-dates" id="timeoff-hours" ${allDay ? 'hidden' : ''}>
        <div class="field"><span>Desde las</span>${timePickerHTML({ name: 'from', value: off?.from || '', label: 'No atiende desde las' })}</div>
        <div class="field"><span>Hasta las</span>${timePickerHTML({ name: 'to', value: off?.to || '', label: 'Hasta las' })}</div>
      </div>
      <label class="field">Motivo<input name="reason" type="text" maxlength="120" placeholder="Ej. acto del hijo" value="${esc(off?.reason ?? '')}"><span class="hint">Lo ve todo el equipo.</span></label>
      ${sync?.isMissing?.('timeoff') ? '<p class="alert">Todavía no está activada la parte compartida: lo que cargues queda solo en este celular hasta que Mónica ejecute la actualización v5 en Supabase.</p>' : ''}
      <p class="alert" role="alert" hidden></p>
      ${off ? `<button type="button" class="btn btn-danger" data-timeoff-delete="${esc(off.id)}">Borrar ausencia</button>` : ''}
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="close-sheet">Volver</button><button type="submit" class="btn btn-gold grow">Guardar</button></div></div>
  </form>`;
  openSheet('timeoff-form', html, { data: { id } });
}

function setTimeOffMode(form, mode) {
  const allDay = mode !== 'hours';
  form.elements.allDay.value = String(allDay);
  form.querySelectorAll('[data-timeoff-mode]').forEach((button) => button.setAttribute('aria-pressed', String((button.dataset.timeoffMode === 'day') === allDay)));
  form.querySelector('#timeoff-hours').hidden = allDay;
  form.querySelector('#timeoff-end').hidden = !allDay;
  form.querySelector('#timeoff-date-label').textContent = allDay ? 'Desde el día' : 'Día';
  delete form.dataset.confirmClash;
}

function submitTimeOffForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const professionalId = isProUser() ? myProfessionalId : values.professionalId;
    const current = values.offId ? timeOffList.find((item) => item.id === values.offId) : null;
    if (current && !canEditTimeOff(current)) throw new Error('Esta ausencia solo la puede cambiar quien la cargó.');
    const allDay = values.allDay !== 'false';
    const clean = normalizeTimeOff({ date: values.date, from: values.from, to: values.to, reason: values.reason, professionalId, allDay, endDate: allDay ? values.endDate : '' });
    const now = new Date().toISOString();
    const off = {
      ...(current ?? {}),
      ...clean,
      id: current?.id ?? globalThis.crypto?.randomUUID?.() ?? `ausencia-${Date.now()}`,
      createdBy: current?.createdBy ?? (isProUser() ? getProfessional(myProfessionalId)?.name : accountName()),
      ...(current?.createdByEmail || currentUserEmail ? { createdByEmail: current?.createdByEmail || currentUserEmail } : {}),
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
    };
    const same = timeOffList.find((item) => item.id !== off.id && item.professionalId === off.professionalId
      && item.date <= off.endDate && off.date <= (item.endDate || item.date)
      && (item.allDay !== false || off.allDay !== false || (timeToMinutes(item.from) < timeToMinutes(off.to) && timeToMinutes(off.from) < timeToMinutes(item.to))));
    if (same) throw new Error(`Ya está cargado: ${timeOffSentence(same)}.`);
    // Si ya tiene turnos en ese horario, se avisa antes de guardar.
    const clashes = timeOffClashes(off);
    const signature = clashes.map((item) => item.id).join(',');
    if (clashes.length && form.dataset.confirmClash !== signature) {
      form.dataset.confirmClash = signature;
      form.querySelector('button[type=submit]').textContent = 'Guardar igual';
      const list = clashes.slice(0, 4).map((item) => `${formatShortDate(item.date)} ${item.time} ${item.clientName}`).join(' · ');
      throw new Error(`Ojo: ya ${clashes.length === 1 ? 'tiene 1 turno' : `tiene ${clashes.length} turnos`} en ese horario (${list}${clashes.length > 4 ? '…' : ''}). Si guardás, esos turnos siguen agendados: después avisales y cambialos.`);
    }
    timeOffList = [...timeOffList.filter((item) => item.id !== off.id), off];
    saveTimeOff();
    renderApp();
    if (clashes.length) openTimeOffSheet(off.id);
    else closeSheet();
    if (sync?.isMissing?.('timeoff')) showToast('Guardada solo en este celular: para que la vea todo el equipo, Mónica tiene que ejecutar la actualización v5 en Supabase.');
    else showToast(current ? 'Ausencia actualizada.' : `Listo: ${timeOffSentence(off)}. Lo ve todo el equipo.`);
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo guardar la ausencia.');
  }
}

function deleteTimeOff(id) {
  const off = timeOffList.find((item) => item.id === id);
  if (!off) return;
  if (!canEditTimeOff(off)) { timeOffAuthorBlockedToast(off); return; }
  timeOffList = timeOffList.filter((item) => item.id !== id);
  saveTimeOff();
  closeSheet();
  renderApp();
  showToast('Ausencia borrada: esos horarios vuelven a estar libres.');
}

// ---------- Clientas ----------
function belongsToProfile(item, profile) {
  const key = normalizePhone(profile.phone);
  if (key) return normalizePhone(item.phone) === key;
  return !normalizePhone(item.phone) && normalizeName(item.clientName) === normalizeName(profile.name);
}

function clientStats(profile) {
  const history = enrichAppointments(appointments.filter((item) => belongsToProfile(item, profile)))
    .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  const completed = history.filter((item) => item.status === 'completed');
  const ids = new Set(history.map((item) => item.id));
  const spent = financialEntries.filter((entry) => entry.type === 'income' && ids.has(entry.appointmentId))
    .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  return { history, completed, spent };
}

// Hace cuánto vino por última vez (visitas cobradas).
function daysSinceVisit(dateKey) {
  return Math.max(0, Math.round((dateFromKey(today) - dateFromKey(dateKey)) / 86400000));
}

function sinceLabel(days) {
  if (days === 0) return 'Vino hoy';
  if (days === 1) return 'Vino ayer';
  if (days < 14) return `Hace ${days} días`;
  if (days < 60) return `Hace ${Math.floor(days / 7)} semanas`;
  if (days < 365) return `Hace ${Math.floor(days / 30)} meses`;
  const years = Math.floor(days / 365);
  return years === 1 ? 'Hace más de un año' : `Hace más de ${years} años`;
}

function sinceTone(days) {
  return days > 60 ? 'is-late' : days > 30 ? 'is-warn' : '';
}

// ---------- Tarjeta de sellos ----------
// 10 sellos = premio. Un sello por cada visita cobrada (un día con turnos cobrados).
// La primera tarjeta de cada clienta empieza con 2 sellos de regalo.
const LOYALTY_SIZE_DEFAULT = 10;
const LOYALTY_GIFT_DEFAULT = 2;
const LOYALTY_START = '2026-11-19'; // cuentan las visitas desde que empezó la tarjeta de sellos
const LOYALTY_PRIZE_ID = 'loyalty-prize';
const LOYALTY_DEFAULT_PRIZE = 'un regalo especial';

function loyaltyPrize() {
  return appSettings?.stamps?.prize || String(discountSettings.find((item) => item.id === LOYALTY_PRIZE_ID)?.prize ?? '').trim() || LOYALTY_DEFAULT_PRIZE;
}

function loyaltyFor(profile) {
  const visits = new Set(appointments
    .filter((item) => item.status === 'completed' && item.date >= LOYALTY_START && belongsToProfile(item, profile))
    .map((item) => item.date)).size;
  const redeemed = Number(profile?.loyalty?.redeemed) || 0;
  const earned = loyaltyGift() + visits;
  const current = Math.max(0, earned - redeemed * loyaltySize());
  return {
    visits, redeemed, current,
    shown: Math.min(loyaltySize(), current),
    ready: current >= loyaltySize(),
    extra: Math.max(0, current - loyaltySize()),
    left: Math.max(0, loyaltySize() - current),
    giftOnCard: redeemed === 0 ? loyaltyGift() : 0,
  };
}

function profileForAppointment(appointment) {
  return appointment ? clientProfiles.find((profile) => belongsToProfile(appointment, profile)) ?? null : null;
}

function stampCardHTML(profile, key) {
  const card = loyaltyFor(profile);
  const stamps = Array.from({ length: loyaltySize() }, (_, index) => {
    const n = index + 1;
    const filled = n <= card.shown;
    const gift = filled && n <= card.giftOnCard;
    const last = n === loyaltySize();
    return `<span class="stamp ${filled ? 'is-on' : ''} ${gift ? 'is-gift' : ''} ${last ? 'is-prize' : ''}" aria-hidden="true">${filled ? (gift ? ICON.gift : '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>') : (last ? '<svg viewBox="0 0 24 24"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>' : n)}</span>`;
  }).join('');
  const status = card.ready
    ? `<p class="stamp-status is-ready"><strong>¡Completó la tarjeta!</strong> Premio: <b>${esc(loyaltyPrize())}</b></p>`
    : `<p class="stamp-status">${card.left === 1 ? 'Le falta 1 sello' : `Le faltan ${card.left} sellos`} para su premio:<b>${esc(loyaltyPrize())}</b></p>`;
  return `<div class="stamp-card" role="group" aria-label="Tarjeta de sellos: ${card.shown} de ${loyaltySize()}">
      <div class="stamp-top"><span class="stamp-brand">${esc(BUSINESS_NAME)}</span><span class="stamp-count">${card.shown}/${loyaltySize()}</span></div>
      <span class="stamp-kicker">Tarjeta de sellos</span>
      <div class="stamp-grid">${stamps}</div>
      ${status}
      ${card.giftOnCard && card.shown >= loyaltyGift() ? `<small class="stamp-note">Incluye ${loyaltyGift()} sellos de regalo de bienvenida.</small>` : ''}
      ${card.extra ? `<small class="stamp-note">Ya tiene ${card.extra} ${card.extra === 1 ? 'sello' : 'sellos'} más para la próxima tarjeta.</small>` : ''}
      ${card.redeemed ? `<small class="stamp-note">Premios entregados: ${card.redeemed}</small>` : ''}
    </div>
    <div class="two-btns">
      ${card.ready ? `<button type="button" class="btn btn-gold" data-stamp-redeem="${key}">Entregar premio</button>` : ''}
      ${canEditSettings() ? `<button type="button" class="btn btn-wash" data-stamp-prize="${key}">Cambiar premio</button>` : ''}
    </div>
    <button type="button" class="btn btn-whatsapp stamp-share" data-stamp-share="${key}">${ICON.whatsapp}Enviarle sus sellos por WhatsApp</button>`;
}

// Mensaje de WhatsApp con la tarjeta de sellos dibujada con emojis.
function stampMessageLines(profile, withGrid = true) {
  const card = loyaltyFor(profile);
  const cells = Array.from({ length: loyaltySize() }, (_, index) => {
    const n = index + 1;
    if (n <= card.shown) return n <= card.giftOnCard ? '🎁' : '⭐';
    return n === loyaltySize() ? '🏆' : '⚪';
  });
  const half = Math.ceil(loyaltySize() / 2);
  const prize = loyaltyPrize();
  return [
    '⭐ *Tu tarjeta de sellos* ⭐',
    ...(withGrid ? [cells.slice(0, half).join(''), cells.slice(half).join('')] : []),
    card.ready
      ? `🎉 ¡Completaste los ${loyaltySize()} sellos! Tu premio: *${prize}*. Te lo damos en tu próxima visita 💝`
      : `Llevás *${card.shown} de ${loyaltySize()}* sellos. ${card.left === 1 ? 'Te falta *1 sello*' : `Te faltan *${card.left} sellos*`} para tu premio: *${prize}* 🎁`,
  ];
}

// Alto de la tarjeta dibujada: 2 filas de 5 sellos = 920 px; cada fila más (o menos) suma o resta.
function stampCardHeight() {
  return 920 + (Math.ceil(loyaltySize() / 5) - 2) * (132 + 30);
}

// Imagen de la tarjeta de sellos, igual a la de la app (para mandar por WhatsApp).
function drawStampCard(ctx, profile, X, Y, CW) {
  const card = loyaltyFor(profile);
  const serif = '"Cormorant Garamond", Georgia, serif';
  const sans = 'Poppins, "Segoe UI", Arial, sans-serif';
  const script = '"Great Vibes", "Cormorant Garamond", cursive';
  const goldDark = '#a98128';
  const goldFill = (x0, y0, x1, y1) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    [[0, '#f4dc8c'], [0.3, '#ddb452'], [0.52, '#c9992f'], [0.74, '#e9c867'], [1, '#c99530']].forEach(([at, c]) => g.addColorStop(at, c));
    return g;
  };
  const D = 132; const GAP = 30; const gridW = D * 5 + GAP * 4;
  const CH = stampCardHeight();
  const rows = Math.ceil(loyaltySize() / 5);
  // Tarjeta crema con sombra
  ctx.save();
  ctx.shadowColor = 'rgba(176, 134, 40, .28)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
  roundedRectPath(ctx, X, Y, CW, CH, 60);
  const bg = ctx.createLinearGradient(X, Y, X + CW * 0.6, Y + CH);
  bg.addColorStop(0, '#fffaf0'); bg.addColorStop(0.55, '#fdf3dc'); bg.addColorStop(1, '#f8e7bd');
  ctx.fillStyle = bg; ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(176, 134, 40, .45)'; ctx.lineWidth = 3; ctx.setLineDash([12, 9]);
  roundedRectPath(ctx, X + 20, Y + 20, CW - 40, CH - 40, 44); ctx.stroke();
  ctx.restore();
  const cx = X + CW / 2;
  // Marca y contador
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left'; ctx.font = `400 78px ${script}`; ctx.fillStyle = goldFill(X + 60, Y + 60, X + 520, Y + 140);
  ctx.fillText(BUSINESS_NAME, X + 64, Y + 138);
  const count = `${card.shown}/${loyaltySize()}`;
  ctx.font = `600 36px ${sans}`;
  const pw = ctx.measureText(count).width + 52;
  ctx.fillStyle = 'rgba(255,255,255,.85)'; roundedRectPath(ctx, X + CW - 64 - pw, Y + 72, pw, 64, 32); ctx.fill();
  ctx.strokeStyle = 'rgba(176, 134, 40, .35)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = goldDark; ctx.textAlign = 'center'; ctx.fillText(count, X + CW - 64 - pw / 2, Y + 117);
  // Título y nombre
  ctx.font = `600 30px ${sans}`; ctx.fillStyle = goldDark;
  const kicker = 'TARJETA DE SELLOS';
  const spacing = 7; let kw = 0; for (const ch of kicker) kw += ctx.measureText(ch).width + spacing; kw -= spacing;
  ctx.textAlign = 'left'; let kx = cx - kw / 2;
  for (const ch of kicker) { ctx.fillText(ch, kx, Y + 214); kx += ctx.measureText(ch).width + spacing; }
  ctx.textAlign = 'center';
  const name = String(profile?.name ?? '').trim();
  if (name) { ctx.font = `600 50px ${serif}`; ctx.fillStyle = '#4a3b2a'; ctx.fillText(name.length > 30 ? `${name.slice(0, 29)}…` : name, cx, Y + 280); }
  // Sellos
  const check = new Path2D('m5 12.5 4.5 4.5L19 7.5');
  const star = new Path2D('m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z');
  const giftPaths = [new Path2D('M5 12v8h14v-8M12 8v12M12 8c-1.5-3.5-5-4-5.5-2S9 8 12 8zm0 0c1.5-3.5 5-4 5.5-2S15 8 12 8z')];
  const gx = cx - gridW / 2; const gy = Y + 330;
  for (let i = 0; i < loyaltySize(); i += 1) {
    const n = i + 1; const row = Math.floor(i / 5); const col = i % 5;
    const sx = gx + col * (D + GAP); const sy = gy + row * (D + GAP);
    const ccx = sx + D / 2; const ccy = sy + D / 2; const r = D / 2;
    const filled = n <= card.shown; const gift = filled && n <= card.giftOnCard; const last = n === loyaltySize();
    ctx.save();
    ctx.beginPath(); ctx.arc(ccx, ccy, filled ? r : r - 2, 0, Math.PI * 2);
    if (filled) {
      ctx.shadowColor = gift ? 'rgba(201, 87, 126, .35)' : 'rgba(176, 134, 40, .4)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
      if (gift) { const g = ctx.createLinearGradient(sx, sy, sx + D, sy + D); g.addColorStop(0, '#f7c6d3'); g.addColorStop(0.55, '#e58aa6'); g.addColorStop(1, '#f2a9bf'); ctx.fillStyle = g; }
      else ctx.fillStyle = goldFill(sx, sy, sx + D, sy + D);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill();
      ctx.setLineDash([10, 8]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(176, 134, 40, .5)'; ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    if (filled || last) {
      const size = D * (gift ? 0.5 : 0.55); const k = size / 24;
      ctx.translate(ccx - size / 2, ccy - size / 2); ctx.scale(k, k);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (filled) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = gift ? 2 : 2.6;
        if (gift) { ctx.strokeRect(3.5, 8, 17, 4); giftPaths.forEach((path) => ctx.stroke(path)); }
        else ctx.stroke(check);
      } else {
        ctx.fillStyle = 'rgba(176, 134, 40, .18)'; ctx.fill(star);
        ctx.strokeStyle = 'rgba(176, 134, 40, .8)'; ctx.lineWidth = 1.6; ctx.stroke(star);
      }
    } else {
      ctx.fillStyle = 'rgba(176, 134, 40, .8)'; ctx.font = `600 38px ${sans}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(n), ccx, ccy + 2);
    }
    ctx.restore();
  }
  // Estado
  const sy = gy + D * rows + GAP * (rows - 1) + 86;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const prize = loyaltyPrize();
  const fitText = (text, font, max) => { ctx.font = font; let t = text; while (t.length > 3 && ctx.measureText(t).width > max) t = `${t.slice(0, -2).trimEnd()}…`; return t; };
  if (card.ready) {
    ctx.fillStyle = '#4a3b2a'; ctx.font = `600 40px ${sans}`; ctx.fillText('¡Completaste la tarjeta!', cx, sy);
  } else {
    ctx.fillStyle = '#6b5a48'; ctx.font = `400 36px ${sans}`;
    ctx.fillText(`${card.left === 1 ? 'Te falta 1 sello' : `Te faltan ${card.left} sellos`} para tu premio:`, cx, sy);
  }
  ctx.fillStyle = goldDark; ctx.fillText(fitText(prize.charAt(0).toUpperCase() + prize.slice(1), `600 58px ${serif}`, CW - 160), cx, sy + 72);
  if (card.giftOnCard && card.shown >= loyaltyGift() && !card.ready) {
    ctx.fillStyle = '#9a8b78'; ctx.font = `400 27px ${sans}`;
    ctx.fillText(`Incluye ${loyaltyGift()} sellos de regalo de bienvenida 🎁`, cx, sy + 128);
  }
  return CH;
}

async function buildStampCardImage(profile) {
  await loadReceiptFonts();
  const W = 1080; const PAD = 60; const CH = stampCardHeight();
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = CH + PAD * 2;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fbf1ef'; ctx.fillRect(0, 0, W, canvas.height);
  drawStampCard(ctx, profile, PAD, PAD, W - PAD * 2);
  return canvas.toDataURL('image/png');
}

// Comprobante + tarjeta de sellos en una sola imagen (WhatsApp manda una imagen por mensaje).
async function receiptWithStampsImage(receiptDataUrl, profile) {
  await loadReceiptFonts();
  const image = await new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = receiptDataUrl; });
  const W = image.naturalWidth; const PAD = 60; const CH = stampCardHeight();
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = image.naturalHeight + CH + PAD * 2;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fbf1ef'; ctx.fillRect(0, 0, W, canvas.height);
  ctx.drawImage(image, 0, 0);
  drawStampCard(ctx, profile, PAD, image.naturalHeight + PAD, W - PAD * 2);
  return canvas.toDataURL('image/png');
}

function stampMessage(profile, withGrid = true) {
  const name = firstName(profile?.name ?? '');
  return [`¡Hola${name ? ` ${name}` : ''}! 🌸`, '', ...stampMessageLines(profile, withGrid), '', `¡Te esperamos pronto en ${BUSINESS_NAME}! ✨`].join('\n');
}

async function shareStampCard(phoneKey) {
  const profile = clientProfiles.find((item) => profileKey(item) === phoneKey);
  if (!profile) return;
  let dataUrl = '';
  if ((androidBridge && typeof androidBridge.shareFileToWhatsApp === 'function') || isDesktopWeb()) {
    try { dataUrl = await buildStampCardImage(profile); } catch { dataUrl = ''; }
  }
  if (dataUrl && isDesktopWeb()) {
    await pcShareImage(new Blob([dataUrlToBytes(dataUrl)], { type: 'image/png' }), 'tarjeta-de-sellos.png', profile.phone, stampMessage(profile, false));
    return;
  }
  if (dataUrl) {
    sendImageToWhatsApp({ base64: dataUrl.split(',')[1], phone: profile.phone, text: stampMessage(profile, false), fileName: 'tarjeta-de-sellos.png', what: 'la tarjeta de sellos', to: profile.name });
    return;
  }
  openWhatsApp(profile.phone, stampMessage(profile));
}

// Fila de puntitos en la lista de clientas: rellenos = sellos que tiene, vacíos = los que le faltan.
function stampDotsHTML(profile) {
  const card = loyaltyFor(profile);
  const dots = Array.from({ length: loyaltySize() }, (_, index) => {
    const n = index + 1;
    const on = n <= card.shown;
    return `<i class="${on ? 'on' : ''} ${on && n <= card.giftOnCard ? 'gift' : ''}"></i>`;
  }).join('');
  const label = card.ready ? '¡Premio!' : `${card.shown}/${loyaltySize()}`;
  return `<span class="stamp-dots ${card.ready ? 'is-ready' : ''}" role="img" aria-label="Tarjeta de sellos: tiene ${card.shown}, ${card.ready ? 'completa' : `le faltan ${card.left}`}"><span class="dots" aria-hidden="true">${dots}</span><b aria-hidden="true">${label}</b></span>`;
}

function openStampPrizeSheet(phoneKey) {
  const html = `<form id="stamp-prize-form" novalidate autocomplete="off">
    ${sheetHead('Tarjeta de sellos', 'Premio', `Lo que gana la clienta al completar los ${loyaltySize()} sellos. Es el mismo para todas.`)}
    <div class="sheet-scroll">
      <label class="field">Premio<input name="prize" type="text" maxlength="80" placeholder="Ej. un masaje relajante gratis" value="${esc(loyaltyPrize() === LOYALTY_DEFAULT_PRIZE ? '' : loyaltyPrize())}"></label>
      <p class="note">Cada visita cobrada suma un sello. Las clientas empiezan su primera tarjeta con ${loyaltyGift()} sellos de regalo. La cantidad de sellos se cambia en Ajustes → Tarjeta de sellos.</p>
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="back-to-client">Volver</button><button type="submit" class="btn btn-gold grow">Guardar premio</button></div></div>
  </form>`;
  openSheet('stamp-prize', html, { data: { phoneKey } });
}

function submitStampPrizeForm(form) {
  const prize = String(form.elements.prize.value ?? '').trim();
  if (!prize) { showSheetError(form, 'Escribí el premio.'); return; }
  // Se guarda en Ajustes (es el mismo premio que se ve en Ajustes → Tarjeta de sellos).
  saveSettings({ stamps: { ...appSettings.stamps, prize: prize.replace(/\s+/g, ' ').slice(0, 80) } });
  const key = sheetState?.phoneKey;
  showToast(`Premio de la tarjeta de sellos: ${prize}.`);
  if (key) openClientSheet(key); else closeSheet();
}

function redeemStampPrize(phoneKey) {
  const profile = clientProfiles.find((item) => profileKey(item) === phoneKey);
  if (!profile || !loyaltyFor(profile).ready) return;
  const loyalty = profile.loyalty ?? {};
  const updated = { ...profile, loyalty: { ...loyalty, redeemed: (Number(loyalty.redeemed) || 0) + 1, history: [...(loyalty.history ?? []), { date: today, prize: loyaltyPrize() }] }, updatedAt: new Date().toISOString() };
  clientProfiles = clientProfiles.map((item) => (item === profile ? updated : item));
  saveClientProfiles();
  showToast(`Premio entregado a ${profile.name}: ${loyaltyPrize()}. Empieza una tarjeta nueva.`);
  openClientSheet(phoneKey);
}

// ---------- Recordatorio "hace mucho que no venís" ----------
const NUDGE_DAYS_DEFAULT = 30; // más de un mes sin venir
const NUDGE_SNOOZE_DEFAULT = 14; // después de avisarle, no vuelve a la lista "Para avisar" por 2 semanas

// Solo para clientas de manicuría o pedicuría: se cuenta desde su último servicio de uñas.
function isNailService(serviceId) {
  return /manic|pedic/i.test(getService(serviceId)?.category ?? '');
}

function nudgeInfo(profile, completed = clientStats(profile).completed) {
  const nails = completed.filter((item) => isNailService(item.serviceId));
  if (!nails.length) return null;
  const days = daysSinceVisit(nails[0].date);
  if (days <= nudgeDays()) return null;
  const upcoming = appointments.some((item) => ['pending', 'confirmed'].includes(item.status) && item.date >= today && belongsToProfile(item, profile));
  if (upcoming) return null;
  const remindedAt = profile.remindedAt && profile.remindedAt <= today ? profile.remindedAt : '';
  const recent = remindedAt && daysSinceVisit(remindedAt) < nudgeSnooze();
  return { days, last: nails[0], remindedAt, pending: !recent };
}

function nudgeCount() {
  return clientProfiles.filter((profile) => nudgeInfo(profile)?.pending).length;
}

function nudgeMessage(profile, info) {
  const service = info?.last?.serviceName;
  const card = loyaltyFor(profile);
  const stamps = card.ready
    ? `¡Y tenés tu premio esperándote: *${loyaltyPrize()}*! 🎁`
    : card.shown > 0 ? `Recordá que llevás *${card.shown} de ${loyaltySize()}* sellos en tu tarjeta 🎁` : '';
  return renderMessage('nudge', {
    nombre: firstName(profile.name ?? ''),
    ultimo_servicio: service ? `Tu último servicio fue *${service}*.` : '',
    sellos: stamps,
  });
}

function sendNudge(phoneKey) {
  const profile = clientProfiles.find((item) => profileKey(item) === phoneKey);
  if (!profile) return;
  const info = nudgeInfo(profile);
  openWhatsApp(profile.phone, nudgeMessage(profile, info));
  const updated = { ...profile, remindedAt: today, updatedAt: new Date().toISOString() };
  clientProfiles = clientProfiles.map((item) => (item === profile ? updated : item));
  saveClientProfiles();
  refreshClientList();
  if (sheetState?.kind === 'client') openClientSheet(phoneKey);
}

function nudgeRowHTML(profile, info) {
  if (!info) return '';
  const key = esc(profileKey(profile));
  const noPhone = !normalizePhone(profile.phone);
  const label = info.pending
    ? `<strong>Hora de un retoque</strong><small>${info.remindedAt ? `Le avisaste el ${esc(formatShortDate(info.remindedAt))}` : 'Mandale un recordatorio'}</small>`
    : `<strong class="is-done">✓ Avisada ${info.remindedAt === today ? 'hoy' : `el ${esc(formatShortDate(info.remindedAt))}`}</strong><small>Vuelve a esta lista en ${nudgeSnooze() - daysSinceVisit(info.remindedAt)} días si no agenda</small>`;
  return `<div class="nudge-row ${info.pending ? '' : 'is-done'}"><span class="nudge-text">${label}</span>
    <button type="button" class="btn ${info.pending ? 'btn-whatsapp' : 'btn-wash'} nudge-btn" data-client-nudge="${key}" ${noPhone ? 'disabled title="Sin teléfono"' : ''}>${ICON.whatsapp}${info.pending ? 'Avisar' : 'De nuevo'}</button></div>`;
}

function refreshClientList() {
  const list = document.querySelector('#client-list');
  if (list) list.innerHTML = clientCards();
  const seg = document.querySelector('#client-filter');
  if (seg) seg.outerHTML = clientFilterHTML();
}

function clientFilterHTML() {
  const count = nudgeCount();
  const btn = (value, label) => `<button type="button" data-client-filter="${value}" ${pressed(clientFilter === value)}>${label}</button>`;
  return `<div class="segmented client-filter" id="client-filter" role="group" aria-label="Ver clientas">${btn('all', `Todas (${clientProfiles.length})`)}${btn('nudge', `Para avisar (${count})`)}</div>`;
}

function clientCards() {
  const query = normalizeName(clientQuery);
  const list = clientProfiles
    .filter((profile) => clientFilter !== 'nudge' || nudgeInfo(profile)?.pending)
    .filter((profile) => !query || normalizeName(`${profile.name} ${profile.phone} ${profile.allergies} ${profile.observations}`).includes(query)
      || normalizePhone(profile.phone).includes(normalizePhone(clientQuery) || '#'))
    .sort((a, b) => (clientFilter === 'nudge'
      ? (nudgeInfo(b)?.days ?? 0) - (nudgeInfo(a)?.days ?? 0)
      : a.name.localeCompare(b.name, 'es-UY')));
  if (!list.length) {
    if (clientFilter === 'nudge' && !query) return emptyState('Nadie para avisar 🎉', `Todas vinieron en el último mes, ya tienen turno o ya les avisaste.`);
    return clientProfiles.length
      ? emptyState('No encontramos clientas', 'Probá con otro nombre, teléfono o nota.')
      : emptyState('Todavía no hay fichas', 'Se crean solas al cargar un turno, o con “Agregar clienta”.');
  }
  return list.map((profile) => {
    const { completed } = clientStats(profile);
    const visits = completed.length
      ? `Última visita: ${formatShortDate(completed[0].date)} · ${completed.length} ${completed.length === 1 ? 'visita' : 'visitas'}`
      : 'Sin visitas todavía';
    const nudge = nudgeInfo(profile, completed);
    return `<div class="client-item glass">
    <button type="button" class="client-card" data-client-open="${esc(profileKey(profile))}">
      <span class="client-initials" aria-hidden="true">${esc(initials(profile.name))}</span>
      <span class="client-main">
        <span class="client-row"><strong>${esc(profile.name)}</strong><span>${esc(profile.phone || 'Sin teléfono')}</span></span>
        ${profile.allergies ? `<span class="allergy-pill">Alergia: ${esc(profile.allergies)}</span>` : '<span class="client-noalergy">Alergias: sin registro</span>'}
        ${profile.observations ? `<span class="client-obs">${esc(profile.observations)}</span>` : ''}
        ${completed.length ? (() => { const days = daysSinceVisit(completed[0].date); return `<span class="since-pill ${sinceTone(days)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>${esc(days > 60 ? `No viene ${sinceLabel(days).toLowerCase()}` : days > 1 ? `Vino ${sinceLabel(days).toLowerCase()}` : sinceLabel(days))}</span>`; })() : ''}
        <span class="client-visits">${esc(visits)}</span>
        ${stampDotsHTML(profile)}
      </span>
      ${ICON.chevron}
    </button>
    ${nudgeRowHTML(profile, nudge)}
    </div>`;
  }).join('');
}

function renderClientsPage() {
  return `<section class="page-head">
      <p class="eyebrow">Registro del local</p>
      <h1 class="page-title">Clientas</h1>
      <p class="page-sub">${clientProfiles.length} ${clientProfiles.length === 1 ? 'ficha' : 'fichas'} · alergias y observaciones a mano</p>
    </section>
    <div class="search-box">${ICON.search}<input id="client-search" type="search" value="${esc(clientQuery)}" placeholder="Buscar nombre, teléfono o nota" aria-label="Buscar clientas" autocomplete="off"></div>
    ${isProUser() ? '' : birthdayBannerHTML()}
    ${clientFilterHTML()}
    <div class="client-list" id="client-list">${clientCards()}</div>
    <p class="note">Alergias en blanco significa “sin registro”, no “sin alergias”.</p>`;
}

// ---------- Servicios ----------
function renderServicesPage() {
  const categories = serviceCategories();
  const team = professionals.map((person) => `<div class="team-card ${proClass(person.id)}"><span class="pro-avatar">${esc(person.initials)}</span><div><strong>${esc(person.name)}</strong><small>${esc(person.role)}</small></div></div>`).join('');
  const blocks = categories.map((category) => {
    const items = activeServices().filter((service) => service.category === category);
    return `<section class="category glass">
      <div class="category-head"><h2>${esc(category)}</h2><span>${items.length} servicios</span></div>
      ${items.map((service) => `<button type="button" class="service-row" data-service-edit="${esc(service.id)}">
        <span class="service-row-main"><strong>${esc(service.name)}${service.isNew ? '<span class="new-tag">NUEVO</span>' : ''}</strong><small>${esc(formatDuration(getServiceDuration(service.id)))} · ${esc(servicePriceLabel(service.id))}</small></span>
        <span class="pro-stack">${getServiceProfessionals(service.id, allServices(), professionals).map((person) => `<span class="mini ${proClass(person.id)}" title="${esc(person.name)}">${esc(person.initials)}</span>`).join('')}</span>
      </button>`).join('')}
    </section>`;
  }).join('');
  return `<section class="page-head"><p class="eyebrow">Catálogo del local</p><h1 class="page-title">Servicios y equipo</h1></section>
    <div class="team-scroll" aria-label="Equipo">${team}</div>
    <p class="callout"><strong>Tocá un servicio</strong> para cambiar su nombre, precio, duración o quién lo hace, o para borrarlo. Con “+ Nuevo servicio” agregás uno.</p>
    ${discountsBlock()}
    ${blocks}`;
}

function discountsBlock() {
  const list = getDiscounts();
  return `<section class="category glass" aria-labelledby="discounts-title">
    <div class="category-head"><h2 id="discounts-title">Descuentos</h2><span>${list.length} ${list.length === 1 ? 'descuento' : 'descuentos'}</span></div>
    ${list.map((item) => `<button type="button" class="service-row" data-discount-edit="${esc(item.id)}">
      <span class="service-row-main"><strong>${esc(item.name)}</strong><small>${item.type === 'amount' ? 'Monto fijo' : 'Porcentaje'}</small></span>
      <span class="discount-badge">−${esc(formatDiscountValue(item))}</span>
    </button>`).join('')}
    <button type="button" class="service-row add-row" data-action="new-discount"><span class="service-row-main"><strong>+ Agregar descuento</strong></span></button>
  </section>`;
}

// ---------- Finanzas ----------
function financePeriod(monthKey) {
  const match = String(monthKey ?? '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return financePeriod(today.slice(0, 7));
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return financePeriod(today.slice(0, 7));
  const lastDay = new Date(year, month, 0);
  return {
    startDate: `${year}-${String(month).padStart(2, '0')}-01`,
    endDate: localDateKey(lastDay),
  };
}

function shiftMonth(monthKey, amount) {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1 + amount, 1, 12);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function financialEntryRow(entry) {
  const income = entry.type === 'income';
  const incomeKinds = { giftcard: 'Gift card vendida · ', cuponera: 'Cuponera vendida · ', sena: 'Seña · ' };
  const category = income ? (entry.category === 'cuponera' && entry.couponPromo ? 'Promoción vendida · ' : (incomeKinds[entry.category] ?? '')) : `${expenseCategoryLabels[entry.category] ?? 'Otro gasto'} · `;
  const gift = income ? Number(entry.giftCardAmount || 0) : 0;
  const coupon = income ? Number(entry.couponAmount || 0) : 0;
  const deposit = income ? Number(entry.depositAmount || 0) : 0;
  const method = income && entry.freeOfCharge ? 'Sin cargo'
    : (gift + coupon + deposit) > 0 && cashAmount(entry) <= 0
    ? (coupon > 0 ? (entry.couponPromo ? 'Promoción' : (entry.couponLabel || 'Cuponera')) : gift > 0 ? 'Gift card' : 'Seña')
    : (paymentMethodLabels[entry.restMethod ?? entry.paymentMethod] ?? 'Forma de pago');
  const discountNote = (income && entry.discountAmount > 0
    ? ` · ${entry.discountLabel || 'Descuento'} −${formatMoney(entry.discountAmount)}`
    : '') + (gift > 0 ? ` · Gift card ${entry.giftCardCode ?? ''} ${formatMoney(gift)} (ya cobrada)` : '')
    + (coupon > 0 ? ` · ${entry.couponPromo ? 'Promoción' : (entry.couponLabel || 'Cuponera')} ${entry.couponCode ?? ''} (1 sesión, ya cobrada)` : '')
    + (deposit > 0 ? ` · Seña ${formatMoney(deposit)} (ya cobrada)` : '');
  return `<div class="move ${income ? 'is-in' : 'is-out'}">
    <button type="button" class="move-open" data-entry-open="${esc(entry.id)}" aria-label="Ver detalle">
    <span class="move-sign" aria-hidden="true">${income ? '+' : '−'}</span>
    <span class="move-main"><strong>${esc(entry.description || (income ? 'Servicio realizado' : 'Gasto'))}</strong><small>${esc(`${formatShortDate(entry.date)} · ${category}${method}${discountNote}`)}</small></span>
    <span class="move-amount">${income ? '+' : '−'}${esc(formatMoney(income ? netAmount(entry) : entry.amount))}${income && entry.feeAmount > 0 ? `<small class="move-fee">cobrado ${esc(formatMoneyShort(cashAmount(entry)))} · −${entry.feePercent}%</small>` : ''}</span>
    </button>
    <button class="move-delete" type="button" data-entry-delete="${esc(entry.id)}" aria-label="Eliminar ${income ? 'ingreso' : 'egreso'}">${ICON.trash}</button>
  </div>`;
}

// ---------- Detalle de un ingreso o egreso: por qué fue ----------
function entryKindLabel(entry) {
  if (entry.type === 'income') {
    if (entry.category === 'cuponera' && entry.couponPromo) return 'Venta de promoción';
    return { servicios: 'Servicio realizado', giftcard: 'Venta de gift card', cuponera: 'Venta de cuponera', sena: 'Seña de un turno' }[entry.category] ?? 'Ingreso';
  }
  return expenseCategoryLabels[entry.category] ?? 'Otro gasto';
}

function openEntrySheet(id) {
  const entry = financialEntries.find((item) => item.id === id);
  if (!entry) { closeSheet(); return; }
  const income = entry.type === 'income';
  const rows = [];
  const row = (label, value) => { if (value !== undefined && value !== null && String(value).trim() !== '') rows.push(`<div><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`); };
  const actions = [];
  const created = entry.createdAt ? new Date(entry.createdAt) : null;
  row('Motivo', entryKindLabel(entry));
  row('Fecha', formatLongDate(entry.date));
  if (created && !Number.isNaN(created.getTime())) row('Registrado', `${formatShortDate(localDateKey(created))} a las ${String(created.getHours()).padStart(2, '0')}:${String(created.getMinutes()).padStart(2, '0')}`);

  // Servicio cobrado: turno, clienta, profesional y cómo se pagó.
  const appointment = entry.appointmentId ? enrichAppointments(appointments.filter((item) => item.id === entry.appointmentId))[0] : null;
  if (income && entry.category === 'servicios') {
    if (appointment) {
      row('Clienta', appointment.clientName);
      row('Servicio', appointment.serviceName);
      row('Profesional', appointment.professionalName ?? getProfessional(appointment.professionalId)?.name);
      row('Turno', `${formatShortDate(appointment.date)} · ${appointment.time} h`);
    }
    if (appointment && isPairPromo(appointment.serviceId)) {
      const partner = promoPartner(appointment);
      row('Promo amigas', entry.promoSplit ? `Pagan por separado: esta es su mitad${partner ? ` (la otra paga ${partner.clientName})` : ''}` : (partner ? `Pagó todo junto: incluye a su amiga ${partner.clientName}` : 'Incluye a su amiga'));
    }
    if (entry.groupSize > 1) row('Cobro', `Junto con ${entry.groupSize - 1} servicio${entry.groupSize > 2 ? 's' : ''} más`);
    const subtotal = Number(entry.subtotal || entry.amount || 0);
    row('Precio del servicio', formatMoney(subtotal));
    if (entry.discountAmount > 0) row(`Descuento${entry.discountLabel ? ` (${entry.discountLabel})` : ''}`, `−${formatMoney(entry.discountAmount)}`);
    if (entry.discountReason) row('Motivo del descuento', entry.discountReason);
    if (entry.giftCardAmount > 0) row(`Pagado con gift card ${entry.giftCardCode ?? ''}`.trim(), `${formatMoney(entry.giftCardAmount)} (ya cobrada al venderla)`);
    if (entry.couponAmount > 0) row(`Pagado con ${entry.couponPromo ? 'promoción' : (entry.couponLabel || 'cuponera')} ${entry.couponCode ?? ''}`.trim(), '1 sesión (ya cobrada al venderla)');
    if (entry.depositAmount > 0) row('Seña descontada', `${formatMoney(entry.depositAmount)} (ya cobrada al agendar)`);
    row(entry.feeAmount > 0 ? 'Cobrado a la clienta' : 'Cobrado en el momento', formatMoney(cashAmount(entry)));
    if (entry.freeOfCharge) row('Cobro', 'Sin cargo (descuento del 100 %)');
    if (cashAmount(entry) > 0) row('Forma de pago', paymentMethodLabels[entry.restMethod ?? entry.paymentMethod] ?? entry.paymentMethod);
    if (appointment) {
      actions.push(`<button type="button" class="btn" data-appointment-action="receipt" data-id="${esc(appointment.id)}">Ver comprobante</button>`);
      const profile = profileForAppointment(appointment);
      if (profile) actions.push(`<button type="button" class="btn" data-client-open="${esc(profileKey(profile))}">Ficha de ${esc(firstName(profile.name))}</button>`);
    }
  } else if (income && entry.category === 'giftcard') {
    const card = giftCards.find((item) => item.id === entry.giftCardSaleId);
    if (card) {
      row('Código', card.code);
      row('La compró', card.buyerName || 'Anónimo');
      row('Para', [card.recipientName, card.recipientPhone].filter(Boolean).join(' · '));
      row('Regalo', giftValueText(card));
      actions.push(`<button type="button" class="btn" data-giftcard-open="${esc(card.id)}">Ver gift card</button>`);
    }
    row('Cobrado', formatMoney(entry.amount));
    row('Forma de pago', paymentMethodLabels[entry.paymentMethod] ?? entry.paymentMethod);
  } else if (income && entry.category === 'cuponera') {
    const coupon = coupons.find((item) => item.id === (entry.couponSaleId ?? entry.couponId));
    if (coupon) {
      row('Código', coupon.code);
      row('Cuponera', coupon.name);
      row('Clienta', [coupon.recipientName, coupon.recipientPhone].filter(Boolean).join(' · '));
      if (coupon.buyerName) row('La regaló', coupon.buyerName);
      actions.push(`<button type="button" class="btn" data-coupon-open="${esc(coupon.id)}">Ver cuponera</button>`);
    }
    row('Cobrado', formatMoney(entry.amount));
    row('Forma de pago', paymentMethodLabels[entry.paymentMethod] ?? entry.paymentMethod);
  } else if (income && entry.category === 'sena') {
    const booked = enrichAppointments(appointments.filter((item) => item.depositEntryId === entry.id))
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
    if (booked.length) {
      row('Clienta', booked[0].clientName);
      row('Turno', `${formatShortDate(booked[0].date)} · ${booked[0].time} h`);
      row('Servicio', booked.map((item) => item.serviceName).join(' + '));
      const outcome = booked[0].depositOutcome;
      const used = financialEntries.some((item) => (item.depositEntryIds ?? []).includes(entry.id));
      row('Estado', used ? 'Ya se descontó al cobrar el turno' : outcome === 'kept' ? 'Turno cancelado: la seña quedó para el local' : outcome === 'refunded' ? 'Turno cancelado: se devolvió' : 'Se descuenta al cobrar el turno');
      actions.push(`<button type="button" class="btn" data-appointment-action="open" data-id="${esc(booked[0].id)}">Ver turno</button>`);
    }
    if (entry.depositPercent) row('Porcentaje', `${entry.depositPercent} % del servicio`);
    row('Cobrado', formatMoney(entry.amount));
    row('Forma de pago', paymentMethodLabels[entry.paymentMethod] ?? entry.paymentMethod);
  } else {
    row('Detalle', entry.description);
    row('Monto', formatMoney(entry.amount));
    row('Forma de pago', paymentMethodLabels[entry.paymentMethod] ?? entry.paymentMethod);
  }
  if (entry.notes) row('Notas', entry.notes);

  if (income && entry.feeAmount > 0) {
    row(`Comisión ${paymentMethodLabels[entry.restMethod ?? entry.paymentMethod] ?? ''} (${String(entry.feePercent).replace(".", ",")} %)`, `−${formatMoney(entry.feeAmount)}`);
    row('Entra a la caja', formatMoney(netAmount(entry)));
  }
  if (entry.prepaidAddedAt) row('Gift card / cuponera', `Agregada después del cobro (${formatShortDate(localDateKey(new Date(entry.prepaidAddedAt)))})`);
  if (canChangeEntryMethod(entry) || canAddPrepaid(entry) || entry.prepaidAddedAt) {
    if (entry.methodChangedAt) row('Forma de pago cambiada', `${formatShortDate(localDateKey(new Date(entry.methodChangedAt)))}${entry.methodChangedFrom ? ` (antes: ${paymentMethodLabels[entry.methodChangedFrom] ?? entry.methodChangedFrom})` : ''}`);
    actions.unshift(`<button type="button" class="btn btn-wash" data-entry-method="${esc(entry.id)}">Cambiar forma de pago${canAddPrepaid(entry) ? ' o usar gift card / cuponera' : ''}</button>`);
  }
  const amount = income ? netAmount(entry) : Number(entry.amount || 0);
  const html = `${sheetHead(income ? 'Ingreso' : 'Egreso', entry.description || entryKindLabel(entry), '', { line: false })}
    <div class="sheet-scroll">
      <div class="entry-amount ${income ? 'is-in' : 'is-out'}"><small>${income ? 'Entró a la caja' : 'Salió de la caja'}</small><strong>${income ? '+' : '−'}${esc(formatMoney(amount))}</strong></div>
      <div class="detail-rows">${rows.join('')}</div>
      ${actions.length ? `<div class="entry-actions">${actions.join('')}</div>` : ''}
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn grow" data-action="close-sheet">Cerrar</button></div>`;
  openSheet('entry', html, { data: { id } });
}

// ---------- Cambiar la forma de pago de un cobro ya hecho ----------
// Ej. se anotó "Efectivo" pero pagó con transferencia. Se cambia en todos los servicios de ese mismo cobro
// y se recalcula la comisión del medio de pago. Lo cobrado no cambia.
function entryMethodField(entry) {
  return entry.restMethod ? 'restMethod' : 'paymentMethod';
}

function canChangeEntryMethod(entry) {
  if (!entry || entry.type !== 'income' || isProUser()) return false;
  if (entry.freeOfCharge || !(cashAmount(entry) > 0)) return false;
  return !PREPAID_METHODS.has(entry[entryMethodField(entry)]);
}

function entryPaymentGroup(entry) {
  return entry.paymentGroup ? financialEntries.filter((item) => item.paymentGroup === entry.paymentGroup && item.type === 'income') : [entry];
}

// Servicio cobrado con dinero que en realidad se pagó (todo o en parte) con una gift card o cuponera.
function canAddPrepaid(entry) {
  return Boolean(entry && entry.type === 'income' && entry.category === 'servicios' && entry.appointmentId && !isProUser()
    && !entry.freeOfCharge && !(entry.giftCardAmount > 0) && !(entry.couponAmount > 0) && cashAmount(entry) > 0);
}

function openEntryMethodSheet(id, notice = '') {
  const entry = financialEntries.find((item) => item.id === id);
  if (!entry || !(canChangeEntryMethod(entry) || canAddPrepaid(entry) || entry.prepaidAddedAt)) { closeSheet(); return; }
  const methodOk = canChangeEntryMethod(entry);
  const current = methodOk ? entry[entryMethodField(entry)] : '';
  const group = entryPaymentGroup(entry);
  const total = group.reduce((sum, item) => sum + cashAmount(item), 0);
  const added = entry.prepaidAddedAt ? (entry.giftCardAmount > 0 ? `gift card ${entry.giftCardCode ?? ''}` : `${entry.couponLabel === 'Gift card' ? 'gift card' : (entry.couponPromo ? 'promoción' : 'cuponera')} ${entry.couponCode ?? ''}`).trim() : '';
  const html = `<form id="entry-method-form" novalidate data-entry-id="${esc(entry.id)}">
    ${sheetHead('Cobro', 'Cambiar forma de pago', esc(`${formatLongDate(entry.date)} · ${formatMoney(methodOk ? total : Number(entry.amount || 0))}`))}
    <div class="sheet-scroll">
      ${notice ? `<p class="callout">${esc(notice)}</p>` : ''}
      <input type="hidden" name="paymentMethod" value="${esc(current)}">
      ${methodOk ? `<div class="group"><span class="label">${entry.restMethod ? 'El resto lo pagó con' : '¿Con qué pagó?'}</span><div class="chip-grid">${payChips(current)}</div></div>
      <p class="note">${group.length > 1 ? `Se cambia en los ${group.length} servicios de ese cobro. ` : ''}Lo cobrado no cambia; la comisión del medio de pago se vuelve a calcular. El comprobante se actualiza solo.</p>` : ''}
      ${canAddPrepaid(entry) ? `<div class="group prepaid-add"><span class="label">¿Lo pagó con gift card o cuponera?</span>
        <label class="field">Código <span class="optional">(si corresponde)</span><input name="prepaidCode" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" placeholder="Ej. T39EX"></label>
        <span class="hint">Se descuenta del saldo o de las sesiones, y en Finanzas ese servicio deja de contar como dinero que entró ese día (ya se cobró al vender la gift card o la cuponera). Si la gift card no alcanza, el resto queda con la forma de pago de arriba.</span>
      </div>` : ''}
      ${added ? `<div class="group"><span class="label">Gift card / cuponera</span><p class="note">Se agregó la ${esc(added)} después del cobro.</p><button type="button" class="btn btn-danger" data-entry-prepaid-remove="${esc(entry.id)}">Quitarla (vuelve a ${esc(paymentMethodLabels[entry.prepaidPrevMethod] ?? 'Efectivo')})</button></div>` : ''}
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-entry-open="${esc(entry.id)}">Volver</button><button type="submit" class="btn btn-gold grow">Guardar</button></div></div>
  </form>`;
  openSheet('entry-method', html);
}

// Busca el código entre gift cards y cuponeras / promociones.
function prepaidByCode(code) {
  const key = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!key) return null;
  const card = findGiftCard(giftCards, key);
  if (card && !card.cancelled) return { kind: 'gift', item: card };
  const coupon = coupons.find((item) => !item.cancelled && String(item.code).toUpperCase() === key);
  return coupon ? { kind: 'coupon', item: coupon } : null;
}

// Aplica la gift card / cuponera a un servicio ya cobrado. Devuelve el ingreso actualizado.
function applyPrepaidToEntry(entry, code) {
  const found = prepaidByCode(code);
  if (!found) throw new Error('No encontramos una gift card ni una cuponera con ese código.');
  const { kind, item } = found;
  const word = kind === 'gift' ? 'gift card' : (item.promo ? 'promoción' : 'cuponera');
  if (item.date && item.date > entry.date) throw new Error(`Esa ${word} se vendió el ${formatPlainDate(item.date)}, después de este cobro.`);
  if (isPrepaidExpired(item, entry.date)) throw new Error(`Esa ${word} ya estaba vencida el día del cobro.`);
  const serviceId = appointments.find((a) => a.id === entry.appointmentId)?.serviceId;
  const due = Math.max(0, Number((Number(entry.amount || 0) - Number(entry.depositAmount || 0)).toFixed(2)));
  const previous = entry.restMethod ?? entry.paymentMethod;
  const { feePercent, feeAmount, restMethod, ...base } = entry;
  const stamp = { prepaidAddedAt: new Date().toISOString(), prepaidPrevMethod: previous, prepaidAddedBy: accountName() };
  if (kind === 'coupon' || isSessionCard(item)) {
    const left = couponRemaining(item, financialEntries).find((row) => row.serviceId === serviceId)?.left ?? 0;
    if (!(left > 0)) throw new Error(`Esa ${word} no tiene sesiones disponibles de ${getService(serviceId)?.name ?? 'este servicio'}.`);
    const label = kind === 'gift' ? 'Gift card' : 'Cuponera';
    return withPaymentFee({
      ...base, ...stamp,
      paymentMethod: kind === 'gift' ? 'giftcard' : 'cuponera',
      couponId: item.id, couponCode: item.code, couponLabel: label, couponServiceId: serviceId, couponAmount: due,
      ...(item.promo ? { couponPromo: true } : {}),
    }, FEES);
  }
  const balance = giftCardBalance(item, financialEntries);
  if (!(balance > 0)) throw new Error('Esa gift card no tiene saldo.');
  const use = Math.min(balance, due);
  const rest = Number((due - use).toFixed(2));
  return withPaymentFee({
    ...base, ...stamp,
    paymentMethod: 'giftcard',
    ...(rest > 0 ? { restMethod: previous } : {}),
    giftCardId: item.id, giftCardCode: item.code, giftCardAmount: Number(use.toFixed(2)),
  }, FEES);
}

function submitEntryMethodForm(form) {
  const entry = financialEntries.find((item) => item.id === form.dataset.entryId);
  try {
    if (!entry) throw new Error('No encontramos ese cobro.');
    const code = String(form.elements.prepaidCode?.value ?? '').trim();
    const method = form.elements.paymentMethod.value;
    const methodOk = canChangeEntryMethod(entry);
    const field = methodOk ? entryMethodField(entry) : '';
    const changeMethod = methodOk && method && method !== entry[field];
    if (changeMethod && !PICKABLE_METHODS.includes(method)) throw new Error('Elegí la forma de pago.');
    if (!changeMethod && !code) { openEntrySheet(entry.id); return; }
    const now = new Date().toISOString();
    if (changeMethod) {
      const ids = new Set(entryPaymentGroup(entry).map((item) => item.id));
      financialEntries = financialEntries.map((item) => {
        if (!ids.has(item.id) || !canChangeEntryMethod(item)) return item;
        const itemField = entryMethodField(item);
        const { feePercent, feeAmount, ...rest } = item;
        return withPaymentFee({ ...rest, [itemField]: method, methodChangedAt: now, methodChangedFrom: item.methodChangedFrom ?? item[itemField], methodChangedBy: accountName() }, FEES);
      });
    }
    let applied = null;
    if (code) {
      const fresh = financialEntries.find((item) => item.id === entry.id);
      if (!canAddPrepaid(fresh)) throw new Error('A este cobro no se le puede agregar una gift card o cuponera.');
      applied = applyPrepaidToEntry(fresh, code);
      financialEntries = financialEntries.map((item) => (item.id === applied.id ? applied : item));
    }
    saveFinancialEntries();
    saveGiftCards();
    renderApp();
    openEntrySheet(entry.id);
    if (applied) {
      const rest = cashAmount(applied);
      showToast(applied.giftCardAmount > 0
        ? `Gift card ${applied.giftCardCode}: se usaron ${formatMoney(applied.giftCardAmount)}${rest > 0 ? `; el resto (${formatMoney(rest)}) queda con ${paymentMethodLabels[applied.restMethod] ?? ''}` : ''}.`
        : `Listo: se usó 1 sesión de la ${applied.couponLabel === 'Gift card' ? 'gift card' : (applied.couponPromo ? 'promoción' : 'cuponera')} ${applied.couponCode}.`);
    } else {
      showToast(`Listo: ahora figura como ${paymentMethodLabels[method]}.`);
    }
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo cambiar la forma de pago.');
  }
}

// Deshace una gift card / cuponera agregada por error después del cobro.
function removePrepaidFromEntry(id) {
  const entry = financialEntries.find((item) => item.id === id);
  if (!entry?.prepaidAddedAt || isProUser()) return;
  const { feePercent, feeAmount, restMethod, giftCardId, giftCardCode, giftCardAmount, couponId, couponCode, couponLabel, couponServiceId, couponAmount, couponPromo, prepaidAddedAt, prepaidPrevMethod, prepaidAddedBy, ...base } = entry;
  const back = withPaymentFee({ ...base, paymentMethod: prepaidPrevMethod || 'cash', methodChangedAt: new Date().toISOString(), methodChangedBy: accountName() }, FEES);
  financialEntries = financialEntries.map((item) => (item.id === id ? back : item));
  saveFinancialEntries();
  renderApp();
  openEntrySheet(id);
  showToast('Se quitó: el servicio vuelve a figurar como cobrado con dinero.');
}

function financeRange() {
  if (financeMode === 'day') return { startDate: financeAnchor, endDate: financeAnchor };
  if (financeMode === 'week') { const first = weekStart(financeAnchor); return { startDate: first, endDate: shiftDate(first, 6) }; }
  return financePeriod(financeAnchor.slice(0, 7));
}

function financeRangeLabel(period) {
  const start = dateFromKey(period.startDate);
  const end = dateFromKey(period.endDate);
  const short = (date) => `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`;
  if (financeMode === 'day') return capitalize(formatDayMonthLong(period.startDate));
  if (financeMode === 'week') return `${short(start)} – ${short(end)}${end.getFullYear() !== new Date().getFullYear() ? ` ${end.getFullYear()}` : ''}`;
  return `${capitalize(MONTHS[start.getMonth()])} ${start.getFullYear()}`;
}

function owedByClient() {
  const charged = new Set(financialEntries.filter((entry) => entry.type === 'income').map((entry) => entry.appointmentId));
  const groups = new Map();
  for (const item of enrichAppointments(appointments.filter((a) => isUnpaid(a) && !charged.has(a.id)))) {
    const key = clientKeyOf(item);
    const group = groups.get(key) ?? { name: item.clientName, count: 0, amount: 0, firstId: item.id, firstDate: item.date };
    group.count += 1;
    group.amount += chargePrice(item.serviceId);
    if (item.date < group.firstDate) { group.firstDate = item.date; group.firstId = item.id; }
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount);
}

function owedBlock() {
  const owed = owedByClient();
  if (!owed.length) return '';
  const total = owed.reduce((sum, item) => sum + item.amount, 0);
  return `<section class="owed glass" aria-label="Por cobrar">
    <div class="owed-head"><div><span class="balance-label">Por cobrar</span><strong>${esc(formatMoney(total))}</strong></div><small>Servicios hechos que todavía no te pagaron</small></div>
    ${owed.map((item) => `<button type="button" class="owed-row" data-appointment-action="complete" data-id="${esc(item.firstId)}">
      <span class="client-initials" aria-hidden="true">${esc(initials(item.name))}</span>
      <span class="owed-main"><strong>${esc(item.name)}</strong><small>${item.count} ${item.count === 1 ? 'servicio' : 'servicios'} · desde ${esc(formatShortDate(item.firstDate))}</small></span>
      <span class="owed-amount">${esc(formatMoneyShort(item.amount))}</span>
    </button>`).join('')}
  </section>`;
}

// ---------- Gift cards ----------
function giftCardTitle(card) {
  return card.recipientName ? `Para ${card.recipientName}` : (card.buyerName ? `De ${card.buyerName}` : 'Gift card');
}

// Gift card de sesiones (ej. 5 sesiones de Descontracturante) o de dinero.
function isSessionCard(card) {
  return card?.mode === 'sessions';
}

// Lo que le queda: sesiones (si es de sesiones) o saldo en pesos.
function giftLeft(card) {
  return isSessionCard(card) ? couponSessionsLeft(card, financialEntries) : giftCardBalance(card, financialEntries);
}

function sessionsWord(n) {
  return n === 1 ? 'sesión' : 'sesiones';
}

function giftSessionsTitle(card) {
  const item = card.items?.[0];
  return item ? `${item.sessions} ${sessionsWord(item.sessions)} de ${getService(item.serviceId)?.name ?? 'servicio'}` : '';
}

function giftValueText(card, short = false) {
  if (!isSessionCard(card)) return short ? formatMoneyShort(giftLeft(card)) : formatMoney(giftLeft(card));
  const left = giftLeft(card);
  return short ? `${left} ses.` : `${left} ${sessionsWord(left)}`;
}

function giftBlock() {
  const withBalance = giftCards.filter((card) => !card.cancelled && giftLeft(card) > 0);
  const active = withBalance.filter((card) => !isPrepaidExpired(card, today))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const expired = withBalance.filter((card) => isPrepaidExpired(card, today))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const usedUp = giftCards.filter((card) => !card.cancelled).length - withBalance.length;
  const total = active.filter((card) => !isSessionCard(card)).reduce((sum, card) => sum + giftCardBalance(card, financialEntries), 0);
  const sessionCount = active.filter(isSessionCard).reduce((sum, card) => sum + giftLeft(card), 0);
  return `<section class="gift-block glass" aria-labelledby="gift-title">
    <div class="owed-head"><div><span class="balance-label" id="gift-title">Gift cards activas</span><strong>${esc(formatMoney(total))}${sessionCount ? ` <small class="gift-sessions-total">+ ${sessionCount} ${sessionsWord(sessionCount)}</small>` : ''}</strong></div><small>${active.length ? `${active.length} ${active.length === 1 ? 'tarjeta vigente' : 'tarjetas vigentes'} para usar en el local` : 'Ninguna gift card vigente'}${usedUp ? ` · ${usedUp} ya ${usedUp === 1 ? 'usada' : 'usadas'}` : ''}</small></div>
    ${active.map((card) => `<button type="button" class="owed-row" data-giftcard-open="${esc(card.id)}">
      <span class="gift-icon" aria-hidden="true">${ICON.gift}</span>
      <span class="owed-main"><strong class="gift-code-text">${esc(card.code)}</strong><small>${esc(giftCardTitle(card))}${isSessionCard(card) ? ` · ${esc(getService(card.items[0]?.serviceId)?.name ?? '')}` : ''} · vence ${esc(formatShortDate(prepaidExpiry(card)))}</small></span>
      <span class="owed-amount gift-amount">${esc(giftValueText(card, true))}</span>
    </button>`).join('')}
    ${expired.length ? `<details class="expired-list"><summary>${expired.length} ${expired.length === 1 ? 'vencida' : 'vencidas'} con saldo sin usar</summary>${expired.map((card) => `<button type="button" class="owed-row is-expired" data-giftcard-open="${esc(card.id)}">
      <span class="gift-icon" aria-hidden="true">${ICON.gift}</span>
      <span class="owed-main"><strong class="gift-code-text">${esc(card.code)}</strong><small>${esc(giftCardTitle(card))} · venció ${esc(formatShortDate(prepaidExpiry(card)))}</small></span>
      <span class="owed-amount">${esc(giftValueText(card, true))}</span>
    </button>`).join('')}</details>` : ''}
    <button type="button" class="btn btn-wash gift-sell" data-action="sell-giftcard">${ICON.gift}Vender gift card</button>
  </section>`;
}


// ---------- Elegir una clienta guardada al vender (gift card, cuponera, promoción) ----------
// Se escribe parte del nombre (o del teléfono) y aparecen las clientas que coinciden; al tocarla se completa todo.
function saleClientMatches(text) {
  const query = normalizeName(text);
  const digits = normalizePhone(text);
  if (!query && digits.length < 3) return [];
  return clientProfiles
    .filter((profile) => profile?.name && ((query && normalizeName(profile.name).includes(query)) || (digits.length >= 3 && normalizePhone(profile.phone ?? '').includes(digits))))
    .filter((profile) => normalizeName(profile.name) !== query)
    .sort((a, b) => (normalizeName(a.name).startsWith(query) ? 0 : 1) - (normalizeName(b.name).startsWith(query) ? 0 : 1) || a.name.localeCompare(b.name, 'es-UY'))
    .slice(0, 6);
}

function renderSaleSuggestions(input, show = true) {
  const list = input?.closest('.suggest-wrap')?.querySelector('.suggest-list');
  if (!list) return;
  const matches = show ? saleClientMatches(input.value) : [];
  const query = normalizeName(input.value);
  list.innerHTML = matches.map((profile, index) => `<li class="suggest-option ${index === 0 ? 'is-active' : ''}" role="option" data-sale-client="${esc(profileKey(profile))}" data-for="${esc(input.name)}"><span>${highlightMatch(profile.name, query)}</span><small>${esc(profile.phone || 'sin teléfono')}</small></li>`).join('');
  list.hidden = !matches.length;
  input.setAttribute('aria-expanded', String(matches.length > 0));
}

function hideSaleSuggestions(except = null) {
  document.querySelectorAll('.sale-name-wrap .suggest-list:not([hidden])').forEach((list) => {
    if (list === except) return;
    list.hidden = true;
    list.closest('.suggest-wrap')?.querySelector('input')?.setAttribute('aria-expanded', 'false');
  });
}

function chooseSaleClient(option) {
  const form = option.closest('form');
  const input = form?.elements[option.dataset.for];
  const profile = clientProfiles.find((item) => profileKey(item) === option.dataset.saleClient);
  if (!input || !profile) return;
  input.value = profile.name;
  const phoneField = input.dataset.clientSuggest ? form.elements[input.dataset.clientSuggest] : null;
  if (phoneField && profile.phone) phoneField.value = profile.phone;
  renderSaleSuggestions(input, false);
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

// ---------- Descuento al vender gift cards, cuponeras y promociones (0 a 100 %) ----------
function saleDiscountHTML() {
  const chips = [0, 10, 20, 50, 100].map((value) => `<button type="button" class="chip" data-sale-discount="${value}" ${pressed(value === 0)}>${value ? `${value} %` : 'Sin descuento'}</button>`).join('');
  return `<div class="group sale-discount"><span class="label">Descuento <span class="optional">(opcional)</span></span>
        <div class="chips">${chips}</div>
        <label class="field field-inline">Otro<span class="pct-field"><input name="discountPercent" type="text" inputmode="decimal" maxlength="6" placeholder="0" aria-label="Porcentaje de descuento"><span>%</span></span></label>
        <p class="sale-total" id="sale-total" hidden></p>
      </div>`;
}

// Precio de lista que se está vendiendo en el formulario (antes del descuento).
function saleListPrice(form) {
  if (form.id === 'giftcard-form') return parseAmountInput(form.elements.giftMode.value === 'sessions' ? form.elements.sessionPrice.value : form.elements.amount.value) || 0;
  return parseAmountInput(form.elements.price?.value) || 0;
}

function updateSaleDiscount(form) {
  if (!form?.elements.discountPercent) return;
  const box = form.querySelector('#sale-total');
  const pay = form.querySelector('.sale-pay');
  const raw = form.elements.discountPercent.value;
  form.querySelectorAll('[data-sale-discount]').forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.saleDiscount) === (Number(String(raw).replace(',', '.')) || 0))));
  let d;
  try { d = saleDiscount(saleListPrice(form), raw); } catch (error) {
    box.hidden = false; box.className = 'sale-total is-error'; box.textContent = error.message;
    if (pay) pay.hidden = false;
    return;
  }
  const gift = d.discountPercent >= 100;
  if (pay) pay.hidden = gift;
  if (!d.discountPercent) { box.hidden = true; return; }
  box.hidden = false;
  box.className = `sale-total${gift ? ' is-gift' : ''}`;
  const price = saleListPrice(form);
  box.innerHTML = gift
    ? '<strong>Es un regalo: no se cobra nada.</strong><small>Queda registrada en Finanzas en $ 0, con la nota del descuento.</small>'
    : price > 0
      ? `<strong>Paga ${esc(formatMoney(d.paid))}</strong><small>${esc(formatMoney(price))} con ${esc(String(d.discountPercent))} % de descuento (${esc(formatMoney(d.discountAmount))} menos).</small>`
      : `<strong>${esc(String(d.discountPercent))} % de descuento</strong><small>Escribí el precio para ver cuánto paga.</small>`;
}

function saleDoneText(item, price) {
  const paid = item.paid ?? price;
  if (!(item.discountPercent > 0)) return formatMoney(price);
  return item.discountPercent >= 100 ? 'regalo, sin cobrar' : `${formatMoney(paid)} con ${item.discountPercent} % de descuento`;
}

function openGiftSellSheet() {
  const amounts = [1000, 1500, 2000, 3000, 5000].map((value) => `<button type="button" class="chip" data-gift-amount="${value}">${esc(formatMoneyShort(value))}</button>`).join('');
  const html = `<form id="giftcard-form" novalidate autocomplete="off">
    ${sheetHead('Gift card', 'Vender gift card', 'El dinero entra hoy en Finanzas. La gift card puede ser de dinero para gastar o de sesiones de un servicio.')}
    <div class="sheet-scroll">
      <input type="hidden" name="paymentMethod" value="cash">
      <input type="hidden" name="giftMode" value="money">
      <input type="hidden" name="giftService" value="">
      <div class="group"><span class="label">¿Qué regala?</span>
        <div class="segmented gift-mode" role="group" aria-label="Tipo de gift card">
          <button type="button" data-gift-mode="money" aria-pressed="true">Dinero para gastar</button>
          <button type="button" data-gift-mode="sessions" aria-pressed="false">Sesiones de un servicio</button>
        </div>
      </div>
      <div id="gift-money" class="group">
        <label class="field">Monto (UYU)<input class="input-big" name="amount" type="text" inputmode="decimal" maxlength="12" placeholder="0"></label>
        <div class="chips">${amounts}</div>
      </div>
      <div id="gift-sessions" class="group" hidden>
        <span class="label">Servicio</span>
        <div class="coupon-item">
          <button type="button" class="picker-toggle" data-giftsvc-toggle="0" aria-expanded="false"><span><strong>Elegí un servicio</strong><small></small></span>${ICON.down}</button>
          <div class="picker-list" data-giftsvc-list="0" role="listbox" hidden>${servicePickerHTML('', 0, 'giftsvc')}</div>
          <div class="coupon-item-row"><label class="sessions-field"><input type="number" inputmode="numeric" min="1" max="100" step="1" name="giftSessions" value="5" aria-label="Cantidad de sesiones"><span>sesiones</span></label></div>
        </div>
        <label class="field">Precio que pagó (UYU)<input class="input-big" name="sessionPrice" type="text" inputmode="decimal" maxlength="12" placeholder="0"><span class="hint" id="gift-session-hint">Se calcula con el precio del servicio; lo podés cambiar.</span></label>
      </div>
      <div class="field suggest-wrap sale-name-wrap">
        <label for="sale-recipientName">¿Para quién es? <span class="optional">(opcional)</span></label>
        <input id="sale-recipientName" name="recipientName" type="text" autocomplete="off" spellcheck="false" maxlength="60" placeholder="Escribí el nombre o elegí una clienta" data-client-suggest="recipientPhone" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="sale-recipientName-list">
        <ul class="suggest-list" id="sale-recipientName-list" role="listbox" hidden></ul>
      </div>
      <label class="field">Teléfono de quien la recibe <span class="optional">(opcional)</span><input name="recipientPhone" type="tel" inputmode="tel" maxlength="20" placeholder="09X XXX XXX">
        <span class="hint">Se guarda como clienta y la gift card se le manda por WhatsApp.</span></label>
      <div class="field suggest-wrap sale-name-wrap">
        <label for="sale-buyerName">¿Quién la regala? <span class="optional">(opcional)</span></label>
        <input id="sale-buyerName" name="buyerName" type="text" autocomplete="off" spellcheck="false" maxlength="60" placeholder="Nombre de quien la compra" data-client-suggest="" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="sale-buyerName-list">
        <ul class="suggest-list" id="sale-buyerName-list" role="listbox" hidden></ul>
      </div>
      <label class="field">Dedicatoria <span class="optional">(opcional)</span><input name="note" type="text" maxlength="120" placeholder="Ej. ¡Feliz cumple!"></label>
      ${saleDiscountHTML()}
      <div class="group sale-pay"><span class="label">¿Cómo la pagó?</span><div class="chip-grid">${payChips('cash')}</div></div>
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="close-sheet">Volver</button><button type="submit" class="btn btn-gold grow">Registrar venta</button></div></div>
  </form>`;
  openSheet('giftcard-sell', html);
}

// Formulario de venta: dinero o sesiones de un servicio.
function updateGiftSellForm(form) {
  const mode = form.elements.giftMode.value;
  form.querySelectorAll('[data-gift-mode]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.giftMode === mode)));
  form.querySelector('#gift-money').hidden = mode !== 'money';
  form.querySelector('#gift-sessions').hidden = mode !== 'sessions';
  const service = getService(form.elements.giftService.value);
  const toggle = form.querySelector('[data-giftsvc-toggle]');
  toggle.querySelector('strong').textContent = service?.name ?? 'Elegí un servicio';
  toggle.querySelector('small').textContent = service ? `${service.category} · ${servicePriceLabel(service.id)}` : '';
  form.querySelectorAll('[data-giftsvc-pick]').forEach((button) => button.setAttribute('aria-selected', String(button.dataset.service === service?.id)));
  const sessions = Math.round(Number(form.elements.giftSessions.value));
  form.querySelector('.sessions-field span').textContent = sessions === 1 ? 'sesión' : 'sesiones';
  const price = service ? getServicePrice(service.id) : 0;
  const input = form.elements.sessionPrice;
  if (service && sessions >= 1 && input.dataset.manual !== 'true') input.value = price > 0 ? String(price * sessions) : '';
  form.querySelector('#gift-session-hint').textContent = !service ? 'Elegí el servicio y la cantidad de sesiones.'
    : price > 0 ? `${sessions >= 1 ? sessions : 0} × ${formatMoney(price)}. Lo podés cambiar si le hacés un precio especial.`
      : 'Este servicio no tiene precio fijo: escribí cuánto pagó.';
  updateSaleDiscount(form);
}

function submitGiftCardForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const sessionMode = values.giftMode === 'sessions';
    let amount;
    let items = [];
    if (sessionMode) {
      if (!values.giftService) throw new Error('Elegí el servicio de la gift card.');
      const sessions = Math.round(Number(values.giftSessions));
      if (!(sessions >= 1 && sessions <= 100)) throw new Error('Escribí cuántas sesiones incluye (de 1 a 100).');
      items = [{ serviceId: values.giftService, sessions }];
      amount = parseAmountInput(values.sessionPrice);
      if (!(amount > 0)) throw new Error('Escribí cuánto pagó por las sesiones.');
    } else {
      amount = parseAmountInput(values.amount);
      if (!(amount > 0)) throw new Error('Ingresá el monto de la gift card.');
    }
    if (String(values.recipientPhone ?? '').trim()) assertOptionalPhone(values.recipientPhone);
    const codes = [...giftCards, ...coupons].map((item) => item.code);
    const card = createGiftCard({ ...values, amount, mode: sessionMode ? 'sessions' : 'money', items, date: today, code: generateGiftCardCode(codes) });
    const entry = createGiftCardSaleEntry(card);
    giftCards = [...giftCards, card];
    financialEntries = [...financialEntries, withPaymentFee(entry, FEES)];
    // Quien recibe la gift card queda como clienta (si se cargó su teléfono).
    if (card.recipientPhone) saveProfileFromForm({ clientName: card.recipientName, phone: card.recipientPhone });
    financeAnchor = today;
    saveGiftCards();
    saveFinancialEntries();
    renderApp();
    showToast(isSessionCard(card)
      ? `Gift card vendida: ${giftSessionsTitle(card)} (${saleDoneText(card, card.amount)}) · código ${card.code}.`
      : `Gift card vendida: ${formatMoney(card.amount)}${card.discountPercent > 0 ? ` (${saleDoneText(card, card.amount)})` : ''} · código ${card.code}.`);
    openGiftCardSheet(card.id);
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo registrar la gift card.');
  }
}

function giftCardMessage(card) {
  const balance = giftCardBalance(card, financialEntries);
  const sessionCard = isSessionCard(card);
  const para = card.recipientName ? `Para: ${card.recipientName}\n` : '';
  const de = card.buyerName
    ? `💕 *${card.buyerName}* pensó en ti y te manda este regalito 🎁\n\n`
    : '💕 Alguien pensó en ti y te envía este regalo 🎁\n\n';
  const note = card.note ? `\n“${card.note}”\n` : '';
  return `${de}✨ *Gift card ${BUSINESS_NAME}* ✨\n\n${para}${note}\n`
    + (sessionCard
      ? `Código: *${card.code}*\nIncluye: *${couponItemsText(card.items, financialEntries, card).replace(/^• /gm, '')}*\n\n`
        + 'Para usarla, decí el código cuando vengas: cada vez que te hagas el servicio se descuenta una sesión.\n\n'
      : `Código: *${card.code}*\nSaldo: *${formatMoney(balance)}*\n\n`
        + 'Se puede usar como forma de pago en cualquiera de nuestros servicios. Solo hay que decir el código al pagar. Si el servicio cuesta más, la diferencia se completa con otro medio de pago.\n\n')
    + `⏳ Tenés ${PREPAID_VALID_DAYS} días para usarla desde el ${formatPlainDate(card.date)}: vence el *${formatPlainDate(prepaidExpiry(card))}*.\n\n`
    + `📍 ${BUSINESS_NAME} · ${businessAddress()}\nCómo llegar: ${mapsUrl()}\n\n¡Te esperamos! 🌸`;
}

function openGiftCardSheet(id) {
  const card = giftCards.find((item) => item.id === id);
  if (!card) { closeSheet(); return; }
  const sessionCard = isSessionCard(card);
  const balance = giftLeft(card);
  const uses = financialEntries.filter((entry) => entry.type === 'income' && (sessionCard ? entry.couponId === card.id : entry.giftCardId === card.id))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const used = sessionCard ? 0 : giftCardUsed(card, financialEntries);
  const expired = isPrepaidExpired(card, today);
  const html = `${sheetHead('Gift card', card.code, esc(`Vendida el ${formatShortDate(card.date)} · ${card.discountPercent >= 100 ? 'regalo, sin cobrar' : `${card.discountPercent > 0 ? `${saleDoneText(card, card.amount)} · ` : ''}${paymentMethodLabels[card.paymentMethod] ?? ''}`}`), { line: false })}
    <div class="sheet-scroll">
      ${expired ? `<p class="alert expired-alert">Esta gift card venció el ${esc(formatPlainDate(prepaidExpiry(card)))}. Ya no se puede usar.</p>` : ''}
      <div class="gift-card-visual ${balance > 0 && !expired ? '' : 'is-empty'}">
        <img class="gift-card-logo" src="assets/logo-giftcard.png" alt="" aria-hidden="true">
        <span class="gift-card-brand">${esc(BUSINESS_NAME)}</span>
        <span class="gift-card-label">${sessionCard ? 'Sesiones' : 'Saldo disponible'}</span>
        <strong class="gift-card-balance">${esc(giftValueText(card))}</strong>
        <span class="gift-card-code">${esc(card.code)}</span>
        ${sessionCard ? `<span class="gift-card-service">${esc(getService(card.items[0]?.serviceId)?.name ?? '')}</span>` : ''}
      </div>
      <div class="detail-rows">
        <div><small>${expired ? 'Venció' : 'Vence'}</small><strong>${esc(formatLongDate(prepaidExpiry(card)))}${expired ? '' : ` · ${PREPAID_VALID_DAYS} días desde la compra`}</strong></div>
        ${sessionCard ? `<div><small>Incluye</small><strong>${esc(giftSessionsTitle(card))} · pagó ${esc(formatMoney(card.amount))}</strong></div>` : ''}
        ${used > 0 ? `<div><small>Valor inicial</small><strong>${esc(formatMoney(card.amount))} · usado ${esc(formatMoney(used))}</strong></div>` : ''}
        ${card.recipientName || card.recipientPhone ? `<div><small>Es para</small><strong>${esc([card.recipientName, card.recipientPhone].filter(Boolean).join(' · '))}</strong></div>` : ''}
        ${card.buyerName ? `<div><small>La regaló</small><strong>${esc(card.buyerName)}${card.buyerPhone ? ` · ${esc(card.buyerPhone)}` : ''}</strong></div>` : ''}
        ${card.note ? `<div><small>Dedicatoria</small><strong>${esc(card.note)}</strong></div>` : ''}
      </div>
      <div class="group"><span class="label">Usos</span>
        ${uses.length ? `<div class="gift-uses">${uses.map((entry) => `<div class="gift-use"><span><strong>${esc(entry.description || 'Servicio')}</strong><small>${esc(formatShortDate(entry.date))}</small></span><b>${sessionCard ? '1 sesión' : `−${esc(formatMoney(entry.giftCardAmount))}`}</b></div>`).join('')}</div>` : '<p class="note">Todavía no se usó.</p>'}
      </div>
      <p class="note">${sessionCard ? 'Para usarla: al cobrar ese servicio, escribí el código en “Pagar con gift card” y se descuenta una sesión.' : 'Para usarla: al cobrar un servicio, escribí el código en “Pagar con gift card”.'} Puede usarla cualquier persona que tenga el código.</p>
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn" data-action="close-sheet">Cerrar</button><button type="button" class="btn btn-whatsapp grow" data-giftcard-share="${esc(card.id)}">${ICON.whatsapp}Enviar por WhatsApp</button></div>`;
  openSheet('giftcard', html, { data: { id } });
}

const GIFT_LOGO_URL = 'assets/logo-giftcard.png';
let giftLogoPromise = null;
function loadGiftLogo() {
  if (!giftLogoPromise) {
    giftLogoPromise = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => { giftLogoPromise = null; resolve(null); };
      image.src = GIFT_LOGO_URL;
    });
  }
  return giftLogoPromise;
}

function roundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Imagen de la gift card (igual a la de la app) para mandarla por WhatsApp.
async function buildGiftCardImage(card) {
  const [logo] = await Promise.all([loadGiftLogo(), loadReceiptFonts()]);
  const balance = giftLeft(card);
  const sessionCard = isSessionCard(card);
  const S = 3; const CW = 350 * S; const CH = 190 * S; const PAD = 60;
  const W = CW + PAD * 2; const H = CH + PAD * 2;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const serif = '"Cormorant Garamond", Georgia, serif';
  const sans = 'Poppins, "Segoe UI", Arial, sans-serif';
  const script = '"Great Vibes", "Cormorant Garamond", cursive';
  // Fondo claro (WhatsApp no respeta transparencias).
  ctx.fillStyle = '#fbf1ef'; ctx.fillRect(0, 0, W, H);
  // Tarjeta con sombra y degradé dorado.
  ctx.save();
  ctx.shadowColor = 'rgba(176, 134, 40, .35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  roundedRectPath(ctx, PAD, PAD, CW, CH, 20 * S);
  const gradient = ctx.createLinearGradient(PAD, PAD, PAD + CW, PAD + CH);
  if (balance > 0) {
    [[0, '#f4dc8c'], [0.3, '#ddb452'], [0.52, '#c9992f'], [0.74, '#e9c867'], [1, '#c99530']].forEach(([at, color]) => gradient.addColorStop(at, color));
  } else {
    gradient.addColorStop(0, '#b7ad9c'); gradient.addColorStop(1, '#8f887b');
  }
  ctx.fillStyle = gradient; ctx.fill();
  ctx.restore();
  ctx.save();
  roundedRectPath(ctx, PAD, PAD, CW, CH, 20 * S); ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, .12)';
  ctx.beginPath(); ctx.arc(PAD + 310 * S, PAD + 40 * S, 80 * S, 0, Math.PI * 2); ctx.fill();
  if (logo) {
    const lw = 156 * S; const lh = lw * (logo.naturalHeight / logo.naturalWidth);
    ctx.shadowColor = 'rgba(110, 76, 12, .45)'; ctx.shadowBlur = 1.5 * S; ctx.shadowOffsetY = 1 * S;
    ctx.drawImage(logo, PAD + 0.72 * CW - lw / 2, PAD + CH / 2 - lh / 2, lw, lh);
  }
  ctx.shadowColor = 'rgba(120, 84, 16, .45)'; ctx.shadowBlur = 2 * S; ctx.shadowOffsetY = 1 * S;
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const x = PAD + 22 * S;
  const spaced = (text, font, y, spacing, alpha = 1) => {
    ctx.font = font; ctx.globalAlpha = alpha;
    let cx = x;
    for (const ch of text) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + spacing; }
    ctx.globalAlpha = 1;
  };
  ctx.font = `400 ${30 * S}px ${script}`; ctx.fillText(BUSINESS_NAME, x, PAD + 46 * S);
  spaced(sessionCard ? 'SESIONES' : 'SALDO DISPONIBLE', `500 ${11 * S}px ${sans}`, PAD + 79 * S, 1.6 * S, 0.85);
  ctx.font = `600 ${34 * S}px ${serif}`; ctx.fillText(giftValueText(card), x, PAD + 113 * S);
  spaced(String(card.code), `600 ${17 * S}px ${sans}`, PAD + 148 * S, 2.4 * S);
  if (sessionCard) {
    ctx.globalAlpha = 0.92; ctx.font = `500 ${12 * S}px ${sans}`;
    let name = getService(card.items[0]?.serviceId)?.name ?? '';
    while (name.length > 4 && ctx.measureText(name).width > CW * 0.46) name = `${name.slice(0, -2).trimEnd()}…`.replace(/……$/, '…');
    ctx.fillText(name, x, PAD + 170 * S); ctx.globalAlpha = 1;
  }
  ctx.restore();
  return canvas.toDataURL('image/png');
}

async function shareGiftCard(id) {
  const card = giftCards.find((item) => item.id === id);
  if (!card) return;
  const phone = card.recipientPhone || card.buyerPhone || '';
  const text = giftCardMessage(card);
  const fileName = `gift-card-${card.code}.png`;
  let dataUrl = '';
  try { dataUrl = await buildGiftCardImage(card); } catch { dataUrl = ''; }
  if (dataUrl && androidBridge && typeof androidBridge.shareFileToWhatsApp === 'function') {
    sendImageToWhatsApp({ base64: dataUrl.split(',')[1], phone, text, fileName, what: 'la gift card', to: card.recipientPhone ? (card.recipientName || '') : (card.buyerName || '') });
    return;
  }
  if (dataUrl && isDesktopWeb()) {
    await pcShareImage(new Blob([dataUrlToBytes(dataUrl)], { type: 'image/png' }), fileName, phone, text);
    return;
  }
  if (dataUrl && navigator.canShare) {
    const file = new File([dataUrlToBytes(dataUrl)], fileName, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text }); return; } catch (error) { if (error?.name === 'AbortError') return; }
    }
  }
  openWhatsApp(phone, text);
}

// ---------- Cuponeras (paquetes de sesiones) ----------
// Las cuponeras son solo de masajes, depilación láser y plataforma y electrodos.
const COUPON_CATEGORIES = ['Masajes', 'Depilación láser femenino', 'Depilación láser masculino', 'Plataforma y electrodos'];

// Servicios para armar cuponeras: primero masajes, láser y tratamientos (plataforma, electrodos…).
// Las promociones funcionan igual que las cuponeras, pero con cualquier servicio.
function couponCategories(variant = 'cuponera') {
  const categories = serviceCategories();
  return variant === 'promo' ? categories : COUPON_CATEGORIES.filter((category) => categories.includes(category));
}

const COUPON_WORDS = {
  cuponera: { one: 'cuponera', One: 'Cuponera', many: 'cuponeras', Many: 'Cuponeras', female: true },
  promo: { one: 'promoción', One: 'Promoción', many: 'promociones', Many: 'Promociones', female: true },
};

function couponVariant(item) {
  return item?.promo ? 'promo' : 'cuponera';
}

function templatesFor(variant) {
  return couponTemplates.filter((item) => couponVariant(item) === variant);
}

function couponItemsText(items, entries = null, coupon = null) {
  const remaining = coupon && entries ? new Map(couponRemaining(coupon, entries).map((item) => [item.serviceId, item])) : null;
  return items.map((item) => {
    const name = getService(item.serviceId)?.name ?? 'Servicio';
    const row = remaining?.get(item.serviceId);
    return row && row.used > 0
      ? `• ${name}: quedan ${row.left} de ${item.sessions} ${item.sessions === 1 ? 'sesión' : 'sesiones'}`
      : `• ${item.sessions} ${item.sessions === 1 ? 'sesión' : 'sesiones'} de ${name}`;
  }).join('\n');
}

function couponBlock(variant = 'cuponera') {
  const W = COUPON_WORDS[variant];
  const mine = coupons.filter((coupon) => couponVariant(coupon) === variant);
  const live = mine.filter((coupon) => !coupon.cancelled && couponSessionsLeft(coupon, financialEntries) > 0);
  const active = live.filter((coupon) => !isPrepaidExpired(coupon, today)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const expired = live.filter((coupon) => isPrepaidExpired(coupon, today)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const usedUp = mine.filter((coupon) => !coupon.cancelled).length - live.length;
  const sessions = active.reduce((sum, coupon) => sum + couponSessionsLeft(coupon, financialEntries), 0);
  const row = (coupon, isExpired) => `<button type="button" class="owed-row ${isExpired ? 'is-expired' : ''}" data-coupon-open="${esc(coupon.id)}">
      <span class="gift-icon" aria-hidden="true">${ICON.ticket}</span>
      <span class="owed-main"><strong class="gift-code-text">${esc(coupon.code)}</strong><small>${esc(`${coupon.recipientName} · ${coupon.name} · ${isExpired ? 'venció' : 'vence'} ${formatShortDate(prepaidExpiry(coupon))}`)}</small></span>
      <span class="owed-amount ${isExpired ? '' : 'gift-amount'}">${esc(String(couponSessionsLeft(coupon, financialEntries)))}<small> ses.</small></span>
    </button>`;
  const offers = variant === 'promo' ? templatesFor('promo') : [];
  return `<section class="gift-block coupon-block ${variant === 'promo' ? 'promo-block' : ''} glass" aria-labelledby="${variant}-title">
    <div class="owed-head"><div><span class="balance-label" id="${variant}-title">${W.Many} activas</span><strong>${sessions} ${sessions === 1 ? 'sesión' : 'sesiones'}</strong></div><small>${active.length ? `${active.length} ${active.length === 1 ? `${W.one} vigente` : `${W.many} vigentes`}` : `Ninguna ${W.one} vigente`}${usedUp ? ` · ${usedUp} ya ${usedUp === 1 ? 'terminada' : 'terminadas'}` : ''}</small></div>
    ${variant === 'promo' ? (offers.length
      ? `<div class="promo-offers">${offers.map((offer) => `<button type="button" class="promo-offer" data-promo-sell="${esc(offer.id)}"><strong>${esc(offer.name)}</strong><small>${esc(offer.items.map((item) => `${item.sessions} × ${getService(item.serviceId)?.name ?? 'Servicio'}`).join(' · '))}</small><b>${esc(formatMoneyShort(offer.price))}</b></button>`).join('')}</div>`
      : '<p class="note">Creá tus promociones (ej. 3 sesiones de depilación láser a $ 3.000) y después las vendés con un toque.</p>') : ''}
    ${active.map((coupon) => row(coupon, false)).join('')}
    ${expired.length ? `<details class="expired-list"><summary>${expired.length} ${expired.length === 1 ? 'vencida' : 'vencidas'} con sesiones sin usar</summary>${expired.map((coupon) => row(coupon, true)).join('')}</details>` : ''}
    <div class="sheet-foot-row">${variant === 'promo'
      ? `<button type="button" class="btn btn-wash gift-sell grow" data-action="sell-promo">${ICON.ticket}Vender promoción</button><button type="button" class="btn" data-action="promo-templates">Crear / editar</button>`
      : `<button type="button" class="btn btn-wash gift-sell grow" data-action="sell-coupon">${ICON.ticket}Vender cuponera</button><button type="button" class="btn" data-action="coupon-templates">Modelos</button>`}</div>
  </section>`;
}

// Editor de cuponera: para venderla (mode "sell") o para crear/editar un modelo (mode "template").
function openCouponEditor(mode = 'sell', templateId = '', variant = 'cuponera') {
  const template = couponTemplates.find((item) => item.id === templateId) ?? null;
  if (template) variant = couponVariant(template);
  const W = COUPON_WORDS[variant];
  const promo = variant === 'promo';
  const items = template?.items ?? [];
  const list = templatesFor(variant);
  const templateChips = mode === 'sell' && list.length
    ? `<div class="group"><span class="label">${promo ? 'Promociones' : 'Modelos'}</span><div class="chips">${list.map((item) => `<button type="button" class="chip" data-coupon-template="${esc(item.id)}">${esc(item.name)} · ${esc(formatMoneyShort(item.price))}</button>`).join('')}</div><span class="hint">${promo ? 'Elegí la promoción que compra la clienta.' : 'Elegí un modelo y ajustalo a lo que pide la clienta.'}</span></div>`
    : (mode === 'sell' ? `<p class="note">${promo ? 'Todavía no creaste promociones: armala acá o creálas con "Crear / editar".' : 'Todavía no hay modelos: armala acá o creá modelos con el botón "Modelos".'}</p>` : '');
  const title = mode === 'sell' ? `Vender ${W.one}` : (template ? (promo ? 'Editar promoción' : 'Editar modelo') : (promo ? 'Nueva promoción' : 'Nuevo modelo'));
  const sub = mode === 'sell' ? `El dinero entra hoy en Finanzas. La clienta tiene ${PREPAID_VALID_DAYS} días para usar las sesiones.`
    : (promo ? 'Elegí el servicio, cuántas sesiones incluye y el precio de la promoción. Sirve cualquier servicio.' : 'Un modelo es una cuponera armada que después se ajusta al venderla.');
  const html = `<form id="coupon-form" novalidate autocomplete="off" data-mode="${mode}" data-variant="${variant}" data-template-id="${esc(template?.id ?? '')}">
    ${sheetHead(W.One, title, sub)}
    <div class="sheet-scroll">
      <input type="hidden" name="items" value="${esc(JSON.stringify(items))}">
      <input type="hidden" name="paymentMethod" value="cash">
      ${templateChips}
      <label class="field">Nombre de la ${W.one}<input name="name" type="text" maxlength="60" placeholder="${promo ? 'Ej. 3 sesiones de depilación láser' : 'Ej. 10 masajes relajantes'}" value="${esc(template?.name ?? '')}"></label>
      <div class="group"><span class="label">Servicios y sesiones</span>
        <div class="coupon-items" id="coupon-items"></div>
        <button type="button" class="btn btn-wash" data-action="coupon-add-item">+ Agregar servicio</button>
      </div>
      <label class="field">Precio de la ${W.one} (UYU)<input class="input-big" name="price" type="text" inputmode="decimal" maxlength="12" placeholder="0" value="${template ? esc(String(template.price)) : ''}"><span class="hint" id="coupon-price-hint"></span></label>
      ${mode === 'sell' ? `
      <div class="field suggest-wrap sale-name-wrap">
        <label for="sale-recipientName">Clienta que la usa</label>
        <input id="sale-recipientName" name="recipientName" type="text" autocomplete="off" spellcheck="false" maxlength="60" placeholder="Escribí el nombre o elegí una clienta" data-client-suggest="recipientPhone" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="sale-recipientName-list">
        <ul class="suggest-list" id="sale-recipientName-list" role="listbox" hidden></ul>
      </div>
      <label class="field">Teléfono <span class="optional">(opcional)</span><input name="recipientPhone" type="tel" inputmode="tel" maxlength="20" placeholder="09X XXX XXX"><span class="hint">Se guarda como clienta y le mandás la cuponera por WhatsApp.</span></label>
      <div class="field suggest-wrap sale-name-wrap">
        <label for="sale-buyerName">¿Quién la regala? <span class="optional">(opcional)</span></label>
        <input id="sale-buyerName" name="buyerName" type="text" autocomplete="off" spellcheck="false" maxlength="60" placeholder="Solo si es un regalo" data-client-suggest="" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="sale-buyerName-list">
        <ul class="suggest-list" id="sale-buyerName-list" role="listbox" hidden></ul>
      </div>
      ${saleDiscountHTML()}
      <div class="group sale-pay"><span class="label">¿Cómo la pagó?</span><div class="chip-grid">${payChips('cash')}</div></div>
      <label class="check-row"><input type="checkbox" name="saveTemplate"> ${promo ? 'Guardar también como promoción' : 'Guardar también como modelo'}</label>` : ''}
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="${mode === 'sell' ? 'close-sheet' : (promo ? 'promo-templates' : 'coupon-templates')}">Volver</button><button type="submit" class="btn btn-gold grow">${mode === 'sell' ? 'Registrar venta' : (promo ? 'Guardar promoción' : 'Guardar modelo')}</button></div></div>
  </form>`;
  openSheet('coupon-form', html, { size: 'tall' });
  renderCouponItems(document.querySelector('#coupon-form'));
}

function couponFormItems(form) {
  try { return JSON.parse(form.elements.items.value || '[]'); } catch { return []; }
}

function renderCouponItems(form) {
  if (!form) return;
  const items = couponFormItems(form);
  const box = form.querySelector('#coupon-items');
  const openIndex = box.querySelector('.picker-list:not([hidden])')?.dataset.couponList;
  box.innerHTML = items.length ? items.map((item, index) => {
    const service = getService(item.serviceId);
    const open = String(index) === openIndex;
    return `<div class="coupon-item">
      <button type="button" class="picker-toggle" data-coupon-toggle="${index}" aria-expanded="${open}" aria-label="Servicio ${index + 1}"><span><strong>${esc(service?.name ?? 'Elegí un servicio')}</strong><small>${service ? esc(`${service.category} · ${servicePriceLabel(service.id)}`) : ''}</small></span>${ICON.down}</button>
      <div class="picker-list" data-coupon-list="${index}" role="listbox" ${open ? '' : 'hidden'}>${servicePickerHTML(item.serviceId, index, 'coupon', couponCategories(form.dataset.variant))}</div>
      <div class="coupon-item-row">
        <label class="sessions-field"><input type="number" inputmode="numeric" min="1" max="100" step="1" data-coupon-sessions="${index}" value="${item.sessions}" aria-label="Cantidad de sesiones"><span>${item.sessions === 1 ? 'sesión' : 'sesiones'}</span></label>
        <button type="button" class="icon-btn" data-coupon-remove="${index}" aria-label="Quitar servicio">${ICON.close}</button>
      </div>
    </div>`;
  }).join('') : '<p class="note">Agregá los servicios que incluye.</p>';
  updateCouponPriceHint(form);
}

function updateCouponPriceHint(form) {
  const items = couponFormItems(form);
  const separate = items.reduce((sum, item) => sum + getServicePrice(item.serviceId) * item.sessions, 0);
  form.querySelector('#coupon-price-hint').textContent = separate > 0 ? `Por separado saldría ${formatMoney(separate)}.` : '';
}

function updateCouponItems(form, change) {
  const items = couponFormItems(form);
  change(items);
  form.elements.items.value = JSON.stringify(items);
  renderCouponItems(form);
}

function applyCouponTemplate(form, templateId) {
  const template = couponTemplates.find((item) => item.id === templateId);
  if (!template) return;
  form.elements.items.value = JSON.stringify(template.items);
  form.elements.name.value = template.name;
  form.elements.price.value = String(template.price);
  form.querySelectorAll('[data-coupon-template]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.couponTemplate === templateId)));
  renderCouponItems(form);
  updateSaleDiscount(form);
}

function submitCouponForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  const items = couponFormItems(form);
  try {
    const price = parseAmountInput(values.price);
    const promo = form.dataset.variant === 'promo';
    const mark = (item) => (promo ? { ...item, promo: true } : item);
    if (form.dataset.mode === 'template') {
      const previous = couponTemplates.find((item) => item.id === form.dataset.templateId);
      const template = mark(createCouponTemplate({ name: values.name, items, price }, previous ? { id: previous.id } : {}));
      couponTemplates = [...couponTemplates.filter((item) => item.id !== template.id), template];
      saveGiftCards();
      renderApp();
      showToast(promo ? `Promoción "${template.name}" guardada.` : `Modelo "${template.name}" guardado.`);
      openCouponTemplatesSheet(promo ? 'promo' : 'cuponera');
      return;
    }
    if (String(values.recipientPhone ?? '').trim()) assertOptionalPhone(values.recipientPhone);
    const allCodes = [...giftCards, ...coupons].map((item) => item.code);
    const coupon = mark(createCoupon({ ...values, items, price, date: today, code: generateGiftCardCode(allCodes) }));
    const saleEntry = createCouponSaleEntry(coupon);
    const entry = promo ? { ...saleEntry, couponPromo: true, description: saleEntry.description.replace(/^Venta cuponera/, 'Venta promoción') } : saleEntry;
    coupons = [...coupons, coupon];
    if (values.saveTemplate) couponTemplates = [...couponTemplates, mark(createCouponTemplate({ name: values.name || coupon.name, items, price }))];
    financialEntries = [...financialEntries, withPaymentFee(entry, FEES)];
    if (coupon.recipientPhone) saveProfileFromForm({ clientName: coupon.recipientName, phone: coupon.recipientPhone });
    financeAnchor = today;
    saveGiftCards();
    saveFinancialEntries();
    renderApp();
    showToast(`${promo ? 'Promoción' : 'Cuponera'} vendida: ${saleDoneText(coupon, coupon.price)} · código ${coupon.code}.`);
    openCouponSheet(coupon.id);
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message.replace(/cuponera/g, form.dataset.variant === 'promo' ? 'promoción' : 'cuponera') : 'No se pudo guardar.');
  }
}

function openCouponTemplatesSheet(variant = 'cuponera') {
  const promo = variant === 'promo';
  const rows = templatesFor(variant).map((template) => `<div class="team-row">
      <div class="team-row-main"><strong>${esc(template.name)}</strong><small>${esc(template.items.map((item) => `${item.sessions} × ${getService(item.serviceId)?.name ?? 'Servicio'}`).join(' · '))} · ${esc(formatMoney(template.price))}</small></div>
      <div class="team-row-actions"><button type="button" class="btn btn-wash" data-coupon-template-edit="${esc(template.id)}">Editar</button><button type="button" class="btn btn-danger" data-coupon-template-delete="${esc(template.id)}">Borrar</button></div>
    </div>`).join('');
  const html = `${promo ? sheetHead('Promociones', 'Tus promociones', 'Paquetes de sesiones de cualquier servicio a un precio especial. Se venden desde Finanzas y se usan al cobrar, como una cuponera.') : sheetHead('Cuponeras', 'Modelos', 'Cuponeras armadas para elegir rápido al vender (después se ajustan a cada clienta).')}
    <div class="sheet-scroll">
      <div class="team-list">${rows || `<div class="history-empty">${promo ? 'Todavía no creaste promociones.' : 'Todavía no hay modelos.'}</div>`}</div>
      <button type="button" class="btn btn-gold" data-action="${promo ? 'promo-template-new' : 'coupon-template-new'}">${promo ? '+ Nueva promoción' : '+ Nuevo modelo'}</button>
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn grow" data-action="close-sheet">Cerrar</button></div>`;
  openSheet('coupon-templates', html, { size: 'tall', data: { variant } });
}

function couponMessage(coupon) {
  const de = coupon.buyerName ? `💕 *${coupon.buyerName}* pensó en ti y te manda este regalito 🎁\n\n` : '';
  return `${de}✨ *${coupon.promo ? 'Promoción' : 'Cuponera'} ${BUSINESS_NAME}* ✨\n\n`
    + `Para: ${coupon.recipientName}\nCódigo: *${coupon.code}*\n\n`
    + `Incluye:\n${couponItemsText(coupon.items, financialEntries, coupon)}\n\n`
    + 'Para usarla, decí el código cuando vengas: cada vez que te hagas uno de estos servicios se descuenta una sesión.\n\n'
    + `⏳ Tenés ${PREPAID_VALID_DAYS} días para usarla desde el ${formatPlainDate(coupon.date)}: vence el *${formatPlainDate(prepaidExpiry(coupon))}*.\n\n`
    + `📍 ${BUSINESS_NAME} · ${businessAddress()}\nCómo llegar: ${mapsUrl()}\n\n¡Te esperamos! 🌸`;
}

function openCouponSheet(id) {
  const coupon = coupons.find((item) => item.id === id);
  if (!coupon) { closeSheet(); return; }
  const expired = isPrepaidExpired(coupon, today);
  const remaining = couponRemaining(coupon, financialEntries);
  const uses = financialEntries.filter((entry) => entry.type === 'income' && entry.couponId === coupon.id)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const html = `${sheetHead(coupon.promo ? 'Promoción' : 'Cuponera', coupon.code, esc(`${coupon.name} · vendida el ${formatShortDate(coupon.date)} · ${saleDoneText(coupon, coupon.price)}${coupon.discountPercent >= 100 ? '' : ` · ${paymentMethodLabels[coupon.paymentMethod] ?? ''}`}`), { line: false })}
    <div class="sheet-scroll">
      ${expired ? `<p class="alert expired-alert">Esta ${coupon.promo ? 'promoción' : 'cuponera'} venció el ${esc(formatPlainDate(prepaidExpiry(coupon)))}. Ya no se puede usar.</p>` : ''}
      <div class="coupon-sessions">${remaining.map((item) => `<div class="coupon-session ${item.left ? '' : 'is-done'}">
          <span><strong>${esc(getService(item.serviceId)?.name ?? 'Servicio')}</strong><small>${item.used} de ${item.sessions} ${item.sessions === 1 ? 'usada' : 'usadas'}</small></span>
          <b>${item.left}<small> ${item.left === 1 ? 'queda' : 'quedan'}</small></b>
        </div>`).join('')}</div>
      <div class="detail-rows">
        <div><small>${expired ? 'Venció' : 'Vence'}</small><strong>${esc(formatLongDate(prepaidExpiry(coupon)))}${expired ? '' : ` · ${PREPAID_VALID_DAYS} días desde la compra`}</strong></div>
        <div><small>Clienta</small><strong>${esc([coupon.recipientName, coupon.recipientPhone].filter(Boolean).join(' · '))}</strong></div>
        ${coupon.buyerName ? `<div><small>La regaló</small><strong>${esc(coupon.buyerName)}</strong></div>` : ''}
      </div>
      <div class="group"><span class="label">Sesiones usadas</span>
        ${uses.length ? `<div class="gift-uses">${uses.map((entry) => `<div class="gift-use"><span><strong>${esc(getService(entry.couponServiceId)?.name ?? entry.description ?? 'Servicio')}</strong><small>${esc(formatShortDate(entry.date))}</small></span><b>1 sesión</b></div>`).join('')}</div>` : '<p class="note">Todavía no se usó.</p>'}
      </div>
      <p class="note">Para usarla: al cobrar el servicio, el código se completa solo si es de la misma clienta (o escribilo en "Pagar con cuponera").</p>
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn" data-action="close-sheet">Cerrar</button><button type="button" class="btn btn-whatsapp grow" data-coupon-share="${esc(coupon.id)}">${ICON.whatsapp}Enviar por WhatsApp</button></div>`;
  openSheet('coupon', html, { data: { id } });
}

function shareCoupon(id) {
  const coupon = coupons.find((item) => item.id === id);
  if (coupon) openWhatsApp(coupon.recipientPhone || '', couponMessage(coupon));
}

// Gift card escrita en el cobro (o null si el campo está vacío).
function giftForForm(form) {
  const code = String(form.elements.giftCode?.value ?? '').trim();
  if (!code) return { code: '', card: null, balance: 0 };
  const card = findGiftCard(giftCards, code);
  const valid = card && !card.cancelled ? card : null;
  return { code, card: valid, expired: Boolean(valid && isPrepaidExpired(valid, today)), balance: valid ? giftCardBalance(valid, financialEntries) : 0 };
}

// ---------- Reportes ----------
const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function reportRange() {
  if (reportMode === 'week') { const first = weekStart(reportAnchor); return { startDate: first, endDate: shiftDate(first, 6) }; }
  if (reportMode === 'year') { const year = reportAnchor.slice(0, 4); return { startDate: `${year}-01-01`, endDate: `${year}-12-31` }; }
  return financePeriod(reportAnchor.slice(0, 7));
}

function reportRangeLabel(period) {
  const start = dateFromKey(period.startDate);
  const end = dateFromKey(period.endDate);
  const short = (date) => `${date.getDate()} ${MONTHS[date.getMonth()].slice(0, 3)}`;
  if (reportMode === 'week') return `${short(start)} – ${short(end)}`;
  if (reportMode === 'year') return String(start.getFullYear());
  return `${capitalize(MONTHS[start.getMonth()])} ${start.getFullYear()}`;
}

// Servicios realizados y cobrados del período (con lo que facturó cada uno).
function reportData(period) {
  const incomeByAppointment = new Map(financialEntries.filter((entry) => entry.type === 'income' && entry.appointmentId).map((entry) => [entry.appointmentId, entry]));
  const inPeriod = appointments.filter((item) => item.date >= period.startDate && item.date <= period.endDate
    && item.status === 'completed' && (reportPro === 'all' || item.professionalId === reportPro));
  const done = inPeriod.filter((item) => incomeByAppointment.has(item.id));
  const owed = inPeriod.filter((item) => !incomeByAppointment.has(item.id)).length;
  const byService = new Map();
  const byDay = [0, 0, 0, 0, 0, 0, 0];
  const byHour = new Map();
  for (let hour = DAY_START / 60; hour < DAY_END / 60; hour += 1) byHour.set(hour, 0);
  let revenue = 0;
  for (const item of done) {
    const amount = Number(incomeByAppointment.get(item.id).amount || 0);
    revenue += amount;
    const row = byService.get(item.serviceId) ?? { serviceId: item.serviceId, name: getService(item.serviceId)?.name ?? 'Servicio', count: 0, revenue: 0 };
    row.count += 1; row.revenue += amount;
    byService.set(item.serviceId, row);
    byDay[(dateFromKey(item.date).getDay() + 6) % 7] += 1;
    // Cada hora que ocupa el turno suma (así se ven las franjas más llenas).
    const start = timeToMinutes(item.time);
    const end = start + appointmentDuration(item);
    for (let hour = Math.floor(start / 60); hour * 60 < end; hour += 1) byHour.set(hour, (byHour.get(hour) ?? 0) + 1);
  }
  const services = [...byService.values()].sort((a, b) => b.count - a.count || b.revenue - a.revenue);
  return { count: done.length, revenue, owed, services, byDay, byHour: [...byHour.entries()].sort((a, b) => a[0] - b[0]) };
}

function renderReportsPage() {
  const period = reportRange();
  const data = reportData(period);
  const unit = { week: 'semana', month: 'mes', year: 'año' }[reportMode];
  const modeSeg = (value, label) => `<button type="button" data-report-mode="${value}" ${pressed(reportMode === value)}>${label}</button>`;
  const isCurrent = period.startDate <= today && today <= period.endDate;
  const pros = [{ id: 'all', name: 'Todas' }, ...professionals];
  const maxService = Math.max(1, ...data.services.map((row) => row.count));
  const days = WEEKDAYS_SHORT.map((label, index) => ({ label, count: data.byDay[index] })).filter((day, index) => index < 6 || day.count > 0);
  const maxDay = Math.max(1, ...days.map((day) => day.count));
  const topDay = days.reduce((best, day) => (day.count > best.count ? day : best), { count: 0 });
  const hours = data.byHour.filter(([hour, count]) => count > 0 || (hour >= 9 && hour < 20));
  const maxHour = Math.max(1, ...hours.map(([, count]) => count));
  const peak = hours.reduce((best, row) => (row[1] > best[1] ? row : best), [0, 0]);
  const empty = `<p class="report-empty">Sin servicios cobrados en ${reportMode === 'week' ? 'esta semana' : `este ${unit}`}.</p>`;
  return `<section class="page-head-row"><div><p class="eyebrow">Cómo viene el local</p><h1 class="page-title">Reportes</h1></div></section>
    <div class="segmented" role="group" aria-label="Ver por">${modeSeg('week', 'Semana')}${modeSeg('month', 'Mes')}${modeSeg('year', 'Año')}</div>
    <div class="month-nav">
      <button type="button" data-action="report-previous" aria-label="${capitalize(unit)} anterior">${ICON.left}</button>
      <strong>${esc(reportRangeLabel(period))}</strong>
      <button type="button" data-action="report-next" aria-label="${capitalize(unit)} siguiente">${ICON.right}</button>
    </div>
    ${isCurrent ? '' : '<button class="today-btn finance-today" type="button" data-action="report-today">Volver a hoy</button>'}
    <div class="pro-filter" role="group" aria-label="Profesional"><span class="pro-filter-label">Equipo</span>
      ${pros.map((person) => `<button type="button" class="pro-chip ${person.id === 'all' ? '' : proClass(person.id)}" data-report-pro="${esc(person.id)}" ${pressed(reportPro === person.id)}>${person.id === 'all' ? '' : '<span class="dot"></span>'}${esc(person.name)}</button>`).join('')}
    </div>
    <section class="report-kpis glass" aria-label="Resumen">
      <div><small>Servicios</small><strong>${data.count}</strong></div>
      <div><small>Facturado</small><strong>${esc(formatMoneyShort(Math.round(data.revenue)))}</strong></div>
      <div><small>Promedio</small><strong>${esc(formatMoneyShort(data.count ? Math.round(data.revenue / data.count) : 0))}</strong></div>
    </section>
    ${data.owed ? `<p class="note">${data.owed} ${data.owed === 1 ? 'servicio realizado está' : 'servicios realizados están'} “Por cobrar” y todavía no se cuentan.</p>` : ''}
    <section class="report-card glass" aria-labelledby="rep-services">
      <div class="report-head"><h2 id="rep-services">Servicios más realizados</h2><small>veces · facturado</small></div>
      ${data.services.length ? `<ol class="rank-list">${data.services.map((row, index) => `<li class="rank-row">
        <span class="rank-pos">${index + 1}</span>
        <span class="rank-main"><span class="rank-top"><strong>${esc(row.name)}</strong><b>${row.count} ${row.count === 1 ? 'vez' : 'veces'}</b></span>
          <span class="rank-bar"><span data-width="${((row.count / maxService) * 100).toFixed(1)}"></span></span>
          <small>${esc(formatMoney(row.revenue))}</small></span>
      </li>`).join('')}</ol>` : empty}
    </section>
    <section class="report-card glass" aria-labelledby="rep-days">
      <div class="report-head"><h2 id="rep-days">Días con más trabajo</h2><small>${topDay.count ? `más movido: ${esc(topDay.label)}` : 'turnos por día'}</small></div>
      <div class="col-chart" role="img" aria-label="${esc(days.map((day) => `${day.label}: ${day.count}`).join(', '))}">
        ${days.map((day) => `<div class="col ${day.count && day.count === topDay.count ? 'is-top' : ''}"><b>${day.count || ''}</b><span class="col-track"><span class="col-bar" data-height="${((day.count / maxDay) * 100).toFixed(1)}"></span></span><small>${esc(day.label)}</small></div>`).join('')}
      </div>
    </section>
    <section class="report-card glass" aria-labelledby="rep-hours">
      <div class="report-head"><h2 id="rep-hours">Horarios pico</h2><small>${peak[1] ? `más lleno: ${String(peak[0]).padStart(2, '0')}:00` : 'turnos por franja'}</small></div>
      <div class="hour-list">${hours.map(([hour, count]) => `<div class="hour-row ${count && count === peak[1] ? 'is-top' : ''}"><span>${String(hour).padStart(2, '0')}–${String(hour + 1).padStart(2, '0')}</span><span class="rank-bar"><span data-width="${((count / maxHour) * 100).toFixed(1)}"></span></span><b>${count}</b></div>`).join('')}</div>
      <p class="note">Cuenta cada hora que ocupa un turno: sirve para ver cuándo hace falta más gente.</p>
    </section>`;
}

function renderFinancesPage() {
  const period = financeRange();
  const summary = summarizeFinancialEntries(financialEntries, period);
  const visible = financialEntries
    .filter((entry) => entry.date >= period.startDate && entry.date <= period.endDate)
    .filter((entry) => financeTypeFilter === 'all' || entry.type === financeTypeFilter)
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const unit = { day: 'día', week: 'semana', month: 'mes' }[financeMode];
  const totalFlow = summary.income + summary.expenses;
  const incomeShare = totalFlow ? (summary.income / totalFlow) * 100 : 0;
  const seg = (value, label) => `<button type="button" data-finance-filter="${value}" ${pressed(financeTypeFilter === value)}>${label}</button>`;
  const modeSeg = (value, label) => `<button type="button" data-finance-mode="${value}" ${pressed(financeMode === value)}>${label}</button>`;
  const isCurrent = period.startDate <= today && today <= period.endDate;
  return `<section class="page-head-row"><div><p class="eyebrow">Control del local</p><h1 class="page-title">Ingresos y egresos</h1></div></section>
    <div class="segmented" role="group" aria-label="Ver por">${modeSeg('day', 'Día')}${modeSeg('week', 'Semana')}${modeSeg('month', 'Mes')}</div>
    <div class="month-nav">
      <button type="button" data-action="previous-month" aria-label="${unit === 'semana' ? 'Semana anterior' : `${capitalize(unit)} anterior`}">${ICON.left}</button>
      <strong>${esc(financeRangeLabel(period))}</strong>
      <button type="button" data-action="next-month" aria-label="${unit === 'semana' ? 'Semana siguiente' : `${capitalize(unit)} siguiente`}">${ICON.right}</button>
    </div>
    ${isCurrent ? '' : '<button class="today-btn finance-today" type="button" data-action="finance-today">Volver a hoy</button>'}
    <section class="balance glass" aria-label="Resumen">
      <div><div class="balance-label">Balance ${financeMode === 'week' ? 'de la semana' : `del ${unit}`}</div><div class="balance-value ${summary.balance < 0 ? 'is-negative' : ''}">${esc(formatMoney(summary.balance))}</div></div>
      <div class="balance-bar ${totalFlow ? '' : 'is-empty'}"><span data-width="${incomeShare.toFixed(2)}"></span></div>
      <div class="balance-split">
        <div><small>Ingresos</small><strong class="money-in">${esc(formatMoney(summary.income))}</strong><em>${summary.incomeCount} ${summary.incomeCount === 1 ? 'cobro' : 'cobros'}${summary.fees > 0 ? ` · ya sin ${esc(formatMoneyShort(summary.fees))} de comisiones` : ''}</em></div>
        <div><small>Egresos</small><strong class="money-out">${esc(formatMoney(summary.expenses))}</strong><em>${summary.expenseCount} ${summary.expenseCount === 1 ? 'gasto registrado' : 'gastos registrados'}</em></div>
      </div>
    </section>
    ${owedBlock()}
    ${giftBlock()}
    ${couponBlock()}
    ${couponBlock('promo')}
    <div class="segmented" role="group" aria-label="Filtrar movimientos">${seg('all', 'Todos')}${seg('income', 'Ingresos')}${seg('expense', 'Egresos')}</div>
    <section class="moves glass" aria-label="Movimientos">
      ${visible.length ? visible.map(financialEntryRow).join('') : `<div class="moves-empty">Sin movimientos en ${financeMode === 'week' ? 'esta semana' : `este ${unit}`}.</div>`}
    </section>
    ${sharedMode ? '' : '<p class="note">Los movimientos se guardan en este celular hasta conectar la base compartida.</p>'}`;
}

// ---------- Barra de abajo "líquida" ----------
// El círculo dorado se estira como una gota mientras viaja a la sección nueva,
// la lomita de la barra lo acompaña y el ícono se mueve un poquito al llegar.
let blobView = '';
let blobX = null;
let blobVertical = false;
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function moveTabBlob(force = false) {
  const bar = document.querySelector('.tabbar');
  const blob = bar?.querySelector('.tab-blob');
  const bump = bar?.querySelector('.tab-bump');
  const tab = bar?.querySelector(`.tab[data-view="${currentView}"]`);
  if (!bar || !blob || !bump || !tab || !tab.offsetWidth) return;
  const pill = tab.querySelector('.tab-pill');
  // De costado la barra es vertical (a la izquierda) y el círculo no se levanta.
  const lift = parseFloat(getComputedStyle(bar).getPropertyValue('--blob-lift')) || 0;
  const vertical = bar.offsetHeight > bar.offsetWidth;
  const cx = tab.offsetLeft + pill.offsetLeft + pill.offsetWidth / 2;
  const cy = tab.offsetTop + pill.offsetTop + pill.offsetHeight / 2 - lift;
  const x = vertical ? cy : cx; // eje en el que viaja
  const fixed = vertical ? cx : cy;
  const pos = (along) => (vertical ? `${fixed}px, ${along}px` : `${along}px, ${fixed}px`);
  const place = (along) => `translate(${pos(along)})`;
  const placeBump = (along) => (vertical ? `translate(${fixed}px, ${along}px)` : `translate(${along}px, ${fixed + 6}px)`);
  const changed = blobView !== currentView;
  const from = blobX === null || blobVertical !== vertical ? null : blobX;
  blobView = currentView;
  blobX = x;
  blobVertical = vertical;
  bar.classList.add('has-blob');
  blob.getAnimations?.().forEach((animation) => animation.cancel());
  bump.getAnimations?.().forEach((animation) => animation.cancel());
  blob.style.transform = place(x);
  bump.style.transform = placeBump(x);
  if (!changed || force || from === null || Math.abs(from - x) < 2 || reduceMotion || !blob.animate) return;
  const dir = Math.sign(x - from);
  const dist = Math.abs(x - from);
  const stretch = Math.min(1.9, 1.35 + dist / 260);
  const at = (part) => from + (x - from) * part;
  const easing = 'cubic-bezier(.55, 0, .25, 1)';
  // Estirar en el sentido del viaje (horizontal abajo, vertical de costado).
  const sc = (along, across) => (vertical ? `scale(${across}, ${along})` : `scale(${along}, ${across})`);
  const drop = (a, b) => (vertical ? `50% 50% 50% 50% / ${dir > 0 ? `${a}% ${a}% ${b}% ${b}%` : `${b}% ${b}% ${a}% ${a}%`}` : (dir > 0 ? `${a}% ${b}% ${b}% ${a}%` : `${b}% ${a}% ${a}% ${b}%`));
  blob.animate([
    { transform: `${place(from)} ${sc(1, 1)}`, borderRadius: '50%' },
    { offset: 0.22, transform: `${place(at(0.08))} ${sc(1.18, 0.88)}`, borderRadius: drop(45, 55) },
    { offset: 0.55, transform: `${place(at(0.62))} ${sc(stretch, 0.66)}`, borderRadius: drop(38, 62) },
    { offset: 0.8, transform: `${place(x + dir * 3)} ${sc(0.9, 1.1)}`, borderRadius: '50%' },
    { transform: `${place(x)} ${sc(1, 1)}`, borderRadius: '50%' },
  ], { duration: 560, easing });
  bump.animate([
    { transform: placeBump(from) },
    { offset: 0.3, transform: placeBump(at(0.12)) },
    { transform: placeBump(x) },
  ], { duration: 600, easing: 'cubic-bezier(.45, 0, .2, 1)' });
  tab.querySelector('svg')?.animate([
    { transform: 'rotate(0deg) scale(.6)', opacity: 0 },
    { offset: 0.35, transform: 'rotate(0deg) scale(.6)', opacity: 0 },
    { offset: 0.6, transform: 'rotate(-14deg) scale(1.08)', opacity: 1 },
    { offset: 0.75, transform: 'rotate(10deg) scale(1)' },
    { offset: 0.9, transform: 'rotate(-5deg)' },
    { transform: 'rotate(0deg) scale(1)', opacity: 1 },
  ], { duration: 820, easing: 'ease-out' });
}

window.addEventListener('resize', () => moveTabBlob(true));

// ---------- Marco de la app ----------
function updateChrome() {
  document.querySelectorAll('.tab[data-view]').forEach((button) => {
    const active = button.dataset.view === currentView;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  moveTabBlob();
  const pendingToday = appointments.filter((item) => item.date === today && item.status === 'pending' && (!isProUser() || item.professionalId === myProfessionalId)).length;
  const badge = document.querySelector('#tab-badge');
  badge.hidden = pendingToday === 0;
  badge.textContent = String(pendingToday);
  badge.setAttribute('aria-label', `${pendingToday} por confirmar hoy`);
  const fabLabels = { agenda: 'Nueva agenda', clients: 'Agregar clienta', services: 'Nuevo servicio', finances: 'Registrar gasto' };
  const fab = document.querySelector('#fab');
  const label = fabLabels[currentView];
  fab.hidden = !label || (currentView === 'agenda' && agendaMode !== 'day' && !isWide());
  if (label) document.querySelector('#fab-label').textContent = label;
}

function applyDynamicSizes() {
  // Los anchos variables se asignan por código (la política de seguridad no permite estilos en línea).
  pageRoot.querySelectorAll('[data-left]').forEach((element) => { element.style.left = `${element.dataset.left}%`; });
  pageRoot.querySelectorAll('[data-width]').forEach((element) => { element.style.width = `${element.dataset.width}%`; });
  pageRoot.querySelectorAll('[data-height]').forEach((element) => { element.style.height = `${element.dataset.height}%`; });
}

function isProUser() {
  return Boolean(myProfessionalId);
}

function applyRole() {
  document.body.classList.toggle('role-pro', isProUser());
  if (isProUser()) currentProfessional = myProfessionalId;
}

function renderApp() {
  if (isProUser()) currentProfessional = myProfessionalId;
  updateChrome();
  const renderers = {
    agenda: renderAgendaPage,
    clients: renderClientsPage,
    services: renderServicesPage,
    finances: renderFinancesPage,
    reports: renderReportsPage,
  };
  pageRoot.dataset.page = currentView;
  pageRoot.innerHTML = (renderers[currentView] ?? renderAgendaPage)();
  applyDynamicSizes();
}

const VIEW_ORDER = ['agenda', 'clients', 'services', 'finances', 'reports'];

function goToView(view, direction = 0) {
  if (view === currentView) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (!direction) direction = VIEW_ORDER.indexOf(view) > VIEW_ORDER.indexOf(currentView) ? 1 : -1;
  // Primero se sube al principio y recién después se cambia el contenido: si la página nueva es más corta,
  // el celular no tiene que recortar el desplazamiento y la barra de abajo no se mueve.
  window.scrollTo({ top: 0, behavior: 'instant' });
  currentView = view;
  renderApp();
  pageRoot.classList.remove('slide-from-right', 'slide-from-left');
  void pageRoot.offsetWidth; // reinicia la animación
  pageRoot.classList.add(direction > 0 ? 'slide-from-right' : 'slide-from-left');
}

// Al terminar el deslizamiento se quita la clase para que las tarjetas recuperen su estilo normal.
pageRoot.addEventListener('animationend', (event) => {
  if (event.target === pageRoot) pageRoot.classList.remove('slide-from-right', 'slide-from-left');
});

// ---------- Hoja inferior ----------
function openSheet(kind, html, { size = '', data = {} } = {}) {
  sheetState = { kind, ...data };
  sheet.classList.toggle('is-tall', size === 'tall');
  sheet.classList.toggle('is-ticket', size === 'ticket');
  sheetBody.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheetBody.querySelectorAll('.sheet-scroll').forEach((element) => { element.scrollTop = 0; });
  // Sin foco automático en un campo: así no se abre el teclado tapando la hoja.
  sheet.querySelector('.sheet-close')?.focus({ preventScroll: true });
}

function closeSheet() {
  if (sheet.open) sheet.close();
}

sheet.addEventListener('close', () => {
  sheetState = null;
  sheetBody.innerHTML = '';
  if (toast.parentElement !== document.body) document.body.append(toast);
  if (pendingRemoteRender) { pendingRemoteRender = false; renderApp(); }
});

// Tocar el fondo oscuro cierra la hoja.
sheet.addEventListener('click', (event) => {
  if (event.target !== sheet) return;
  const box = sheet.getBoundingClientRect();
  const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
  if (!inside) closeSheet();
});

// ---------- Hoja: detalle del turno ----------
// Promo amigas: la otra amiga del mismo turno de promo.
function promoPartner(appointment) {
  if (!appointment?.promoPair) return null;
  const other = appointments.find((item) => item.id !== appointment.id && item.promoPair === appointment.promoPair && item.status !== 'cancelled');
  return other ? enrichAppointments([other])[0] : null;
}

function promoTagHTML(appointment) {
  if (!isPairPromo(appointment.serviceId)) return '';
  const partner = promoPartner(appointment);
  return `<span class="promo-tag">💅 ${partner ? `Con su amiga ${esc(partner.clientName)}${partner.date !== appointment.date ? ` (${esc(formatShortDate(partner.date))})` : ''}` : 'Falta agendar a su amiga'}</span>`;
}

function openAppointmentSheet(id) {
  const raw = appointments.find((item) => item.id === id);
  if (!raw) { closeSheet(); return; }
  const appointment = enrichAppointments([raw])[0];
  const safeId = esc(id);
  const end = minutesToTime(timeToMinutes(appointment.time) + appointment.durationMin);
  const btn = (action, label, kind) => `<button class="btn ${kind}" type="button" data-appointment-action="${action}" data-id="${safeId}">${label}</button>`;
  const edit = btn('edit', 'Editar turno', '');
  const cancel = btn('cancel', 'Cancelar turno', 'btn-danger');
  const remove = btn('delete', 'Eliminar', 'btn-danger');
  const actions = {
    pending: [btn('confirm', 'Confirmar turno', 'btn-wash'), edit, cancel, remove],
    confirmed: [btn('complete', promoPaidBy(raw) ? 'Finalizar · ya pagó' : 'Cobrar y finalizar', 'btn-gold'), btn('finish-unpaid', 'Finalizar · paga después', 'btn-wash'), btn('remind', 'Recordar por WhatsApp', 'btn-green'), edit, cancel, remove],
    completed: isUnpaid(appointment) ? [btn('complete', 'Registrar pago', 'btn-gold'), remove] : raw.paidByPromo ? [remove] : [btn('receipt', 'Enviar comprobante', 'btn-gold'), remove],
    cancelled: [remove],
  }[appointment.status] ?? [remove];
  // Usuario profesional: solo confirmar/cancelar y anotar en sus propios turnos.
  if (isProUser()) {
    actions.length = 0;
    if (proOwns(raw)) {
      if (appointment.status === 'pending') actions.push(btn('confirm', 'Confirmar turno', 'btn-wash'), cancel);
      if (appointment.status === 'confirmed') actions.push(btn('remind', 'Recordar por WhatsApp', 'btn-green'), cancel);
      if (appointment.status === 'completed' && !isUnpaid(appointment) && !raw.paidByPromo) actions.push(btn('receipt', 'Ver comprobante', 'btn-wash'));
    }
  }
  const proNote = proOwns(raw) ? `<form id="pro-note-form" class="pro-note" data-id="${safeId}" novalidate autocomplete="off">
      <label class="field">Notas del turno<textarea name="notes" maxlength="500" rows="3" placeholder="Ej. trae una foto del diseño">${esc(raw.notes ?? '')}</textarea></label>
      <button type="submit" class="btn btn-gold">Guardar nota</button>
    </form>` : '';
  const html = `<div class="sheet-head ${proClass(appointment.professionalId)}"><div>
      <div class="turno-meta">${esc(appointment.time)}–${esc(end)} · ${esc(formatDuration(appointment.durationMin))} ${statusPillFor(appointment)}</div>
      <h2 id="sheet-title" class="${appointment.status === 'cancelled' ? 'is-cancelled-title' : ''}">${esc(appointment.clientName)}</h2>
      <p class="turno-service">${esc(appointment.serviceName)} · <b>${esc(appointment.professionalName)}</b></p>
      <p class="sheet-sub">${esc(capitalize(formatDayMonthLong(appointment.date)))}</p>
    </div><button type="button" class="sheet-close" data-action="close-sheet" aria-label="Cerrar">${ICON.close}</button></div>
    <div class="sheet-scroll">
      <dl class="details">
        <dt>Teléfono</dt><dd class="${appointment.phone ? '' : 'is-empty'}">${esc(appointment.phone || 'Sin teléfono')}</dd>
        ${groupSummary(appointment)}
        ${isPairPromo(appointment.serviceId) ? (() => { const partner = promoPartner(raw); return `<dt>Promo amigas</dt><dd>${partner ? `Con ${esc(partner.clientName)} · ${esc(formatShortDate(partner.date))} ${esc(partner.time)} h` : 'Falta agendar a la amiga'}<br><small>${(() => { const own = financialEntries.find((entry) => entry.type === 'income' && entry.appointmentId === raw.id); return own ? (own.promoSplit ? 'Pagó su mitad (pagan por separado)' : 'Pagó la promo por las dos') : ''; })() || (raw.paidByPromo || promoPaidBy(raw) ? 'Ya está pago: lo pagó su amiga' : promoChargeInfo(raw)?.partnerSplit ? 'Pagan por separado: le toca su mitad' : `${esc(formatMoney(getServicePrice(appointment.serviceId)))} las dos`)}</small></dd>`; })() : ''}
        <dt>Recibido por</dt><dd>${esc(sourceLabels[appointment.source] ?? 'Carga manual')}</dd>
        ${depositSummary(raw)}
        <dt>Alergias</dt><dd class="${appointment.allergies ? 'is-alert' : 'is-empty'}">${esc(appointment.allergies || 'Sin registro')}</dd>
        ${appointment.clientObservations ? `<dt>Observaciones</dt><dd>${esc(appointment.clientObservations)}</dd>` : ''}
        ${appointment.notes ? `<dt>Notas</dt><dd class="is-note">${esc(appointment.notes)}</dd>` : ''}
      </dl>
      ${proNote}
      ${!isProUser() && raw.depositDue && !raw.depositEntryId && ['pending', 'confirmed'].includes(raw.status) ? `<button type="button" class="btn btn-gold deposit-paid-btn" data-deposit-paid="${safeId}">Ya pagó la seña</button>` : ''}
      ${!isProUser() && raw.depositEntryId && ['pending', 'confirmed'].includes(raw.status) ? `<button type="button" class="btn btn-wash deposit-paid-btn" data-deposit-notice="${safeId}">${ICON.whatsapp}Mandarle las condiciones de la seña</button>` : ''}
      <div class="sheet-actions">${!isProUser() && isPairPromo(appointment.serviceId) && !promoPartner(raw) && appointment.status !== 'cancelled' ? `<button class="btn btn-gold" type="button" data-promo-friend="${safeId}">Agendar a su amiga</button>` : ''}${actions.join('')}</div>
    </div>`;
  openSheet('appointment', html, { data: { id } });
}

// Seña elegida en el formulario: pagada ahora (ingreso), pendiente (la paga después) o sin seña.
function depositFromForm(values, chain) {
  const percent = Number(values.depositPercent) || 0;
  if (!percent) return { kind: 'none' };
  const amount = parseAmountInput(values.depositAmount);
  if (!(amount > 0)) throw new Error('Escribí el monto de la seña o elegí "Sin seña".');
  if (values.depositWhen === 'later') return { kind: 'due', due: { percent, amount } };
  const names = chain.map((item) => getService(item.serviceId)?.name).filter(Boolean).join(', ');
  const entry = createDepositEntry({ amount, percent, paymentMethod: values.depositMethod, date: today, description: `Seña ${percent}% — ${String(values.clientName).trim()}${names ? ` (${names})` : ''}` });
  return { kind: 'paid', entry };
}

function applyDeposit(list, deposit) {
  if (deposit.kind === 'paid') return list.map((item) => { const { depositDue, ...rest } = item; return { ...rest, depositEntryId: deposit.entry.id }; });
  if (deposit.kind === 'due') return list.map((item) => ({ ...item, depositDue: deposit.due }));
  return list.map((item) => { const { depositDue, ...rest } = item; return rest; });
}

// Seña del turno: cuánto se pagó y qué pasó con ella.
function depositSummary(appointment) {
  const entry = appointment.depositEntryId ? financialEntries.find((item) => item.id === appointment.depositEntryId) : null;
  if (!entry && appointment.depositDue && ['pending', 'confirmed'].includes(appointment.status)) {
    return `<dt>Seña</dt><dd class="deposit-due">Pendiente: ${esc(formatMoney(appointment.depositDue.amount))} (${esc(appointment.depositDue.percent)}%) · la paga después</dd>`;
  }
  if (!entry) return '';
  const state = appointment.depositOutcome === 'refunded' ? ' · devuelta'
    : appointment.depositOutcome === 'kept' ? ' · quedó para el local'
      : usedDepositIds().has(entry.id) ? ' · descontada al cobrar' : ' · se descuenta al cobrar';
  return `<dt>Seña</dt><dd>${esc(`${formatMoney(entry.amount)}${entry.depositPercent ? ` (${entry.depositPercent}%)` : ''} · ${paymentMethodLabels[entry.paymentMethod] ?? ''} · ${formatShortDate(entry.date)}${state}`)}</dd>`;
}

function groupSummary(appointment) {
  if (!appointment.groupId) return '';
  const siblings = enrichAppointments(appointments.filter((item) => item.groupId === appointment.groupId))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  if (siblings.length < 2) return '';
  return `<dt>Misma cita</dt><dd>${siblings.map((item) => esc(`${item.time} ${item.serviceName} (${item.professionalName})`)).join('<br>')}</dd>`;
}

function finishUnpaid(ids) {
  const set = new Set(ids);
  const changed = appointments.filter((item) => set.has(item.id) && item.status === 'confirmed').length;
  if (!changed) return;
  appointments = appointments.map((item) => set.has(item.id) && item.status === 'confirmed'
    ? { ...item, status: 'completed', paymentPending: true, updatedAt: new Date().toISOString() }
    : item);
  saveAppointments();
  closeSheet();
  renderApp();
  showToast(changed === 1
    ? 'Turno finalizado · queda “Por cobrar”. Cuando te pague, tocá “Registrar pago”.'
    : `${changed} turnos finalizados · quedan “Por cobrar”.`);
}

// ---------- Hoja: nuevo turno / editar turno ----------
function slotTimes(extra = '') {
  const times = [];
  for (let minutes = DAY_START; minutes <= LAST_SLOT; minutes += 30) times.push(minutesToTime(minutes));
  if (extra && !times.includes(extra)) times.push(extra);
  return times.sort();
}

function appointmentFormValues() {
  const form = document.querySelector('#appointment-form');
  return form ? Object.fromEntries(new FormData(form).entries()) : {};
}

function formDuration(serviceId) {
  const editing = sheetState?.editingId ? appointments.find((item) => item.id === sheetState.editingId) : null;
  if (editing && editing.serviceId === serviceId && editing.durationMin) return normalizeDuration(editing.durationMin);
  return getServiceDuration(serviceId);
}

function parseExtras(raw) {
  try {
    const list = JSON.parse(raw || '[]');
    return Array.isArray(list) ? list.filter((item) => item && getService(item.serviceId)).slice(0, 6) : [];
  } catch { return []; }
}

// Al editar: los otros servicios de la misma cita que todavía se pueden cambiar
// (no cobrados ni cancelados). Se cargan en el formulario para agregar o quitar.
function editableGroupMates(appointment) {
  if (!appointment?.groupId) return [];
  return appointments
    .filter((item) => item.id !== appointment.id && item.groupId === appointment.groupId && (item.status === 'pending' || item.status === 'confirmed') && !item.incomeId)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

// Turnos contra los que se controla la superposición: al editar se excluyen los de esta cita que se están editando.
function slotPool() {
  const ids = new Set(sheetState?.groupIds ?? []);
  return ids.size ? appointments.filter((item) => !ids.has(item.id)) : appointments;
}

// Servicios de la misma cita. Cada uno tiene su hora; si no se eligió, sigue al anterior.
function formChain(values, time = values.time) {
  const items = [{ serviceId: values.serviceId, professionalId: values.professionalId, durationMin: formDuration(values.serviceId), time }];
  for (const extra of parseExtras(values.extras)) {
    items.push({ serviceId: extra.serviceId, professionalId: extra.professionalId, durationMin: getServiceDuration(extra.serviceId), time: extra.time || '' });
  }
  let previousEnd = NaN;
  return items.map((item, index) => {
    let start = timeToMinutes(item.time);
    if (!Number.isFinite(start)) start = previousEnd;
    previousEnd = start + item.durationMin;
    return { ...item, index, date: values.date, start, time: Number.isFinite(start) ? minutesToTime(start) : '' };
  });
}

// Los otros servicios de esta misma cita: los que se están cargando y,
// si se edita un turno de una cita ya guardada, los demás turnos de esa cita.
function bookingOthers(values, lineIndex) {
  const others = formChain(values).filter((item) => item.index !== lineIndex && Number.isFinite(item.start));
  const editing = sheetState?.editingId ? appointments.find((item) => item.id === sheetState.editingId) : null;
  if (editing?.groupId) {
    const editable = new Set(sheetState?.groupIds ?? []);
    for (const sibling of appointments) {
      if (sibling.id === editing.id || editable.has(sibling.id) || sibling.groupId !== editing.groupId || sibling.status === 'cancelled' || sibling.date !== values.date) continue;
      others.push({ index: -1, serviceId: sibling.serviceId, professionalId: sibling.professionalId, durationMin: appointmentDuration(sibling), start: timeToMinutes(sibling.time), time: sibling.time, saved: true });
    }
  }
  return others;
}

// Qué hay en un horario para el servicio que se está eligiendo:
// otro servicio de esta misma cita (no se puede, la clienta está ocupada) o un turno ya guardado.
// Con `length` se mira solo ese tramo (por ej. la media hora del casillero) en vez de la duración del servicio.
function slotInfo(values, lineIndex, time, length = null) {
  const chain = formChain(values);
  const line = chain[lineIndex];
  if (!line || !values.date) return null;
  const durationMin = length ?? line.durationMin;
  const start = timeToMinutes(time);
  const end = start + durationMin;
  const own = bookingOthers(values, lineIndex).find((other) => start < other.start + other.durationMin && other.start < end);
  if (own) return { kind: 'own', line: own };
  // Ausencia de la profesional (un turno ya guardado que no cambia de día, hora ni profesional se deja como está).
  const editing = sheetState?.editingId ? appointments.find((item) => item.id === sheetState.editingId) : null;
  const unchanged = editing && editing.date === values.date && editing.time === time && editing.professionalId === line.professionalId;
  // Día que el local no abre (se marca en Ajustes).
  if (!unchanged && isClosedDay(values.date)) return { kind: 'closed' };
  const off = unchanged ? null : findTimeOff(timeOffList, line.professionalId, values.date, start, end);
  if (off) return { kind: 'off', off };
  const candidate = { ...line, time, durationMin };
  const conflict = findOverlap(slotPool(), candidate, (item) => (item === candidate ? durationMin : appointmentDuration(item)), sheetState?.editingId ?? null);
  return conflict ? { kind: 'busy', conflict } : null;
}

// Primer problema de la cita completa (para el aviso en vivo y al guardar).
function conflictFor(values) {
  if (!values.serviceId || !values.date) return undefined;
  for (const item of formChain(values)) {
    if (!item.time) continue;
    const info = slotInfo(values, item.index, item.time);
    if (info?.kind === 'own') return { own: info.line, item };
    if (info?.kind === 'off') return { off: info.off, item };
    if (info?.kind === 'closed') return { closed: true, item, date: values.date };
    if (info?.kind === 'busy') return { conflict: info.conflict, time: item.time };
  }
  return undefined;
}

function liveConflictMessage(found) {
  if (found.closed) return `El local no abre los ${dayPlural(dateFromKey(found.date).getDay())}. Elegí otro día.`;
  if (found.off) return `${timeOffSentence(found.off)}. Elegí otra hora, otro día u otra profesional.`;
  if (found.own) {
    const other = found.own.saved ? `${getService(found.own.serviceId)?.name ?? 'otro servicio'} de esta misma cita` : `el servicio ${found.own.index + 1} de esta misma cita`;
    return `${found.item.index > 0 ? `El servicio ${found.item.index + 1}` : 'Este servicio'} (${found.item.time}) se superpone con ${other} (${found.own.time}). Elegí otra hora.`;
  }
  return conflictMessage(found.conflict, found.time);
}

function conflictMessage(conflict, time) {
  const service = getService(conflict.serviceId)?.name ?? 'otro servicio';
  const who = getProfessional(conflict.professionalId)?.name ?? 'sin asignar';
  return `Horario ocupado: a las ${time} se superpone con ${service} de ${conflict.clientName} (${conflict.time}, ${who}). Elegí otra hora, otro servicio u otra profesional.`;
}

function assertSlotFree(candidate, ignoreId = null, pool = appointments) {
  const conflict = findOverlap(pool, candidate, appointmentDuration, ignoreId);
  if (conflict) throw new Error(conflictMessage(conflict, candidate.time));
}

// pickAttr: atributo que identifica la opción ("data-service-pick" para el primer servicio,
// "data-extra-pick=N data-service" para los servicios agregados).
// Primero se ven las categorías (Masajes, Peluquería…); al tocar una aparecen sus servicios.
function servicePickerHTML(selectedId, lineIndex = null, kind = 'extra', categories = serviceCategories()) {
  const attr = (id) => (lineIndex === null ? `data-service-pick="${esc(id)}"` : `data-${kind}-pick="${lineIndex}" data-service="${esc(id)}"`);
  const groups = categories
    .map((category) => ({ category, items: activeServices().filter((service) => service.category === category) }))
    .filter((group) => group.items.length);
  const options = (items) => items.map((service) => `<button type="button" class="picker-option" ${attr(service.id)} role="option" aria-selected="${service.id === selectedId}"><span>${esc(service.name)}</span><small>${esc(formatDuration(getServiceDuration(service.id)))} · ${esc(servicePriceLabel(service.id, true))}</small></button>`).join('');
  if (groups.length <= 1) return groups.map((group) => `<div class="picker-group">${esc(group.category)}</div>${options(group.items)}`).join('');
  const selectedCategory = getService(selectedId)?.category;
  const cats = groups.map((group, index) => {
    const current = group.category === selectedCategory;
    return `<button type="button" class="picker-cat ${current ? 'is-current' : ''}" data-picker-cat="${index}"><span><strong>${esc(group.category)}</strong><small>${current ? `Elegido: ${esc(getService(selectedId).name)}` : `${group.items.length} ${group.items.length === 1 ? 'servicio' : 'servicios'}`}</small></span>${ICON.chevron}</button>`;
  }).join('');
  const lists = groups.map((group, index) => `<div class="picker-cat-group" data-cat-group="${index}" hidden>
      <div class="picker-group picker-group-head"><button type="button" class="picker-back" data-picker-back aria-label="Volver a las categorías">${ICON.chevron}</button><span>${esc(group.category)}</span></div>
      ${options(group.items)}
    </div>`).join('');
  return `<div class="picker-cats">${cats}</div>${lists}`;
}

function resetServicePicker(list) {
  if (!list) return;
  list.querySelector('.picker-cats')?.removeAttribute('hidden');
  list.querySelectorAll('.picker-cat-group').forEach((group) => { group.hidden = true; });
  list.scrollTop = 0;
}

function refreshAppointmentForm() {
  const form = document.querySelector('#appointment-form');
  if (!form) return;
  const values = appointmentFormValues();
  const service = getService(values.serviceId);
  const suggested = new Set(service?.professionalIds ?? []);
  form.querySelector('#service-name').textContent = service?.name ?? 'Elegí un servicio';
  form.querySelector('#service-meta').textContent = service
    ? `${service.category} · ${formatDuration(formDuration(service.id))} · ${servicePriceLabel(service.id)}`
    : '';
  const promoHint = form.querySelector('#promo-hint');
  if (promoHint) {
    const pair = service?.pairPromo;
    promoHint.hidden = !pair;
    if (pair) {
      promoHint.textContent = form.elements.promoPair
        ? `Si vienen el mismo día, al cobrar elegís si pagan todo junto o por separado. Si vienen en días distintos, la primera paga los ${formatMoney(getServicePrice(service.id))}.`
        : `Soft gel para 2 amigas (${formatMoney(getServicePrice(service.id))} las dos). Si vienen el mismo día pueden pagar juntas o por separado; si vienen en días distintos, paga todo la primera. Al guardar se abre para agendar a la segunda amiga.`;
    }
  }
  form.querySelector('#pro-grid').innerHTML = professionals.map((person) => `<button type="button" class="pro-option ${proClass(person.id)}" data-pro-pick="${esc(person.id)}" ${pressed(values.professionalId === person.id)}><strong>${esc(person.name)}</strong><small>${findTimeOff(timeOffList, person.id, values.date, NaN) ? 'no atiende' : suggested.has(person.id) ? 'sugerida' : '—'}</small></button>`).join('');
  renderExtras(form, values);
  const chain = formChain(values);
  const active = Math.min(Number(values.activeLine) || 0, chain.length - 1);
  const line = chain[active];
  const tabs = form.querySelector('#line-tabs');
  if (tabs) {
    tabs.hidden = chain.length < 2;
    tabs.innerHTML = chain.map((item) => `<button type="button" class="line-tab ${proClass(item.professionalId)}" data-line-pick="${item.index}" ${pressed(item.index === active)}>
      <b>${item.index + 1}</b><span>${esc(getService(item.serviceId)?.name ?? 'Servicio')}</span><small>${esc(getProfessional(item.professionalId)?.name ?? 'Sin asignar')} · ${item.time ? esc(item.time) : 'sin hora'}</small></button>`).join('');
  }
  const lineStart = timeToMinutes(line.time);
  const others = bookingOthers(values, active);
  form.querySelector('#slot-grid').innerHTML = slotTimes(line.time).map((time) => {
    const minutes = timeToMinutes(time);
    const chosen = line.time === time;
    // Media hora que también ocupa el servicio elegido (por su duración).
    const span = !chosen && Number.isFinite(lineStart) && minutes > lineStart && minutes < lineStart + line.durationMin;
    // Horarios de los otros servicios de esta cita: se muestran con el color de su profesional y no se pueden elegir.
    const ownHere = others.find((other) => minutes >= other.start && minutes < other.start + other.durationMin);
    if (ownHere) {
      return `<button type="button" class="slot is-own ${proClass(ownHere.professionalId)}" data-slot="${time}" disabled aria-label="${time}, ocupado por otro servicio de esta cita"><span>${time}</span><small>${esc(getProfessional(ownHere.professionalId)?.name ?? 'Esta cita')}</small></button>`;
    }
    // Tachado: esa media hora ya la tiene otro turno (con el color de esa profesional).
    const taken = slotInfo(values, active, time, 30);
    if (taken?.kind === 'closed') {
      return `<button type="button" class="slot is-off ${chosen ? 'is-wrong' : ''}" data-slot="${time}" ${chosen ? '' : 'disabled'} ${pressed(chosen)} aria-label="${time}, el local está cerrado"><span>${time}</span><small>Cerrado</small></button>`;
    }
    if (taken?.kind === 'off') {
      return `<button type="button" class="slot is-off ${chosen ? 'is-wrong' : ''}" data-slot="${time}" ${chosen ? '' : 'disabled'} ${pressed(chosen)} aria-label="${time}, ${esc(getProfessional(taken.off.professionalId)?.name ?? '')} no atiende"><span>${time}</span><small>No atiende</small></button>`;
    }
    if (taken?.kind === 'busy') {
      return `<button type="button" class="slot is-busy ${proClass(taken.conflict.professionalId)} ${chosen ? 'is-wrong' : ''}" data-slot="${time}" ${chosen ? '' : 'disabled'} ${pressed(chosen)} aria-label="${time}, ocupado">${time}</button>`;
    }
    // ¿Entra el servicio completo si empieza acá? (también para la media hora que sigue a la hora elegida)
    const fits = !slotInfo(values, active, time);
    if (chosen) return `<button type="button" class="slot ${proClass(line.professionalId)} ${fits ? '' : 'is-wrong'}" data-slot="${time}" ${pressed(true)} aria-label="${time}, elegido${fits ? '' : ', se superpone'}">${time}</button>`;
    if (span) {
      return `<button type="button" class="slot is-span ${proClass(line.professionalId)} ${fits ? '' : 'is-locked'}" data-slot="${time}" ${fits ? '' : 'disabled'} aria-label="${time}, parte del servicio elegido">${time}</button>`;
    }
    // Libre, pero el servicio no entra entero antes del próximo turno: tampoco se puede empezar acá.
    return `<button type="button" class="slot ${fits ? '' : 'is-nofit'}" data-slot="${time}" ${fits ? '' : 'disabled'} ${pressed(false)} aria-label="${time}${fits ? '' : `, no entra ${esc(formatDuration(line.durationMin))}`}">${time}</button>`;
  }).join('');
  const other = form.querySelector('#other-time');
  if (other) setTimePickerValue(other, line.time && !slotTimes().includes(line.time) ? line.time : '');
  const head = form.querySelector('#slot-for');
  if (head) head.textContent = chain.length > 1 ? `Hora del servicio ${active + 1}` : 'Hora';
  form.querySelectorAll('[data-source-pick]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.sourcePick === values.source)));
  updateDepositUI(form, chain);
  const live = conflictFor(values);
  const box = form.querySelector('#appointment-error');
  if (live) { box.textContent = liveConflictMessage(live); box.hidden = false; }
  else if (box.dataset.kind !== 'submit') box.hidden = true;
}

// Seña: se calcula sobre el precio de todos los servicios de la cita (se puede cambiar a mano).
function updateDepositUI(form, chain) {
  const group = form.querySelector('#deposit-group');
  if (!group) return;
  const percent = Number(form.elements.depositPercent.value) || 0;
  group.querySelectorAll('[data-deposit-pick]').forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.depositPick) === percent)));
  group.querySelectorAll('[data-deposit-method]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.depositMethod === form.elements.depositMethod.value)));
  const detail = group.querySelector('#deposit-detail');
  detail.hidden = percent === 0;
  if (!percent) return;
  const later = form.elements.depositWhen?.value === 'later';
  group.querySelectorAll('[data-deposit-when]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.depositWhen === (later ? 'later' : 'now'))));
  const methods = group.querySelector('#deposit-methods');
  if (methods) methods.hidden = later;
  const total = chain.reduce((sum, item) => sum + chargePrice(item.serviceId), 0);
  const input = form.elements.depositAmount;
  if (input.dataset.manual !== 'true') input.value = total > 0 ? String(depositAmount(total, percent)) : '';
  group.querySelector('#deposit-hint').textContent = total > 0
    ? `${percent}% de ${formatMoney(total)}${chain.length > 1 ? ` (${chain.length} servicios)` : ''}. ${later ? 'Queda como seña pendiente: cuando la pague, la marcás desde "Editar turno".' : 'Se descuenta cuando se cobre el turno.'}`
    : 'Este servicio no tiene precio fijo: escribí el monto de la seña.';
}

function serviceOptionsHTML(selectedId) {
  return serviceCategories().map((category) => `<optgroup label="${esc(category)}">${activeServices().filter((service) => service.category === category).map((service) => `<option value="${esc(service.id)}" ${service.id === selectedId ? 'selected' : ''}>${esc(service.name)} · ${esc(formatDuration(getServiceDuration(service.id)))}</option>`).join('')}</optgroup>`).join('');
}

function renderExtras(form, values) {
  const box = form.querySelector('#extra-services');
  if (!box) return;
  const extras = parseExtras(values.extras);
  const chain = formChain(values);
  // Se conserva qué lista está abierta para no cerrarla al redibujar.
  const openIndex = box.querySelector('.picker-list:not([hidden])')?.dataset.extraList;
  box.innerHTML = extras.map((extra, index) => {
    const service = getService(extra.serviceId);
    const suggested = new Set(service?.professionalIds ?? []);
    const time = chain[index + 1]?.time;
    const open = String(index) === openIndex;
    return `<div class="extra-line ${proClass(extra.professionalId)}">
      <div class="extra-head"><strong>Servicio ${index + 2}</strong><button type="button" class="extra-time" data-line-pick="${index + 1}">${time ? `${esc(time)} hs · cambiar` : 'Elegir hora'}</button>
        <button type="button" class="icon-btn" data-extra-remove="${index}" aria-label="Quitar servicio ${index + 2}">${ICON.close}</button></div>
      <button type="button" class="picker-toggle" data-extra-toggle="${index}" aria-expanded="${open}" aria-label="Servicio ${index + 2}"><span><strong>${esc(service?.name ?? 'Elegí un servicio')}</strong><small>${service ? esc(`${service.category} · ${formatDuration(getServiceDuration(service.id))} · ${servicePriceLabel(service.id)}`) : ''}</small></span>${ICON.down}</button>
      <div class="picker-list" data-extra-list="${index}" role="listbox" ${open ? '' : 'hidden'}>${servicePickerHTML(extra.serviceId, index)}</div>
      <span class="label">Profesional</span>
      <div class="pro-grid">${professionals.map((person) => `<button type="button" class="pro-option ${proClass(person.id)}" data-extra-pro="${index}" data-pro="${esc(person.id)}" ${pressed(extra.professionalId === person.id)}><strong>${esc(person.name)}</strong><small>${suggested.has(person.id) ? 'sugerida' : '—'}</small></button>`).join('')}</div>
    </div>`;
  }).join('');
  const total = chain.reduce((sum, item) => sum + item.durationMin, 0);
  const timed = chain.filter((item) => Number.isFinite(item.start));
  const first = Math.min(...timed.map((item) => item.start));
  const last = Math.max(...timed.map((item) => item.start + item.durationMin));
  const summary = form.querySelector('#chain-summary');
  if (summary) {
    summary.hidden = extras.length === 0;
    summary.textContent = extras.length
      ? `${chain.length} servicios · ${formatDuration(total)}${timed.length === chain.length ? ` · de ${minutesToTime(first)} a ${minutesToTime(last)}` : ''}`
      : '';
  }
}

// Pone la hora al servicio que se está eligiendo (el 1 es el principal).
// Los servicios agregados que todavía no tienen hora pasan a ir uno detrás del otro.
function setLineTime(form, time) {
  const line = Number(form.elements.activeLine?.value) || 0;
  const extras = parseExtras(form.elements.extras?.value);
  if (line === 0) setHidden(form, 'time', time);
  else if (extras[line - 1]) extras[line - 1].time = time;
  if (form.elements.extras) {
    const chain = formChain({ ...Object.fromEntries(new FormData(form).entries()), extras: JSON.stringify(extras) });
    extras.forEach((extra, index) => { if (!extra.time && chain[index + 1]?.time) extra.time = chain[index + 1].time; });
    setHidden(form, 'extras', JSON.stringify(extras));
  }
}

function updateExtras(form, change) {
  const extras = parseExtras(form.elements.extras.value);
  change(extras);
  setHidden(form, 'extras', JSON.stringify(extras));
  refreshAppointmentForm();
}

function openAppointmentForm(appointmentId = null, preset = {}) {
  const editing = appointmentId ? appointments.find((item) => item.id === appointmentId) : null;
  const profile = editing ? findClientProfile(clientProfiles, editing.phone) : null;
  const serviceId = editing?.serviceId ?? preset.serviceId ?? activeServices()[0]?.id ?? '';
  const promoWith = !editing && preset.promoWith ? preset.promoWith : null;
  const suggestedPro = getService(serviceId)?.professionalIds?.[0] ?? '';
  const v = editing ? {
    clientName: editing.clientName, phone: editing.phone, allergies: profile?.allergies ?? '', clientObservations: profile?.observations ?? '', birthday: birthdayOf(profile),
    serviceId, professionalId: editing.professionalId ?? '', date: editing.date, time: editing.time, source: editing.source ?? 'whatsapp', notes: editing.notes ?? '',
  } : {
    clientName: preset.clientName ?? '', phone: preset.phone ?? '', allergies: preset.allergies ?? '', clientObservations: preset.observations ?? '', birthday: preset.birthday ?? '',
    serviceId, professionalId: preset.professionalId ?? suggestedPro, date: selectedDate < today ? today : selectedDate, time: '', source: 'whatsapp', notes: '',
  };
  const mates = editing ? editableGroupMates(editing) : [];
  const initialExtras = mates.map((item) => ({ id: item.id, serviceId: item.serviceId, professionalId: item.professionalId ?? '', time: item.time }));
  const fichaProfile = findClientProfile(clientProfiles, v.phone)
    ?? (v.clientName && !normalizePhone(v.phone) ? clientProfiles.find((item) => !normalizePhone(item.phone) && normalizeName(item.name) === normalizeName(v.clientName)) : undefined);
  const hasProfile = Boolean(fichaProfile);
  const sources = Object.entries(sourceLabels).map(([value, label]) => `<button type="button" class="chip" data-source-pick="${value}" ${pressed(v.source === value)}>${esc(label)}</button>`).join('');
  const html = `<form id="appointment-form" novalidate autocomplete="off">
    ${sheetHead(editing ? 'Modificar turno' : 'Nuevo turno', editing ? 'Editar turno' : (promoWith ? 'Segunda amiga' : 'Agendar turno'))}
    <div class="sheet-scroll">
      ${promoWith ? `<div class="promo-banner"><strong>💅 Promo amigas</strong><span>Ahora agendá a la amiga de <b>${esc(promoWith.name)}</b> (ella va el ${esc(formatShortDate(promoWith.date))} a las ${esc(promoWith.time)}). Puede ser otro día y otra hora.</span></div>
      <input type="hidden" name="promoPair" value="${esc(promoWith.id)}">` : ''}
      <p class="section-label">Clienta</p>
      <div class="field suggest-wrap name-wrap">
        <label for="appt-name">Nombre <span class="req">*</span></label>
        <input id="appt-name" name="clientName" type="text" autocomplete="off" spellcheck="false" maxlength="80" placeholder="Escribí el nombre o elegí una clienta" value="${esc(v.clientName)}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="name-suggestions">
        <ul class="suggest-list" id="name-suggestions" role="listbox" hidden></ul>
        <span class="hint ${hasProfile ? 'is-good' : ''}" id="client-profile-feedback">${hasProfile ? 'Clienta con ficha: datos completados.' : 'Si ya tiene ficha, sus datos se completan solos.'}</span>
      </div>
      <label class="field">Teléfono <span class="optional">(opcional)</span><input name="phone" type="tel" inputmode="tel" autocomplete="off" maxlength="20" placeholder="09X XXX XXX" value="${esc(v.phone)}">
        <span class="hint">Sin teléfono, en WhatsApp elegís el chat a mano.</span></label>
      <label class="field">Cumpleaños <span class="optional">(opcional)</span><input name="birthday" type="date" value="${esc(v.birthday ?? '')}" placeholder="Elegir fecha" aria-label="Fecha de nacimiento"><span class="hint">Para mandarle el saludo y el regalo de cumpleaños.</span></label>
      <label class="field">Alergias conocidas<input name="allergies" type="text" maxlength="500" placeholder="Solo si la clienta las informó" value="${esc(v.allergies)}"></label>
      <label class="field">Observaciones<input name="clientObservations" type="text" maxlength="500" placeholder="Preferencias o información para tener presente" value="${esc(v.clientObservations)}"></label>
      ${fichaTogglesHTML(fichaProfile)}
      <div class="divider"></div>
      <p class="section-label">Turno</p>
      <div class="group">
        <span class="label">Servicio <span class="req">*</span></span>
        <input type="hidden" name="serviceId" value="${esc(v.serviceId)}">
        <button type="button" class="picker-toggle" data-action="toggle-service-list" aria-expanded="false" aria-controls="service-list"><span><strong id="service-name"></strong><small id="service-meta"></small></span>${ICON.down}</button>
        <div class="picker-list" id="service-list" role="listbox" hidden>${servicePickerHTML(v.serviceId)}</div>
        <p class="hint promo-hint" id="promo-hint" hidden></p>
      </div>
      <div class="group">
        <span class="label">Profesional</span>
        <input type="hidden" name="professionalId" value="${esc(v.professionalId)}">
        <div class="pro-grid" id="pro-grid"></div>
      </div>
      <input type="hidden" name="extras" value="${esc(JSON.stringify(initialExtras))}"><input type="hidden" name="activeLine" value="0">
      <div class="extra-list" id="extra-services"></div>
      <button type="button" class="btn btn-wash" data-action="add-service-line">+ Agregar otro servicio</button>
      <p class="hint chain-summary" id="chain-summary" hidden></p>
      <label class="field">Fecha <span class="sr-only">obligatoria</span><input name="date" type="date" value="${esc(v.date)}"></label>
      <div class="group">
        <div class="slot-head"><span class="label"><span id="slot-for">Hora</span> <span class="req">*</span></span><small>Tachado = ocupado · Gris = no entra · Rayado = no atiende</small></div>
        <input type="hidden" name="time" value="${esc(v.time)}">
        <div class="line-tabs" id="line-tabs" hidden></div>
        <div class="slot-grid" id="slot-grid"></div>
        <div class="slot-other"><span>Otra hora</span>${timePickerHTML({ id: 'other-time', label: 'Otra hora', placeholder: 'Elegir', minuteStep: 5 })}</div>
      </div>
      <p class="alert" id="appointment-error" role="alert" hidden></p>
      <div class="group">
        <span class="label">Recibido por</span>
        <input type="hidden" name="source" value="${esc(v.source)}">
        <div class="chip-row">${sources}</div>
      </div>
      <label class="field">Notas de este turno<input name="notes" type="text" maxlength="500" placeholder="Detalles específicos de esta cita" value="${esc(v.notes)}"></label>
      ${(() => {
    // Seña: al agendar o al editar. Si ya está pagada, solo se muestra.
    const paidEntry = editing?.depositEntryId ? financialEntries.find((item) => item.id === editing.depositEntryId) : null;
    if (paidEntry) return `<div class="group"><span class="label">Seña</span><p class="deposit-paid-note">✓ Pagada: ${esc(formatMoney(paidEntry.amount))}${paidEntry.depositPercent ? ` (${paidEntry.depositPercent}%)` : ''} · ${esc(paymentMethodLabels[paidEntry.paymentMethod] ?? '')} · ${esc(formatShortDate(paidEntry.date))}</p></div>`;
    const due = editing?.depositDue ?? null;
    const startPercent = preset.depositNow && !due ? appSettings.deposit.options[0] : (due?.percent ?? 0);
    const startWhen = preset.depositNow ? 'now' : (due ? 'later' : 'now');
    return `<div class="group" id="deposit-group">
        <span class="label">Seña</span>
        <input type="hidden" name="depositPercent" value="${startPercent}">
        <input type="hidden" name="depositMethod" value="${preset.depositNow ? 'transfer' : 'cash'}">
        <input type="hidden" name="depositWhen" value="${startWhen}">
        <div class="chip-row">${[[0, 'Sin seña'], ...appSettings.deposit.options.map((n) => [n, `${n}%`])].map(([value, label]) => `<button type="button" class="chip" data-deposit-pick="${value}" ${pressed(value === startPercent)}>${label}</button>`).join('')}</div>
        <div class="deposit-detail" id="deposit-detail" hidden>
          <label class="field">Monto de la seña<input name="depositAmount" type="text" inputmode="decimal" maxlength="10" placeholder="0" ${due ? `value="${esc(String(due.amount).replace('.', ','))}" data-manual="true"` : ''}><span class="hint" id="deposit-hint"></span></label>
          <span class="label">¿Ya la pagó?</span>
          <div class="chip-row"><button type="button" class="chip" data-deposit-when="now" ${pressed(startWhen === 'now')}>Sí, ya pagó</button><button type="button" class="chip" data-deposit-when="later" ${pressed(startWhen === 'later')}>La paga después</button></div>
          <div id="deposit-methods" ${startWhen === 'later' ? 'hidden' : ''}>
            <span class="label">¿Cómo la pagó?</span>
            <div class="chip-grid">${PICKABLE_METHODS.map((value) => `<button type="button" class="chip" data-deposit-method="${value}" ${pressed(value === (preset.depositNow ? 'transfer' : 'cash'))}>${esc(methodChipLabel(value))}</button>`).join('')}</div>
          </div>
        </div>
      </div>`;
  })()}
    </div>
    <div class="sheet-foot">
      <p class="foot-note">${editing ? 'Podés agregar o quitar servicios de esta cita. Queda confirmada al guardar.' : 'El turno queda confirmado al guardarlo.'}</p>
      <div class="sheet-foot-row"><button type="button" class="btn" data-action="close-sheet">Volver</button><button type="submit" class="btn btn-gold grow">${editing ? 'Guardar cambios' : 'Agendar y confirmar'}</button></div>
    </div>
  </form>`;
  openSheet('appointment-form', html, { size: 'tall', data: { editingId: editing?.id ?? null, groupIds: editing ? [editing.id, ...mates.map((item) => item.id)] : [] } });
  setupSignatures(sheet);
  lastAutoFilledPhone = '';
  refreshAppointmentForm();
}

function setHidden(form, name, value) {
  form.elements[name].value = value;
}

function showSheetError(form, message) {
  const box = form.querySelector('.alert[role="alert"]');
  if (!box) { showToast(message); return; }
  box.textContent = message;
  box.dataset.kind = 'submit';
  box.hidden = false;
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// Autocompletar la ficha al escribir el nombre (coincidencia exacta).
let lastAutoFilledPhone = '';

function fillClientProfileFromName() {
  const form = document.querySelector('#appointment-form');
  if (!form) return;
  const f = form.elements;
  const name = normalizeName(f.clientName.value);
  const feedback = form.querySelector('#client-profile-feedback');
  const matches = name ? clientProfiles.filter((profile) => normalizeName(profile.name) === name) : [];
  feedback.classList.remove('is-good');
  if (matches.length === 1) {
    const [profile] = matches;
    f.phone.value = profile.phone;
    f.allergies.value = profile.allergies ?? '';
    if (f.birthday) f.birthday.value = birthdayOf(profile);
    f.clientObservations.value = profile.observations ?? '';
    lastAutoFilledPhone = profile.phone;
    feedback.textContent = 'Clienta con ficha: datos completados.';
    feedback.classList.add('is-good');
    syncFichaToForm(form, profile);
    return;
  }
  if (matches.length > 1) {
    feedback.textContent = `Hay ${matches.length} clientas con ese nombre: elegila de la lista o escribí el teléfono.`;
    return;
  }
  if (lastAutoFilledPhone && f.phone.value === lastAutoFilledPhone) {
    f.phone.value = '';
    f.allergies.value = '';
    f.clientObservations.value = '';
    if (f.birthday) f.birthday.value = '';
    syncFichaToForm(form, null);
  }
  lastAutoFilledPhone = '';
  feedback.textContent = name ? 'Se creará una ficha nueva al guardar.' : 'Si ya tiene ficha, sus datos se completan solos.';
}

function fillClientProfileFromPhone() {
  const form = document.querySelector('#appointment-form');
  if (!form) return;
  const f = form.elements;
  const profile = findClientProfile(clientProfiles, f.phone.value);
  const feedback = form.querySelector('#client-profile-feedback');
  if (!profile) return;
  f.clientName.value = profile.name;
  f.allergies.value = profile.allergies ?? '';
    if (f.birthday) f.birthday.value = birthdayOf(profile);
  f.clientObservations.value = profile.observations ?? '';
  lastAutoFilledPhone = profile.phone;
  feedback.textContent = 'Clienta con ficha: datos completados.';
  feedback.classList.add('is-good');
  syncFichaToForm(form, profile);
}

let nameMatches = [];
function renderNameSuggestions(show = true) {
  const form = document.querySelector('#appointment-form');
  const list = form?.querySelector('#name-suggestions');
  if (!list) return;
  const input = form.elements.clientName;
  const query = normalizeName(input.value);
  nameMatches = query
    ? clientProfiles
      .filter((profile) => normalizeName(profile.name).includes(query) && normalizeName(profile.name) !== query)
      .sort((a, b) => (normalizeName(a.name).startsWith(query) ? 0 : 1) - (normalizeName(b.name).startsWith(query) ? 0 : 1) || a.name.localeCompare(b.name, 'es-UY'))
      .slice(0, 5)
    : [];
  const visible = show && nameMatches.length > 0;
  list.innerHTML = nameMatches.map((profile, index) => `<li class="suggest-option ${index === 0 ? 'is-active' : ''}" role="option" data-name-option="${esc(profileKey(profile))}"><span>${highlightMatch(profile.name, query)}</span><small>${esc(profile.phone || 'sin teléfono')}</small></li>`).join('');
  list.hidden = !visible;
  input.setAttribute('aria-expanded', String(visible));
}

function chooseProfileForForm(phoneKey) {
  const form = document.querySelector('#appointment-form');
  const profile = clientProfiles.find((item) => profileKey(item) === phoneKey);
  if (!form || !profile) return;
  const f = form.elements;
  f.clientName.value = profile.name;
  f.phone.value = profile.phone;
  f.allergies.value = profile.allergies ?? '';
    if (f.birthday) f.birthday.value = birthdayOf(profile);
  f.clientObservations.value = profile.observations ?? '';
  lastAutoFilledPhone = profile.phone;
  const feedback = form.querySelector('#client-profile-feedback');
  feedback.textContent = 'Clienta con ficha: datos completados.';
  feedback.classList.add('is-good');
  syncFichaToForm(form, profile);
  renderNameSuggestions(false);
}

// Clienta sin teléfono: se busca por nombre entre las que tampoco tienen teléfono; si no existe, se crea.
// Clave fija para una clienta sin teléfono, a partir de su nombre: así los dos celulares
// generan la misma y no se duplica.
function nameClientKey(name) {
  let hash = 2166136261;
  for (const char of normalizeName(name)) { hash ^= char.codePointAt(0); hash = Math.imul(hash, 16777619) >>> 0; }
  let digits = String(hash);
  let more = Math.imul(hash ^ 0x9e3779b9, 2654435761) >>> 0;
  digits += String(more);
  return `000${digits.replace(/\D/g, '')}`.padEnd(15, '0').slice(0, 15);
}

function upsertProfileWithoutPhone(values, { stableKey = false } = {}) {
  const name = String(values.clientName ?? values.name ?? '').trim().replace(/\s+/g, ' ');
  const existing = clientProfiles.find((item) => !normalizePhone(item.phone) && normalizeName(item.name) === normalizeName(name));
  const now = new Date().toISOString();
  const key = existing?.key || (stableKey ? nameClientKey(name) : newClientKey());
  const profile = {
    ...(existing ?? {}),
    id: existing?.id ?? `client-${key}`,
    key,
    name,
    phone: '',
    allergies: values.allergies !== undefined ? String(values.allergies).trim() : (existing?.allergies ?? ''),
    birthday: values.birthday !== undefined ? cleanBirthday(values.birthday) : (existing?.birthday ?? ''),
    observations: (values.clientObservations ?? values.observations) !== undefined ? String(values.clientObservations ?? values.observations).trim() : (existing?.observations ?? ''),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  clientProfiles = existing ? clientProfiles.map((item) => item.id === existing.id ? profile : item) : [...clientProfiles, profile];
  return profile;
}

// Toda persona con un turno agendado queda como clienta, aunque el turno venga de una versión
// vieja de la app o del otro celular. Respeta las clientas que se eliminaron a propósito.
function ensureClientsFromAppointments() {
  if (isProUser()) return false;
  let changed = false;
  const now = new Date().toISOString();
  for (const appointment of appointments) {
    const name = String(appointment.clientName ?? '').trim();
    if (!name || appointment.clientDeleted) continue;
    const phoneKey = normalizePhone(appointment.phone);
    if (phoneKey) {
      if (deletedClientPhones.has(phoneKey) || clientProfiles.some((profile) => normalizePhone(profile.phone) === phoneKey)) continue;
      clientProfiles = [...clientProfiles, { id: `client-${phoneKey}`, name, phone: appointment.phone, allergies: appointment.allergies ?? '', observations: '', createdAt: appointment.createdAt ?? now, updatedAt: now }];
      changed = true;
    } else if (!clientProfiles.some((profile) => normalizeName(profile.name) === normalizeName(name))) {
      upsertProfileWithoutPhone({ clientName: name }, { stableKey: true });
      changed = true;
    }
  }
  if (changed) saveClientProfiles();
  return changed;
}

function assertOptionalPhone(phone) {
  if (normalizePhone(phone)) assertValidPhone(phone);
}

function saveProfileFromForm(values, form = null) {
  let key;
  if (normalizePhone(values.phone)) {
    clientProfiles = upsertClientProfile(clientProfiles, values);
    forgetDeletedClient(values.phone);
    key = normalizePhone(values.phone);
  } else {
    // Sin teléfono: igual queda registrada como clienta (se la reconoce por el nombre).
    if (!String(values.clientName ?? '').trim()) return;
    // Si ya existe con ese nombre, se conserva cómo estaba escrito (mayúsculas incluidas).
    const same = clientProfiles.find((item) => !normalizePhone(item.phone) && normalizeName(item.name) === normalizeName(values.clientName));
    key = upsertProfileWithoutPhone(same ? { ...values, clientName: same.name } : values).key;
  }
  // Ficha estética marcada en el turno: queda guardada en la ficha de la clienta.
  for (const [typeId, type] of Object.entries(FICHA_TYPES)) {
    if (!form || values[type.radio] !== 'si') continue;
    const previous = clientProfiles.find((profile) => profileKey(profile) === key)?.[type.store] ?? null;
    const ficha = readFicha(typeId, form, previous);
    clientProfiles = clientProfiles.map((profile) => profileKey(profile) === key ? { ...profile, [type.store]: ficha } : profile);
  }
  saveClientProfiles();
}

function submitAppointmentForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  const editingId = sheetState?.editingId ?? null;
  try {
    if (!String(values.clientName ?? '').trim()) throw new Error('Escribí el nombre de la clienta.');
    assertOptionalPhone(values.phone);
    // Cumpleaños opcional: vacío no borra el que ya tenía la ficha.
    values.birthday = cleanBirthday(values.birthday) || undefined;
    if (!values.serviceId) throw new Error('Elegí un servicio.');
    if (!values.date) throw new Error('Elegí la fecha del turno.');
    if (!values.time) throw new Error('Elegí una hora para el turno.');
    if (editingId) {
      const original = appointments.find((item) => item.id === editingId);
      if (!original) throw new Error('El turno ya no existe.');
      const chain = formChain(values);
      const missingTime = chain.find((item) => !item.time);
      if (missingTime) throw new Error(`Elegí la hora del servicio ${missingTime.index + 1}.`);
      if (chain.some((item) => item.start + item.durationMin > 24 * 60)) throw new Error('Un servicio terminaría después de medianoche. Elegí una hora más temprana.');
      const clash = conflictFor(values);
      if (clash?.own || clash?.off || clash?.closed) throw new Error(liveConflictMessage(clash));
      const extras = parseExtras(values.extras);
      const editableIds = new Set(sheetState?.groupIds ?? [original.id]);
      const groupId = original.groupId || (chain.length > 1 ? (globalThis.crypto?.randomUUID?.() ?? `grupo-${Date.now()}`) : '');
      const now = new Date().toISOString();
      // Cada línea del formulario: la 1 es el turno que se editó; las demás, turnos de la cita o nuevos.
      const lines = chain.map((item, index) => {
        const existing = index === 0 ? original : appointments.find((appointment) => appointment.id === extras[index - 1]?.id && editableIds.has(appointment.id));
        const durationMin = index === 0 ? formDuration(item.serviceId)
          : (existing && existing.serviceId === item.serviceId && existing.durationMin ? normalizeDuration(existing.durationMin) : item.durationMin);
        const base = createAppointment({ ...values, serviceId: item.serviceId, professionalId: item.professionalId, time: item.time, durationMin, groupId },
          existing ? { id: existing.id, createdAt: existing.createdAt } : {});
        const keep = existing ? Object.fromEntries(['incomeId', 'paymentPending', 'depositEntryId', 'depositOutcome', 'depositDue', 'promoPair', 'paidByPromo'].filter((key) => existing[key]).map((key) => [key, existing[key]])) : {};
        return {
          ...base,
          ...keep,
          ...(!existing && original.depositEntryId ? { depositEntryId: original.depositEntryId } : {}),
          status: existing && existing.status !== 'pending' ? existing.status : 'confirmed',
          ...(existing ? { updatedAt: now } : {}),
        };
      });
      // Seña: si todavía no estaba pagada, se puede marcar como pagada, dejar pendiente o quitar.
      let editDeposit = null;
      if (!original.depositEntryId && form.querySelector('#deposit-group')) {
        const choice = depositFromForm(values, chain);
        const updated = applyDeposit(lines, choice);
        lines.splice(0, lines.length, ...updated);
        if (choice.kind === 'paid') editDeposit = choice.entry;
      }
      const keptIds = new Set(lines.map((item) => item.id));
      const removed = appointments.filter((item) => editableIds.has(item.id) && !keptIds.has(item.id));
      const pool = appointments.filter((item) => !editableIds.has(item.id));
      for (const line of lines) assertSlotFree(line, null, pool);
      const byId = new Map(lines.map((item) => [item.id, item]));
      appointments = [
        ...appointments.filter((item) => !removed.some((gone) => gone.id === item.id)).map((item) => byId.get(item.id) ?? item),
        ...lines.filter((item) => !appointments.some((existing) => existing.id === item.id)),
      ];
      // Si la cita quedó con un solo servicio, deja de ser una cita agrupada.
      const groupLeft = appointments.filter((item) => groupId && item.groupId === groupId && item.status !== 'cancelled');
      if (groupLeft.length === 1) appointments = appointments.map((item) => (item.id === groupLeft[0].id ? { ...item, groupId: '' } : item));
      if (editDeposit) {
        financialEntries = [...financialEntries, withPaymentFee(editDeposit, FEES)];
        saveFinancialEntries();
      }
      saveProfileFromForm(values, form);
      selectedDate = lines[0].date;
      saveAppointments();
      closeSheet();
      currentView = 'agenda';
      agendaMode = 'day';
      renderApp();
      const added = lines.filter((item) => !editableIds.has(item.id)).length;
      const parts = [];
      if (added) parts.push(`${added} ${added === 1 ? 'servicio agregado' : 'servicios agregados'}`);
      if (removed.length) parts.push(`${removed.length} ${removed.length === 1 ? 'servicio quitado' : 'servicios quitados'}`);
      if (editDeposit) {
        showToast(`Seña de ${formatMoney(editDeposit.amount)} registrada como pagada (${paymentMethodLabels[editDeposit.paymentMethod] ?? ''}).`);
        const firstId = lines[0].id;
        setTimeout(() => openDepositNoticeSheet(firstId), 80);
        return;
      }
      showToast(parts.length
        ? `Cita actualizada: ${parts.join(' y ')}. Queda confirmada.`
        : (original.date !== lines[0].date || original.time !== lines[0].time
          ? `Turno actualizado: ${capitalize(formatDayMonthLong(lines[0].date))}, ${lines[0].time} hs.`
          : 'Cambios guardados. El turno queda confirmado.'));
      return;
    }
    const chain = formChain(values);
    const missing = chain.find((item) => !item.time);
    if (missing) throw new Error(`Elegí la hora del servicio ${missing.index + 1}.`);
    if (chain.some((item) => item.start + item.durationMin > 24 * 60)) throw new Error('Un servicio terminaría después de medianoche. Elegí una hora más temprana.');
    const clash = conflictFor(values);
    if (clash?.own || clash?.off || clash?.closed) throw new Error(liveConflictMessage(clash));
    const end = Math.max(...chain.map((item) => item.start + item.durationMin));
    const groupId = chain.length > 1 ? (globalThis.crypto?.randomUUID?.() ?? `grupo-${Date.now()}`) : '';
    // Los turnos que se agendan desde la app quedan confirmados directamente.
    let created = chain.map((item) => setAppointmentStatus(createAppointment({
      ...values, serviceId: item.serviceId, professionalId: item.professionalId, time: item.time, durationMin: item.durationMin, groupId,
    }), 'confirmed'));
    for (const appointment of created) assertSlotFree(appointment);
    // Promo amigas: las dos amigas quedan vinculadas (promoPair = id del turno de la primera).
    const promoMain = !groupId && isPairPromo(created[0].serviceId) ? created[0] : null;
    if (promoMain) {
      const pairId = String(values.promoPair || '') || promoMain.id;
      created = created.map((appointment) => (appointment === promoMain ? { ...appointment, promoPair: pairId } : appointment));
    }
    // Seña (opcional): pagada entra hoy como ingreso y se descuenta al cobrar; pendiente queda anotada.
    const depositChoice = depositFromForm(values, chain);
    created = applyDeposit(created, depositChoice);
    const deposit = depositChoice.kind === 'paid' ? depositChoice.entry : null;
    appointments = [...appointments, ...created];
    if (deposit) {
      financialEntries = [...financialEntries, withPaymentFee(deposit, FEES)];
      saveFinancialEntries();
    }
    saveProfileFromForm(values, form);
    selectedDate = values.date;
    currentView = 'agenda';
    agendaMode = 'day';
    currentStatus = 'all';
    currentProfessional = 'all';
    currentClient = 'all';
    saveAppointments();
    closeSheet();
    renderApp();
    showToast(created.length > 1
      ? `Cita con ${created.length} servicios agendada y confirmada (${minutesToTime(Math.min(...chain.map((item) => item.start)))} a ${minutesToTime(end)})${deposit ? ` · seña de ${formatMoney(deposit.amount)} cobrada` : ''}.`
      : `Turno agendado y confirmado${deposit ? ` · seña de ${formatMoney(deposit.amount)} cobrada` : ''}.`);
    // Seña pagada: se ofrece mandarle a la clienta la confirmación con las condiciones.
    if (deposit && !(promoMain && !values.promoPair)) {
      const firstId = created[0].id;
      setTimeout(() => openDepositNoticeSheet(firstId), 80);
    }
    // Promo amigas: después de la primera, se abre para agendar a la segunda.
    if (promoMain && !values.promoPair) {
      const first = created.find((item) => item.promoPair);
      // Se abre apenas termina de cerrarse la hoja anterior.
      setTimeout(() => openAppointmentForm(null, { serviceId: first.serviceId, professionalId: first.professionalId, promoWith: { id: first.id, name: String(first.clientName).trim(), date: first.date, time: first.time } }), 80);
      showToast(`${String(first.clientName).trim()} quedó agendada. Ahora agendá a su amiga.`);
    }
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo guardar el turno.');
  }
}

// ---------- Hoja: cobro con descuento ----------
function selectedCharges(form) {
  return [...form.querySelectorAll('input[name="charge"]:checked')].map((box) => ({
    id: box.value,
    price: Math.round((parseAmountInput(form.querySelector(`[data-charge-price="${CSS.escape(box.value)}"]`)?.value) || 0) * 100) / 100,
  }));
}

function computeSale(values, items) {
  const subtotal = Math.round(items.reduce((sum, item) => sum + item.price, 0) * 100) / 100;
  const reason = values.discountReason || 'none';
  const type = values.discountType === 'amount' ? 'amount' : 'percent';
  const value = Math.max(0, parseAmountInput(values.discountValue) || 0);
  let discountAmount = 0;
  if (reason !== 'none' && value > 0 && subtotal > 0) {
    discountAmount = type === 'percent' ? subtotal * Math.min(value, 100) / 100 : Math.min(value, subtotal);
    discountAmount = Math.round(discountAmount * 100) / 100;
  }
  const note = String(values.discountNote ?? '').trim();
  const label = reason === 'none' ? '' : (note ? `${discountName(reason)} · ${note}` : discountName(reason));
  return { subtotal, reason, type, value, discountAmount, label, total: Math.round((subtotal - discountAmount) * 100) / 100 };
}

function updateDiscountUI() {
  const form = document.querySelector('#income-form');
  if (!form) return;
  const values = Object.fromEntries(new FormData(form).entries());
  const hasDiscount = values.discountReason !== 'none';
  form.querySelector('#discount-detail').hidden = !hasDiscount;
  form.querySelectorAll('[data-discount-pick]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.discountPick === values.discountReason)));
  form.querySelectorAll('[data-unit-pick]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.unitPick === values.discountType)));
  form.querySelectorAll('[data-pay-pick]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.payPick === values.paymentMethod)));
  form.querySelectorAll('.charge-row').forEach((row) => row.classList.toggle('is-off', !row.querySelector('input[name="charge"]').checked));
  const items = selectedCharges(form);
  const plan = planPayment(form, values, items);
  const { sale, gift, coupon } = plan;
  const count = items.length === 1 ? '1 servicio' : `${items.length} servicios`;
  const setStatus = (selector, text, kind) => {
    const box = form.querySelector(selector);
    if (!box) return;
    box.hidden = !text;
    box.className = `gift-status ${kind ? `is-${kind}` : ''}`;
    box.textContent = text || '';
  };
  // Gift card
  if (!gift.code) setStatus('#gift-status', '');
  else if (!gift.card) setStatus('#gift-status', 'No encontramos una gift card con ese código.', 'bad');
  else if (gift.expired) setStatus('#gift-status', `La gift card ${gift.card.code} venció el ${formatPlainDate(prepaidExpiry(gift.card))}. Ya no se puede usar.`, 'bad');
  else if (isSessionCard(gift.card)) {
    const left = giftLeft(gift.card);
    const name = getService(gift.card.items[0]?.serviceId)?.name ?? 'su servicio';
    if (left <= 0) setStatus('#gift-status', `${gift.card.code} ya usó todas sus sesiones.`, 'bad');
    else if (!plan.giftSessions.size) setStatus('#gift-status', `Esta gift card es de ${name}: no sirve para ${items.length > 1 ? 'estos servicios' : 'este servicio'}.`, 'bad');
    else setStatus('#gift-status', `${name}: usa ${plan.giftSessions.size} ${sessionsWord(plan.giftSessions.size)}, le ${left - plan.giftSessions.size === 1 ? 'queda' : 'quedan'} ${left - plan.giftSessions.size}.`, 'ok');
  }
  else if (gift.balance <= 0) setStatus('#gift-status', `${gift.card.code} ya no tiene saldo.`, 'bad');
  else setStatus('#gift-status', `Saldo ${formatMoney(gift.balance)} → se usan ${formatMoney(plan.giftUse)}${gift.balance - plan.giftUse > 0.004 ? `, le quedan ${formatMoney(gift.balance - plan.giftUse)}` : ''}`, 'ok');
  // Cuponera
  if (!coupon.code) setStatus('#coupon-status', '');
  else if (!coupon.coupon) setStatus('#coupon-status', 'No encontramos una cuponera con ese código.', 'bad');
  else if (coupon.expired) setStatus('#coupon-status', `La cuponera ${coupon.coupon.code} venció el ${formatPlainDate(prepaidExpiry(coupon.coupon))}. Ya no se puede usar.`, 'bad');
  else if (!plan.coverage.size) setStatus('#coupon-status', `La cuponera ${coupon.coupon.code} no tiene sesiones de ${items.length > 1 ? 'estos servicios' : 'este servicio'}.`, 'bad');
  else {
    const left = new Map(couponRemaining(coupon.coupon, financialEntries).map((item) => [item.serviceId, item.left]));
    const used = new Map();
    for (const serviceId of plan.coverage.values()) used.set(serviceId, (used.get(serviceId) ?? 0) + 1);
    setStatus('#coupon-status', [...used.entries()].map(([serviceId, n]) => `${getService(serviceId)?.name ?? 'Servicio'}: usa ${n} ${n === 1 ? 'sesión' : 'sesiones'}, le ${left.get(serviceId) - n === 1 ? 'queda' : 'quedan'} ${left.get(serviceId) - n}`).join(' · '), 'ok');
  }
  // Seña
  setStatus('#deposit-status', plan.depositUse > 0 ? `Ya pagó una seña de ${formatMoney(plan.depositTotal)}${plan.deposits[0] ? ` el ${formatShortDate(plan.deposits[0].date)}` : ''}: se descuenta del total.` : '', 'ok');
  const prepaid = plan.couponUse + plan.giftSessionUse + plan.depositUse + plan.giftUse;
  form.querySelector('#pay-methods').hidden = (prepaid > 0 && plan.rest <= 0) || (plan.sale.total <= 0 && plan.sale.discountAmount > 0);
  form.querySelector('#pay-label').textContent = prepaid > 0 ? `Resto (${formatMoney(plan.rest)}) con` : 'Forma de pago';
  const parts = [`${count} · ${formatMoney(sale.subtotal)}`];
  if (sale.discountAmount > 0) parts.push(`${sale.label} −${formatMoney(sale.discountAmount)}`);
  if (plan.couponUse > 0) parts.push(`${plan.coupon?.coupon?.promo ? 'Promoción' : 'Cuponera'} −${formatMoney(plan.couponUse)}`);
  if (plan.giftSessionUse > 0) parts.push(`Gift card (sesiones) −${formatMoney(plan.giftSessionUse)}`);
  if (plan.depositUse > 0) parts.push(`Seña −${formatMoney(plan.depositUse)}`);
  if (plan.giftUse > 0) parts.push(`Gift card −${formatMoney(plan.giftUse)}`);
  form.querySelector('#income-breakdown').textContent = parts.join(' · ');
  form.querySelector('#income-total').textContent = formatMoney(prepaid > 0 ? plan.rest : sale.total);
  // Comisión del medio de pago: la clienta paga el total; a la caja entra el total menos la comisión.
  const feeNote = form.querySelector('#income-fee');
  const charged = prepaid > 0 ? plan.rest : sale.total;
  const feePercent = FEES[values.paymentMethod] || 0;
  if (feeNote) {
    feeNote.hidden = !(feePercent > 0 && charged > 0);
    if (!feeNote.hidden) {
      const fee = Number((charged * feePercent / 100).toFixed(2));
      feeNote.textContent = `La clienta paga ${formatMoney(charged)} (así sale en su comprobante). Comisión ${paymentMethodLabels[values.paymentMethod]} ${String(feePercent).replace(".", ",")} %: −${formatMoney(fee)} · entran ${formatMoney(charged - fee)} a la caja.`;
    }
  }
  const kinds = [[plan.couponUse, 'Pagado con cuponera'], [plan.depositUse, 'Pagado con la seña'], [plan.giftUse + plan.giftSessionUse, 'Pagado con gift card']].filter(([value]) => value > 0);
  form.querySelector('#income-total-label').textContent = prepaid > 0 ? (plan.rest > 0 ? 'Resto a cobrar' : (kinds.length === 1 ? kinds[0][1] : 'Ya está pagado'))
    : (sale.total <= 0 && sale.discountAmount > 0 ? 'Sin cargo · descuento del 100 %' : 'Total a cobrar');
  const laterIds = items.filter((item) => appointments.find((a) => a.id === item.id)?.status === 'confirmed');
  form.querySelector('[data-action="pay-later"]').hidden = laterIds.length === 0;
}

// Cuponera escrita en el cobro.
function couponForForm(form) {
  const code = String(form.elements.couponCode?.value ?? '').trim();
  if (!code) return { code: '', coupon: null, expired: false };
  const key = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const coupon = coupons.find((item) => !item.cancelled && String(item.code).toUpperCase() === key) ?? null;
  return { code, coupon, expired: Boolean(coupon && isPrepaidExpired(coupon, today)) };
}

// Qué servicios marcados cubre la cuponera (una sesión por servicio, mientras queden).
function couponCoverage(coupon, items, skip = new Map()) {
  const covered = new Map();
  if (!coupon) return covered;
  const left = new Map(couponRemaining(coupon, financialEntries).map((item) => [item.serviceId, item.left]));
  for (const item of items) {
    if (skip.has(item.id)) continue;
    const serviceId = appointments.find((appointment) => appointment.id === item.id)?.serviceId;
    if ((left.get(serviceId) ?? 0) > 0) { covered.set(item.id, serviceId); left.set(serviceId, left.get(serviceId) - 1); }
  }
  return covered;
}

function usedDepositIds() {
  return new Set(financialEntries.filter((entry) => entry.type === 'income').flatMap((entry) => entry.depositEntryIds ?? []));
}

// Señas cobradas al agendar estos turnos que todavía no se descontaron.
function depositsForItems(items) {
  const ids = new Set(items.map((item) => item.id));
  const used = usedDepositIds();
  const found = new Map();
  for (const appointment of appointments) {
    if (!ids.has(appointment.id) || !appointment.depositEntryId || used.has(appointment.depositEntryId) || appointment.depositOutcome) continue;
    const entry = financialEntries.find((item) => item.id === appointment.depositEntryId);
    if (entry) found.set(entry.id, entry);
  }
  return [...found.values()];
}

// Cómo se paga el cobro: primero la cuponera, después la seña, la gift card y el resto con dinero.
function planPayment(form, values, items) {
  const sale = computeSale(values, items);
  let assigned = 0;
  // El descuento se reparte en proporción al precio de cada servicio.
  let shares = items.map((item, index) => {
    const amount = index === items.length - 1
      ? Math.round((sale.total - assigned) * 100) / 100
      : Math.round((item.price / (sale.subtotal || 1)) * sale.total * 100) / 100;
    assigned += amount;
    // Con descuento del 100 % cada servicio queda en $ 0 (sin cargo).
    return { ...item, amount: sale.total <= 0 ? 0 : Math.max(0.01, amount) };
  });
  const coupon = couponForForm(form);
  const coverage = coupon.coupon && !coupon.expired ? couponCoverage(coupon.coupon, items) : new Map();
  const gift = giftForForm(form);
  // Gift card de sesiones: cubre una sesión de cada servicio igual al suyo (como una cuponera).
  const giftSessions = gift.card && !gift.expired && isSessionCard(gift.card) ? couponCoverage(gift.card, items, coverage) : new Map();
  const source = (card, label) => ({ couponId: card.id, couponCode: card.code, couponLabel: label });
  shares = shares.map((share) => {
    if (coverage.has(share.id)) return { ...share, couponAmount: share.amount, couponServiceId: coverage.get(share.id), ...source(coupon.coupon, 'Cuponera'), ...(coupon.coupon.promo ? { couponPromo: true } : {}) };
    if (giftSessions.has(share.id)) return { ...share, couponAmount: share.amount, couponServiceId: giftSessions.get(share.id), ...source(gift.card, 'Gift card') };
    return share;
  });
  const couponUse = Math.round(shares.filter((share) => share.couponLabel === 'Cuponera').reduce((sum, share) => sum + Number(share.couponAmount || 0), 0) * 100) / 100;
  const giftSessionUse = Math.round(shares.filter((share) => share.couponLabel === 'Gift card').reduce((sum, share) => sum + Number(share.couponAmount || 0), 0) * 100) / 100;
  const deposits = depositsForItems(items);
  const depositTotal = deposits.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
  const prepaidSessions = couponUse + giftSessionUse;
  const depositUse = Math.min(depositTotal, Math.max(0, sale.total - prepaidSessions));
  shares = splitGiftCardPayment(shares, depositUse, 'depositAmount');
  const giftUse = gift.card && !gift.expired && !isSessionCard(gift.card) ? Math.min(gift.balance, Math.max(0, sale.total - couponUse - depositUse)) : 0;
  shares = splitGiftCardPayment(shares, giftUse);
  const rest = Math.max(0, Math.round((sale.total - prepaidSessions - depositUse - giftUse) * 100) / 100);
  return { sale, shares, coupon, coverage, couponUse, giftSessions, giftSessionUse, deposits, depositTotal, depositUse, gift, giftUse, rest };
}

// Cuponera vigente de la clienta con sesiones para alguno de estos turnos (para completarla sola).
function clientCouponFor(items) {
  const first = items[0];
  if (!first) return null;
  const key = clientKeyOf(first);
  const serviceIds = new Set(items.map((item) => item.serviceId));
  return coupons.find((coupon) => !coupon.cancelled && !isPrepaidExpired(coupon, today)
    && clientKeyOf({ phone: coupon.recipientPhone, clientName: coupon.recipientName }) === key
    && couponRemaining(coupon, financialEntries).some((item) => item.left > 0 && serviceIds.has(item.serviceId))) ?? null;
}

// Turnos de la misma clienta que se pueden cobrar juntos: este, los de la misma cita y los que quedaron por cobrar.
function chargeCandidates(id) {
  const base = appointments.find((item) => item.id === id);
  if (!base) return [];
  const key = clientKeyOf(base);
  const charged = new Set(financialEntries.filter((entry) => entry.type === 'income').map((entry) => entry.appointmentId));
  return enrichAppointments(appointments.filter((item) => !charged.has(item.id) && clientKeyOf(item) === key
    && (item.id === id || isUnpaid(item) || (base.groupId && item.groupId === base.groupId && item.status === 'confirmed'))))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

function openIncomeSheet(id) {
  const appointment = appointments.find((item) => item.id === id);
  if (!appointment || !(appointment.status === 'confirmed' || isUnpaid(appointment))) return;
  if (financialEntries.some((entry) => entry.type === 'income' && entry.appointmentId === id)) {
    showToast('Este turno ya tiene un ingreso registrado.');
    return;
  }
  const items = chargeCandidates(id);
  const info = enrichAppointments([appointment])[0];
  const rows = items.map((item) => `<label class="charge-row">
      <input type="checkbox" name="charge" value="${esc(item.id)}" checked>
      <span class="charge-main"><strong>${esc(item.serviceName)}</strong><small>${esc(`${formatShortDate(item.date)} · ${item.time} · ${item.professionalName}`)}${isUnpaid(item) ? ' · <b class="owed">por cobrar</b>' : ''}</small></span>
      <span class="charge-price"><span>$</span><input type="text" inputmode="decimal" maxlength="12" data-charge-price="${esc(item.id)}" value="${esc(String(appointmentChargePrice(item) || '').replace('.', ','))}" aria-label="Precio de ${esc(item.serviceName)}"></span>
    </label>`).join('');
  let bdayGift = activeBirthdayGift(profileForAppointment(appointment));
  // Si el regalo es un servicio, solo aparece cuando se le cobra ese servicio.
  if (bdayGift?.type === 'service' && !items.some((item) => item.serviceId === bdayGift.serviceId)) bdayGift = null;
  const bdayLabel = bdayGift?.type === 'service' ? `🎂 Regalo: ${bdayGift.serviceName || birthdayGiftLabel(bdayGift)}` : `🎂 Cumpleaños ${bdayGift?.percent}%`;
  const discounts = [['none', 'Sin descuento'], ...(bdayGift ? [['cumple', bdayLabel]] : []), ...getDiscounts().map((item) => [item.id, item.name]), ['other', 'Otro']].map(([value, label]) => `<button type="button" class="chip" data-discount-pick="${esc(value)}" ${pressed(value === 'none')}>${esc(label)}</button>`).join('');
  const pays = payChips('cash');
  const owed = items.filter(isUnpaid).length;
  const html = `<form id="income-form" novalidate autocomplete="off">
    ${sheetHead(owed ? 'Pago de servicios' : 'Servicio realizado', 'Registrar cobro', esc(info.clientName))}
    <div class="sheet-scroll">
      <input type="hidden" name="discountReason" value="none">
      <input type="hidden" name="discountType" value="percent">
      <input type="hidden" name="paymentMethod" value="cash">
      <div class="group"><span class="label">Servicios a cobrar</span>
        <div class="charge-list">${rows}</div>
        <span class="hint">${items.length > 1 ? 'Desmarcá lo que no paga hoy. ' : ''}El precio viene del catálogo; se puede cambiar.</span>
      </div>
      ${promoPayHTML(items)}
      <div class="group"><span class="label">Descuento</span><div class="chips">${discounts}</div><span class="hint">El valor se puede ajustar acá; los descuentos se editan en Servicios → Descuentos.</span></div>
      <div class="group" id="discount-detail" hidden>
        <div class="discount-value">
          <input class="input" name="discountValue" type="text" inputmode="decimal" maxlength="10" placeholder="Valor" aria-label="Valor del descuento">
          <div class="unit-toggle" role="group" aria-label="Tipo de descuento"><button type="button" data-unit-pick="percent" aria-pressed="true">%</button><button type="button" data-unit-pick="amount" aria-pressed="false">$</button></div>
        </div>
        <input class="input" name="discountNote" type="text" maxlength="40" placeholder="Detalle (opcional), ej. Día de la Madre" aria-label="Detalle del descuento">
      </div>
      <p class="gift-status" id="deposit-status" hidden></p>
      <div class="group gift-pay"><span class="label">${ICON.ticket}Pagar con cuponera <span class="optional">(opcional)</span></span>
        <input class="input gift-code" name="couponCode" type="text" maxlength="12" autocapitalize="characters" spellcheck="false" placeholder="Código de la cuponera" aria-label="Código de la cuponera" value="${esc(clientCouponFor(items)?.code ?? '')}">
        <p class="gift-status" id="coupon-status" hidden></p>
      </div>
      <div class="group gift-pay"><span class="label">${ICON.gift}Pagar con gift card <span class="optional">(opcional)</span></span>
        <input class="input gift-code" name="giftCode" type="text" maxlength="12" autocapitalize="characters" spellcheck="false" placeholder="Código de 5 letras y números" aria-label="Código de la gift card">
        <p class="gift-status" id="gift-status" hidden></p>
      </div>
      <div class="group" id="pay-methods"><span class="label" id="pay-label">Forma de pago</span><div class="chip-grid">${pays}</div></div>
      <p class="alert" role="alert" hidden></p>
      <button type="button" class="btn btn-wash" data-action="pay-later">Finalizar sin cobrar · paga después</button>
    </div>
    <div class="sheet-foot">
      <p class="breakdown" id="income-breakdown"></p>
      <div class="total-row"><span id="income-total-label">Total a cobrar</span><strong id="income-total" aria-live="polite"></strong></div>
      <p class="fee-note" id="income-fee" hidden></p>
      <div class="sheet-foot-row"><button type="button" class="btn" data-action="close-sheet">Volver</button><button type="submit" class="btn btn-gold grow">Registrar cobro</button></div>
    </div>
  </form>`;
  openSheet('income', html, { size: items.length > 1 ? 'tall' : '', data: { id } });
  updateDiscountUI();
  // Regalo de cumpleaños vigente: ya queda elegido (se puede sacar).
  if (bdayGift) document.querySelector('#income-form [data-discount-pick="cumple"]')?.click();
}

// Forma de pago que figura en cada servicio: la del dinero, o la del pago anticipado si lo cubrió entero.
function sharePaymentMethod(share, money) {
  const prepaid = Number(share.couponAmount || 0) + Number(share.depositAmount || 0) + Number(share.giftCardAmount || 0);
  if (prepaid < share.amount - 0.004) return money;
  if (share.couponAmount >= share.amount) return share.couponLabel === 'Gift card' ? 'giftcard' : 'cuponera';
  if (share.giftCardAmount > 0) return 'giftcard';
  return 'sena';
}

function submitIncomeForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const items = selectedCharges(form);
    if (!items.length) throw new Error('Marcá al menos un servicio para cobrar.');
    const stampProfile = profileForAppointment(appointments.find((item) => item.id === items[0].id));
    const stampsBefore = stampProfile ? loyaltyFor(stampProfile).current : null;
    if (items.some((item) => !(item.price > 0))) throw new Error('Cada servicio marcado necesita un precio mayor a $ 0.');
    const plan = planPayment(form, values, items);
    const { sale, gift, coupon } = plan;
    const freeOfCharge = sale.total <= 0 && sale.discountAmount > 0 && sale.discountAmount >= sale.subtotal;
    if (sale.total <= 0 && !freeOfCharge) throw new Error('El total no puede ser $ 0. Revisá los precios o el descuento.');
    if (gift.code && !gift.card) throw new Error('El código de gift card no existe. Revisalo o borralo para cobrar sin gift card.');
    if (gift.expired) throw new Error(`La gift card ${gift.card.code} venció el ${formatPlainDate(prepaidExpiry(gift.card))}. Ya no se puede usar: borrá el código para cobrar sin ella.`);
    if (gift.card && isSessionCard(gift.card)) {
      if (giftLeft(gift.card) <= 0) throw new Error(`La gift card ${gift.card.code} ya usó todas sus sesiones.`);
      if (!plan.giftSessions.size) throw new Error(`La gift card ${gift.card.code} es de ${getService(gift.card.items[0]?.serviceId)?.name ?? 'otro servicio'}: no sirve para ${items.length > 1 ? 'estos servicios' : 'este servicio'}. Borrá el código para cobrar sin ella.`);
    } else if (gift.card && gift.balance <= 0) throw new Error(`La gift card ${gift.card.code} ya no tiene saldo.`);
    if (coupon.code && !coupon.coupon) throw new Error('El código de cuponera no existe. Revisalo o borralo para cobrar sin cuponera.');
    if (coupon.expired) throw new Error(`La cuponera ${coupon.coupon.code} venció el ${formatPlainDate(prepaidExpiry(coupon.coupon))}. Ya no se puede usar: borrá el código para cobrar sin ella.`);
    if (coupon.coupon && !plan.coverage.size) throw new Error(`La cuponera ${coupon.coupon.code} no tiene sesiones de ${items.length > 1 ? 'estos servicios' : 'este servicio'}. Borrá el código para cobrar sin ella.`);
    const giftUse = plan.giftUse;
    const paymentGroup = items.length > 1 ? (globalThis.crypto?.randomUUID?.() ?? `pago-${Date.now()}`) : '';
    const shares = plan.shares;
    const paid = plan.shares;
    const prepaid = plan.couponUse + plan.giftSessionUse + plan.depositUse + plan.giftUse;
    const depositIds = plan.deposits.map((entry) => entry.id);
    let nextAppointments = appointments;
    let nextEntries = financialEntries;
    for (const share of paid) {
      const appointment = nextAppointments.find((item) => item.id === share.id);
      const enriched = enrichAppointments([appointment])[0];
      const result = completeServiceSale(nextAppointments, nextEntries, share.id, {
        date: today,
        amount: share.amount,
        allowZero: freeOfCharge,
        paymentMethod: freeOfCharge ? 'cash' : sharePaymentMethod(share, values.paymentMethod),
        serviceName: enriched.serviceName,
        clientName: enriched.clientName,
      });
      const discountAmount = Math.round((share.price - share.amount) * 100) / 100;
      const extra = {
        subtotal: share.price,
        ...(share.giftCardAmount > 0 ? { giftCardId: gift.card.id, giftCardCode: gift.card.code, giftCardAmount: share.giftCardAmount } : {}),
        ...(share.couponAmount > 0 ? { couponId: share.couponId, couponCode: share.couponCode, couponLabel: share.couponLabel, couponServiceId: share.couponServiceId, couponAmount: share.couponAmount, ...(share.couponPromo ? { couponPromo: true } : {}) } : {}),
        ...(share.depositAmount > 0 ? { depositAmount: share.depositAmount, depositEntryIds: depositIds } : {}),
        ...(prepaid > 0 ? { restMethod: values.paymentMethod } : {}),
        ...(paymentGroup ? { paymentGroup, groupSize: shares.length } : {}),
        ...(values.promoItem && share.id === values.promoItem ? { promoSplit: values.promoMode === 'split' } : {}),
        ...(freeOfCharge ? { freeOfCharge: true } : {}),
        ...(sale.discountAmount > 0 ? {
          discountReason: sale.reason,
          discountLabel: sale.label,
          discountType: sale.type,
          discountValue: sale.value,
          discountAmount: Math.max(0, discountAmount),
        } : {}),
      };
      nextAppointments = result.appointments;
      nextEntries = result.financialEntries.map((entry) => entry.id === result.income.id ? { ...entry, ...extra } : entry);
    }
    appointments = nextAppointments;
    const previousIds = new Set(financialEntries.map((item) => item.id));
    financialEntries = nextEntries.map((item) => (previousIds.has(item.id) ? item : withPaymentFee(item, FEES)));
    financeAnchor = today;
    financeTypeFilter = 'all';
    saveAppointments();
    saveFinancialEntries();
    renderApp();
    const left = gift.card ? giftCardBalance(gift.card, financialEntries) : 0;
    const detail = [
      plan.couponUse > 0 ? `cuponera ${formatMoney(plan.couponUse)}` : '',
      plan.giftSessionUse > 0 ? `gift card ${plan.giftSessions.size} ${sessionsWord(plan.giftSessions.size)}` : '',
      plan.depositUse > 0 ? `seña ${formatMoney(plan.depositUse)}` : '',
      giftUse > 0 ? `gift card ${formatMoney(giftUse)}` : '',
      prepaid > 0 && plan.rest > 0.004 ? `resto ${formatMoney(plan.rest)}` : '',
    ].filter(Boolean).join(' + ');
    if (sale.reason === 'cumple' && sale.discountAmount > 0) markBirthdayGiftUsed(stampProfile ?? profileForAppointment(appointments.find((item) => item.id === items[0].id)));
    let stampNote = '';
    if (stampProfile && stampsBefore !== null) {
      const after = loyaltyFor(clientProfiles.find((item) => profileKey(item) === profileKey(stampProfile)) ?? stampProfile);
      if (after.current > stampsBefore) stampNote = after.ready ? ' ⭐ ¡Completó la tarjeta de sellos! Ya puede recibir su premio.' : ` ⭐ Sello ${after.current} de ${loyaltySize()}.`;
    }
    showToast((prepaid > 0
      ? `Cobro registrado: ${formatMoney(sale.total)} (${detail}).${giftUse > 0 ? ` Saldo de la gift card: ${formatMoney(left)}.` : ''}${plan.giftSessionUse > 0 ? ` A la gift card le ${giftLeft(gift.card) === 1 ? 'queda' : 'quedan'} ${giftValueText(gift.card)}.` : ''}`
      : `Cobro registrado: ${formatMoney(sale.total)}${shares.length > 1 ? ` (${shares.length} servicios)` : ''}.`) + stampNote);
    openReceiptSheet(shares[0].id);
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo registrar el ingreso.');
  }
}

// Bytes a base64 (para pasarle archivos al celular: el PDF del comprobante).
function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

// ---------- Textos de los mensajes de WhatsApp (se cambian en Ajustes) ----------
// Cada texto tiene datos que se completan solos, escritos entre llaves: {nombre}, {fecha}…
// Si un dato no corresponde (ej. no pagó seña), esa parte queda vacía y se acomodan los renglones.
const MESSAGE_DEFS = {
  reminder: {
    title: 'Recordatorio de turno',
    hint: 'El que se manda con "Recordar por WhatsApp" desde el turno.',
    vars: { nombre: ['Nombre de la clienta', 'Lucía'], local: ['Nombre del local', 'Spazio Relax'], fecha: ['Día del turno', 'Lunes, 30 de noviembre'], hora: ['Hora', '15:00'], servicio: ['Servicio', 'Manicura rusa'], con_profesional: ['" con …" (quién la atiende)', ' con Yamila'] },
    text: '¡Hola {nombre}! 👋 Te recordamos tu turno en {local}:\n\n📅 {fecha}\n⏰ {hora} hs\n💆 {servicio}{con_profesional}\n\nSi necesitás cambiar o cancelar, avisanos por este medio. ¡Te esperamos! 😊',
  },
  deposit: {
    title: 'Condiciones de la seña',
    hint: 'El que se manda cuando la clienta paga la seña.',
    vars: { nombre: ['Nombre de la clienta', 'Lucía'], local: ['Nombre del local', 'Spazio Relax'], fecha: ['Día del turno', 'Lunes, 30 de noviembre'], hora: ['Hora', '15:00'], servicios: ['Servicios (uno por renglón)', '💆 Manicura rusa (con Yamila)'], seña_recibida: ['"Recibimos tu seña de $…"', '💳 Recibimos tu seña de $ 500. ¡Gracias!'], tolerancia: ['Minutos de tolerancia', '15'], direccion: ['Dirección del local', 'Comercio 2509, Montevideo'] },
    text: '¡Hola {nombre}! 🌸 Tu turno en {local} quedó confirmado:\n\n📅 {fecha}\n⏰ {hora} hs\n{servicios}\n{seña_recibida}\n\nTe recordamos:\n• La seña *no es reembolsable*.\n• Tenemos una *tolerancia de {tolerancia} minutos*. Pasado ese tiempo no podremos atenderte.\n\n📍 {local} · {direccion}\n\n¡Te esperamos! ✨',
  },
  birthday: {
    title: 'Saludo de cumpleaños',
    hint: 'El que se manda con "Saludar" el día del cumpleaños.',
    vars: { nombre: ['Nombre de la clienta', 'Lucía'], local: ['Nombre del local', 'Spazio Relax'], regalo: ['La frase del regalo (descuento o servicio, si hay)', 'Para festejarlo te regalamos un *10% de descuento* en tu próximo servicio, válido hasta el 29 de diciembre. 🎁'], descuento: ['% de descuento (si el regalo es un descuento)', '10'], servicio_regalo: ['Servicio de regalo (si el regalo es un servicio)', 'Esmaltado semipermanente'], vence: ['Hasta cuándo vale', '29 de diciembre'], direccion: ['Dirección del local', 'Comercio 2509, Montevideo'] },
    text: '¡Feliz cumpleaños, {nombre}! 🎂🌸\n\nTodo el equipo de {local} te desea un día hermoso.\n\n{regalo}\n\n¡Te esperamos para mimarte! ✨\n📍 {direccion}',
  },
  nudge: {
    title: '"Hace mucho que no venís"',
    hint: 'El que se manda con "Avisar" a las clientas que hace tiempo no vienen.',
    vars: { nombre: ['Nombre de la clienta', 'Lucía'], local: ['Nombre del local', 'Spazio Relax'], ultimo_servicio: ['"Tu último servicio fue …"', 'Tu último servicio fue *Esmaltado semipermanente*.'], sellos: ['Cómo va su tarjeta de sellos', 'Recordá que llevás *4 de 10* sellos en tu tarjeta 🎁'] },
    text: '¡Hola {nombre}! 🌸\n\nHace un tiempito que no te vemos por {local} y te extrañamos 💖\nYa es hora de un retoque ✨\n{ultimo_servicio}\n\n¿Te reservamos un turno? Respondé este mensaje y te agendamos 💅\n\n{sellos}\n\nGracias por elegirnos, te esperamos!!',
  },
};

function messageTemplate(key) {
  return appSettings?.messages?.[key] || MESSAGE_DEFS[key].text;
}

function fillMessage(template, vars) {
  return template
    .replace(/\{([a-zñ_]+)\}/gi, (match, name) => (Object.prototype.hasOwnProperty.call(vars, name.toLowerCase()) ? String(vars[name.toLowerCase()] ?? '') : match))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/ +([!?.,])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function renderMessage(key, vars) {
  return fillMessage(messageTemplate(key), { local: BUSINESS_NAME, direccion: businessAddress(), ...vars });
}

function sampleMessage(key, template) {
  const vars = Object.fromEntries(Object.entries(MESSAGE_DEFS[key].vars).map(([name, [, sample]]) => [name, sample]));
  return fillMessage(template, vars);
}

// ---------- Cumpleaños de las clientas ----------
// La fecha sale de la ficha de la clienta (o de su ficha cosmetológica). El día del cumpleaños la app
// avisa y arma el saludo por WhatsApp; si en Ajustes hay descuento, queda como regalo para el próximo cobro.
function cleanBirthday(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text > today || text < '1900-01-01') throw new Error('Revisá la fecha de cumpleaños.');
  return text;
}

function birthdayOf(profile) {
  const value = profile?.birthday || profile?.fichaCosmetologica?.nacimiento || '';
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
}

function isBirthdayOn(profile, dateKey) {
  const birth = birthdayOf(profile);
  if (!birth) return false;
  let mmdd = birth.slice(5);
  const year = Number(dateKey.slice(0, 4));
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  if (mmdd === '02-29' && !leap) mmdd = '02-28';
  return mmdd === dateKey.slice(5);
}

function birthdaysOn(dateKey) {
  return clientProfiles.filter((profile) => isBirthdayOn(profile, dateKey))
    .sort((a, b) => a.name.localeCompare(b.name, 'es-UY'));
}

function birthdayAge(profile, dateKey) {
  const birth = birthdayOf(profile);
  const age = Number(dateKey.slice(0, 4)) - Number(birth.slice(0, 4));
  return age > 0 && age < 110 ? age : null;
}

// Regalo vigente (mandado y sin usar, dentro del plazo): un % de descuento o un servicio de regalo.
function activeBirthdayGift(profile, dateKey = today) {
  const gift = profile?.birthdayGift;
  if (!gift || gift.usedAt) return null;
  const valid = gift.type === 'service' ? Boolean(gift.serviceId) : gift.percent > 0;
  return valid && dateKey <= gift.until ? gift : null;
}

// Regalo configurado en Ajustes (o el que se le mandó a la clienta).
function birthdayGiftLabel(gift = null) {
  const g = gift ?? appSettings.birthday;
  if ((g.type ?? 'percent') === 'service') return getService(g.serviceId)?.name ?? g.serviceName ?? 'un servicio';
  return `${g.percent}% de descuento`;
}

function birthdayHasGift() {
  return appSettings.birthday.type === 'percent' ? appSettings.birthday.percent > 0 : appSettings.birthday.type === 'service' && Boolean(getService(appSettings.birthday.serviceId));
}

function birthdayGreetedThisYear(profile) {
  return profile?.birthdayGift?.year === Number(today.slice(0, 4));
}

function birthdayMessage(profile, until) {
  const { type, percent } = appSettings.birthday;
  const service = type === 'service' ? getService(appSettings.birthday.serviceId)?.name : '';
  const regalo = !birthdayHasGift() ? ''
    : type === 'service'
      ? `Para festejarlo te regalamos *${service}* 🎁, válido hasta el ${formatPlainDate(until)}. ¡Reservá tu turno cuando quieras!`
      : `Para festejarlo te regalamos un *${percent}% de descuento* en tu próximo servicio, válido hasta el ${formatPlainDate(until)}. 🎁`;
  return renderMessage('birthday', {
    nombre: firstName(profile.name), regalo,
    descuento: type === 'percent' ? String(percent) : '', servicio_regalo: service || '', vence: formatPlainDate(until),
  });
}

function sendBirthdayGreeting(key) {
  const profile = clientProfiles.find((item) => profileKey(item) === key);
  if (!profile) return;
  const until = shiftDate(today, appSettings.birthday.days);
  openWhatsApp(profile.phone, birthdayMessage(profile, until));
  if (!birthdayGreetedThisYear(profile)) {
    const b = appSettings.birthday;
    const gift = birthdayHasGift()
      ? { year: Number(today.slice(0, 4)), sentAt: today, type: b.type, percent: b.type === 'percent' ? b.percent : 0, serviceId: b.type === 'service' ? b.serviceId : '', serviceName: b.type === 'service' ? (getService(b.serviceId)?.name ?? '') : '', until, usedAt: null }
      : { year: Number(today.slice(0, 4)), sentAt: today, type: 'none', percent: 0, until, usedAt: null };
    clientProfiles = clientProfiles.map((item) => profileKey(item) === key ? { ...item, birthdayGift: gift, updatedAt: new Date().toISOString() } : item);
    saveClientProfiles();
  }
  if (sheetState?.kind === 'birthdays') openBirthdaysSheet();
  renderApp();
}

function markBirthdayGiftUsed(profile, ticketDate) {
  if (!profile || !activeBirthdayGift(profile)) return;
  const key = profileKey(profile);
  clientProfiles = clientProfiles.map((item) => profileKey(item) === key ? { ...item, birthdayGift: { ...item.birthdayGift, usedAt: ticketDate || today }, updatedAt: new Date().toISOString() } : item);
  saveClientProfiles();
}

function birthdayBannerHTML() {
  const list = birthdaysOn(today);
  if (!list.length) return '';
  const pending = list.filter((profile) => !birthdayGreetedThisYear(profile)).length;
  const names = list.slice(0, 2).map((profile) => firstName(profile.name)).join(' y ');
  return `<button type="button" class="bday-banner" data-action="open-birthdays">
      <span class="bday-icon" aria-hidden="true">🎂</span>
      <span class="bday-main"><strong>Hoy ${list.length === 1 ? 'cumple' : 'cumplen'} años ${esc(names)}${list.length > 2 ? ` y ${list.length - 2} más` : ''}</strong>
      <small>${pending ? `${pending === 1 ? 'Falta mandarle' : `Faltan ${pending} por mandar`} el saludo${birthdayHasGift() ? ` con ${appSettings.birthday.type === 'service' ? 'su regalo' : `el ${appSettings.birthday.percent}% de regalo`}` : ''}` : 'Saludo enviado ✓'}</small></span>
      ${ICON.chevron}
    </button>`;
}

function openBirthdaysSheet() {
  const list = birthdaysOn(today);
  const rows = list.map((profile) => {
    const key = profileKey(profile);
    const age = birthdayAge(profile, today);
    const done = birthdayGreetedThisYear(profile);
    return `<div class="bday-row">
      <span class="bday-main"><strong>${esc(profile.name)}</strong><small>${age ? `Cumple ${age} años` : 'Cumple años hoy'}${profile.phone ? '' : ' · sin celular'}</small></span>
      <button type="button" class="btn ${done ? '' : 'btn-gold'}" data-bday-send="${esc(key)}">${done ? 'Saludada ✓' : 'Saludar'}</button>
    </div>`;
  }).join('') || '<p class="note">Hoy no cumple nadie.</p>';
  const giftText = !birthdayHasGift() ? 'Saludo sin regalo (se cambia en Ajustes).'
    : appSettings.birthday.type === 'service'
      ? `El saludo le regala ${birthdayGiftLabel()} por ${appSettings.birthday.days} días. Se descuenta solo al cobrarle ese servicio.`
      : `El saludo le regala un ${appSettings.birthday.percent}% de descuento por ${appSettings.birthday.days} días. Se aplica solo al cobrarle.`;
  const html = `${sheetHead('Cumpleaños', 'Hoy cumplen años', giftText, { line: false })}
    <div class="sheet-scroll"><div class="bday-list">${rows}</div>
    ${list[0] ? `<p class="label">Así le llega:</p><div class="wa-preview">${esc(birthdayMessage(list[0], shiftDate(today, appSettings.birthday.days))).replace(/\n/g, '<br>')}</div>` : ''}</div>
    <div class="sheet-plain-foot"><button type="button" class="btn grow" data-action="close-sheet">Cerrar</button></div>`;
  openSheet('birthdays', html);
}

// ---------- WhatsApp: recordatorios y comprobantes ----------
function whatsappPhone(phone) {
  let digits = normalizePhone(phone);
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('598')) return digits;
  if (digits.startsWith('0')) digits = digits.slice(1);
  return `598${digits}`;
}


// ---------- WhatsApp a números que no están agendados ----------
// WhatsApp abre el chat de cualquier número con un link (api.whatsapp.com/send?phone=...), esté agendado o no.
// Pero una imagen adjunta solo va directo a un chat que ya existe. Por eso, con imagen, se manda en dos pasos:
// 1) se abre el chat con el mensaje (funciona siempre) y 2) se adjunta la imagen a ese chat, que ya quedó creado.
let waStepJob = null;

function sendImageToWhatsApp({ base64, phone, text, fileName, what, to = '' }) {
  if (!androidBridge || typeof androidBridge.shareFileToWhatsApp !== 'function') return false;
  const target = normalizePhone(phone) ? whatsappPhone(phone) : '';
  if (!target) {
    // Sin teléfono: WhatsApp muestra la lista de chats para elegir.
    androidBridge.shareFileToWhatsApp(base64, 'image/png', '', text, fileName);
    return true;
  }
  waStepJob = { base64, target, text, fileName, what, chatOpened: false };
  const html = `${sheetHead('WhatsApp', `Mandar ${esc(what)}`, `A ${esc(to || phone)}. Funciona aunque no la tengas agendada.`, { line: false })}
    <div class="sheet-scroll">
      <ol class="wa-steps">
        <li class="wa-step" id="wa-step-chat">
          <button type="button" class="btn btn-gold" data-wa-step="chat"><span class="wa-num" aria-hidden="true">1</span>Abrir el chat y mandar el mensaje</button>
          <small>Se abre WhatsApp con el mensaje ya escrito. Tocá enviar y volvé a la app.</small>
        </li>
        <li class="wa-step" id="wa-step-file">
          <button type="button" class="btn" data-wa-step="file"><span class="wa-num" aria-hidden="true">2</span>Mandar ${esc(what)}</button>
          <small>La imagen va a ese chat. Si WhatsApp te muestra la lista, el chat está primero arriba.</small>
        </li>
      </ol>
      <button type="button" class="btn-link" data-wa-step="together">Ya la tengo agendada: mandar todo junto</button>
    </div>
    <div class="sheet-plain-foot"><button type="button" class="btn grow" data-action="close-sheet">Listo</button></div>`;
  openSheet('whatsapp-steps', html);
  return true;
}

function handleWhatsAppStep(step) {
  const job = waStepJob;
  if (!job || !androidBridge) return;
  if (step === 'chat') {
    androidBridge.openWhatsAppChat(job.target, job.text);
    job.chatOpened = true;
    const chat = document.querySelector('#wa-step-chat');
    const file = document.querySelector('#wa-step-file');
    chat?.classList.add('is-done');
    chat?.querySelector('.btn')?.classList.remove('btn-gold');
    file?.querySelector('.btn')?.classList.add('btn-gold');
    return;
  }
  if (step === 'file') {
    androidBridge.shareFileToWhatsApp(job.base64, 'image/png', job.target, job.chatOpened ? '' : job.text, job.fileName);
    document.querySelector('#wa-step-file')?.classList.add('is-done');
    return;
  }
  if (step === 'together') {
    androidBridge.shareFileToWhatsApp(job.base64, 'image/png', job.target, job.text, job.fileName);
    closeSheet();
  }
}

// Puente con la app de Android (solo existe dentro de la app instalada).
const androidBridge = typeof window !== 'undefined' && window.SpazioAndroid ? window.SpazioAndroid : null;

// ---------- En la computadora ----------
// WhatsApp de la PC no deja adjuntar una imagen desde otra página: se copia la imagen
// (o se descarga) y se abre el chat; ahí se pega con Ctrl+V.
WIDE_MQ?.addEventListener?.('change', () => { renderApp(); requestAnimationFrame(() => moveTabBlob(true)); });

function isDesktopWeb() {
  if (androidBridge || typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(pointer: fine)').matches) && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
}

async function pcShareImage(blob, fileName, phone, text) {
  let copied = false;
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem === 'function') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      copied = true;
    }
  } catch { copied = false; }
  if (!copied) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  openWhatsApp(phone, text);
  showToast(copied
    ? 'La imagen quedó copiada: en el chat de WhatsApp apretá Ctrl+V para pegarla y mandala.'
    : `La imagen se descargó (${fileName}): arrastrala al chat de WhatsApp.`);
}

function openWhatsApp(phone, text) {
  // Sin teléfono, WhatsApp pide elegir el chat.
  const target = normalizePhone(phone) ? whatsappPhone(phone) : '';
  if (androidBridge) {
    androidBridge.openWhatsAppChat(target, text);
    return;
  }
  const link = document.createElement('a');
  link.href = `https://api.whatsapp.com/send?${target ? `phone=${target}&` : ''}text=${encodeURIComponent(text)}`;
  link.target = '_blank';
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
}

function reminderText(info) {
  const withWho = info.professionalName && info.professionalName !== 'Sin asignar' ? ` con ${info.professionalName}` : '';
  return renderMessage('reminder', {
    nombre: firstName(info.clientName), fecha: capitalize(formatDayMonthLong(info.date)), hora: info.time,
    servicio: info.serviceName, con_profesional: withWho,
  });
}

// Mensaje para la clienta cuando paga la seña: confirma el turno y explica las condiciones.
function depositNoticeText(appointmentId) {
  const appointment = appointments.find((item) => item.id === appointmentId);
  if (!appointment) return '';
  const chain = appointment.groupId
    ? appointments.filter((item) => item.groupId === appointment.groupId && item.status !== 'cancelled')
    : [appointment];
  const lines = enrichAppointments(chain).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const info = lines[0];
  const entry = financialEntries.find((item) => item.id === appointment.depositEntryId);
  const services = lines.map((item) => {
    const withWho = item.professionalName && item.professionalName !== 'Sin asignar' ? ` (con ${item.professionalName})` : '';
    return `💆 ${item.serviceName}${withWho}`;
  }).join('\n');
  return renderMessage('deposit', {
    nombre: firstName(info.clientName), fecha: capitalize(formatDayMonthLong(info.date)), hora: info.time,
    servicios: services, seña_recibida: entry ? `💳 Recibimos tu seña de ${formatMoney(entry.amount)}. ¡Gracias!` : '',
    tolerancia: String(appSettings.deposit.tolerance),
  });
}

function openDepositNoticeSheet(appointmentId) {
  const appointment = appointments.find((item) => item.id === appointmentId);
  if (!appointment?.depositEntryId) return;
  const info = enrichAppointments([appointment])[0];
  const to = normalizePhone(info.phone) ? `+${whatsappPhone(info.phone)} · WhatsApp` : 'Sin teléfono: en WhatsApp elegís el chat';
  const html = `${sheetHead('Seña pagada', `Avisarle a ${firstName(info.clientName)}`, esc(to), { eyebrowClass: 'eyebrow-green', line: false })}
    <div class="wa-preview"><p class="wa-bubble">${esc(depositNoticeText(appointmentId))}</p></div>
    <div class="sheet-plain-foot"><button type="button" class="btn" data-action="close-sheet">Ahora no</button><button type="button" class="btn btn-whatsapp grow" data-action="send-deposit-notice" data-id="${esc(appointmentId)}">${ICON.whatsapp}Mandar por WhatsApp</button></div>`;
  openSheet('deposit-notice', html, { data: { id: appointmentId } });
}

function sendReminder(id) {
  const appointment = appointments.find((item) => item.id === id);
  if (!appointment) return;
  const info = enrichAppointments([appointment])[0];
  openWhatsApp(info.phone, reminderText(info));
}

function openReminderSheet(id) {
  const appointment = appointments.find((item) => item.id === id);
  if (!appointment) return;
  const info = enrichAppointments([appointment])[0];
  const to = normalizePhone(info.phone) ? `+${whatsappPhone(info.phone)} · WhatsApp` : 'Sin teléfono: en WhatsApp elegís el chat';
  const html = `${sheetHead('Recordatorio', `Mensaje para ${firstName(info.clientName)}`, esc(to), { eyebrowClass: 'eyebrow-green', line: false })}
    <div class="wa-preview"><p class="wa-bubble">${esc(reminderText(info))}</p></div>
    <div class="sheet-plain-foot"><button type="button" class="btn" data-action="close-sheet">Volver</button><button type="button" class="btn btn-whatsapp grow" data-action="send-reminder" data-id="${esc(id)}">${ICON.whatsapp}Abrir WhatsApp</button></div>`;
  openSheet('reminder', html, { data: { id } });
}

function readTickets() {
  try {
    const saved = JSON.parse(storage?.getItem(TICKETS_STORAGE_KEY) ?? '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch { return {}; }
}

function ticketNumberFor(appointmentId) {
  const tickets = readTickets();
  if (!tickets[appointmentId]) {
    const used = Object.values(tickets).map(Number).filter(Number.isFinite);
    tickets[appointmentId] = (used.length ? Math.max(...used) : 0) + 1;
    try { storage?.setItem(TICKETS_STORAGE_KEY, JSON.stringify(tickets)); } catch { /* sin almacenamiento */ }
  }
  return String(tickets[appointmentId]).padStart(6, '0');
}

let logoImagePromise;
function loadLogo() {
  logoImagePromise ??= new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = LOGO_URL;
  });
  return logoImagePromise;
}

async function loadReceiptFonts() {
  if (!document.fonts?.load) return;
  try {
    await Promise.all([
      document.fonts.load('80px "Great Vibes"'),
      document.fonts.load('600 40px "Cormorant Garamond"'),
      document.fonts.load('400 30px "Poppins"'),
      document.fonts.load('600 30px "Poppins"'),
    ]);
  } catch { /* se usan fuentes de respaldo */ }
}

let currentReceipt = null;

async function buildReceipt(appointmentId) {
  const appointment = appointments.find((item) => item.id === appointmentId);
  const income = financialEntries.find((entry) => entry.type === 'income' && entry.appointmentId === appointmentId);
  if (!appointment || !income) throw new Error('Este turno todavía no tiene un cobro registrado.');
  const entries = income.paymentGroup
    ? financialEntries.filter((entry) => entry.type === 'income' && entry.paymentGroup === income.paymentGroup)
    : [income];
  const lines = entries
    .map((entry) => ({ entry, appt: appointments.find((item) => item.id === entry.appointmentId) }))
    .filter((line) => line.appt)
    .map((line) => ({ ...line, info: enrichAppointments([line.appt])[0] }))
    .sort((a, b) => `${a.info.date}${a.info.time}`.localeCompare(`${b.info.date}${b.info.time}`));
  const info = lines[0]?.info ?? enrichAppointments([appointment])[0];
  const ticketKey = lines.map((line) => line.appt.id).sort()[0] ?? appointmentId;
  let ticket;
  try {
    ticket = sync ? String(await sync.ticketNumber(ticketKey)).padStart(6, '0') : ticketNumberFor(ticketKey);
  } catch {
    ticket = ticketNumberFor(ticketKey);
  }
  const [logo] = await Promise.all([loadLogo(), loadReceiptFonts()]);
  const totals = {
    subtotal: lines.reduce((sum, line) => sum + Number(line.entry.subtotal ?? (Number(line.entry.amount) + Number(line.entry.discountAmount || 0))), 0),
    discount: lines.reduce((sum, line) => sum + Number(line.entry.discountAmount || 0), 0),
    total: lines.reduce((sum, line) => sum + Number(line.entry.amount || 0), 0),
  };

  const hasDiscount = totals.discount > 0.004;
  // Cómo se pagó: cuponera, seña, gift card y el resto con dinero.
  const sumOf = (key) => Math.round(lines.reduce((sum, line) => sum + Number(line.entry[key] || 0), 0) * 100) / 100;
  const giftTotal = sumOf('giftCardAmount');
  const couponTotal = sumOf('couponAmount');
  const depositTotal = sumOf('depositAmount');
  const giftEntry = lines.find((line) => line.entry.giftCardId)?.entry;
  const restTotal = Math.round((totals.total - giftTotal - couponTotal - depositTotal) * 100) / 100;
  const payRows = [];
  // Sesiones usadas: de una cuponera o de una gift card de sesiones (una fila por cada una).
  const sessionSources = new Map();
  for (const line of lines) {
    if (!line.entry.couponId) continue;
    const row = sessionSources.get(line.entry.couponId) ?? { label: line.entry.couponLabel || 'Cuponera', code: line.entry.couponCode ?? '', count: 0, amount: 0 };
    row.count += 1; row.amount += Number(line.entry.couponAmount || 0);
    sessionSources.set(line.entry.couponId, row);
  }
  for (const row of sessionSources.values()) payRows.push([`${row.label} ${row.code} · ${row.count} ${row.count === 1 ? 'sesión' : 'sesiones'}`, formatMoney(row.amount)]);
  if (depositTotal > 0.004) payRows.push(['Seña ya pagada', formatMoney(depositTotal)]);
  if (giftTotal > 0.004) payRows.push([`Gift card ${giftEntry.giftCardCode ?? ''}`, formatMoney(giftTotal)]);
  const restMethod = paymentMethodLabels[lines.find((line) => line.entry.restMethod)?.entry.restMethod ?? income.paymentMethod] ?? '—';
  if (payRows.length) {
    if (restTotal > 0.004) payRows.push([`Resto · ${restMethod}`, formatMoney(restTotal)]);
    const card = giftEntry ? giftCards.find((item) => item.id === giftEntry.giftCardId) : null;
    if (card) payRows.push(['Saldo de la gift card', formatMoney(giftCardBalance(card, financialEntries))]);
    for (const id of sessionSources.keys()) {
      const source = coupons.find((item) => item.id === id) ?? giftCards.find((item) => item.id === id);
      if (source) payRows.push([sessionSources.size > 1 ? `Sesiones que quedan (${source.code})` : 'Sesiones que quedan', String(couponSessionsLeft(source, financialEntries))]);
    }
  } else {
    payRows.push(['Forma de pago', paymentMethodLabels[income.paymentMethod] ?? '—']);
  }
  const extraRows = payRows.length - 1;
  const W = 1080; const H = 1500 + lines.length * 104 + (hasDiscount ? 150 : 0) + extraRows * 88; const M = 90;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const gold = '#b68b2a'; const goldLight = '#f1dda3'; const ink = '#3a3631'; const muted = '#8f887b';
  const serif = '"Cormorant Garamond", Georgia, serif';
  const sans = 'Poppins, "Segoe UI", Arial, sans-serif';
  const script = '"Great Vibes", "Cormorant Garamond", cursive';

  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = goldLight; ctx.lineWidth = 3; ctx.strokeRect(36, 36, W - 72, H - 72);
  ctx.strokeStyle = gold; ctx.lineWidth = 1.5; ctx.strokeRect(50, 50, W - 100, H - 100);

  ctx.textAlign = 'center';
  let y = 110;
  if (logo) {
    const size = 210;
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, y + size / 2, size / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, W / 2 - size / 2, y, size, size); ctx.restore();
    ctx.strokeStyle = goldLight; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(W / 2, y + size / 2, size / 2 + 4, 0, Math.PI * 2); ctx.stroke();
    y += size + 30;
  }
  ctx.fillStyle = gold; ctx.font = `92px ${script}`; ctx.fillText(BUSINESS_NAME, W / 2, y + 80); y += 120;
  ctx.fillStyle = muted; ctx.font = `italic 500 34px ${serif}`; ctx.fillText('Armonía, Belleza y Bienestar', W / 2, y + 10); y += 70;

  ctx.strokeStyle = goldLight; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M + 40, y); ctx.lineTo(W - M - 40, y); ctx.stroke(); y += 70;
  ctx.fillStyle = ink; ctx.font = `600 30px ${sans}`;
  ctx.letterSpacing = '6px';
  ctx.fillText('COMPROBANTE DE SERVICIO', W / 2, y); ctx.letterSpacing = '0px'; y += 52;
  ctx.fillStyle = gold; ctx.font = `600 40px ${serif}`; ctx.fillText(`Ticket N.º ${ticket}`, W / 2, y); y += 80;

  const rows = [
    ['Fecha de pago', formatLongDate(income.date || info.date)],
    ['Clienta', info.clientName],
    ...payRows,
  ];
  const fit = (text, maxWidth) => {
    let value = String(text ?? '');
    if (ctx.measureText(value).width <= maxWidth) return value;
    while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) value = value.slice(0, -1);
    return `${value}…`;
  };
  for (const [label, value] of rows) {
    ctx.textAlign = 'left'; ctx.fillStyle = muted; ctx.font = `400 30px ${sans}`; ctx.fillText(label, M + 20, y);
    ctx.textAlign = 'right'; ctx.fillStyle = ink; ctx.font = `500 32px ${sans}`; ctx.fillText(fit(value, 560), W - M - 20, y);
    y += 30;
    ctx.strokeStyle = '#f0e8d6'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(M + 20, y); ctx.lineTo(W - M - 20, y); ctx.stroke();
    y += 58;
  }
  y += 14;
  ctx.textAlign = 'left'; ctx.fillStyle = ink; ctx.font = `600 24px ${sans}`;
  ctx.letterSpacing = '4px'; ctx.fillText(lines.length > 1 ? 'SERVICIOS' : 'SERVICIO', M + 20, y); ctx.letterSpacing = '0px';
  y += 56;
  for (const line of lines) {
    ctx.textAlign = 'left'; ctx.fillStyle = ink; ctx.font = `500 32px ${sans}`; ctx.fillText(fit(line.info.serviceName, 640), M + 20, y);
    ctx.textAlign = 'right'; ctx.fillStyle = ink; ctx.font = `500 32px ${sans}`;
    ctx.fillText(formatMoney(line.entry.subtotal ?? (Number(line.entry.amount) + Number(line.entry.discountAmount || 0))), W - M - 20, y);
    ctx.textAlign = 'left'; ctx.fillStyle = muted; ctx.font = `400 25px ${sans}`;
    ctx.fillText(fit(`${capitalize(formatShortDate(line.info.date))} · ${line.info.time} hs · Atendida por ${line.info.professionalName}`, 820), M + 20, y + 40);
    y += 104;
  }
  ctx.setLineDash([12, 10]); ctx.strokeStyle = gold; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M + 20, y); ctx.lineTo(W - M - 20, y); ctx.stroke(); ctx.setLineDash([]);
  if (hasDiscount) {
    y += 70;
    ctx.textAlign = 'left'; ctx.fillStyle = muted; ctx.font = `400 30px ${sans}`; ctx.fillText('Subtotal', M + 20, y);
    ctx.textAlign = 'right'; ctx.fillStyle = ink; ctx.font = `500 32px ${sans}`; ctx.fillText(formatMoney(totals.subtotal), W - M - 20, y);
    y += 62;
    const pct = income.discountType === 'percent' ? ` (${String(income.discountValue).replace('.', ',')}%)` : '';
    ctx.textAlign = 'left'; ctx.fillStyle = muted; ctx.font = `400 30px ${sans}`; ctx.fillText(fit(`${income.discountLabel || 'Descuento'}${pct}`, 600), M + 20, y);
    ctx.textAlign = 'right'; ctx.fillStyle = '#4f7a5b'; ctx.font = `500 32px ${sans}`; ctx.fillText(`− ${formatMoney(totals.discount)}`, W - M - 20, y);
    y += 20;
  }
  y += 90;
  ctx.textAlign = 'left'; ctx.fillStyle = ink; ctx.font = `600 36px ${sans}`; ctx.fillText('TOTAL', M + 20, y);
  ctx.textAlign = 'right'; ctx.fillStyle = gold; ctx.font = `700 64px ${serif}`; ctx.fillText(formatMoney(totals.total), W - M - 20, y + 6);

  ctx.textAlign = 'center';
  ctx.fillStyle = gold; ctx.font = `64px ${script}`; ctx.fillText('¡Gracias por elegirnos!', W / 2, H - 175);
  ctx.fillStyle = muted; ctx.font = `400 22px ${sans}`;
  ctx.fillText('Comprobante interno sin valor fiscal · No válido como factura', W / 2, H - 95);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const pdfBytes = jpegToPdf(dataUrlToBytes(jpegDataUrl), W, H, `Comprobante ${ticket} - ${BUSINESS_NAME}`);
  const pdfBlob = new Blob([pdfBytes], { type: 'application/pdf' });
  const pngDataUrl = canvas.toDataURL('image/png');
  const pngBlob = new Blob([dataUrlToBytes(pngDataUrl)], { type: 'image/png' });
  return { pdfBlob, pdfBase64: bytesToBase64(pdfBytes), pngBlob, dataUrl: pngDataUrl, ticket, info, income, total: totals.total, count: lines.length, appointment };
}

// ---------- PDF (sin librerías): una página con la imagen del comprobante ----------
function dataUrlToBytes(dataUrl) {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function jpegToPdf(jpegBytes, imageWidth, imageHeight, title) {
  const pageWidth = 420;
  const pageHeight = Math.round(pageWidth * (imageHeight / imageWidth) * 100) / 100;
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let length = 0;
  const push = (part) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id, body) => { offsets[id] = length; push(`${id} 0 obj\n`); body(); push('\nendobj\n'); };
  const safeTitle = title.replace(/[()\\]/g, '').replace(/[^\x20-\x7E]/g, '');
  const content = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Im0 Do Q`;

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  object(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  object(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  object(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  object(4, () => {
    push(`<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
    push(jpegBytes);
    push('\nendstream');
  });
  object(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  object(6, () => push(`<< /Title (${safeTitle}) /Producer (Spazio Relax) >>`));

  const xrefStart = length;
  let xref = 'xref\n0 7\n0000000000 65535 f \n';
  for (let id = 1; id <= 6; id += 1) xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  push(`${xref}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let position = 0;
  for (const chunk of chunks) { out.set(chunk, position); position += chunk.length; }
  return out;
}

async function openReceiptSheet(appointmentId) {
  currentReceipt = null;
  const html = `${sheetHead('Comprobante de servicio', 'Enviar comprobante', '<span id="receipt-intro">Preparando el comprobante…</span>', { line: false })}
    <div class="sheet-scroll">
      <div class="ticket-paper"><div class="ticket-loading" id="receipt-loading">Preparando comprobante…</div><img id="receipt-image" alt="Vista previa del comprobante" hidden></div>
      <p class="note">Comprobante interno, no válido como factura.</p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row">
      <button type="button" class="btn grow nowrap" data-action="download-receipt" disabled>Descargar PDF</button>
      <button type="button" class="btn btn-whatsapp grow share-grow" data-action="share-receipt" disabled>${ICON.whatsapp}Enviar por WhatsApp</button>
    </div>
    <div class="receipt-text-step" id="receipt-text-step" hidden>
      <p class="note">Si el mensaje no aparece junto a la imagen, ya quedó copiado: mantené apretado en el chat y elegí <strong>Pegar</strong>, o mandalo con este botón:</p>
      <button type="button" class="btn btn-whatsapp grow" data-action="share-receipt-text">${ICON.whatsapp}Enviar el mensaje</button>
    </div></div>`;
  openSheet('receipt', html, { size: 'ticket', data: { id: appointmentId } });
  let receipt;
  try {
    receipt = await buildReceipt(appointmentId);
  } catch (error) {
    if (sheetState?.kind === 'receipt' && sheetState.id === appointmentId) closeSheet();
    showToast(error instanceof Error ? error.message : 'No se pudo crear el comprobante.');
    return;
  }
  if (sheetState?.kind !== 'receipt' || sheetState.id !== appointmentId) return;
  currentReceipt = receipt;
  const image = sheet.querySelector('#receipt-image');
  image.src = receipt.dataUrl;
  image.hidden = false;
  sheet.querySelector('#receipt-loading').hidden = true;
  sheet.querySelector('#receipt-intro').textContent = `Ticket N.º ${receipt.ticket} · ${receipt.info.clientName} · ${formatMoney(receipt.total)}${receipt.count > 1 ? ` · ${receipt.count} servicios` : ''}`;
  sheet.querySelectorAll('[data-action="download-receipt"], [data-action="share-receipt"]').forEach((button) => { button.disabled = false; });
}

function receiptFileName() {
  return `comprobante-spazio-relax-${currentReceipt?.ticket ?? ''}.pdf`;
}

function downloadReceipt() {
  if (!currentReceipt) return;
  if (androidBridge && typeof androidBridge.saveFile === 'function') {
    androidBridge.saveFile(currentReceipt.pdfBase64, 'application/pdf', receiptFileName());
    return;
  }
  const url = URL.createObjectURL(currentReceipt.pdfBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = receiptFileName();
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function receiptStampProfile() {
  // Si esta visita sumó sello (visitas desde que empezó la tarjeta), va su tarjeta en el mensaje.
  const appointment = currentReceipt?.appointment;
  if (!appointment || appointment.date < LOYALTY_START) return null;
  return profileForAppointment(appointment);
}

function receiptStampLines(withGrid = true) {
  const profile = receiptStampProfile();
  return profile ? [...stampMessageLines(profile, withGrid), ''] : [];
}

function receiptMessage(withGrid = true) {
  const name = firstName(currentReceipt?.info?.clientName ?? '');
  return [
    `¡Hola${name ? ` ${name}` : ''}! 🌸✨`,
    '',
    `Gracias por elegirnos y regalarte un momento para vos en ${BUSINESS_NAME} 💆‍♀️💖`,
    'Te dejamos el comprobante de tu servicio 🧾',
    '',
    'Si disfrutaste tu visita, nos encantaría que nos dejes tu valoración en Google ⭐⭐⭐⭐⭐ ¡Nos ayuda muchísimo! 🙏',
    `👉 ${reviewUrl()}`,
    '',
    ...receiptStampLines(withGrid),
    `💖 ¡Muchas gracias por tu visita! Fue un placer atenderte. Te esperamos nuevamente muy pronto en ${BUSINESS_NAME} 🌸✨`,
  ].join('\n');
}

function shareReceiptText() {
  if (!currentReceipt) return;
  openWhatsApp(currentReceipt.info.phone, receiptMessage());
}

async function shareReceipt() {
  if (!currentReceipt) return;
  const { info } = currentReceipt;
  const stampProfile = receiptStampProfile();
  let shareUrl = currentReceipt.dataUrl;
  if (stampProfile) {
    try { shareUrl = await receiptWithStampsImage(currentReceipt.dataUrl, stampProfile); } catch { shareUrl = currentReceipt.dataUrl; }
  }
  const withImage = shareUrl !== currentReceipt.dataUrl;
  const text = receiptMessage(!withImage);
  // Se manda el comprobante como imagen: en el chat se ve entero y el saludo va como texto de la foto.
  // (El PDF se puede seguir guardando con "Descargar PDF").
  const imageName = receiptFileName().replace(/\.pdf$/, '.png');
  const phone = normalizePhone(info.phone) ? whatsappPhone(info.phone) : '';
  if (androidBridge && typeof androidBridge.shareFileToWhatsApp === 'function') {
    if (!phone) {
      androidBridge.shareFileToWhatsApp(shareUrl.split(',')[1], 'image/png', '', text, imageName);
      // Si algún celular no muestra el texto junto a la imagen: queda copiado y hay un botón para mandarlo aparte.
      const step = sheet.querySelector('#receipt-text-step');
      if (step) step.hidden = false;
      return;
    }
    sendImageToWhatsApp({ base64: shareUrl.split(',')[1], phone: info.phone, text, fileName: imageName, what: 'el comprobante', to: info.clientName || '' });
    return;
  }
  if (androidBridge) {
    androidBridge.shareImageToWhatsApp(shareUrl, phone, text, imageName);
    return;
  }
  const image = new File([withImage ? new Blob([dataUrlToBytes(shareUrl)], { type: 'image/png' }) : currentReceipt.pngBlob], imageName, { type: 'image/png' });
  if (isDesktopWeb()) { await pcShareImage(image, imageName, info.phone, text); return; }
  if (navigator.canShare?.({ files: [image] })) {
    try {
      await navigator.share({ files: [image], text });
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
  }
  openWhatsApp(info.phone, receiptMessage());
  showToast('En esta vista previa no se puede adjuntar la imagen; en el celular se manda sola.');
}

// ---------- Hoja: gasto ----------
function openExpenseSheet() {
  const cats = Object.entries(expenseCategoryLabels).filter(([value]) => value !== 'devolucion').map(([value, label]) => `<button type="button" class="chip" data-category-pick="${value}" ${pressed(value === 'insumos')}>${esc(label)}</button>`).join('');
  const pays = payChips('cash', false);
  const html = `<form id="expense-form" novalidate autocomplete="off">
    ${sheetHead('Egreso del local', 'Registrar gasto')}
    <div class="sheet-scroll">
      <input type="hidden" name="category" value="insumos">
      <input type="hidden" name="paymentMethod" value="cash">
      <label class="field">Importe (UYU)<input class="input-big" name="amount" type="text" inputmode="decimal" maxlength="14" placeholder="0,00"></label>
      <div class="group"><span class="label">Categoría</span><div class="chips">${cats}</div></div>
      <label class="field">Descripción<input name="description" type="text" maxlength="120" placeholder="Ej. Compra de esmaltes"></label>
      <div class="group"><span class="label">Forma de pago</span><div class="chip-grid">${pays}</div></div>
      <label class="field">Fecha<input name="date" type="date" value="${esc(today)}"></label>
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="close-sheet">Volver</button><button type="submit" class="btn btn-gold grow">Guardar gasto</button></div></div>
  </form>`;
  openSheet('expense', html);
}

function submitExpenseForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const amount = parseAmountInput(values.amount);
    if (!(amount > 0)) throw new Error('Ingresá un importe mayor a $ 0.');
    if (!String(values.description ?? '').trim()) throw new Error('Agregá una descripción del gasto.');
    const expense = createExpenseEntry({ ...values, amount });
    financialEntries = [...financialEntries, expense];
    financeAnchor = expense.date;
    financeTypeFilter = 'all';
    saveFinancialEntries();
    closeSheet();
    currentView = 'finances';
    renderApp();
    showToast(`Gasto registrado: ${formatMoney(expense.amount)}. Se sumó al resumen del mes.`);
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo registrar el gasto.');
  }
}

// ---------- Hoja: ficha de clienta ----------

// ---------- Fichas (estética y cosmetológica) ----------
// Las mismas preguntas que las fichas en papel del local. Nombre y celular salen de la ficha de la clienta.
const YES_NO = [['si', 'Sí'], ['no', 'No']];
const FICHA_ESTETICA_FIELDS = [
  { section: 'General' },
  { key: 'apellido', label: 'Apellido' },
  { key: 'direccion', label: 'Dirección' },
  { key: 'nacimiento', label: 'Fecha de nacimiento', type: 'date' },
  { key: 'profesion', label: 'Profesión' },
  { key: 'sociedadMedica', label: 'Sociedad médica' },
  { key: 'emergencia', label: 'Emergencia', placeholder: 'A quién avisar y su teléfono' },
  { key: 'hijos', label: '¿Tiene hijos?', type: 'choice', options: YES_NO },
  { key: 'cuantosHijos', label: '¿Cuántos?', type: 'number', showIf: ['hijos', 'si'] },
  { key: 'parto', label: '¿Cómo fue el parto?', type: 'choice', options: [['natural', 'Natural'], ['cesarea', 'Cesárea'], ['ambos', 'Ambos']], showIf: ['hijos', 'si'] },
  { key: 'medio', label: 'Medio por el que llega', placeholder: 'Instagram, recomendación, pasó por el local…' },
  { section: 'Hábitos de vida' },
  { key: 'fuma', label: '¿Fuma?', type: 'choice', options: YES_NO },
  { key: 'sueno', label: '¿Cómo es su calidad de sueño?', type: 'choice', options: [['bueno', 'Bueno'], ['malo', 'Malo']] },
  { key: 'alcohol', label: '¿Toma alcohol?', type: 'choice', options: YES_NO },
  { key: 'medicamentos', label: '¿Toma medicamentos?', type: 'choice', options: YES_NO },
  { key: 'medicamentosCuales', label: '¿Cuáles medicamentos toma?', type: 'textarea', showIf: ['medicamentos', 'si'] },
  { key: 'alimentacion', label: '¿Qué costumbres alimenticias tiene?', type: 'textarea' },
  { key: 'modoVida', label: '¿Cómo es su modo de vida?', type: 'choice', options: [['sedentario', 'Sedentario'], ['activo', 'Activo']] },
  { key: 'deportes', label: '¿Realiza deportes?', type: 'choice', options: YES_NO },
  { key: 'deportesCuales', label: '¿Qué deportes realiza?', type: 'textarea', showIf: ['deportes', 'si'] },
  { section: 'Estado de salud' },
  { key: 'problemasSalud', label: '¿Tiene problemas de salud?', type: 'choice', options: YES_NO },
  { key: 'problemasCuales', label: '¿Cuáles?', type: 'textarea', showIf: ['problemasSalud', 'si'] },
  { key: 'peso', label: 'Peso actual', placeholder: 'kg', inputmode: 'decimal' },
  { key: 'talla', label: 'Talla', placeholder: 'Ej. M o 1,65 m' },
];

const CONSENT_TEXT = 'Conforme a las disposiciones legales vigentes y encontrándome en pleno uso de mis facultades y de mi libre voluntad, declaro que he sido debidamente informado/a y acepto los tratamientos realizados por el establecimiento, consistentes en tratamientos dermatológicos de carácter estético no médico, así como los productos y técnicas que pudieran utilizarse durante los mismos. Declaro asimismo haber informado de manera completa, correcta y veraz al personal del establecimiento acerca de mi estado de salud, alergias, sensibilidades, enfermedades, tratamientos médicos en curso, consumo de medicamentos, así como embarazo o sospecha de este. Comprendo que algunos de los productos cosméticos, esmaltes, geles, adhesivos, aceites, cremas, así como las técnicas manuales y el uso de aparatología estética, entre otros, pueden generar reacciones adversas individuales tales como enrojecimiento, irritación, alergias, ardor, molestias musculares, fatiga, calambres, alteraciones en la pigmentación cutánea, ampollas, formación de costras u otras reacciones adversas individuales, aun cuando sean aplicados correctamente y conforme a los protocolos habituales del establecimiento. He sido informado/a de que los procedimientos realizados no sustituyen ni reemplazan atención médica, no constituyen diagnósticos de carácter médico y que el establecimiento no asume responsabilidad por reacciones adversas individuales que resulten imposibles de prever. Asimismo, se me ha informado que el establecimiento no se exime de responsabilidad en los casos de negligencia, impericia o incumplimiento del deber de información. En virtud de lo expuesto, y asumiendo mi deber de informar adecuadamente, eximo de responsabilidad total al establecimiento y a su personal por cualquier reacción adversa, lesión o inconveniente que pudiera derivarse de información omitida, incompleta o incorrecta brindada por mi parte.';

const ENFERMEDADES = [['digestiva', 'Digestiva'], ['circulatoria', 'Circulatoria'], ['respiratoria', 'Respiratoria'], ['alergia', 'Alergia'], ['herpes', 'Herpes'],
  ['hormonal', 'Hormonal'], ['diabetes', 'Diabetes'], ['presionArterial', 'Presión arterial'], ['dermatologica', 'Dermatológica'], ['psiquiatrica', 'Psiquiátrica']];

const FICHA_COSMETO_FIELDS = [
  { section: 'General' },
  { key: 'apellido', label: 'Apellido' },
  { key: 'direccion', label: 'Dirección' },
  { key: 'nacimiento', label: 'Fecha de nacimiento', type: 'date' },
  { key: 'profesion', label: 'Profesión' },
  { key: 'sociedadMedica', label: 'Sociedad médica' },
  { key: 'emergencia', label: 'Emergencia', placeholder: 'Servicio de emergencia médica' },
  { key: 'hijos', label: '¿Tiene hijos?', type: 'choice', options: YES_NO },
  { key: 'cuantosHijos', label: '¿Cuántos?', type: 'number', showIf: ['hijos', 'si'] },
  { key: 'anticonceptivos', label: '¿Utiliza anticonceptivos orales?', type: 'choice', options: YES_NO },
  { key: 'medio', label: 'Medio por el que llega', placeholder: 'Instagram, recomendación, pasó por el local…' },
  { key: 'contactoEmergencia', label: 'Contacto de emergencia', placeholder: 'Nombre y teléfono' },
  { section: 'Hábitos de vida' },
  { key: 'fuma', label: '¿Fuma?', type: 'choice', options: YES_NO },
  { key: 'alcohol', label: '¿Toma alcohol?', type: 'choice', options: [['si', 'Sí'], ['social', 'Social'], ['no', 'No']] },
  { key: 'medicamentos', label: '¿Toma medicamentos?', type: 'choice', options: YES_NO },
  { key: 'medicamentosCuales', label: '¿Cuáles medicamentos toma?', type: 'textarea', showIf: ['medicamentos', 'si'] },
  { key: 'alimentacion', label: '¿Qué costumbres alimenticias tiene?', type: 'textarea' },
  { key: 'alergias', label: '¿Tiene alergias?', type: 'textarea' },
  { section: 'Estado de salud' },
  { key: 'enfermedades', label: '¿Padece alguna de estas enfermedades?', type: 'yesnoGrid', items: ENFERMEDADES },
  { key: 'enfermedadesDetalle', label: 'Detalle de las enfermedades marcadas', type: 'textarea', placeholder: 'Ej. circulatoria: várices' },
  { key: 'alergiasCuales', label: 'En caso de alergia, ¿qué alergias tiene?', type: 'textarea' },
  { key: 'marcapasos', label: '¿Utiliza marcapasos?', type: 'choice', options: YES_NO },
  { key: 'cuidadosPiel', label: '¿Tiene cuidados en su piel?', type: 'choice', options: YES_NO },
  { key: 'maquillaje', label: '¿Maquillaje?', type: 'choice', options: YES_NO },
  { key: 'tratamientosPrevios', label: '¿Realizó previamente peeling, botox u otros?', type: 'choice', options: YES_NO },
  { key: 'sintomas', label: 'Síntomas', showIf: ['tratamientosPrevios', 'si'] },
  { key: 'problemasPiel', label: 'Problemas diagnosticados en la piel', type: 'textarea' },
  { key: 'motivoConsulta', label: 'Motivo de consulta' },
  { key: 'observacionesSalud', label: 'Observaciones', type: 'textarea' },
  { section: 'Cuidado de la piel' },
  { key: 'protectorSolar', label: '¿Utiliza protector solar?', type: 'choice', options: YES_NO },
  { key: 'tratamientosCabina', label: '¿Ha recibido tratamientos de cabina?', type: 'choice', options: YES_NO },
  { key: 'productosPiel', label: '¿Qué productos utiliza de cuidado de piel?', type: 'textarea' },
  { section: 'Fototipo' },
  { key: 'fototipo', label: 'Fototipo', type: 'choice', options: [['I', 'I · Quema y broncea'], ['II', 'II · Quema y broncea poco'], ['III', 'III · Quema poco y broncea'], ['IV', 'IV · No quema y broncea']] },
  { section: 'Tipo de piel' },
  { key: 'biotipo', label: 'Biotipo', type: 'multi', options: [['normal', 'Normal'], ['seco', 'Seco'], ['mixto', 'Mixto'], ['graso', 'Graso'], ['sensible', 'Sensible']] },
  { key: 'estadoPiel', label: 'Estado', type: 'multi', options: [['deshidratada', 'Deshidratada'], ['asfictica', 'Asfíctica'], ['alipica', 'Alípica'], ['fotoenvejecida', 'Fotoenvejecida']] },
  { key: 'caracteristicas', label: 'Características', type: 'multi', options: [['gruesa', 'Piel gruesa'], ['delgada', 'Piel delgada'], ['poroAbierto', 'Poro abierto'], ['poroCerrado', 'Poro cerrado']] },
  { key: 'lineas', label: 'Líneas de expresión', type: 'multi', options: [['suaves', 'Suaves'], ['profundas', 'Profundas'], ['arrugas', 'Arrugas'], ['flacidez', 'Flacidez']] },
  { key: 'alteraciones', label: 'Alteraciones', type: 'multi', options: [['hipercromias', 'Hipercromías'], ['rosacea', 'Rosácea'], ['cuperosis', 'Cuperosis'], ['acne', 'Acné']] },
  { key: 'tacto', label: 'Tacto', type: 'multi', options: [['suave', 'Suave'], ['acartonada', 'Acartonada'], ['oleosa', 'Oleosa']] },
  { key: 'observacionesPiel', label: 'Observaciones', type: 'textarea' },
  { key: 'tratamiento', label: 'Tratamiento a realizar', type: 'textarea' },
  { key: 'productos', label: 'Productos a utilizar', type: 'textarea' },
  { key: 'apoyoHogar', label: 'Apoyo en el hogar', type: 'textarea' },
  { section: 'Fechas de los tratamientos' },
  { key: 'sesiones', label: 'Tratamientos', type: 'rows', count: 6 },
  { section: 'Consentimiento' },
  { key: 'consentimiento', label: 'Firma en conformidad', type: 'consent' },
];

const FICHA_TYPES = {
  estetica: { title: 'Ficha estética', question: '¿Necesita ficha estética?', store: 'ficha', prefix: 'f_', radio: 'needsFicha', box: 'ficha-fields', status: 'ficha-status', fields: FICHA_ESTETICA_FIELDS },
  cosmetologica: { title: 'Ficha cosmetológica', question: '¿Necesita ficha cosmetológica?', store: 'fichaCosmetologica', prefix: 'c_', radio: 'needsCosmeto', box: 'cosmeto-fields', status: 'cosmeto-status', fields: FICHA_COSMETO_FIELDS },
};

function fichaFieldsHTML(typeId, ficha = {}) {
  const type = FICHA_TYPES[typeId];
  const pre = type.prefix;
  const value = (key) => ficha?.[key] ?? '';
  return type.fields.map((field) => {
    if (field.section) return `<p class="ficha-section">${esc(field.section)}</p>`;
    const name = `${pre}${field.key}`;
    const show = field.showIf ? `data-show-if="${pre}${field.showIf[0]}=${field.showIf[1]}" ${value(field.showIf[0]) === field.showIf[1] ? '' : 'hidden'}` : '';
    if (field.type === 'choice') {
      return `<div class="group ficha-choice" ${show}><span class="label">${esc(field.label)}</span><div class="chips" role="radiogroup" aria-label="${esc(field.label)}">${field.options.map(([v, label]) => `<label class="chip radio-chip"><input type="radio" name="${name}" value="${v}" ${value(field.key) === v ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('')}</div></div>`;
    }
    if (field.type === 'multi') {
      const chosen = new Set(Array.isArray(value(field.key)) ? value(field.key) : []);
      return `<div class="group ficha-choice"><span class="label">${esc(field.label)}</span><div class="chips">${field.options.map(([v, label]) => `<label class="chip radio-chip"><input type="checkbox" name="${name}" value="${v}" ${chosen.has(v) ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('')}</div></div>`;
    }
    if (field.type === 'yesnoGrid') {
      const answers = value(field.key) || {};
      return `<div class="group"><span class="label">${esc(field.label)}</span><div class="yesno-grid">${field.items.map(([k, label]) => `<div class="yesno-row"><span>${esc(label)}</span><div class="chips">${YES_NO.map(([v, l]) => `<label class="chip radio-chip"><input type="radio" name="${name}.${k}" value="${v}" ${answers[k] === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>`).join('')}</div></div>`;
    }
    if (field.type === 'rows') {
      const rows = Array.isArray(value(field.key)) ? value(field.key) : [];
      return `<div class="group"><span class="label">${esc(field.label)}</span><div class="session-rows">${Array.from({ length: Math.max(field.count, rows.length) }, (_, index) => `<div class="session-row"><input class="input" name="${name}.t${index}" type="text" maxlength="120" placeholder="Tratamiento" aria-label="Tratamiento ${index + 1}" value="${esc(rows[index]?.tratamiento ?? '')}"><input class="input" name="${name}.f${index}" type="date" aria-label="Fecha ${index + 1}" value="${esc(rows[index]?.fecha ?? '')}"></div>`).join('')}</div></div>`;
    }
    if (field.type === 'consent') {
      const consent = value(field.key) || {};
      return `<div class="group consent"><p class="consent-text">${esc(CONSENT_TEXT)}</p>
        <label class="check-row"><input type="checkbox" name="${name}.acepta" ${consent.acepta ? 'checked' : ''}> La clienta leyó y acepta el consentimiento</label>
        <span class="label">${esc(field.label)}</span>
        <div class="signature" data-signature="${name}"><canvas width="600" height="200" aria-label="Firma de la clienta (con el dedo)"></canvas>
          <input type="hidden" name="${name}.firma" value="${esc(consent.firma ?? '')}">
          <button type="button" class="btn-link" data-signature-clear>Borrar firma</button></div>
        <span class="hint">${consent.fecha ? esc(`Firmada el ${formatShortDate(consent.fecha)}.`) : 'La clienta firma con el dedo en el recuadro.'}</span></div>`;
    }
    if (field.type === 'textarea') {
      return `<label class="field" ${show}>${esc(field.label)}<textarea name="${name}" rows="2" maxlength="800" placeholder="${esc(field.placeholder ?? '')}">${esc(value(field.key))}</textarea></label>`;
    }
    const inputType = field.type === 'date' ? 'date' : 'text';
    const inputmode = field.type === 'number' ? 'numeric' : (field.inputmode ?? '');
    return `<label class="field" ${show}>${esc(field.label)}<input name="${name}" type="${inputType}" ${inputmode ? `inputmode="${inputmode}"` : ''} maxlength="200" placeholder="${esc(field.placeholder ?? '')}" value="${esc(value(field.key))}"></label>`;
  }).join('');
}

function readFicha(typeId, form, previous = null) {
  const type = FICHA_TYPES[typeId];
  const pre = type.prefix;
  const data = new FormData(form);
  const ficha = {};
  for (const field of type.fields) {
    if (!field.key) continue;
    const name = `${pre}${field.key}`;
    // Lo que depende de un "Sí" se borra si la respuesta es otra.
    if (field.showIf && String(data.get(`${pre}${field.showIf[0]}`) ?? '') !== field.showIf[1]) continue;
    if (field.type === 'multi') {
      const list = data.getAll(name).map(String);
      if (list.length) ficha[field.key] = list;
    } else if (field.type === 'yesnoGrid') {
      const answers = {};
      for (const [k] of field.items) { const v = String(data.get(`${name}.${k}`) ?? ''); if (v) answers[k] = v; }
      if (Object.keys(answers).length) ficha[field.key] = answers;
    } else if (field.type === 'rows') {
      const rows = [];
      for (let index = 0; data.has(`${name}.t${index}`); index += 1) {
        const tratamiento = String(data.get(`${name}.t${index}`) ?? '').trim();
        const fecha = String(data.get(`${name}.f${index}`) ?? '').trim();
        if (tratamiento || fecha) rows.push({ tratamiento, fecha });
      }
      if (rows.length) ficha[field.key] = rows;
    } else if (field.type === 'consent') {
      const acepta = data.get(`${name}.acepta`) === 'on';
      const firma = String(data.get(`${name}.firma`) ?? '');
      const before = previous?.[field.key];
      if (acepta || firma) ficha[field.key] = { acepta, firma, fecha: firma && firma === before?.firma ? before.fecha : (firma || acepta ? today : '') };
    } else {
      const raw = String(data.get(name) ?? '').trim();
      if (raw) ficha[field.key] = raw;
    }
  }
  ficha.fecha = previous?.fecha ?? today;
  ficha.actualizada = today;
  return ficha;
}

// Muestra u oculta las preguntas que dependen de un "Sí".
function updateFichaVisibility(root) {
  root?.querySelectorAll('[data-show-if]').forEach((element) => {
    const [name, expected] = element.dataset.showIf.split('=');
    const checked = root.querySelector(`input[name="${name}"]:checked`);
    element.hidden = checked?.value !== expected;
  });
}

function fichaValueText(field, raw) {
  if (field.type === 'choice') return field.options.find(([v]) => v === raw)?.[1] ?? raw;
  if (field.type === 'multi') return raw.map((v) => field.options.find(([o]) => o === v)?.[1] ?? v).join(', ');
  if (field.type === 'yesnoGrid') {
    const yes = field.items.filter(([k]) => raw[k] === 'si').map(([, l]) => l);
    return yes.length ? `Sí: ${yes.join(', ')}` : 'Ninguna';
  }
  if (field.type === 'rows') return raw.map((row) => [row.tratamiento, row.fecha ? fichaValueText({ type: 'date' }, row.fecha) : ''].filter(Boolean).join(' · ')).join('\n');
  if (field.type === 'consent') return raw.acepta ? `Aceptado${raw.fecha ? ` el ${fichaValueText({ type: 'date' }, raw.fecha)}` : ''}${raw.firma ? ' · firmado' : ''}` : (raw.firma ? 'Firmado' : '');
  if (field.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw.slice(8)}/${raw.slice(5, 7)}/${raw.slice(0, 4)}`;
  return raw;
}

function signatureSVG(path) {
  return path ? `<svg class="signature-view" viewBox="0 0 600 200" aria-label="Firma de la clienta"><path d="${esc(path)}"/></svg>` : '';
}

function fichaSummaryHTML(typeId, ficha) {
  const type = FICHA_TYPES[typeId];
  const rows = type.fields.filter((field) => field.key && ficha?.[field.key])
    .map((field) => `<div><small>${esc(field.label)}</small><strong>${esc(fichaValueText(field, ficha[field.key]))}</strong></div>`).join('');
  const firma = ficha?.consentimiento?.firma ? signatureSVG(ficha.consentimiento.firma) : '';
  return rows ? `<div class="detail-rows ficha-summary">${rows}</div>${firma}` : '<p class="note">La ficha está vacía.</p>';
}

function openFichaSheet(phoneKey, typeId = 'estetica') {
  const profile = clientProfiles.find((item) => profileKey(item) === phoneKey);
  if (!profile) return;
  const type = FICHA_TYPES[typeId];
  const current = profile[type.store];
  const html = `<form id="ficha-form" novalidate autocomplete="off">
    ${sheetHead(type.title, profile.name, esc(`${profile.phone || 'Sin teléfono'}${current?.fecha ? ` · desde el ${formatShortDate(current.fecha)}` : ''}`))}
    <div class="sheet-scroll">${fichaFieldsHTML(typeId, current ?? {})}<p class="alert" role="alert" hidden></p></div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-client-open="${esc(phoneKey)}">Volver</button><button type="submit" class="btn btn-gold grow">Guardar ficha</button></div></div>
  </form>`;
  openSheet('ficha', html, { size: 'tall', data: { phoneKey, fichaType: typeId } });
  setupSignatures(sheet);
}

function submitFichaForm(form) {
  const phoneKey = sheetState?.phoneKey;
  const typeId = sheetState?.fichaType ?? 'estetica';
  const type = FICHA_TYPES[typeId];
  const profile = clientProfiles.find((item) => profileKey(item) === phoneKey);
  if (!profile) return;
  const ficha = readFicha(typeId, form, profile[type.store]);
  clientProfiles = clientProfiles.map((item) => profileKey(item) === phoneKey ? { ...item, [type.store]: ficha, updatedAt: new Date().toISOString() } : item);
  saveClientProfiles();
  showToast(`${type.title} guardada.`);
  openClientSheet(phoneKey);
}

// En el formulario del turno: completa las fichas con las de la clienta elegida.
function syncFichaToForm(form, profile) {
  for (const [typeId, type] of Object.entries(FICHA_TYPES)) {
    const box = form?.querySelector(`#${type.box}`);
    if (!box) continue;
    const ficha = profile?.[type.store] ?? null;
    box.innerHTML = fichaFieldsHTML(typeId, ficha ?? {});
    const answer = ficha ? 'si' : 'no';
    form.querySelectorAll(`input[name="${type.radio}"]`).forEach((input) => { input.checked = input.value === answer; });
    box.hidden = answer !== 'si';
    const status = form.querySelector(`#${type.status}`);
    if (status) status.textContent = ficha ? `Ya tiene ficha (desde el ${formatShortDate(ficha.fecha)}): podés revisarla o actualizarla.` : '';
  }
  setupSignatures(form);
}

function fichaTogglesHTML(profile) {
  return Object.entries(FICHA_TYPES).map(([typeId, type]) => {
    const ficha = profile?.[type.store];
    return `<div class="group ficha-toggle"><span class="label">${esc(type.question)}</span>
        <div class="chips" role="radiogroup" aria-label="${esc(type.question)}">${[['no', 'No'], ['si', 'Sí']].map(([value, label]) => `<label class="chip radio-chip"><input type="radio" name="${type.radio}" value="${value}" ${(ficha ? 'si' : 'no') === value ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div>
        <span class="hint" id="${type.status}">${ficha ? esc(`Ya tiene ficha (desde el ${formatShortDate(ficha.fecha)}): podés revisarla o actualizarla.`) : ''}</span>
      </div>
      <div class="ficha-box" id="${type.box}" ${ficha ? '' : 'hidden'}>${fichaFieldsHTML(typeId, ficha ?? {})}</div>`;
  }).join('');
}

// ---------- Firma con el dedo (se guarda como trazo, liviana) ----------
function setupSignatures(root) {
  root?.querySelectorAll('[data-signature]').forEach((box) => {
    if (box.dataset.ready) return;
    box.dataset.ready = '1';
    const canvas = box.querySelector('canvas');
    const input = box.querySelector('input[type="hidden"]');
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#3a3631';
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (input.value) { try { ctx.stroke(new Path2D(input.value)); } catch { /* firma vieja inválida */ } }
    };
    draw();
    let drawing = false;
    let path = input.value;
    const point = (event) => {
      const r = canvas.getBoundingClientRect();
      return [Math.round(((event.clientX - r.left) / r.width) * canvas.width), Math.round(((event.clientY - r.top) / r.height) * canvas.height)];
    };
    canvas.addEventListener('pointerdown', (event) => {
      drawing = true; canvas.setPointerCapture(event.pointerId);
      const [x, y] = point(event); path += `M${x} ${y}`; event.preventDefault();
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!drawing) return;
      const [x, y] = point(event);
      if (path.length < 12000) { path += `L${x} ${y}`; input.value = path; draw(); }
    });
    const end = () => { drawing = false; input.value = path; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    box.querySelector('[data-signature-clear]').addEventListener('click', () => { path = ''; input.value = ''; draw(); });
  });
}

function openClientSheet(phoneKey) {
  const profile = clientProfiles.find((item) => profileKey(item) === phoneKey);
  if (!profile) { closeSheet(); return; }
  const { history, completed, spent } = clientStats(profile);
  const historyRows = history.length
    ? history.map((item) => {
      const income = financialEntries.find((entry) => entry.type === 'income' && entry.appointmentId === item.id);
      return `<div class="history-row c-${isUnpaid(item) ? 'unpaid' : esc(item.status)}"><span class="dot" aria-hidden="true"></span><div><strong>${esc(item.serviceName)}</strong><small>${esc(`${formatShortDate(item.date)} · ${item.time} · ${item.professionalName} · ${isUnpaid(item) ? 'Por cobrar' : (statusLabels[item.status] ?? '')}`)}</small></div>${income ? `<em>${esc(formatMoneyShort(income.amount))}</em>` : ''}</div>`;
    }).join('')
    : '<div class="history-empty">Todavía sin turnos.</div>';
  const key = esc(phoneKey);
  const html = `${sheetHead('Ficha de clienta', profile.name, esc(profile.phone || 'Sin teléfono'))}
    <div class="sheet-scroll">
      <div class="two-btns">
        <button type="button" class="btn btn-gold" data-action="new-appointment-for" data-phone="${key}">Nuevo turno</button>
        <button type="button" class="btn" data-client-edit="${key}">Editar ficha</button>
      </div>
      ${(() => {
    const unpaid = history.filter(isUnpaid);
    if (!unpaid.length) return '';
    const amount = unpaid.reduce((sum, item) => sum + chargePrice(item.serviceId), 0);
    return `<div class="owe-box"><div><strong>Por cobrar: ${esc(formatMoneyShort(amount))}</strong><small>${unpaid.length} ${unpaid.length === 1 ? 'servicio sin pagar' : 'servicios sin pagar'}</small></div><button type="button" class="btn btn-gold" data-appointment-action="complete" data-id="${esc(unpaid[0].id)}">Registrar pago</button></div>`;
  })()}
      <div class="stats">
        <div class="stat"><small>Visitas</small><strong>${completed.length}</strong></div>
        <div class="stat"><small>Gastado</small><strong>${esc(formatMoneyShort(spent))}</strong></div>
        <div class="stat"><small>Última</small><strong>${completed.length ? esc(`${dateFromKey(completed[0].date).getDate()} ${MONTHS[dateFromKey(completed[0].date).getMonth()].slice(0, 3)}.`) : '—'}</strong>${completed.length ? (() => { const days = daysSinceVisit(completed[0].date); return `<em class="stat-since ${sinceTone(days)}">${esc(sinceLabel(days).replace(/^Vino /, ''))}</em>`; })() : ''}</div>
      </div>
      ${(() => { const info = nudgeInfo(profile, completed); return info ? `<div class="client-item glass sheet-nudge">${nudgeRowHTML(profile, info)}</div>` : ''; })()}
      <div class="block stamp-block"><span class="section-label">Tarjeta de sellos</span>${stampCardHTML(profile, key)}</div>
      <div class="allergy-box ${profile.allergies ? 'has-allergy' : ''}"><small>Alergias</small><span>${esc(profile.allergies || 'Sin registro')}</span></div>
      <div class="block"><span class="section-label">Observaciones</span><p class="observations">${esc(profile.observations || '—')}</p></div>
      ${proSeesClient(profile) ? `<form id="pro-client-note-form" class="pro-note" data-key="${key}" novalidate autocomplete="off">
        <label class="field">Agregar una nota a su ficha<textarea name="note" maxlength="300" rows="2" placeholder="Ej. prefiere tonos nude"></textarea></label>
        <p class="alert" role="alert" hidden></p>
        <button type="submit" class="btn btn-gold">Agregar nota</button>
      </form>` : ''}
      ${Object.entries(FICHA_TYPES).map(([typeId, type]) => `<div class="block ficha-block"><div class="ficha-head"><span class="section-label">${esc(type.title)}</span>${profile[type.store]?.fecha ? `<small>desde el ${esc(formatShortDate(profile[type.store].fecha))}</small>` : ''}</div>
        ${profile[type.store] ? fichaSummaryHTML(typeId, profile[type.store]) : `<p class="note">Todavía no tiene ${esc(type.title.toLowerCase())}.</p>`}
        <button type="button" class="btn btn-wash" data-ficha-open="${key}" data-ficha-type="${typeId}">${profile[type.store] ? `Editar ${esc(type.title.toLowerCase())}` : `Agregar ${esc(type.title.toLowerCase())}`}</button>
      </div>`).join('')}
      <div class="block"><span class="section-label">Historial</span><div class="history">${historyRows}</div></div>
      <button type="button" class="btn btn-danger" data-client-delete="${key}">Eliminar clienta</button>
    </div>`;
  openSheet('client', html, { size: 'tall', data: { phoneKey } });
}

function openClientForm(phoneKey = null) {
  const profile = phoneKey ? clientProfiles.find((item) => profileKey(item) === phoneKey) : null;
  const html = `<form id="client-form" novalidate autocomplete="off">
    ${sheetHead(profile ? 'Modificar ficha' : 'Nueva ficha', profile ? 'Editar clienta' : 'Agregar clienta')}
    <div class="sheet-scroll">
      <label class="field">Nombre de la clienta <input name="clientName" type="text" maxlength="80" value="${esc(profile?.name ?? '')}" autocomplete="off"></label>
      <label class="field">Teléfono <span class="optional">(opcional)</span><input name="phone" type="tel" inputmode="tel" maxlength="20" placeholder="09X XXX XXX" value="${esc(profile?.phone ?? '')}" autocomplete="off">
        <span class="hint" id="client-form-feedback">${profile ? 'Si cambiás el número, también se actualiza en sus turnos.' : 'El teléfono es opcional. Si ya existe una ficha con ese teléfono, se cargan sus datos.'}</span></label>
      <label class="field">Cumpleaños <span class="optional">(opcional)</span><input name="birthday" type="date" value="${esc(profile?.birthday || profile?.fichaCosmetologica?.nacimiento || '')}" placeholder="Elegir fecha"><span class="hint">Con la fecha, el día de su cumpleaños la app avisa para saludarla.</span></label>
      <label class="field">Alergias conocidas <textarea name="allergies" maxlength="500" placeholder="Solo si la clienta las informó">${esc(profile?.allergies ?? '')}</textarea></label>
      <label class="field">Observaciones <textarea name="clientObservations" maxlength="500" placeholder="Preferencias o información que el equipo deba tener presente">${esc(profile?.observations ?? '')}</textarea></label>
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="${profile ? 'back-to-client' : 'close-sheet'}">Volver</button><button type="submit" class="btn btn-gold grow">Guardar ficha</button></div></div>
  </form>`;
  openSheet('client-form', html, { size: 'tall', data: { editingClientKey: phoneKey } });
}

function fillClientProfileFormFromPhone() {
  const form = document.querySelector('#client-form');
  if (!form || sheetState?.editingClientKey) return;
  const profile = findClientProfile(clientProfiles, form.elements.phone.value);
  const feedback = form.querySelector('#client-form-feedback');
  if (profile) {
    form.elements.clientName.value = profile.name;
    form.elements.allergies.value = profile.allergies;
    form.elements.clientObservations.value = profile.observations;
    feedback.textContent = 'Ficha existente cargada; podés actualizar sus datos.';
  } else {
    feedback.textContent = form.elements.phone.value ? 'Se creará una ficha nueva al guardar.' : 'El teléfono es opcional. Si ya existe una ficha con ese teléfono, se cargan sus datos.';
  }
}

function saveEditedClient(values, editingClientKey) {
  const name = String(values.clientName ?? '').trim();
  const phone = String(values.phone ?? '').trim();
  if (!name) throw new Error('Escribí el nombre de la clienta.');
  if (normalizePhone(phone)) assertValidPhone(phone);
  const original = clientProfiles.find((item) => profileKey(item) === editingClientKey);
  if (!original) throw new Error('La ficha ya no existe.');
  const clash = normalizePhone(phone) && clientProfiles.find((item) => item.id !== original.id && normalizePhone(item.phone) === normalizePhone(phone));
  if (clash) throw new Error(`Ese teléfono ya es de ${clash.name}.`);
  const updated = {
    ...original,
    name,
    phone,
    ...(normalizePhone(phone) ? {} : { key: original.key || newClientKey() }),
    allergies: String(values.allergies ?? '').trim(),
    observations: String(values.clientObservations ?? '').trim(),
    birthday: cleanBirthday(values.birthday),
    updatedAt: new Date().toISOString(),
  };
  clientProfiles = clientProfiles.map((item) => item.id === original.id ? updated : item);
  // Sus turnos pasan al número y nombre nuevos, así el historial y los recordatorios siguen funcionando.
  let changedAppointments = 0;
  const newKey = profileKey(updated);
  appointments = appointments.map((item) => {
    if (!belongsToProfile(item, original)) return item;
    changedAppointments += 1;
    return { ...item, phone, clientName: name };
  });
  if (currentClient === editingClientKey) currentClient = newKey;
  saveClientProfiles();
  if (changedAppointments) saveAppointments();
  renderApp();
  openClientSheet(newKey);
  showToast(changedAppointments ? `Ficha actualizada (y ${changedAppointments} ${changedAppointments === 1 ? 'turno' : 'turnos'}).` : 'Ficha guardada.');
}

function submitClientForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  const editingClientKey = sheetState?.editingClientKey ?? null;
  try {
    values.birthday = cleanBirthday(values.birthday);
    if (editingClientKey) { saveEditedClient(values, editingClientKey); return; }
    if (!String(values.clientName ?? '').trim()) throw new Error('Escribí el nombre de la clienta.');
    let key;
    if (normalizePhone(values.phone)) {
      assertValidPhone(values.phone);
      clientProfiles = upsertClientProfile(clientProfiles, values);
      forgetDeletedClient(values.phone);
      key = normalizePhone(values.phone);
    } else {
      key = upsertProfileWithoutPhone(values).key;
    }
    saveClientProfiles();
    currentView = 'clients';
    clientQuery = '';
    renderApp();
    openClientSheet(key);
    showToast('Ficha guardada.');
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo guardar la ficha.');
  }
}

// ---------- Hoja: editar servicio ----------
function openServiceSheet(serviceId) {
  const service = serviceId ? getService(serviceId) : null;
  if (serviceId && !service) return;
  const duration = service ? getServiceDuration(service.id) : 60;
  const proIds = new Set(service?.professionalIds ?? []);
  const categories = serviceCategories();
  const category = service?.category ?? categories[0] ?? '';
  const presets = [30, 45, 60, 75, 90, 120, 150].map((minutes) => `<button type="button" class="chip" data-duration-pick="${minutes}" ${pressed(duration === minutes)}>${esc(formatDuration(minutes))}</button>`).join('');
  const catChips = [...categories, '__new'].map((item) => `<button type="button" class="chip" data-category-choice="${esc(item)}" ${pressed(item === category)}>${item === '__new' ? '+ Otra categoría' : esc(item)}</button>`).join('');
  const proChips = professionals.map((person) => `<button type="button" class="pro-option ${proClass(person.id)}" data-service-pro="${esc(person.id)}" ${pressed(proIds.has(person.id))}><strong>${esc(person.name)}</strong><small>${esc(person.role.split(' · ')[0])}</small></button>`).join('');
  const html = `<form id="service-form" novalidate autocomplete="off">
    ${sheetHead(service ? 'Editar servicio' : 'Nuevo servicio', service ? service.name : 'Agregar servicio', service ? esc(service.category) : 'Aparece en la agenda, al cobrar y en Servicios.')}
    <div class="sheet-scroll">
      <input type="hidden" name="serviceId" value="${esc(service?.id ?? '')}">
      <input type="hidden" name="durationMin" value="${duration}">
      <input type="hidden" name="category" value="${esc(category)}">
      <input type="hidden" name="professionalIds" value="${esc([...proIds].join(','))}">
      <label class="field">Nombre del servicio<input name="name" type="text" maxlength="60" placeholder="Ej. Pedicuría spa" value="${esc(service?.name ?? '')}"></label>
      <div class="group"><span class="label">Categoría</span><div class="chips">${catChips}</div>
        <input class="input" name="newCategory" type="text" maxlength="40" placeholder="Nombre de la categoría nueva" aria-label="Nombre de la categoría nueva" hidden></div>
      <div class="group"><span class="label">Quién lo hace</span><div class="pro-grid">${proChips}</div><span class="hint">Podés elegir más de una persona.</span></div>
      <label class="field">Precio (UYU)
        <span class="input-money"><span>$</span><input name="price" type="text" inputmode="decimal" maxlength="14" placeholder="Según evaluación" value="${service && getServicePrice(service.id) > 0 ? esc(String(getServicePrice(service.id)).replace('.', ',')) : ''}"></span>
        <span class="hint">Se precarga al cobrar; siempre se puede ajustar en el momento. Vacío = el costo se define en la evaluación.</span>
      </label>
      <label class="check-row"><input type="checkbox" name="priceFrom" ${service?.priceFrom ? 'checked' : ''}> Es un precio “desde” (puede costar más)</label>
      <div class="group">
        <span class="label">Duración</span>
        <div class="duration"><button type="button" data-action="duration-minus" aria-label="Menos 15 minutos">−</button><strong id="duration-label" aria-live="polite">${esc(formatDuration(duration))}</strong><button type="button" data-action="duration-plus" aria-label="Más 15 minutos">+</button></div>
        <div class="chips">${presets}</div>
        <span class="hint">La duración bloquea los horarios que se superponen al cargar turnos nuevos.</span>
      </div>
      <p class="alert" role="alert" hidden></p>
      ${service ? `<button type="button" class="btn-link" data-action="new-appointment-service" data-service="${esc(service.id)}">Cargar un turno con este servicio →</button>
      <button type="button" class="btn btn-danger" data-service-delete="${esc(service.id)}">Eliminar servicio</button>` : ''}
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="close-sheet">Volver</button><button type="submit" class="btn btn-gold grow">${service ? 'Guardar servicio' : 'Agregar servicio'}</button></div></div>
  </form>`;
  openSheet('service', html, { size: 'tall', data: { serviceId } });
}

function setServiceCategory(form, choice) {
  setHidden(form, 'category', choice === '__new' ? '' : choice);
  form.querySelectorAll('[data-category-choice]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.categoryChoice === choice)));
  const input = form.elements.newCategory;
  input.hidden = choice !== '__new';
  if (choice === '__new') input.focus();
}

function toggleServicePro(form, proId) {
  const ids = new Set(form.elements.professionalIds.value.split(',').filter(Boolean));
  if (ids.has(proId)) ids.delete(proId); else ids.add(proId);
  setHidden(form, 'professionalIds', [...ids].join(','));
  form.querySelectorAll('[data-service-pro]').forEach((button) => button.setAttribute('aria-pressed', String(ids.has(button.dataset.servicePro))));
}

function setServiceDuration(form, minutes) {
  const value = Math.min(300, Math.max(15, minutes));
  form.elements.durationMin.value = String(value);
  form.querySelector('#duration-label').textContent = formatDuration(value);
  form.querySelectorAll('[data-duration-pick]').forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.durationPick) === value)));
}

function submitServiceForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const name = String(values.name ?? '').trim().replace(/\s+/g, ' ');
    if (!name) throw new Error('Escribí el nombre del servicio.');
    const category = String(form.elements.newCategory.hidden ? values.category : values.newCategory ?? '').trim().replace(/\s+/g, ' ');
    if (!category) throw new Error('Elegí una categoría o escribí una nueva.');
    const professionalIds = String(values.professionalIds ?? '').split(',').filter((id) => getProfessional(id));
    if (!professionalIds.length) throw new Error('Elegí al menos una persona que haga el servicio.');
    const priceText = String(values.price ?? '').trim();
    const onEvaluation = priceText === '' || parseAmountInput(priceText) === 0;
    const price = onEvaluation ? 0 : parseAmountInput(priceText);
    if (!onEvaluation && (!(price > 0) || price >= 10000000)) throw new Error('Ingresá un precio mayor a $ 0, o dejalo vacío si se define en la evaluación.');
    const priceFrom = !onEvaluation && Boolean(values.priceFrom);
    const durationMin = normalizeDuration(values.durationMin, NaN);
    if (!Number.isFinite(durationMin)) throw new Error('Elegí una duración válida.');
    const id = values.serviceId || `svc-${globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)}`;
    const duplicate = activeServices().find((item) => item.id !== id && normalizeName(item.name) === normalizeName(name));
    if (duplicate) throw new Error(`Ya existe un servicio llamado “${duplicate.name}”.`);
    const isNew = !values.serviceId;
    const roundedPrice = Math.round(price * 100) / 100;
    const entry = { id, name, category, professionalIds, price: roundedPrice, durationMin, onEvaluation, priceFrom, teamVersion: TEAM_VERSION, ...(isNew ? { custom: true, isNew: true } : {}) };
    catalogOverrides = [...catalogOverrides.filter((item) => item.id !== id), { ...catalogOverrides.find((item) => item.id === id), ...entry }];
    // La base solo guarda precios mayores a 0: un servicio "según evaluación" guarda su duración en el catálogo.
    serviceSettings = [...serviceSettings.filter((item) => item.serviceId !== id), ...(onEvaluation ? [] : [{ serviceId: id, price: roundedPrice, durationMin }])];
    saveCatalog();
    saveServiceSettings();
    closeSheet();
    renderApp();
    showToast(isNew ? `Servicio “${name}” agregado. Ya se puede usar en la agenda.` : 'Servicio actualizado. Se usa en los próximos turnos y cobros.');
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo guardar el servicio.');
  }
}

function deleteService(serviceId) {
  const service = getService(serviceId);
  if (!service) return;
  const upcoming = appointments.filter((item) => item.serviceId === serviceId && item.date >= today && (item.status === 'pending' || item.status === 'confirmed')).length;
  catalogOverrides = [...catalogOverrides.filter((item) => item.id !== serviceId), { ...catalogOverrides.find((item) => item.id === serviceId), id: serviceId, name: service.name, category: service.category, deleted: true }];
  saveCatalog();
  closeSheet();
  renderApp();
  showToast(upcoming
    ? `Servicio eliminado. Los ${upcoming} turnos ya agendados con “${service.name}” se mantienen.`
    : `Servicio “${service.name}” eliminado.`);
}

// ---------- Hoja: editar descuento ----------
function openDiscountSheet(discountId = null) {
  const item = discountId ? getDiscount(discountId) : null;
  const type = item?.type ?? 'percent';
  const html = `<form id="discount-form" novalidate autocomplete="off">
    ${sheetHead(item ? 'Editar descuento' : 'Nuevo descuento', item ? item.name : 'Agregar descuento', 'Aparece como opción al registrar un cobro.')}
    <div class="sheet-scroll">
      <input type="hidden" name="discountId" value="${esc(item?.id ?? '')}">
      <input type="hidden" name="type" value="${esc(type)}">
      <label class="field">Nombre<input name="name" type="text" maxlength="40" placeholder="Ej. Día de la Madre" value="${esc(item?.name ?? '')}"></label>
      <div class="group">
        <span class="label">Tipo de descuento</span>
        <div class="segmented" role="group" aria-label="Tipo de descuento">
          <button type="button" data-discount-type="percent" ${pressed(type === 'percent')}>Porcentaje (%)</button>
          <button type="button" data-discount-type="amount" ${pressed(type === 'amount')}>Monto fijo ($)</button>
        </div>
      </div>
      <label class="field"><span id="discount-value-label">${type === 'amount' ? 'Monto a descontar (UYU)' : 'Porcentaje a descontar'}</span>
        <span class="input-money"><span id="discount-unit">${type === 'amount' ? '$' : '%'}</span><input name="value" type="text" inputmode="decimal" maxlength="10" placeholder="0" value="${item ? esc(String(item.value).replace('.', ',')) : ''}"></span>
        <span class="hint">Al cobrar se precarga este valor y se puede cambiar en el momento.</span>
      </label>
      <p class="alert" role="alert" hidden></p>
      ${item ? `<button type="button" class="btn btn-danger" data-discount-delete="${esc(item.id)}">Eliminar descuento</button>` : ''}
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="close-sheet">Volver</button><button type="submit" class="btn btn-gold grow">Guardar descuento</button></div></div>
  </form>`;
  openSheet('discount', html, { data: { discountId } });
}

function setDiscountType(form, type) {
  setHidden(form, 'type', type);
  form.querySelectorAll('[data-discount-type]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.discountType === type)));
  form.querySelector('#discount-unit').textContent = type === 'amount' ? '$' : '%';
  form.querySelector('#discount-value-label').textContent = type === 'amount' ? 'Monto a descontar (UYU)' : 'Porcentaje a descontar';
}

function submitDiscountForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const name = String(values.name ?? '').trim();
    if (!name) throw new Error('Escribí el nombre del descuento.');
    const type = values.type === 'amount' ? 'amount' : 'percent';
    const value = parseAmountInput(values.value);
    if (!(value > 0)) throw new Error(type === 'amount' ? 'Ingresá un monto mayor a $ 0.' : 'Ingresá un porcentaje mayor a 0.');
    if (type === 'percent' && value > 100) throw new Error('El porcentaje no puede ser mayor a 100 %.');
    if (type === 'amount' && value >= 10000000) throw new Error('El monto es demasiado grande.');
    const duplicate = getDiscounts().find((item) => item.id !== values.discountId && normalizeName(item.name) === normalizeName(name));
    if (duplicate) throw new Error(`Ya existe un descuento llamado “${duplicate.name}”.`);
    const id = values.discountId || globalThis.crypto?.randomUUID?.() || `desc-${Date.now()}`;
    const current = getDiscount(id);
    const order = current?.order ?? Math.max(0, ...getDiscounts().map((item) => item.order ?? 0)) + 1;
    const setting = { id, name, type, value: Math.round(value * 100) / 100, order };
    discountSettings = [...discountSettings.filter((item) => item.id !== id), setting];
    saveDiscountSettings();
    closeSheet();
    renderApp();
    showToast(current ? 'Descuento actualizado.' : 'Descuento agregado. Ya aparece al cobrar.');
  } catch (error) {
    showSheetError(form, error instanceof Error ? error.message : 'No se pudo guardar el descuento.');
  }
}

// ---------- Hoja: cuenta ----------
const syncTexts = {
  local: isDesktopWeb()
    ? { pill: 'Esta computadora', title: 'Guardado solo en esta computadora', detail: 'Para compartir la agenda con el equipo hay que conectar la base de datos.' }
    : { pill: 'Este celular', title: 'Guardado solo en este celular', detail: 'Para compartir la agenda con el equipo hay que conectar la base de datos.' },
  online: { pill: 'Al día', title: 'Todo al día', detail: 'Los cambios se comparten con el equipo al instante.' },
  syncing: { pill: 'Guardando', title: 'Guardando cambios…', detail: 'Se están enviando al resto del equipo.' },
  offline: { pill: 'Sin conexión', title: 'Sin conexión', detail: 'Todo queda guardado en este celular y se envía cuando vuelva la conexión.' },
};

function setSyncState(state) {
  syncState = syncTexts[state] ? state : 'online';
  const pill = document.querySelector('.sync-pill');
  pill.dataset.state = syncState;
  document.querySelector('#sync-label').textContent = syncTexts[syncState].pill;
  const box = sheet.querySelector('.sync-status');
  if (box) {
    box.dataset.state = syncState;
    box.querySelector('strong').textContent = syncTexts[syncState].title;
    box.querySelector('small').textContent = syncTexts[syncState].detail;
  }
}

function accountName() {
  if (!currentUserEmail) return sharedMode ? 'Equipo' : (isDesktopWeb() ? 'Esta computadora' : 'Este celular');
  const local = currentUserEmail.split('@')[0].replace(/[._-]+/g, ' ');
  return capitalize(local);
}

function updateAccountInitial() {
  document.querySelector('#account-initial').textContent = currentUserEmail ? currentUserEmail[0].toLocaleUpperCase('es-UY') : 'S';
}

function openAccountSheet() {
  const texts = syncTexts[syncState];
  const html = `<div class="account-head"><span class="avatar" aria-hidden="true">${esc(currentUserEmail ? currentUserEmail[0].toLocaleUpperCase('es-UY') : 'S')}</span><div><strong id="sheet-title">${esc(accountName())}</strong><small>${esc(currentUserEmail ? `${currentUserEmail} · equipo` : 'Modo local · sin base compartida')}</small></div></div>
    <div class="sync-status" data-state="${esc(syncState)}"><span class="sync-dot" aria-hidden="true"></span><div><strong>${esc(texts.title)}</strong><small>${esc(texts.detail)}</small></div></div>
    ${isProUser() ? `<p class="callout">Usuario de profesional (${esc(getProfessional(myProfessionalId)?.name ?? myProfessionalId)}): podés ver todo, confirmar o cancelar tus turnos y anotar en tus turnos y en la ficha de tus clientas. Agendar, cobrar y el resto de los cambios los hace el local.</p>` : ''}
    <div class="account-actions">
      ${canEditSettings() ? '<button type="button" class="btn btn-wash" data-action="open-settings">Ajustes del local · comisiones, horario, equipo</button>' : ''}
      <button type="button" class="btn" data-action="test-notification">Probar aviso de turno (1 h antes)</button>
      ${sharedMode ? '<button type="button" class="btn" data-action="change-password">Cambiar mi contraseña</button>' : ''}
      ${sharedMode && isOwner ? '<button type="button" class="btn btn-wash" data-action="open-team">Equipo · invitar o quitar personas</button>' : ''}
      ${sharedMode
    ? '<button type="button" class="btn btn-danger" data-action="logout">Cerrar sesión</button>'
    : '<button type="button" class="btn btn-danger" data-action="reset-demo">Borrar datos y volver a la demostración</button>'}
    </div>`;
  openSheet('account', html);
}

// ---------- Hoja: cambiar mi contraseña ----------
function openPasswordSheet() {
  const html = `<form id="password-form" novalidate autocomplete="off">
    ${sheetHead('Tu cuenta', 'Cambiar mi contraseña', esc(currentUserEmail))}
    <div class="sheet-scroll">
      <label class="field">Contraseña nueva<input name="password" type="password" autocomplete="new-password" minlength="8"></label>
      <label class="field">Repetir contraseña nueva<input name="password2" type="password" autocomplete="new-password" minlength="8"></label>
      <span class="hint">Al menos 8 caracteres. Usá letras y números.</span>
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="open-account">Volver</button><button type="submit" class="btn btn-gold grow">Guardar contraseña</button></div></div>
  </form>`;
  openSheet('password', html);
}

function passwordProblem(password, repeat) {
  if (String(password).length < 8) return 'La contraseña tiene que tener al menos 8 caracteres.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Usá letras y números en la contraseña.';
  if (password !== repeat) return 'Las dos contraseñas no coinciden.';
  return '';
}

async function submitPasswordForm(form) {
  const { password, password2 } = Object.fromEntries(new FormData(form).entries());
  const problem = passwordProblem(password, password2);
  if (problem) { showSheetError(form, problem); return; }
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) throw error;
    closeSheet();
    showToast('Contraseña cambiada. La próxima vez entrá con la nueva.');
  } catch (error) {
    showSheetError(form, /different|same/i.test(String(error?.message)) ? 'La contraseña nueva tiene que ser distinta de la actual.' : 'No se pudo cambiar la contraseña. Revisá tu conexión e intentá de nuevo.');
  } finally {
    button.disabled = false;
  }
}

// ---------- Hoja: equipo (solo la dueña) ----------
function rpcErrorMessage(error, fallback) {
  const message = String(error?.message ?? '');
  return /[áéíóúñ]|Solo la dueña|No se puede|válido/.test(message) ? message : fallback;
}

async function openTeamSheet(notice = '') {
  openSheet('team', `${sheetHead('Solo la dueña', 'Equipo', 'Quién puede entrar a la app')}<div class="sheet-scroll"><p class="note">Cargando el equipo…</p></div>`, { size: 'tall' });
  const { data, error } = await supabaseClient.rpc('team_list');
  if (sheetState?.kind !== 'team') return;
  if (error) {
    sheetBody.querySelector('.sheet-scroll').innerHTML = `<p class="alert" role="alert">${esc(rpcErrorMessage(error, 'No se pudo cargar el equipo. Revisá tu conexión.'))}</p>`;
    return;
  }
  const rows = (data ?? []).map((member) => {
    const email = esc(member.email);
    const state = member.has_account
      ? '<span class="state-pill state-ok">Con cuenta</span>'
      : member.invite_pending ? '<span class="state-pill state-wait">Código enviado · sin cuenta todavía</span>' : '<span class="state-pill state-none">Sin cuenta ni código</span>';
    const actions = member.is_owner
      ? ''
      : `<div class="team-row-actions"><button type="button" class="btn btn-wash" data-team-code="${email}" data-name="${esc(member.name ?? '')}">Nuevo código</button><button type="button" class="btn btn-danger" data-team-remove="${email}">Quitar</button></div>`;
    const access = member.is_owner ? '' : member.professional_id
      ? `<span class="state-pill state-pro">Profesional · ${esc(getProfessional(member.professional_id)?.name ?? member.professional_id)} · solo consulta</span>`
      : '<span class="state-pill state-full">Acceso completo</span>';
    return `<div class="team-row"><span class="avatar" aria-hidden="true">${esc((member.name || member.email)[0].toLocaleUpperCase('es-UY'))}</span>
      <div class="team-row-main"><strong>${esc(member.name || member.email.split('@')[0])}${member.is_owner ? ' · dueña' : ''}</strong><small>${email}</small>${access}${state}</div>${actions}</div>`;
  }).join('');
  const html = `<form id="team-form" novalidate autocomplete="off">
    ${sheetHead('Solo la dueña', 'Equipo', 'Quién puede entrar a la app')}
    <div class="sheet-scroll">
      ${notice ? `<p class="callout">${esc(notice)}</p>` : ''}
      <div class="team-list">${rows || '<div class="history-empty">Todavía no hay nadie.</div>'}</div>
      <p class="note">“Nuevo código” sirve si alguien olvidó su contraseña: su acceso anterior se borra y crea la cuenta de nuevo con el código. Los turnos y datos no se pierden.</p>
      <div class="divider"></div>
      <p class="section-label">Invitar a una persona</p>
      <label class="field">Nombre<input name="name" type="text" maxlength="40" placeholder="Ej. Carol"></label>
      <label class="field">Email<input name="email" type="email" inputmode="email" maxlength="120" placeholder="nombre@gmail.com"></label>
      <div class="group"><span class="label">Qué puede hacer</span>
        <input type="hidden" name="access" value="full">
        <div class="chip-grid access-chips">
          <button type="button" class="chip" data-access-pick="full" ${pressed(true)}>Todo · agendar y cobrar</button>
          ${professionals.map((person) => `<button type="button" class="chip" data-access-pick="${esc(person.id)}" ${pressed(false)}>Profesional: ${esc(person.name)}</button>`).join('')}
        </div>
        <span class="hint" id="access-hint">Puede agendar, cobrar y cambiar todo, como el celular del local.</span>
      </div>
      <p class="alert" role="alert" hidden></p>
    </div>
    <div class="sheet-foot"><div class="sheet-foot-row"><button type="button" class="btn" data-action="open-account">Volver</button><button type="submit" class="btn btn-gold grow">Generar código</button></div></div>
  </form>`;
  openSheet('team', html, { size: 'tall' });
}

function inviteMessage(name, email, code) {
  return `¡Hola${name ? ` ${name}` : ''}! Te habilité en la app de ${BUSINESS_NAME}.\n\n`
    + `1. Abrí la app y tocá “Crear mi cuenta”.\n2. Email: ${email}\n3. Código: ${code}\n4. Elegí tu contraseña.\n\n`
    + 'El código sirve una sola vez y vence en 7 días.';
}

function showInviteCode(name, email, code) {
  const message = inviteMessage(name, email, code);
  const html = `${sheetHead('Código de invitación', name || email, esc(email))}
    <div class="sheet-scroll">
      <div class="code-box"><small>Código</small><strong>${esc(code)}</strong><span>Sirve una sola vez · vence en 7 días</span></div>
      <p class="note">Mandale este mensaje. Con su email y el código, ella elige su propia contraseña en “Crear mi cuenta”.</p>
      <textarea class="code-message" id="invite-message" readonly>${esc(message)}</textarea>
    </div>
    <div class="sheet-foot">
      <div class="sheet-foot-row"><button type="button" class="btn grow" data-action="copy-invite">Copiar mensaje</button><button type="button" class="btn btn-whatsapp grow" data-action="share-invite">${ICON.whatsapp}WhatsApp</button></div>
      <button type="button" class="btn" data-action="open-team">Volver al equipo</button>
    </div>`;
  openSheet('invite-code', html, { size: 'tall', data: { message } });
}

async function submitTeamForm(form) {
  const values = Object.fromEntries(new FormData(form).entries());
  const email = String(values.email ?? '').trim().toLocaleLowerCase('es-UY');
  const name = String(values.name ?? '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { showSheetError(form, 'Escribí un email válido.'); return; }
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  const access = String(values.access || 'full');
  let { data, error } = await supabaseClient.rpc('team_invite', { p_email: email, p_name: name || null, p_access: access });
  // Base todavía sin actualizar (v4): solo se puede invitar con acceso completo.
  if (error && /PGRST202|function|schema cache/i.test(`${error.code} ${error.message}`)) {
    if (access !== 'full') {
      button.disabled = false;
      showSheetError(form, 'Para crear usuarios de profesional primero hay que actualizar la base de datos (archivo v4-profesionales.sql en Supabase).');
      return;
    }
    ({ data, error } = await supabaseClient.rpc('team_invite', { p_email: email, p_name: name || null }));
  }
  button.disabled = false;
  if (error) { showSheetError(form, rpcErrorMessage(error, 'No se pudo generar el código. Revisá tu conexión.')); return; }
  showInviteCode(name, email, data);
}

function shareTextOnWhatsApp(text) {
  if (androidBridge) { androidBridge.openWhatsAppChat('', text); return; }
  const link = document.createElement('a');
  link.href = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  link.target = '_blank';
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
}

async function copyInviteMessage() {
  const box = sheet.querySelector('#invite-message');
  const text = sheetState?.message ?? box?.value ?? '';
  try {
    await navigator.clipboard.writeText(text);
    showToast('Mensaje copiado. Pegalo en el chat de la persona.');
  } catch {
    box?.focus();
    box?.select();
    showToast('Mantené apretado el texto para copiarlo.');
  }
}

let bannerTimer;
function showNotifBanner(title, body) {
  const banner = document.querySelector('#notif-banner');
  banner.innerHTML = `<span class="notif-icon" aria-hidden="true">${ICON.calendar}</span><span class="notif-text"><small><span>${esc(BUSINESS_NAME)}</span><span>ahora</span></small><strong>${esc(title)}</strong><span>${esc(body)}</span></span>`;
  banner.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { banner.hidden = true; }, 6000);
}

function nextAppointmentForNotice() {
  const now = Date.now();
  return enrichAppointments(appointments.filter((item) => item.status === 'pending' || item.status === 'confirmed'))
    .map((item) => ({ ...item, at: new Date(`${item.date}T${item.time}:00`).getTime() }))
    .filter((item) => item.at > now)
    .sort((a, b) => a.at - b.at)[0];
}

function testNotification() {
  const next = nextAppointmentForNotice();
  const title = next ? `Turno en 1 hora · ${next.time} hs` : 'Turno en 1 hora';
  const body = next ? `${next.clientName} · ${next.serviceName}${next.professionalName !== 'Sin asignar' ? ` con ${next.professionalName}` : ''}` : 'Así vas a ver el aviso antes de cada turno.';
  if (androidBridge && typeof androidBridge.scheduleReminders === 'function') {
    scheduleAppointmentReminders({ id: `prueba-${Date.now()}`, at: Date.now() + 5000, title, body });
    closeSheet();
    showToast('En 5 segundos llega un aviso de prueba. Si no aparece, revisá que la app tenga permiso de notificaciones.');
    return;
  }
  closeSheet();
  showNotifBanner(title, body);
}

// ---------- Botón "atrás" de Android ----------
window.spazioHandleBack = () => {
  const list = document.querySelector('#name-suggestions:not([hidden]), #client-suggestions:not([hidden]), .sale-name-wrap .suggest-list:not([hidden])');
  if (list) { list.hidden = true; return true; }
  if (sheet.open) {
    if (sheetState?.kind === 'client-form' && sheetState.editingClientKey) { openClientSheet(sheetState.editingClientKey); return true; }
    closeSheet();
    return true;
  }
  if (searchOpen) { searchOpen = false; currentClient = 'all'; renderApp(); return true; }
  if (currentView !== 'agenda') { goToView('agenda'); return true; }
  if (agendaMode !== 'day') { agendaMode = 'day'; renderApp(); return true; }
  return false;
};

function resetDemoData(button) {
  if (sharedMode) return;
  if (needsSecondTap(button, '¿Borrar todo? Tocá de nuevo')) return;
  appointments = createDemoAppointments(today);
  deletedClientPhones = new Set();
  saveDeletedClientPhones();
  clientProfiles = profilesFromAppointments(appointments);
  financialEntries = [];
  try { storage?.removeItem(TICKETS_STORAGE_KEY); } catch { /* nada */ }
  selectedDate = today;
  clientQuery = '';
  currentStatus = 'all';
  currentProfessional = 'all';
  currentClient = 'all';
  saveClientProfiles();
  saveFinancialEntries();
  saveAppointments();
  closeSheet();
  currentView = 'agenda';
  renderApp();
  showToast('Datos de demostración restablecidos.');
}

// Seña que todavía está esperando al turno (si se cancela el último turno que la usa, hay que decidir qué pasa).
function pendingDepositFor(appointment) {
  if (!appointment?.depositEntryId || appointment.depositOutcome) return null;
  if (usedDepositIds().has(appointment.depositEntryId)) return null;
  const others = appointments.filter((item) => item.id !== appointment.id && item.depositEntryId === appointment.depositEntryId && item.status !== 'cancelled');
  if (others.length) return null;
  return financialEntries.find((entry) => entry.id === appointment.depositEntryId) ?? null;
}

function openDepositCancelSheet(id) {
  const appointment = appointments.find((item) => item.id === id);
  const entry = pendingDepositFor(appointment);
  if (!entry) return;
  const html = `${sheetHead('Cancelar turno', '¿Qué pasa con la seña?', esc(`${appointment.clientName} pagó ${formatMoney(entry.amount)} de seña el ${formatShortDate(entry.date)} (${paymentMethodLabels[entry.paymentMethod] ?? ''}).`))}
    <div class="sheet-scroll">
      <div class="sheet-actions">
        <button type="button" class="btn btn-wash" data-deposit-outcome="kept" data-id="${esc(id)}">La seña queda para el local</button>
        <button type="button" class="btn btn-danger" data-deposit-outcome="refunded" data-id="${esc(id)}">Devolver la seña</button>
        <button type="button" class="btn" data-action="close-sheet">No cancelar</button>
      </div>
      <p class="note">Si se devuelve, queda anotado como egreso de hoy ("Devolución de seña").</p>
    </div>`;
  openSheet('deposit-cancel', html, { data: { id } });
}

function resolveDepositCancel(id, outcome) {
  const appointment = appointments.find((item) => item.id === id);
  const entry = pendingDepositFor(appointment);
  if (!appointment) return;
  appointments = appointments.map((item) => {
    if (item.id === id) return { ...setAppointmentStatus(item, 'cancelled'), ...(entry ? { depositOutcome: outcome } : {}) };
    if (entry && item.depositEntryId === entry.id) return { ...item, depositOutcome: outcome };
    return item;
  });
  if (entry && outcome === 'refunded') {
    const refund = createExpenseEntry({ date: today, category: 'devolucion', description: `Devolución de seña — ${appointment.clientName}`, amount: entry.amount, paymentMethod: entry.paymentMethod });
    financialEntries = [...financialEntries, refund];
    saveFinancialEntries();
  }
  saveAppointments();
  closeSheet();
  renderApp();
  showToast(entry && outcome === 'refunded'
    ? `Turno cancelado. Seña de ${formatMoney(entry.amount)} devuelta (anotada como egreso).`
    : `Turno cancelado. La seña${entry ? ` de ${formatMoney(entry.amount)}` : ''} queda para el local.`);
}

// ---------- Usuario profesional: lo único que puede cambiar ----------
const PRO_ALLOWED_FORMS = new Set(['login-form', 'password-form', 'pro-note-form', 'pro-client-note-form', 'timeoff-form']);
const PRO_BLOCKED = [
  '#fab', '[data-action="fab"]',
  '[data-appointment-action="complete"]', '[data-appointment-action="edit"]', '[data-appointment-action="delete"]', '[data-appointment-action="finish-unpaid"]',
  '[data-action="new-appointment-for"]', '[data-action="new-appointment-service"]', '[data-action="pay-later"]',
  '[data-action="sell-giftcard"]', '[data-action="sell-coupon"]', '[data-action="sell-promo"]', '[data-action="promo-templates"]', '[data-action="promo-template-new"]', '[data-promo-sell]', '[data-action="new-discount"]', '[data-action="coupon-templates"]', '[data-action="coupon-template-new"]',
  '[data-action="reset-demo"]', '[data-action="open-team"]', '[data-action="open-settings"]', '[data-pro-edit]', '[data-settings-section]', '[data-msg-edit]',
  '[data-entry-delete]', '[data-entry-method]', '[data-entry-prepaid-remove]', '[data-bday-send]', '[data-stamp-redeem]', '[data-stamp-prize]', '[data-client-nudge]', '[data-promo-finish]', '[data-promo-friend]',
  '[data-service-edit]', '[data-service-delete]', '[data-discount-edit]', '[data-discount-delete]', '[data-client-edit]', '[data-client-delete]', '[data-ficha-open]',
  '[data-coupon-template]', '[data-coupon-template-edit]', '[data-coupon-template-delete]', '[data-deposit-outcome]',
].join(',');

function proBlockedToast() {
  showToast('Tu usuario es de consulta: eso lo hace el local o Mónica.');
}

// Bloqueo antes que cualquier otro manejador.
document.addEventListener('click', (event) => {
  if (!isProUser()) return;
  const blocked = event.target.closest?.(PRO_BLOCKED);
  if (!blocked) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  proBlockedToast();
}, true);
document.addEventListener('submit', (event) => {
  if (!isProUser() || PRO_ALLOWED_FORMS.has(event.target?.id)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  proBlockedToast();
}, true);

function proOwns(appointment) {
  return isProUser() && appointment?.professionalId === myProfessionalId;
}

function applyLocalAppointmentChange(id, change) {
  appointments = appointments.map((item) => (item.id === id ? { ...change(item), updatedAt: new Date().toISOString() } : item));
  try { writeAppointments(storage, STORAGE_KEY, appointments); } catch { /* sin almacenamiento */ }
  scheduleAppointmentReminders();
}

async function proUpdateAppointment(id, { status = null, notes = null } = {}) {
  const appointment = appointments.find((item) => item.id === id);
  if (!proOwns(appointment)) { showToast('Ese turno no es tuyo.'); return false; }
  if (sharedMode) {
    if (!supabaseClient || !navigator.onLine) { showToast('Necesitás conexión a internet para hacer este cambio.'); return false; }
    const { error } = await supabaseClient.rpc('pro_update_appointment', { p_id: id, p_status: status, p_notes: notes });
    if (error) { showToast(rpcErrorMessage(error, 'No se pudo guardar. Revisá tu conexión.')); return false; }
  }
  applyLocalAppointmentChange(id, (item) => {
    let next = status ? setAppointmentStatus(item, status) : item;
    if (notes !== null) next = { ...next, notes };
    return next;
  });
  renderApp();
  return true;
}

async function proChangeStatus(id, status) {
  const target = appointments.find((item) => item.id === id);
  if (await proUpdateAppointment(id, { status })) {
    closeSheet();
    showToast(status === 'confirmed' ? `Turno de ${firstName(target.clientName)} confirmado.` : 'Turno cancelado. El horario quedó libre.');
  }
}

async function submitProNoteForm(form) {
  const notes = String(new FormData(form).get('notes') ?? '').trim().slice(0, 500);
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  const ok = await proUpdateAppointment(form.dataset.id, { notes });
  button.disabled = false;
  if (ok) { showToast('Nota guardada.'); openAppointmentSheet(form.dataset.id); }
}

async function submitProClientNoteForm(form) {
  const note = String(new FormData(form).get('note') ?? '').trim().slice(0, 300);
  if (!note) { showSheetError(form, 'Escribí la nota.'); return; }
  const key = form.dataset.key;
  const profile = clientProfiles.find((item) => profileKey(item) === key);
  if (!profile) return;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  if (sharedMode) {
    if (!supabaseClient || !navigator.onLine) { button.disabled = false; showToast('Necesitás conexión a internet para hacer este cambio.'); return; }
    const { error } = await supabaseClient.rpc('pro_client_note', { p_phone_key: key, p_note: note });
    if (error) { button.disabled = false; showSheetError(form, rpcErrorMessage(error, 'No se pudo guardar la nota. Revisá tu conexión.')); return; }
  }
  const today2 = new Date();
  const stamp = `[${String(today2.getDate()).padStart(2, '0')}/${String(today2.getMonth() + 1).padStart(2, '0')} ${getProfessional(myProfessionalId)?.name ?? ''}]`;
  const updated = { ...profile, observations: [profile.observations, `${stamp} ${note}`].filter(Boolean).join('\n'), updatedAt: new Date().toISOString() };
  clientProfiles = clientProfiles.map((item) => (item === profile ? updated : item));
  try { writeClientProfiles(storage, CLIENTS_STORAGE_KEY, clientProfiles); } catch { /* sin almacenamiento */ }
  showToast('Nota agregada a la ficha.');
  openClientSheet(key);
}

// Para la profesional: ¿la clienta tiene o tuvo turno con ella?
function proSeesClient(profile) {
  return isProUser() && appointments.some((item) => item.professionalId === myProfessionalId && belongsToProfile(item, profile));
}

function changeStatus(id, status) {
  const target = appointments.find((appointment) => appointment.id === id);
  if (!target) return;
  appointments = appointments.map((appointment) => appointment.id === id
    ? setAppointmentStatus(appointment, status)
    : appointment);
  saveAppointments();
  renderApp();
  const messages = {
    confirmed: `Turno de ${firstName(target.clientName)} confirmado.`,
    completed: 'Turno marcado como realizado.',
    cancelled: 'Turno cancelado. El horario quedó libre.',
  };
  showToast(messages[status] ?? 'Turno actualizado.');
}

// ---------- Eventos ----------
document.addEventListener('click', (event) => {
  const target = event.target;
  if (handleTimePickerClick(target)) return;

  // Selector de servicios en dos pasos: categoría → servicio.
  const pickerCat = target.closest('[data-picker-cat]');
  if (pickerCat) {
    const list = pickerCat.closest('.picker-list');
    list.querySelector('.picker-cats').hidden = true;
    list.querySelectorAll('.picker-cat-group').forEach((group) => { group.hidden = group.dataset.catGroup !== pickerCat.dataset.pickerCat; });
    list.scrollTop = 0;
    return;
  }
  if (target.closest('[data-picker-back]')) { resetServicePicker(target.closest('.picker-list')); return; }
  const anyPickerToggle = target.closest('.picker-toggle');
  if (anyPickerToggle) {
    const list = anyPickerToggle.parentElement.querySelector('.picker-list');
    queueMicrotask(() => { if (list && !list.hidden) resetServicePicker(list); });
  }

  const viewButton = target.closest('[data-view]');
  if (viewButton) {
    event.preventDefault();
    goToView(viewButton.dataset.view);
    return;
  }

  const actionButton = target.closest('[data-action]');
  if (actionButton) {
    const action = actionButton.dataset.action;
    if (action === 'fab') {
      if (currentView === 'agenda') openAppointmentForm();
      else if (currentView === 'clients') openClientForm();
      else if (currentView === 'services') openServiceSheet(null);
      else if (currentView === 'finances') openExpenseSheet();
    }
    if (action === 'close-sheet') closeSheet();
    if (action === 'open-account') openAccountSheet();
    if (action === 'test-notification') testNotification();
    if (action === 'download-receipt') downloadReceipt();
    if (action === 'sell-giftcard') openGiftSellSheet();
    if (action === 'share-receipt') shareReceipt();
    if (action === 'share-receipt-text') shareReceiptText();
    if (action === 'send-reminder') { sendReminder(actionButton.dataset.id); closeSheet(); }
    if (action === 'previous-day' || action === 'next-day') {
      const forward = action === 'next-day' ? 1 : -1;
      if (agendaMode === 'month') selectedDate = `${shiftMonth(selectedDate.slice(0, 7), forward)}-01`;
      else selectedDate = shiftDate(selectedDate, (agendaMode === 'week' ? 7 : 1) * forward);
      renderApp();
    }
    if (action === 'today') { selectedDate = today; renderApp(); }
    if (action === 'previous-month' || action === 'next-month') {
      const forward = action === 'next-month' ? 1 : -1;
      if (financeMode === 'day') financeAnchor = shiftDate(financeAnchor, forward);
      else if (financeMode === 'week') financeAnchor = shiftDate(financeAnchor, 7 * forward);
      else financeAnchor = `${shiftMonth(financeAnchor.slice(0, 7), forward)}-01`;
      renderApp();
    }
    if (action === 'finance-today') { financeAnchor = today; renderApp(); }
    if (action === 'report-previous' || action === 'report-next') {
      const forward = action === 'report-next' ? 1 : -1;
      if (reportMode === 'week') reportAnchor = shiftDate(reportAnchor, 7 * forward);
      else if (reportMode === 'year') reportAnchor = `${Number(reportAnchor.slice(0, 4)) + forward}-01-01`;
      else reportAnchor = `${shiftMonth(reportAnchor.slice(0, 7), forward)}-01`;
      renderApp();
    }
    if (action === 'report-today') { reportAnchor = today; renderApp(); }
    if (action === 'pay-later') {
      const form = actionButton.closest('form');
      finishUnpaid(selectedCharges(form).map((item) => item.id));
    }
    if (action === 'sell-coupon') openCouponEditor('sell');
    if (action === 'coupon-templates') openCouponTemplatesSheet();
    if (action === 'coupon-template-new') openCouponEditor('template');
    if (action === 'sell-promo') openCouponEditor('sell', '', 'promo');
    if (action === 'promo-templates') openCouponTemplatesSheet('promo');
    if (action === 'promo-template-new') openCouponEditor('template', '', 'promo');
    if (action === 'coupon-add-item') {
      const form = actionButton.closest('form');
      updateCouponItems(form, (items) => {
        const used = new Set(items.map((item) => item.serviceId));
        const allowed = new Set(couponCategories(form.dataset.variant));
        const service = activeServices().filter((item) => allowed.has(item.category)).find((item) => !used.has(item.id));
        if (service) items.push({ serviceId: service.id, sessions: form.dataset.variant === 'promo' ? 3 : 5 });
      });
    }
    if (action === 'add-service-line') {
      const form = actionButton.closest('form');
      updateExtras(form, (extras) => {
        const used = new Set([form.elements.serviceId.value, ...extras.map((item) => item.serviceId)]);
        const service = activeServices().find((item) => !used.has(item.id)) ?? activeServices()[0];
        const chain = formChain({ ...Object.fromEntries(new FormData(form).entries()), extras: JSON.stringify(extras) });
        const lastEnd = Math.max(...chain.filter((item) => Number.isFinite(item.start)).map((item) => item.start + item.durationMin));
        extras.push({ serviceId: service.id, professionalId: service.professionalIds?.[0] ?? '', time: Number.isFinite(lastEnd) ? minutesToTime(lastEnd) : '' });
        // Si el primer servicio ya tiene hora, se pasa a elegir la del nuevo (con los horarios anteriores bloqueados).
        if (Number.isFinite(lastEnd)) setHidden(form, 'activeLine', String(extras.length));
      });
    }
    if (action === 'toggle-search') {
      searchOpen = !searchOpen || agendaMode !== 'day';
      agendaMode = 'day';
      if (!searchOpen) currentClient = 'all';
      renderApp();
      if (searchOpen) document.querySelector('#client-typeahead')?.focus();
    }
    if (action === 'clear-client') { currentClient = 'all'; renderApp(); document.querySelector('#client-typeahead')?.focus(); }
    if (action === 'reset-demo') resetDemoData(actionButton);
    if (action === 'logout') logout(actionButton);
    if (action === 'toggle-service-list') {
      const list = sheet.querySelector('#service-list');
      list.hidden = !list.hidden;
      actionButton.setAttribute('aria-expanded', String(!list.hidden));
      if (!list.hidden) list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
    }
    if (action === 'new-appointment-for') {
      const profile = clientProfiles.find((item) => profileKey(item) === actionButton.dataset.phone);
      if (profile) openAppointmentForm(null, { clientName: profile.name, phone: profile.phone, allergies: profile.allergies, observations: profile.observations, birthday: birthdayOf(profile) });
    }
    if (action === 'new-appointment-service') {
      const serviceId = actionButton.dataset.service;
      openAppointmentForm(null, { serviceId, professionalId: getService(serviceId)?.professionalIds?.[0] ?? '' });
    }
    if (action === 'back-to-client' && sheetState?.editingClientKey) openClientSheet(sheetState.editingClientKey);
    else if (action === 'back-to-client' && sheetState?.phoneKey) openClientSheet(sheetState.phoneKey);
    if (action === 'new-discount') openDiscountSheet();
    if (action === 'change-password') openPasswordSheet();
    if (action === 'open-team') openTeamSheet();
    if (action === 'open-settings') { if (canEditSettings()) openSettingsSheet(); else settingsBlockedToast(); }
    if (action === 'open-birthdays') openBirthdaysSheet();
    if (action === 'open-overdue') openOverdueSheet();
    if (action === 'new-timeoff') openTimeOffForm(null, { date: selectedDate });
    if (action === 'send-deposit-notice') {
      const id = actionButton.dataset.id;
      const appointment = appointments.find((item) => item.id === id);
      if (appointment) openWhatsApp(appointment.phone, depositNoticeText(id));
      closeSheet();
    }
    if (action === 'copy-invite') copyInviteMessage();
    if (action === 'share-invite') shareTextOnWhatsApp(sheetState?.message ?? '');
    if (action === 'forgot-password') {
      const note = document.querySelector('#forgot-note');
      note.hidden = !note.hidden;
    }
    if (action === 'duration-minus' || action === 'duration-plus') {
      const form = actionButton.closest('form');
      setServiceDuration(form, Number(form.elements.durationMin.value) + (action === 'duration-plus' ? 15 : -15));
    }
    return;
  }

  // ----- Selecciones dentro de las hojas -----
  const servicePick = target.closest('[data-service-pick]');
  if (servicePick) {
    const form = servicePick.closest('form');
    const serviceId = servicePick.dataset.servicePick;
    setHidden(form, 'serviceId', serviceId);
    const suggested = getService(serviceId)?.professionalIds ?? [];
    if (!suggested.includes(form.elements.professionalId.value)) setHidden(form, 'professionalId', suggested[0] ?? '');
    const serviceList = form.querySelector('#service-list');
    serviceList.innerHTML = servicePickerHTML(serviceId);
    serviceList.hidden = true;
    form.querySelector('[data-action="toggle-service-list"]').setAttribute('aria-expanded', 'false');
    refreshAppointmentForm();
    return;
  }
  const depositNotice = target.closest('[data-deposit-notice]');
  if (depositNotice) { openDepositNoticeSheet(depositNotice.dataset.depositNotice); return; }
  const depositPaid = target.closest('[data-deposit-paid]');
  if (depositPaid) {
    openAppointmentForm(depositPaid.dataset.depositPaid, { depositNow: true });
    setTimeout(() => sheet.querySelector('#deposit-group')?.scrollIntoView({ block: 'center' }), 120);
    return;
  }
  const depositWhen = target.closest('[data-deposit-when]');
  if (depositWhen) {
    const form = depositWhen.closest('form');
    setHidden(form, 'depositWhen', depositWhen.dataset.depositWhen);
    refreshAppointmentForm();
    return;
  }
  const depositPick = target.closest('[data-deposit-pick]');
  if (depositPick) {
    const form = depositPick.closest('form');
    setHidden(form, 'depositPercent', depositPick.dataset.depositPick);
    form.elements.depositAmount.dataset.manual = '';
    refreshAppointmentForm();
    return;
  }
  const depositMethod = target.closest('[data-deposit-method]');
  if (depositMethod) { setHidden(depositMethod.closest('form'), 'depositMethod', depositMethod.dataset.depositMethod); refreshAppointmentForm(); return; }
  const depositOutcome = target.closest('[data-deposit-outcome]');
  if (depositOutcome) { resolveDepositCancel(depositOutcome.dataset.id, depositOutcome.dataset.depositOutcome); return; }
  const proPick = target.closest('[data-pro-pick]');
  if (proPick) { setHidden(proPick.closest('form'), 'professionalId', proPick.dataset.proPick); refreshAppointmentForm(); return; }
  const linePick = target.closest('[data-line-pick]');
  if (linePick) {
    const form = linePick.closest('form');
    setHidden(form, 'activeLine', linePick.dataset.linePick);
    refreshAppointmentForm();
    form.querySelector('#slot-grid')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  const slotPick = target.closest('[data-slot]');
  if (slotPick) {
    const form = slotPick.closest('form');
    setLineTime(form, slotPick.dataset.slot);
    form.querySelector('#appointment-error').dataset.kind = '';
    refreshAppointmentForm();
    return;
  }
  const sourcePick = target.closest('[data-source-pick]');
  if (sourcePick) { setHidden(sourcePick.closest('form'), 'source', sourcePick.dataset.sourcePick); refreshAppointmentForm(); return; }
  const discountPick = target.closest('[data-discount-pick]');
  if (discountPick) {
    const form = discountPick.closest('form');
    const reason = discountPick.dataset.discountPick;
    setHidden(form, 'discountReason', reason);
    const preset = getDiscount(reason);
    if (preset) { setHidden(form, 'discountType', preset.type); form.elements.discountValue.value = String(preset.value).replace('.', ','); }
    else form.elements.discountValue.value = '';
    updateDiscountUI();
    if (reason !== 'none' && !form.elements.discountValue.value) form.elements.discountValue.focus();
    return;
  }
  const unitPick = target.closest('[data-unit-pick]');
  if (unitPick) { setHidden(unitPick.closest('form'), 'discountType', unitPick.dataset.unitPick); updateDiscountUI(); return; }
  const payPick = target.closest('[data-pay-pick]');
  if (payPick) {
    const form = payPick.closest('form');
    setHidden(form, 'paymentMethod', payPick.dataset.payPick);
    if (form.id === 'income-form') updateDiscountUI();
    else form.querySelectorAll('[data-pay-pick]').forEach((button) => button.setAttribute('aria-pressed', String(button === payPick)));
    return;
  }
  const categoryPick = target.closest('[data-category-pick]');
  if (categoryPick) {
    const form = categoryPick.closest('form');
    setHidden(form, 'category', categoryPick.dataset.categoryPick);
    form.querySelectorAll('[data-category-pick]').forEach((button) => button.setAttribute('aria-pressed', String(button === categoryPick)));
    return;
  }
  const durationPick = target.closest('[data-duration-pick]');
  if (durationPick) { setServiceDuration(durationPick.closest('form'), Number(durationPick.dataset.durationPick)); return; }

  // ----- Agenda -----
  const modeButton = target.closest('[data-agenda-mode]');
  if (modeButton) {
    agendaMode = modeButton.dataset.agendaMode;
    if (agendaMode !== 'day') { searchOpen = false; currentClient = 'all'; }
    renderApp();
    return;
  }
  const dayPick = target.closest('[data-date-pick]');
  if (dayPick) { selectedDate = dayPick.dataset.datePick; agendaMode = 'day'; renderApp(); return; }
  const dayOpen = target.closest('[data-date-open]');
  if (dayOpen) { selectedDate = dayOpen.dataset.dateOpen; agendaMode = 'day'; renderApp(); window.scrollTo({ top: 0 }); return; }
  const statusChip = target.closest('[data-status-chip]');
  if (statusChip) { currentStatus = statusChip.dataset.statusChip; renderApp(); return; }
  const proChip = target.closest('[data-pro-filter]');
  if (proChip) { currentProfessional = proChip.dataset.proFilter; renderApp(); return; }

  // ----- Finanzas -----
  const reportModeButton = target.closest('[data-report-mode]');
  if (reportModeButton) { reportMode = reportModeButton.dataset.reportMode; renderApp(); return; }
  const reportProButton = target.closest('[data-report-pro]');
  if (reportProButton) { reportPro = reportProButton.dataset.reportPro; renderApp(); return; }
  const financeModeButton = target.closest('[data-finance-mode]');
  if (financeModeButton) { financeMode = financeModeButton.dataset.financeMode; renderApp(); return; }
  const extraToggle = target.closest('[data-extra-toggle]');
  if (extraToggle) {
    const list = extraToggle.parentElement.querySelector('[data-extra-list]');
    list.hidden = !list.hidden;
    extraToggle.setAttribute('aria-expanded', String(!list.hidden));
    if (!list.hidden) list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
    return;
  }
  const extraPick = target.closest('[data-extra-pick]');
  if (extraPick) {
    const form = extraPick.closest('form');
    extraPick.closest('[data-extra-list]').hidden = true;
    updateExtras(form, (extras) => {
      const item = extras[Number(extraPick.dataset.extraPick)];
      if (!item) return;
      item.serviceId = extraPick.dataset.service;
      const pros = getService(item.serviceId)?.professionalIds ?? [];
      if (!pros.includes(item.professionalId)) item.professionalId = pros[0] ?? '';
    });
    return;
  }
  const extraRemove = target.closest('[data-extra-remove]');
  if (extraRemove) { const form = extraRemove.closest('form'); setHidden(form, 'activeLine', '0'); updateExtras(form, (extras) => extras.splice(Number(extraRemove.dataset.extraRemove), 1)); return; }
  const extraPro = target.closest('[data-extra-pro]');
  if (extraPro) { updateExtras(extraPro.closest('form'), (extras) => { const item = extras[Number(extraPro.dataset.extraPro)]; if (item) item.professionalId = extraPro.dataset.pro; }); return; }
  const giftOpen = target.closest('[data-giftcard-open]');
  if (giftOpen) { openGiftCardSheet(giftOpen.dataset.giftcardOpen); return; }
  const waStep = target.closest('[data-wa-step]');
  if (waStep) { handleWhatsAppStep(waStep.dataset.waStep); return; }
  const stampPrize = target.closest('[data-stamp-prize]');
  if (stampPrize) { if (canEditSettings()) openStampPrizeSheet(stampPrize.dataset.stampPrize); else settingsBlockedToast(); return; }
  const clientNudge = target.closest('[data-client-nudge]');
  if (clientNudge) { sendNudge(clientNudge.dataset.clientNudge); return; }
  const clientFilterBtn = target.closest('[data-client-filter]');
  if (clientFilterBtn) { clientFilter = clientFilterBtn.dataset.clientFilter; refreshClientList(); return; }
  const stampShare = target.closest('[data-stamp-share]');
  if (stampShare) { shareStampCard(stampShare.dataset.stampShare); return; }
  const stampRedeem = target.closest('[data-stamp-redeem]');
  if (stampRedeem) {
    if (needsSecondTap(stampRedeem, '¿Entregar? Tocá de nuevo')) return;
    redeemStampPrize(stampRedeem.dataset.stampRedeem);
    return;
  }
  const couponOpen = target.closest('[data-coupon-open]');
  if (couponOpen) { openCouponSheet(couponOpen.dataset.couponOpen); return; }
  const couponShare = target.closest('[data-coupon-share]');
  if (couponShare) { shareCoupon(couponShare.dataset.couponShare); return; }
  const couponTemplatePick = target.closest('[data-coupon-template]');
  if (couponTemplatePick) { applyCouponTemplate(couponTemplatePick.closest('form'), couponTemplatePick.dataset.couponTemplate); return; }
  const giftModeButton = target.closest('[data-gift-mode]');
  if (giftModeButton) {
    const form = giftModeButton.closest('form');
    form.elements.giftMode.value = giftModeButton.dataset.giftMode;
    updateGiftSellForm(form);
    return;
  }
  const giftSvcToggle = target.closest('[data-giftsvc-toggle]');
  if (giftSvcToggle) {
    const list = giftSvcToggle.parentElement.querySelector('[data-giftsvc-list]');
    list.hidden = !list.hidden;
    giftSvcToggle.setAttribute('aria-expanded', String(!list.hidden));
    return;
  }
  const giftSvcPick = target.closest('[data-giftsvc-pick]');
  if (giftSvcPick) {
    const form = giftSvcPick.closest('form');
    giftSvcPick.closest('[data-giftsvc-list]').hidden = true;
    form.querySelector('[data-giftsvc-toggle]').setAttribute('aria-expanded', 'false');
    form.elements.giftService.value = giftSvcPick.dataset.service;
    updateGiftSellForm(form);
    return;
  }
  const couponToggle = target.closest('[data-coupon-toggle]');
  if (couponToggle) {
    const list = couponToggle.parentElement.querySelector('[data-coupon-list]');
    list.hidden = !list.hidden;
    couponToggle.setAttribute('aria-expanded', String(!list.hidden));
    if (!list.hidden) list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
    return;
  }
  const couponPick = target.closest('[data-coupon-pick]');
  if (couponPick) {
    couponPick.closest('[data-coupon-list]').hidden = true;
    updateCouponItems(couponPick.closest('form'), (items) => {
      const item = items[Number(couponPick.dataset.couponPick)];
      if (item) item.serviceId = couponPick.dataset.service;
    });
    return;
  }
  const couponRemove = target.closest('[data-coupon-remove]');
  if (couponRemove) { updateCouponItems(couponRemove.closest('form'), (items) => items.splice(Number(couponRemove.dataset.couponRemove), 1)); return; }
  const promoSell = target.closest('[data-promo-sell]');
  if (promoSell) {
    openCouponEditor('sell', '', 'promo');
    applyCouponTemplate(document.querySelector('#coupon-form'), promoSell.dataset.promoSell);
    return;
  }
  const templateEdit = target.closest('[data-coupon-template-edit]');
  if (templateEdit) { openCouponEditor('template', templateEdit.dataset.couponTemplateEdit); return; }
  const templateDelete = target.closest('[data-coupon-template-delete]');
  if (templateDelete) {
    if (needsSecondTap(templateDelete, '¿Seguro?')) return;
    const gone = couponTemplates.find((item) => item.id === templateDelete.dataset.couponTemplateDelete);
    couponTemplates = couponTemplates.filter((item) => item.id !== templateDelete.dataset.couponTemplateDelete);
    saveGiftCards();
    renderApp();
    openCouponTemplatesSheet(couponVariant(gone));
    return;
  }
  const giftShare = target.closest('[data-giftcard-share]');
  if (giftShare) { shareGiftCard(giftShare.dataset.giftcardShare); return; }
  const giftAmount = target.closest('[data-gift-amount]');
  if (giftAmount) {
    const form = giftAmount.closest('form');
    form.elements.amount.value = giftAmount.dataset.giftAmount;
    form.querySelectorAll('[data-gift-amount]').forEach((button) => button.setAttribute('aria-pressed', String(button === giftAmount)));
    updateSaleDiscount(form);
    return;
  }
  const saleDiscountChip = target.closest('[data-sale-discount]');
  if (saleDiscountChip) {
    const form = saleDiscountChip.closest('form');
    form.elements.discountPercent.value = saleDiscountChip.dataset.saleDiscount === '0' ? '' : saleDiscountChip.dataset.saleDiscount;
    updateSaleDiscount(form);
    return;
  }
  const giftUseButton = target.closest('[data-gift-use]');
  if (giftUseButton) {
    const form = giftUseButton.closest('form');
    form.elements.giftCode.value = form.elements.giftCode.value === giftUseButton.dataset.giftUse ? '' : giftUseButton.dataset.giftUse;
    updateDiscountUI();
    return;
  }
  const financeFilter = target.closest('[data-finance-filter]');
  if (financeFilter) { financeTypeFilter = financeFilter.dataset.financeFilter; renderApp(); return; }
  const accessPick = target.closest('[data-access-pick]');
  if (accessPick) {
    const form = accessPick.closest('form');
    form.elements.access.value = accessPick.dataset.accessPick;
    form.querySelectorAll('[data-access-pick]').forEach((chip) => chip.setAttribute('aria-pressed', String(chip === accessPick)));
    const pro = getProfessional(accessPick.dataset.accessPick);
    form.querySelector('#access-hint').textContent = pro
      ? `Solo ve su agenda y puede ver el resto sin cambiar nada. Puede confirmar o cancelar sus turnos y anotar en sus turnos y en la ficha de sus clientas. No agenda ni cobra.`
      : 'Puede agendar, cobrar y cambiar todo, como el celular del local.';
    return;
  }
  const promoMode = target.closest('[data-promo-mode]');
  if (promoMode) { setPromoMode(promoMode); return; }
  const promoFinish = target.closest('[data-promo-finish]');
  if (promoFinish) { finishPromoPrepaid(promoFinish.dataset.promoFinish); return; }
  const promoFriend = target.closest('[data-promo-friend]');
  if (promoFriend) {
    const first = appointments.find((item) => item.id === promoFriend.dataset.promoFriend);
    if (first) {
      if (!first.promoPair) { appointments = appointments.map((item) => (item.id === first.id ? { ...item, promoPair: first.id } : item)); saveAppointments(); }
      openAppointmentForm(null, { serviceId: first.serviceId, professionalId: first.professionalId, promoWith: { id: first.promoPair || first.id, name: String(first.clientName).trim(), date: first.date, time: first.time } });
    }
    return;
  }
  const entryOpen = target.closest('[data-entry-open]');
  if (entryOpen) { openEntrySheet(entryOpen.dataset.entryOpen); return; }
  const entryMethod = target.closest('[data-entry-method]');
  if (entryMethod) { openEntryMethodSheet(entryMethod.dataset.entryMethod); return; }
  const prepaidRemove = target.closest('[data-entry-prepaid-remove]');
  if (prepaidRemove) { if (!needsSecondTap(prepaidRemove, '¿Quitarla? Tocá de nuevo')) removePrepaidFromEntry(prepaidRemove.dataset.entryPrepaidRemove); return; }
  const deleteEntryButton = target.closest('[data-entry-delete]');
  if (deleteEntryButton) {
    if (needsSecondTap(deleteEntryButton, '¿Eliminar?')) return;
    const entry = financialEntries.find((item) => item.id === deleteEntryButton.dataset.entryDelete);
    if (!entry) return;
    const soldCard = entry.giftCardSaleId ? giftCards.find((card) => card.id === entry.giftCardSaleId) : null;
    if (soldCard && (giftCardUsed(soldCard, financialEntries) > 0 || financialEntries.some((item) => item.couponId === soldCard.id))) {
      showToast(`La gift card ${soldCard.code} ya se usó: primero eliminá los cobros donde se usó.`);
      return;
    }
    const soldCoupon = entry.couponSaleId ? coupons.find((coupon) => coupon.id === entry.couponSaleId) : null;
    if (soldCoupon && financialEntries.some((item) => item.couponId === soldCoupon.id)) {
      showToast(`La cuponera ${soldCoupon.code} ya se usó: primero eliminá los cobros donde se usó.`);
      return;
    }
    if (entry.category === 'sena' && financialEntries.some((item) => (item.depositEntryIds ?? []).includes(entry.id))) {
      showToast('Esta seña ya se descontó en un cobro: primero eliminá ese cobro.');
      return;
    }
    financialEntries = financialEntries.filter((item) => item.id !== entry.id);
    let message = entry.type === 'income' ? 'Ingreso eliminado.' : 'Egreso eliminado.';
    if (soldCard) {
      giftCards = giftCards.filter((card) => card.id !== soldCard.id);
      saveGiftCards();
      message = `Venta eliminada: la gift card ${soldCard.code} se anuló.`;
    } else if (soldCoupon) {
      coupons = coupons.filter((coupon) => coupon.id !== soldCoupon.id);
      saveGiftCards();
      message = `Venta eliminada: la cuponera ${soldCoupon.code} se anuló.`;
    } else if (entry.category === 'sena') {
      appointments = appointments.map((item) => (item.depositEntryId === entry.id ? { ...item, depositEntryId: null, depositOutcome: null } : item));
      saveAppointments();
      message = 'Seña eliminada: el turno queda sin seña.';
    } else if (entry.couponAmount > 0) {
      message = `Ingreso eliminado. Se devolvió la sesión a la cuponera ${entry.couponCode ?? ''}.`;
    } else if (entry.giftCardAmount > 0) {
      message = `Ingreso eliminado. Se devolvieron ${formatMoney(entry.giftCardAmount)} a la gift card ${entry.giftCardCode ?? ''}.`;
    }
    // Si era el cobro de un turno, el turno vuelve a "confirmado" para poder cobrarlo de nuevo.
    if (entry.type === 'income' && entry.appointmentId) {
      const linked = appointments.find((item) => item.id === entry.appointmentId);
      if (linked?.status === 'completed') {
        appointments = appointments.map((item) => item.id === linked.id ? { ...item, paymentPending: true, incomeId: null } : item);
        saveAppointments();
        message = 'Ingreso eliminado. El turno quedó “Por cobrar”.';
      }
    }
    saveFinancialEntries();
    renderApp();
    showToast(message);
    return;
  }

  // ----- Clientas -----
  const clientOpen = target.closest('[data-client-open]');
  if (clientOpen) { openClientSheet(clientOpen.dataset.clientOpen); return; }
  const fichaOpen = target.closest('[data-ficha-open]');
  if (fichaOpen) { openFichaSheet(fichaOpen.dataset.fichaOpen, fichaOpen.dataset.fichaType || 'estetica'); return; }
  const clientEdit = target.closest('[data-client-edit]');
  if (clientEdit) { openClientForm(clientEdit.dataset.clientEdit); return; }
  const deleteClientButton = target.closest('[data-client-delete]');
  if (deleteClientButton) {
    if (needsSecondTap(deleteClientButton, '¿Eliminar? Tocá de nuevo')) return;
    const phone = deleteClientButton.dataset.clientDelete;
    const removedProfile = clientProfiles.find((profile) => profileKey(profile) === phone);
    if (removedProfile && !normalizePhone(removedProfile.phone)) {
      appointments = appointments.map((item) => (belongsToProfile(item, removedProfile) ? { ...item, clientDeleted: true } : item));
      saveAppointments();
    }
    clientProfiles = clientProfiles.filter((profile) => profileKey(profile) !== phone);
    deletedClientPhones.add(phone);
    saveDeletedClientPhones();
    saveClientProfiles();
    closeSheet();
    renderApp();
    showToast('Clienta eliminada.');
    return;
  }

  // ----- Servicios -----
  const loginMode = target.closest('[data-login-mode]');
  if (loginMode) { setLoginMode(loginMode.dataset.loginMode); return; }
  const teamCode = target.closest('[data-team-code]');
  if (teamCode) {
    if (needsSecondTap(teamCode, '¿Seguro? Borra su acceso')) return;
    teamCode.disabled = true;
    supabaseClient.rpc('team_invite', { p_email: teamCode.dataset.teamCode, p_name: teamCode.dataset.name || null }).then(({ data, error }) => {
      if (error) { openTeamSheet(rpcErrorMessage(error, 'No se pudo generar el código.')); return; }
      showInviteCode(teamCode.dataset.name, teamCode.dataset.teamCode, data);
    });
    return;
  }
  const teamRemove = target.closest('[data-team-remove]');
  if (teamRemove) {
    if (needsSecondTap(teamRemove, '¿Quitar? Tocá de nuevo')) return;
    teamRemove.disabled = true;
    supabaseClient.rpc('team_remove', { p_email: teamRemove.dataset.teamRemove }).then(({ error }) => {
      openTeamSheet(error ? rpcErrorMessage(error, 'No se pudo quitar a esa persona.') : 'Listo: esa persona ya no puede entrar a la app.');
    });
    return;
  }
  const categoryChoice = target.closest('[data-category-choice]');
  if (categoryChoice) { setServiceCategory(categoryChoice.closest('form'), categoryChoice.dataset.categoryChoice); return; }
  const servicePro = target.closest('[data-service-pro]');
  if (servicePro) { toggleServicePro(servicePro.closest('form'), servicePro.dataset.servicePro); return; }
  const serviceDelete = target.closest('[data-service-delete]');
  if (serviceDelete) {
    if (needsSecondTap(serviceDelete, '¿Eliminar? Tocá de nuevo')) return;
    deleteService(serviceDelete.dataset.serviceDelete);
    return;
  }
  const bdaySend = target.closest('[data-bday-send]');
  if (bdaySend) { sendBirthdayGreeting(bdaySend.dataset.bdaySend); return; }
  const giftType = target.closest('[data-gift-type]');
  if (giftType) {
    const form = giftType.closest('form');
    const type = giftType.dataset.giftType;
    form.elements.bday_type.value = type;
    form.querySelectorAll('[data-gift-type]').forEach((b) => b.setAttribute('aria-pressed', String(b === giftType)));
    form.querySelector('#gift-percent').hidden = type !== 'percent';
    form.querySelector('#gift-service').hidden = type !== 'service';
    form.querySelector('#gift-days').hidden = type === 'none';
    return;
  }
  const bdayService = target.closest('[data-bday-service]');
  if (bdayService) {
    const form = bdayService.closest('form');
    form.elements.bday_service.value = bdayService.dataset.bdayService;
    form.querySelectorAll('[data-bday-service]').forEach((b) => b.setAttribute('aria-pressed', String(b === bdayService)));
    form.querySelector('#gift-chosen').innerHTML = `Regalo: <b>${esc(bdayService.querySelector('span').textContent)}</b>`;
    return;
  }
  const settingsSection = target.closest('[data-settings-section]');
  if (settingsSection) { openSettingsSection(settingsSection.dataset.settingsSection); return; }
  const closedDay = target.closest('[data-closed-day]');
  if (closedDay) {
    const form = closedDay.closest('form');
    closedDay.setAttribute('aria-pressed', String(closedDay.getAttribute('aria-pressed') !== 'true'));
    form.elements.closedDays.value = [...form.querySelectorAll('[data-closed-day][aria-pressed="true"]')].map((b) => b.dataset.closedDay).join(',');
    return;
  }
  const stampSize = target.closest('[data-stamp-size]');
  if (stampSize) {
    const form = stampSize.closest('form');
    form.elements.st_size.value = stampSize.dataset.stampSize;
    form.querySelectorAll('[data-stamp-size]').forEach((b) => b.setAttribute('aria-pressed', String(b === stampSize)));
    return;
  }
  const msgEdit = target.closest('[data-msg-edit]');
  if (msgEdit) { openMessageEditor(msgEdit.dataset.msgEdit); return; }
  const msgVar = target.closest('[data-msg-var]');
  if (msgVar) {
    const area = document.querySelector('#msg-text');
    const insert = `{${msgVar.dataset.msgVar}}`;
    const at = area.selectionStart ?? area.value.length;
    area.value = area.value.slice(0, at) + insert + area.value.slice(area.selectionEnd ?? at);
    area.focus();
    area.selectionStart = area.selectionEnd = at + insert.length;
    updateMessagePreview();
    return;
  }
  const msgReset = target.closest('[data-msg-reset]');
  if (msgReset) { document.querySelector('#msg-text').value = MESSAGE_DEFS[msgReset.dataset.msgReset].text; updateMessagePreview(); return; }
  const proEdit = target.closest('[data-pro-edit]');
  if (proEdit) { openProEditSheet(proEdit.dataset.proEdit); return; }
  const proColor = target.closest('[data-pro-color]');
  if (proColor) {
    const form = proColor.closest('form');
    form.elements.colorIndex.value = proColor.dataset.proColor;
    form.querySelectorAll('[data-pro-color]').forEach((button) => button.setAttribute('aria-pressed', String(button === proColor)));
    return;
  }
  const timeOffOpen = target.closest('[data-timeoff-open]');
  if (timeOffOpen) { openTimeOffSheet(timeOffOpen.dataset.timeoffOpen); return; }
  const timeOffEdit = target.closest('[data-timeoff-edit]');
  if (timeOffEdit) { openTimeOffForm(timeOffEdit.dataset.timeoffEdit); return; }
  const timeOffPro = target.closest('[data-timeoff-pro]');
  if (timeOffPro) {
    const form = timeOffPro.closest('form');
    form.elements.professionalId.value = timeOffPro.dataset.timeoffPro;
    form.querySelectorAll('[data-timeoff-pro]').forEach((button) => button.setAttribute('aria-pressed', String(button === timeOffPro)));
    return;
  }
  const timeOffMode = target.closest('[data-timeoff-mode]');
  if (timeOffMode) { setTimeOffMode(timeOffMode.closest('form'), timeOffMode.dataset.timeoffMode); return; }
  const timeOffDelete = target.closest('[data-timeoff-delete]');
  if (timeOffDelete) {
    if (needsSecondTap(timeOffDelete, '¿Borrar? Tocá de nuevo')) return;
    deleteTimeOff(timeOffDelete.dataset.timeoffDelete);
    return;
  }
  const discountEdit = target.closest('[data-discount-edit]');
  if (discountEdit) { openDiscountSheet(discountEdit.dataset.discountEdit); return; }
  const discountType = target.closest('[data-discount-type]');
  if (discountType) { setDiscountType(discountType.closest('form'), discountType.dataset.discountType); return; }
  const discountDelete = target.closest('[data-discount-delete]');
  if (discountDelete) {
    if (needsSecondTap(discountDelete, '¿Eliminar? Tocá de nuevo')) return;
    const id = discountDelete.dataset.discountDelete;
    const current = getDiscount(id);
    discountSettings = [...discountSettings.filter((item) => item.id !== id), { ...current, id, deleted: true }];
    saveDiscountSettings();
    closeSheet();
    renderApp();
    showToast('Descuento eliminado. Los cobros ya registrados no cambian.');
    return;
  }
  const serviceEdit = target.closest('[data-service-edit]');
  if (serviceEdit) { openServiceSheet(serviceEdit.dataset.serviceEdit); return; }

  // ----- Turnos -----
  const appointmentButton = target.closest('[data-appointment-action]');
  if (appointmentButton) {
    const { appointmentAction, id } = appointmentButton.dataset;
    if (appointmentAction === 'open') { openAppointmentSheet(id); return; }
    if (isProUser() && (appointmentAction === 'confirm' || appointmentAction === 'cancel')) {
      if (appointmentAction === 'cancel' && needsSecondTap(appointmentButton, '¿Seguro? Tocá de nuevo')) return;
      proChangeStatus(id, appointmentAction === 'confirm' ? 'confirmed' : 'cancelled');
      return;
    }
    if (appointmentAction === 'confirm') { closeSheet(); changeStatus(id, 'confirmed'); return; }
    if (appointmentAction === 'complete') { if (promoPaidBy(appointments.find((item) => item.id === id))) openPromoPrepaidSheet(id); else openIncomeSheet(id); return; }
    if (appointmentAction === 'finish-unpaid') { finishUnpaid([id]); return; }
    if (appointmentAction === 'remind') { openReminderSheet(id); return; }
    if (appointmentAction === 'edit') { openAppointmentForm(id); return; }
    if (appointmentAction === 'receipt') { openReceiptSheet(id); return; }
    if (appointmentAction === 'delete') {
      if (needsSecondTap(appointmentButton, '¿Seguro? Tocá de nuevo')) return;
      appointments = appointments.filter((appointment) => appointment.id !== id);
      saveAppointments();
      closeSheet();
      renderApp();
      showToast('Turno eliminado.');
      return;
    }
    if (appointmentAction === 'cancel') {
      if (needsSecondTap(appointmentButton, '¿Seguro? Tocá de nuevo')) return;
      const target = appointments.find((item) => item.id === id);
      if (pendingDepositFor(target)) { openDepositCancelSheet(id); return; }
      closeSheet();
      changeStatus(id, 'cancelled');
    }
    return;
  }
  const card = target.closest('[data-open-appointment]');
  if (card) openAppointmentSheet(card.dataset.openAppointment);
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'msg-text') { updateMessagePreview(); return; }
  const target = event.target;
  const form = target.closest?.('form');
  const box = form?.querySelector('.alert[role="alert"]');
  if (box && box.dataset.kind === 'submit') { box.hidden = true; box.dataset.kind = ''; }
  if (form?.id === 'appointment-form' && target.name === 'clientName') { fillClientProfileFromName(); renderNameSuggestions(true); }
  if (form?.id === 'income-form') updateDiscountUI();
  if (target.matches?.('[data-client-suggest]')) renderSaleSuggestions(target);
  if ((form?.id === 'giftcard-form' || form?.id === 'coupon-form') && ['discountPercent', 'amount', 'sessionPrice', 'price', 'giftSessions'].includes(target.name)) setTimeout(() => updateSaleDiscount(form), 0);
  if (form?.id === 'giftcard-form' && (target.name === 'giftSessions' || target.name === 'sessionPrice')) {
    if (target.name === 'sessionPrice') target.dataset.manual = 'true';
    else updateGiftSellForm(form);
  }
  if (target.matches?.('[data-coupon-sessions]')) {
    const items = couponFormItems(form);
    const item = items[Number(target.dataset.couponSessions)];
    const value = Math.round(Number(target.value));
    if (item && Number.isFinite(value) && value >= 1) {
      item.sessions = Math.min(100, value);
      form.elements.items.value = JSON.stringify(items);
      target.nextElementSibling.textContent = item.sessions === 1 ? 'sesión' : 'sesiones';
      updateCouponPriceHint(form);
    }
  }
  if (form?.id === 'appointment-form' && target.name === 'depositAmount') target.dataset.manual = 'true';
  if (target.id === 'client-search') {
    clientQuery = target.value;
    const list = document.querySelector('#client-list');
    if (list) list.innerHTML = clientCards();
  }
  if (target.id === 'client-typeahead') {
    typeaheadActive = target.value.trim() ? 0 : -1;
    renderTypeahead();
  }
});

document.addEventListener('change', (event) => {
  const target = event.target;
  const form = target.closest?.('form');
  const fichaType = Object.values(FICHA_TYPES).find((type) => type.radio === target.name);
  if (fichaType) {
    const box = form?.querySelector(`#${fichaType.box}`);
    if (box) box.hidden = target.value !== 'si';
    if (target.value === 'si') setupSignatures(box);
  }
  if ((target.name?.startsWith('f_') || target.name?.startsWith('c_')) && target.type === 'radio') updateFichaVisibility(form);
  if (target.matches?.('[data-coupon-sessions]')) { renderCouponItems(form); return; }
  if (target.matches?.('[data-extra-service]')) {
    updateExtras(form, (extras) => {
      const item = extras[Number(target.dataset.extraService)];
      if (!item) return;
      item.serviceId = target.value;
      const pros = getService(target.value)?.professionalIds ?? [];
      if (!pros.includes(item.professionalId)) item.professionalId = pros[0] ?? '';
    });
    return;
  }
  if (form?.id === 'income-form' && target.name === 'charge') updateDiscountUI();
  if (form?.id === 'appointment-form') {
    if (target.name === 'phone') fillClientProfileFromPhone();
    if (target.name === 'date') refreshAppointmentForm();
    if (target.id === 'other-time' && /^\d{2}:\d{2}$/.test(target.value)) {
      setLineTime(form, target.value);
      form.querySelector('#appointment-error').dataset.kind = '';
      refreshAppointmentForm();
    }
  }
  if (form?.id === 'client-form' && target.name === 'phone') fillClientProfileFormFromPhone();
  if (target.id === 'date-filter' && target.value) {
    selectedDate = target.value;
    renderApp();
  }
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (form.id === 'login-form') return;
  event.preventDefault();
  if (form.id === 'appointment-form') submitAppointmentForm(form);
  if (form.id === 'income-form') submitIncomeForm(form);
  if (form.id === 'expense-form') submitExpenseForm(form);
  if (form.id === 'giftcard-form') submitGiftCardForm(form);
  if (form.id === 'coupon-form') submitCouponForm(form);
  if (form.id === 'entry-method-form') submitEntryMethodForm(form);
  if (form.id === 'stamp-prize-form') submitStampPrizeForm(form);
  if (form.id === 'pro-note-form') submitProNoteForm(form);
  if (form.id === 'pro-client-note-form') submitProClientNoteForm(form);
  if (form.id === 'client-form') submitClientForm(form);
  if (form.id === 'ficha-form') submitFichaForm(form);
  if (form.id === 'service-form') submitServiceForm(form);
  if (form.id === 'discount-form') submitDiscountForm(form);
  if (form.id === 'password-form') submitPasswordForm(form);
  if (form.id === 'team-form') submitTeamForm(form);
  if (form.id === 'timeoff-form') submitTimeOffForm(form);
  if (form.id === 'settings-form') submitSettingsForm(form);
  if (form.id === 'pro-edit-form') submitProEditForm(form);
  if (form.id === 'msg-form') submitMessageForm(form);
});

// Sugerencias de clientas al vender: Enter elige la primera, Escape cierra la lista.
document.addEventListener('keydown', (event) => {
  if (!event.target.matches?.('[data-client-suggest]')) return;
  const list = event.target.closest('.suggest-wrap')?.querySelector('.suggest-list');
  if (!list || list.hidden) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    const first = list.querySelector('[data-sale-client]');
    if (first) chooseSaleClient(first);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    renderSaleSuggestions(event.target, false);
  }
});

// Sugerencias de nombre dentro del formulario de turno.
document.addEventListener('keydown', (event) => {
  if (event.target.name !== 'clientName' || event.target.closest('form')?.id !== 'appointment-form') return;
  const list = document.querySelector('#name-suggestions');
  if (!list || list.hidden) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    const first = list.querySelector('[data-name-option]');
    if (first) chooseProfileForForm(first.dataset.nameOption);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    renderNameSuggestions(false);
  }
});

// ---------- Buscador de clientas (typeahead) en la Agenda ----------
function typeaheadParts() {
  const input = document.querySelector('#client-typeahead');
  return input ? { input, list: document.querySelector('#client-suggestions') } : null;
}

function renderTypeahead() {
  const parts = typeaheadParts();
  if (!parts) return;
  const { input, list } = parts;
  const query = normalizeName(input.value);
  typeaheadMatches = dayClientsCache
    .filter((client) => !query || normalizeName(client.name).includes(query))
    .sort((a, b) => {
      const aStarts = normalizeName(a.name).startsWith(query) ? 0 : 1;
      const bStarts = normalizeName(b.name).startsWith(query) ? 0 : 1;
      return aStarts - bStarts || a.name.localeCompare(b.name, 'es-UY');
    })
    .slice(0, 8);
  if (typeaheadActive >= typeaheadMatches.length) typeaheadActive = typeaheadMatches.length - 1;
  list.innerHTML = typeaheadMatches.length
    ? typeaheadMatches.map((client, index) => `<li id="client-option-${index}" role="option" class="suggest-option ${index === typeaheadActive ? 'is-active' : ''}" aria-selected="${index === typeaheadActive}" data-client-option="${esc(client.key)}"><span>${highlightMatch(client.name, query)}</span><small>${esc(client.time)}</small></li>`).join('')
    : `<li class="suggest-empty" role="presentation">${dayClientsCache.length ? 'Ninguna clienta con ese nombre este día' : 'No hay turnos este día'}</li>`;
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  if (typeaheadActive >= 0) input.setAttribute('aria-activedescendant', `client-option-${typeaheadActive}`);
  else input.removeAttribute('aria-activedescendant');
}

function closeTypeahead() {
  const parts = typeaheadParts();
  if (!parts) return;
  parts.list.hidden = true;
  parts.input.setAttribute('aria-expanded', 'false');
  parts.input.removeAttribute('aria-activedescendant');
  typeaheadActive = -1;
}

function chooseClient(key) {
  currentClient = key;
  typeaheadActive = -1;
  renderApp();
}

document.addEventListener('focusin', (event) => {
  if (event.target.id === 'client-typeahead') {
    event.target.select();
    renderTypeahead();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.target.id !== 'client-typeahead') return;
  const parts = typeaheadParts();
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (parts.list.hidden) renderTypeahead();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const count = typeaheadMatches.length;
    if (count) typeaheadActive = (typeaheadActive + step + count) % count;
    renderTypeahead();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const pick = typeaheadMatches[typeaheadActive >= 0 ? typeaheadActive : 0];
    if (pick && event.target.value.trim()) chooseClient(pick.key);
    else if (!event.target.value.trim()) chooseClient('all');
  } else if (event.key === 'Escape') {
    if (!parts.list.hidden) {
      event.preventDefault();
      event.stopPropagation();
      closeTypeahead();
      parts.input.value = dayClientsCache.find((client) => client.key === currentClient)?.name ?? '';
    }
  }
});

document.addEventListener('pointerdown', (event) => {
  const option = event.target.closest('[data-client-option]');
  if (option) {
    event.preventDefault();
    chooseClient(option.dataset.clientOption);
    return;
  }
  const nameOption = event.target.closest('[data-name-option]');
  if (nameOption) {
    event.preventDefault();
    chooseProfileForForm(nameOption.dataset.nameOption);
    return;
  }
  const saleOption = event.target.closest('[data-sale-client]');
  if (saleOption) {
    event.preventDefault();
    chooseSaleClient(saleOption);
    return;
  }
  hideSaleSuggestions(event.target.closest('.sale-name-wrap')?.querySelector('.suggest-list'));
  if (!event.target.closest('.name-wrap')) renderNameSuggestions(false);
  if (!event.target.closest('.agenda-search')) {
    const parts = typeaheadParts();
    if (parts && !parts.list.hidden) {
      closeTypeahead();
      if (!parts.input.value.trim() && currentClient !== 'all') chooseClient('all');
      else parts.input.value = dayClientsCache.find((client) => client.key === currentClient)?.name ?? '';
    }
  }
});

// ---------- Notificación 1 hora antes de cada turno (app de Android) ----------
function scheduleAppointmentReminders(extra = null) {
  if (!androidBridge || typeof androidBridge.scheduleReminders !== 'function') return;
  const MAX_REMINDERS = 300;
  const now = Date.now();
  const horizon = now + 14 * 24 * 60 * 60 * 1000; // próximas dos semanas
  const reminders = appointments
    .filter((item) => item.status === 'pending' || item.status === 'confirmed')
    .filter((item) => !isProUser() || item.professionalId === myProfessionalId)
    .map((item) => {
      const start = new Date(`${item.date}T${item.time}:00`).getTime();
      const info = enrichAppointments([item])[0];
      const withWho = info.professionalName && info.professionalName !== 'Sin asignar' ? ` con ${info.professionalName}` : '';
      return {
        id: `turno-${item.id}`,
        at: start - 60 * 60 * 1000,
        title: `Turno en 1 hora · ${item.time} hs`,
        body: `${info.clientName} · ${info.serviceName}${withWho}${item.status === 'pending' ? ' (sin confirmar)' : ''}`,
      };
    })
    .filter((item) => Number.isFinite(item.at) && item.at > now && item.at < horizon)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_REMINDERS);
  // Aviso de turnos sin cerrar: cada día a las 9:00 de la próxima semana, si para ese día quedan
  // turnos de días anteriores sin cobrar, cancelar ni modificar. Se recalcula con cada cambio.
  const nine = new Date(); nine.setHours(9, 0, 0, 0);
  if (nine.getTime() <= now) nine.setDate(nine.getDate() + 1);
  for (let day = 0; day < 7; day += 1) {
    const at = new Date(nine); at.setDate(nine.getDate() + day);
    const dayKey = localDateKey(at);
    const openBefore = overdueAppointments(dayKey);
    if (!openBefore.length) continue;
    const names = openBefore.slice(0, 3).map((item) => `${firstName(item.clientName)} (${formatShortDate(item.date)})`).join(', ');
    reminders.unshift({
      id: `sin-cerrar-${dayKey}`,
      at: at.getTime(),
      title: openBefore.length === 1 ? 'Un turno quedó sin cerrar' : `${openBefore.length} turnos quedaron sin cerrar`,
      body: `${names}${openBefore.length > 3 ? ' y más' : ''}: no se cobraron, cancelaron ni modificaron. Abrí la app para revisarlos.`,
    });
  }
  // Cumpleaños: aviso a las 9:00 del día, para mandarle el saludo.
  if (!isProUser()) {
    for (let day = 0; day < 7; day += 1) {
      const at = new Date(nine); at.setDate(nine.getDate() + day);
      const dayKey = localDateKey(at);
      const list = birthdaysOn(dayKey);
      if (!list.length) continue;
      const names = list.slice(0, 3).map((profile) => firstName(profile.name)).join(', ');
      reminders.unshift({
        id: `cumple-${dayKey}`,
        at: at.getTime() + 60 * 1000,
        title: `🎂 Hoy ${list.length === 1 ? 'cumple' : 'cumplen'} años ${names}${list.length > 3 ? ' y más' : ''}`,
        body: 'Abrí la app para mandarle el saludo por WhatsApp.',
      });
    }
  }
  if (extra) reminders.unshift(extra);
  try {
    androidBridge.scheduleReminders(JSON.stringify(reminders));
  } catch {
    // si falla el puente, la app sigue funcionando sin avisos
  }
}

// ---------- Modo compartido: inicio de sesión y sincronización ----------
const loginScreen = document.querySelector('#login-screen');
const loginForm = document.querySelector('#login-form');
const loginError = document.querySelector('#login-error');

function showLogin(message = '') {
  loginScreen.hidden = false;
  document.body.classList.add('is-locked');
  loginError.textContent = message;
  loginError.hidden = !message;
}

function hideLogin() {
  loginScreen.hidden = true;
  document.body.classList.remove('is-locked');
}

let loginMode = 'login';
let isOwner = false;

function setLoginMode(mode) {
  loginMode = mode === 'signup' ? 'signup' : 'login';
  const signup = loginMode === 'signup';
  loginForm.querySelectorAll('[data-login-mode]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.loginMode === loginMode)));
  document.querySelector('#invite-field').hidden = !signup;
  document.querySelector('#repeat-field').hidden = !signup;
  document.querySelector('#signup-note').hidden = !signup;
  document.querySelector('#forgot-note').hidden = true;
  document.querySelector('[data-action="forgot-password"]').hidden = signup;
  loginForm.elements.password.autocomplete = signup ? 'new-password' : 'current-password';
  document.querySelector('#login-submit').textContent = signup ? 'Crear mi cuenta' : 'Ingresar';
  loginError.hidden = true;
}

function signupErrorMessage(error) {
  const message = String(error?.message ?? '').toLowerCase();
  if (message.includes('already') && message.includes('regist')) return 'Ese email ya tiene cuenta. Ingresá con tu contraseña; si la olvidaste, pedile a la dueña un código nuevo.';
  if (message.includes('database error') || message.includes('saving new user')) return 'El código no es válido o ya venció, o ese email no está habilitado. Revisá los datos o pedile un código nuevo a la dueña.';
  if (message.includes('signup') && message.includes('not allowed')) return 'La creación de cuentas está desactivada. Avisale a la dueña.';
  if (message.includes('rate limit') || message.includes('too many')) return 'Demasiados intentos. Esperá unos minutos y probá de nuevo.';
  if (message.includes('password')) return 'La contraseña es muy débil: usá al menos 8 caracteres, con letras y números.';
  return 'No se pudo crear la cuenta. Revisá tu conexión e intentá de nuevo.';
}

function waitForLogin(client) {
  return new Promise((resolve) => {
    loginForm.onsubmit = async (event) => {
      event.preventDefault();
      const f = loginForm.elements;
      const email = f.email.value.trim().toLocaleLowerCase('es-UY');
      const password = f.password.value;
      const fail = (message) => { loginError.textContent = message; loginError.hidden = false; };
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { fail('Escribí tu email.'); return; }
      if (loginMode === 'signup') {
        const code = f.inviteCode.value.trim().toUpperCase();
        if (code.replace(/[^A-Z0-9]/g, '').length < 10) { fail('Escribí el código de invitación completo (10 letras y números).'); return; }
        const problem = passwordProblem(password, f.password2.value);
        if (problem) { fail(problem); return; }
      } else if (!password) { fail('Escribí tu contraseña.'); return; }
      const button = document.querySelector('#login-submit');
      button.disabled = true;
      button.textContent = loginMode === 'signup' ? 'Creando cuenta…' : 'Ingresando…';
      let error = null;
      if (loginMode === 'signup') {
        const result = await client.auth.signUp({ email, password, options: { data: { invite_code: f.inviteCode.value.trim().toUpperCase() } } });
        error = result.error;
        if (!error && !result.data?.session) error = (await client.auth.signInWithPassword({ email, password })).error;
        if (error) error = { message: signupErrorMessage(error) };
      } else {
        const result = await client.auth.signInWithPassword({ email, password });
        if (result.error) error = { message: 'Email o contraseña incorrectos.' };
      }
      button.disabled = false;
      button.textContent = loginMode === 'signup' ? 'Crear mi cuenta' : 'Ingresar';
      if (error) { fail(error.message); return; }
      loginForm.reset();
      setLoginMode('login');
      resolve();
    };
  });
}

let pendingRemoteRender = false;

function applyRemote(remote) {
  appointments = remote.appointments;
  clientProfiles = remote.clients;
  deletedClientPhones = new Set(remote.deletedClients);
  // Turnos que llegaron sin su clienta (por ejemplo, desde el otro celular con una versión vieja).
  setTimeout(() => { if (ensureClientsFromAppointments()) renderApp(); }, 0);
  financialEntries = remote.finances;
  deletedClientPhones = new Set(remote.deletedClients);
  if (Array.isArray(remote.services)) serviceSettings = remote.services;
  if (Array.isArray(remote.discounts)) discountSettings = remote.discounts;
  if (Array.isArray(remote.catalog)) catalogOverrides = remote.catalog;
  if (Array.isArray(remote.giftcards)) setGiftStore(remote.giftcards);
  if (Array.isArray(remote.settings)) {
    const general = remote.settings.find((item) => item?.id === 'general');
    if (general) {
      appSettings = normalizeSettings(general);
      try { storage?.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(appSettings)); } catch { /* respaldo local */ }
      applySettings();
    } else if (canEditSettings() && JSON.stringify(appSettings) !== JSON.stringify(normalizeSettings({}))) {
      // La tabla recién se creó: se suben los ajustes que se cambiaron en este celular.
      setTimeout(() => pushSync('settings', [appSettings]), 0);
    }
  }
  if (Array.isArray(remote.timeoff)) {
    let unsent = false;
    try { unsent = storage?.getItem(`${TIMEOFF_STORAGE_KEY}-sin-enviar`) === '1'; } catch { /* nada */ }
    if (unsent) {
      // La tabla recién se creó: se suman las ausencias que se cargaron antes en este celular.
      const ids = new Set(remote.timeoff.map((item) => item.id));
      const mine = timeOffList.filter((item) => !ids.has(item.id) && (!isProUser() || item.professionalId === myProfessionalId));
      timeOffList = [...remote.timeoff, ...mine];
      try { storage?.removeItem(`${TIMEOFF_STORAGE_KEY}-sin-enviar`); } catch { /* nada */ }
      if (mine.length) setTimeout(() => pushSync('timeoff', timeOffList), 0);
    } else {
      timeOffList = remote.timeoff;
    }
  }
  try {
    writeAppointments(storage, STORAGE_KEY, appointments);
    writeClientProfiles(storage, CLIENTS_STORAGE_KEY, clientProfiles);
    writeFinancialEntries(storage, FINANCIAL_STORAGE_KEY, financialEntries);
    storage?.setItem(DELETED_CLIENTS_STORAGE_KEY, JSON.stringify([...deletedClientPhones]));
    storage?.setItem(SERVICES_STORAGE_KEY, JSON.stringify(serviceSettings));
    storage?.setItem(DISCOUNTS_STORAGE_KEY, JSON.stringify(discountSettings));
    storage?.setItem(CATALOG_STORAGE_KEY, JSON.stringify(catalogOverrides));
    storage?.setItem(GIFTCARDS_STORAGE_KEY, JSON.stringify(giftStore()));
    storage?.setItem(TIMEOFF_STORAGE_KEY, JSON.stringify(timeOffList));
  } catch { /* la copia local es solo un respaldo */ }
  scheduleAppointmentReminders();
  renderApp();
  // Las hojas de solo lectura se actualizan; los formularios abiertos no se tocan.
  if (sheetState?.kind === 'appointment') openAppointmentSheet(sheetState.id);
  else if (sheetState?.kind === 'client') openClientSheet(sheetState.phoneKey);
  else if (sheetState?.kind === 'appointment-form') refreshAppointmentForm();
  else if (sheetState?.kind === 'giftcard') openGiftCardSheet(sheetState.id);
  else if (sheetState?.kind === 'timeoff') openTimeOffSheet(sheetState.id);
}

async function startSharedMode() {
  document.body.classList.add('shared-mode');
  setSyncState('syncing');
  try {
    supabaseClient = await createSupabaseClient(SHARED);
  } catch {
    setSyncState('offline');
    showToast('Sin conexión: se muestran los últimos datos guardados en este celular.');
    return;
  }
  let { data } = await supabaseClient.auth.getSession();
  if (!data.session) {
    showLogin();
    await waitForLogin(supabaseClient);
  }
  // Además de tener usuario, el email tiene que estar habilitado en la lista del equipo.
  for (;;) {
    const { data: allowed, error } = await supabaseClient.rpc('is_team_member');
    if (error || allowed) break; // sin conexión: se sigue con lo guardado
    await supabaseClient.auth.signOut();
    showLogin('Tu usuario no está habilitado en el equipo. Pedile a la dueña que lo agregue.');
    await waitForLogin(supabaseClient);
  }
  hideLogin();
  ({ data } = await supabaseClient.auth.getSession());
  currentUserEmail = String(data.session?.user?.email ?? '').toLocaleLowerCase('es-UY');
  updateAccountInitial();
  try { isOwner = Boolean((await supabaseClient.rpc('is_team_owner')).data); } catch { isOwner = false; }
  try {
    const result = await supabaseClient.rpc('my_professional_id');
    myProfessionalId = result.error ? null : (String(result.data ?? '').trim() || null);
  } catch { myProfessionalId = null; }
  applySettings();
  applyRole();
  sync = createSync(supabaseClient);
  sync.onEvent(async (event) => {
    if (event.type === 'status') setSyncState(event.status);
    if (event.type === 'slot-taken') {
      showToast(event.reason === 'off'
        ? 'No se pudo guardar el turno: la profesional marcó que no atiende en ese horario. Elegí otra hora u otra profesional.'
        : 'Ese horario lo acaba de ocupar otra persona del equipo. Revisá la agenda y elegí otro.');
      try { applyRemote(await sync.pullAll()); } catch { /* se reintenta con el próximo cambio */ }
    }
  });
  try {
    applyRemote(await sync.pullAll());
    setSyncState('online');
  } catch {
    setSyncState('offline');
  }
  sync.subscribe(applyRemote);
  supabaseClient.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') window.location.reload();
  });
}

async function logout(button) {
  if (needsSecondTap(button, '¿Salir? Tocá de nuevo')) return;
  try { await supabaseClient?.auth.signOut(); } catch { /* sin conexión */ }
  try { androidBridge?.scheduleReminders?.('[]'); } catch { /* nada */ }
  for (const key of [STORAGE_KEY, CLIENTS_STORAGE_KEY, FINANCIAL_STORAGE_KEY, DELETED_CLIENTS_STORAGE_KEY, TICKETS_STORAGE_KEY, SERVICES_STORAGE_KEY, DISCOUNTS_STORAGE_KEY, CATALOG_STORAGE_KEY, GIFTCARDS_STORAGE_KEY, TIMEOFF_STORAGE_KEY]) {
    try { storage?.removeItem(key); } catch { /* nada */ }
  }
  window.location.reload();
}

// ---------- Validaciones ----------
function assertValidPhone(phone) {
  const digits = normalizePhone(phone);
  if (digits.length < 6 || digits.length > 15) {
    throw new Error('Revisá el teléfono: tiene que tener entre 6 y 15 números.');
  }
}

// ---------- Deslizar con el dedo ----------
// Izquierda/derecha cambia de sección; hacia abajo sobre la parte de arriba de una hoja, la cierra.
let swipe = null;
const SWIPE_IGNORE = 'input, textarea, select, .chips-scroll, .pro-filter, .team-scroll, .week-days, .suggest-list, .picker-list';

document.addEventListener('touchstart', (event) => {
  if (event.touches.length !== 1) { swipe = null; return; }
  const touch = event.touches[0];
  const target = event.target;
  const inSheet = Boolean(target.closest?.('#sheet'));
  // Los bordes de la pantalla quedan para el gesto "atrás" del sistema.
  const nearEdge = touch.clientX < 32 || touch.clientX > window.innerWidth - 32;
  swipe = {
    x: touch.clientX,
    y: touch.clientY,
    time: Date.now(),
    page: !inSheet && !nearEdge && !sheet.open && loginScreen.hidden && Boolean(target.closest?.('#page-root')) && !target.closest?.(SWIPE_IGNORE),
    sheetTop: inSheet && Boolean(target.closest?.('.sheet-handle, .sheet-head, .account-head')),
  };
}, { passive: true });

document.addEventListener('touchend', (event) => {
  if (!swipe) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - swipe.x;
  const dy = touch.clientY - swipe.y;
  const fast = Date.now() - swipe.time < 700;
  const start = swipe;
  swipe = null;
  if (!fast) return;
  if (start.sheetTop && dy > 70 && Math.abs(dy) > Math.abs(dx) * 1.5) { closeSheet(); return; }
  if (!start.page || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.7) return;
  if (window.getSelection?.().toString()) return;
  const index = VIEW_ORDER.indexOf(currentView);
  const next = VIEW_ORDER[index + (dx < 0 ? 1 : -1)];
  if (next) goToView(next, dx < 0 ? 1 : -1);
}, { passive: true });

document.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });

// ---------- Teclado: que abrir y cerrar sea fluido ----------
// La altura "de pantalla completa" se guarda una vez (no cambia con el teclado), así el fondo
// y el alto mínimo de la página no se recalculan cada vez que sube o baja el teclado.
(function setupKeyboardSmoothness() {
  const root = document.documentElement;
  let fullHeight = window.innerHeight;
  let width = window.innerWidth;
  let timer;
  document.body.classList.add('app-shell');
  root.style.setProperty('--app-h', `${fullHeight}px`);
  const onResize = () => {
    // Giro de pantalla o ventana más grande: se actualiza la altura completa.
    if (window.innerWidth !== width || window.innerHeight > fullHeight) {
      width = window.innerWidth;
      fullHeight = window.innerHeight;
      root.style.setProperty('--app-h', `${fullHeight}px`);
    }
    document.body.classList.add('kb-moving');
    clearTimeout(timer);
    timer = setTimeout(() => document.body.classList.remove('kb-moving'), 350);
  };
  window.addEventListener('resize', onResize, { passive: true });
  window.visualViewport?.addEventListener('resize', onResize, { passive: true });

  // En la app de Android el teclado ya no achica la pantalla: Android avisa en cada cuadro
  // cuánto ocupa y acá se sube la hoja al mismo ritmo (solo se mueve, no se redibuja todo).
  const showFocused = () => {
    const field = document.activeElement;
    if (field && /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)) field.scrollIntoView({ block: 'nearest' });
  };
  window.spazioKeyboardTarget = (px) => {
    root.style.setProperty('--kb-end', `${Math.max(0, Math.round(px))}px`);
  };
  window.spazioKeyboard = (px, done) => {
    const value = Math.max(0, Math.round(px));
    root.style.setProperty('--kb', `${value}px`);
    document.body.classList.toggle('kb-open', value > 0);
    if (done) {
      root.style.setProperty('--kb-end', `${value}px`);
      document.body.classList.remove('kb-moving');
      if (value > 0) requestAnimationFrame(showFocused);
    } else {
      document.body.classList.add('kb-moving');
    }
  };
}());

// ---------- Inicio ----------
ensureClientsFromAppointments();
setSyncState(syncState);
updateAccountInitial();
// Solo en la demostración local (sin base compartida) se puede probar la vista de una profesional.
if (!sharedMode) {
  try { myProfessionalId = storage?.getItem('spazio-preview-pro') || null; } catch { myProfessionalId = null; }
  if (myProfessionalId && !getProfessional(myProfessionalId)) myProfessionalId = null;
  applyRole();
}
renderApp();
setTimeout(() => scheduleAppointmentReminders(), 0);
if (sharedMode) startSharedMode();

// Al tocar la cantidad de sesiones se selecciona el número, para escribir el nuevo directamente.
document.addEventListener('focusin', (event) => {
  if (event.target.matches?.('[data-coupon-sessions], [name=giftSessions]')) setTimeout(() => event.target.select(), 0);
});

// ---------- Animaciones "líquidas" en toda la app ----------
// 1) En los grupos de opciones (Día/Semana/Mes, formas de pago, profesionales, horarios…)
//    la marca de la opción elegida viaja como una gota hasta la nueva.
// 2) Todos los botones se aprietan y rebotan como gelatina al tocarlos.
const LIQUID_GROUPS = '.segmented, .chips, .chip-row, .chip-grid, .pro-grid, .slot-grid, .line-tabs';
const PRESSABLE = 'button:not(.tab):not([disabled]), .btn, .owed-row, .appt-card, .client-card';
let liquidPending = null;

// Selector para volver a encontrar el botón aunque la pantalla se redibuje.
function liquidSelector(button) {
  const attrs = [...button.attributes].filter((attr) => attr.name.startsWith('data-'));
  if (!attrs.length) return '';
  return `${button.tagName.toLowerCase()}${attrs.map((attr) => `[${attr.name}="${CSS.escape(attr.value)}"]`).join('')}`;
}

document.addEventListener('pointerdown', (event) => {
  const button = event.target.closest?.('button');
  const group = button?.closest(LIQUID_GROUPS);
  liquidPending = null;
  if (!button || !group || reduceMotion || button.getAttribute('aria-pressed') === 'true') return;
  const pressed = [...group.querySelectorAll('[aria-pressed="true"]')].filter((item) => item.closest(LIQUID_GROUPS) === group);
  if (pressed.length > 1) return;
  const selector = liquidSelector(button);
  if (!selector) return;
  liquidPending = { selector, groupSelector: LIQUID_GROUPS, from: pressed[0]?.getBoundingClientRect() ?? null, fromSelector: pressed[0] ? liquidSelector(pressed[0]) : '', time: Date.now() };
}, true);

document.addEventListener('click', () => {
  const pending = liquidPending;
  liquidPending = null;
  if (!pending || Date.now() - pending.time > 1500) return;
  // Este listener corre después del de la app: la pantalla ya se redibujó y todavía no se pintó.
  playLiquid(pending);
});

function playLiquid({ selector, from, fromSelector }) {
  const target = [...document.querySelectorAll(selector)].find((item) => item.getAttribute('aria-pressed') === 'true');
  if (!target) return;
  const group = target.closest(LIQUID_GROUPS);
  if (!group) return;
  const pressedNow = [...group.querySelectorAll('[aria-pressed="true"]')].filter((item) => item.closest(LIQUID_GROUPS) === group);
  if (pressedNow.length !== 1) return;
  const to = target.getBoundingClientRect();
  if (!from) { target.animate?.([{ scale: '.86' }, { offset: 0.55, scale: '1.07' }, { scale: '1' }], { duration: 420, easing: 'cubic-bezier(.34, 1.4, .64, 1)' }); return; }
  if (Math.abs(from.left - to.left) < 2 && Math.abs(from.top - to.top) < 2) return;
  const style = getComputedStyle(target);
  const box = group.getBoundingClientRect();
  const blob = document.createElement('span');
  blob.className = 'liquid-blob';
  Object.assign(blob.style, {
    background: style.backgroundImage !== 'none' ? style.backgroundImage : style.backgroundColor,
    backgroundColor: style.backgroundColor,
    borderRadius: style.borderTopLeftRadius,
    boxShadow: `${style.boxShadow !== 'none' ? `${style.boxShadow}, ` : ''}inset 0 0 0 ${style.borderTopWidth} ${style.borderTopColor}`,
  });
  if (getComputedStyle(group).position === 'static') group.classList.add('liquid-host');
  group.prepend(blob);
  // Mientras la gota viaja, la opción nueva muestra el color de las no elegidas.
  const old = fromSelector ? document.querySelector(fromSelector) : null;
  const restColor = old ? getComputedStyle(old).color : '';
  target.classList.add('liquid-target');
  if (restColor) target.style.color = restColor;
  const rect = (r, k = 1, h = 1) => {
    const w = r.width * k; const hh = r.height * h;
    return { left: `${r.left - box.left + group.scrollLeft + (r.width - w) / 2}px`, top: `${r.top - box.top + group.scrollTop + (r.height - hh) / 2}px`, width: `${w}px`, height: `${hh}px` };
  };
  const mid = {
    left: Math.min(from.left, to.left) + Math.abs(to.left - from.left) * 0.18,
    top: (from.top + to.top) / 2,
    width: Math.max(from.width, to.width) + Math.abs(to.left - from.left) * 0.64,
    height: Math.min(from.height, to.height),
  };
  const midRect = { left: mid.left, top: mid.top + mid.height * 0.12, width: mid.width, height: mid.height * 0.76 };
  const animation = blob.animate([
    { ...rect(from), opacity: 1 },
    { offset: 0.42, ...rect(midRect), opacity: 1 },
    { offset: 0.76, ...rect(to, 1.06, 0.92), opacity: 1 },
    { ...rect(to), opacity: 1 },
  ], { duration: 420, easing: 'cubic-bezier(.3, 0, .25, 1)' });
  const finish = () => {
    blob.remove();
    target.classList.remove('liquid-target');
    target.style.color = '';
    target.animate?.([{ scale: '1.04' }, { scale: '1' }], { duration: 200, easing: 'ease-out' });
  };
  animation.onfinish = finish;
  animation.oncancel = finish;
}

// Botones de gelatina.
document.addEventListener('pointerdown', (event) => {
  const button = event.target.closest?.(PRESSABLE);
  if (!button || reduceMotion || !button.animate) return;
  button.getAnimations().filter((animation) => animation.id === 'jelly').forEach((animation) => animation.cancel());
  const press = button.animate([{ scale: '1' }, { scale: '.94' }], { duration: 110, easing: 'ease-out', fill: 'forwards' });
  press.id = 'jelly';
  const release = () => {
    document.removeEventListener('pointerup', release, true);
    document.removeEventListener('pointercancel', release, true);
    press.cancel();
    if (!button.isConnected) return;
    const jelly = button.animate([
      { scale: '.94 .94' }, { offset: 0.3, scale: '1.05 .95' }, { offset: 0.55, scale: '.98 1.03' }, { offset: 0.8, scale: '1.01 .99' }, { scale: '1 1' },
    ], { duration: 460, easing: 'ease-out' });
    jelly.id = 'jelly';
  };
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
}, { passive: true });

// Versión para PC: se puede instalar como programa (solo en el sitio publicado, que trae el manifiesto).
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !androidBridge
  && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* sin instalación: funciona igual en el navegador */ });
}
