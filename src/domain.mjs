// 'debit_credit' queda solo para los cobros viejos (antes débito y crédito iban juntos).
const PAYMENT_METHODS = new Set(['cash', 'debit', 'credit', 'debit_credit', 'transfer', 'mercadopago', 'giftcard', 'cuponera', 'sena']);

// Comisión que cobra cada medio de pago (en %). Se descuenta de lo que entra a la caja;
// a la clienta se le cobra y se le muestra el precio normal.
export const PAYMENT_FEES = { debit: 7, credit: 10, mercadopago: 12 };
const EXPENSE_CATEGORIES = new Set(['alquiler', 'luz', 'agua', 'insumos', 'otros', 'devolucion']);

function isValidISODate(value) {
  const parts = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return false;
  const [year, month, day] = parts.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() + 1 === month
    && date.getUTCDate() === day;
}

function parsePositiveAmount(value) {
  const amount = Number(String(value ?? '').trim());
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('El importe debe ser mayor a cero.');
  }
  return Number(amount.toFixed(2));
}

function requirePaymentMethod(value) {
  if (!PAYMENT_METHODS.has(value)) throw new Error('Selecciona una forma de pago válida.');
  return value;
}

function newEntryId(prefix, options) {
  return options.id ?? globalThis.crypto?.randomUUID?.()
    ?? `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createIncomeEntry(input = {}, options = {}) {
  const appointmentId = String(input.appointmentId ?? '').trim();
  const date = String(input.date ?? '').trim();
  if (!appointmentId) throw new Error('El ingreso debe estar vinculado a un turno.');
  if (!isValidISODate(date)) throw new Error('La fecha del ingreso no es válida.');
  // Con descuento del 100 % el servicio queda registrado sin cargo ($ 0).
  const amount = input.allowZero && Number(input.amount) === 0 ? 0 : parsePositiveAmount(input.amount);
  const paymentMethod = requirePaymentMethod(input.paymentMethod);
  const serviceName = String(input.serviceName ?? '').trim();
  const clientName = String(input.clientName ?? '').trim();
  const description = [serviceName || 'Servicio realizado', clientName].filter(Boolean).join(' — ');

  return {
    id: newEntryId('income', options),
    type: 'income',
    category: 'servicios',
    appointmentId,
    date,
    amount,
    currency: 'UYU',
    paymentMethod,
    description,
    createdAt: options.createdAt ?? new Date().toISOString(),
  };
}

export function createExpenseEntry(input = {}, options = {}) {
  const date = String(input.date ?? '').trim();
  const category = String(input.category ?? '').trim();
  const description = String(input.description ?? '').trim();
  if (!isValidISODate(date)) throw new Error('La fecha del egreso no es válida.');
  if (!EXPENSE_CATEGORIES.has(category)) throw new Error('Selecciona una categoría de gasto válida.');
  if (!description) throw new Error('Agrega una descripción del gasto.');
  const amount = parsePositiveAmount(input.amount);
  const paymentMethod = requirePaymentMethod(input.paymentMethod);

  return {
    id: newEntryId('expense', options),
    type: 'expense',
    category,
    appointmentId: null,
    date,
    amount,
    currency: 'UYU',
    paymentMethod,
    description,
    createdAt: options.createdAt ?? new Date().toISOString(),
  };
}

export function summarizeFinancialEntries(entries = [], period = {}) {
  const startDate = String(period.startDate ?? '');
  const endDate = String(period.endDate ?? '');
  const visible = entries.filter((entry) => (!startDate || entry.date >= startDate)
    && (!endDate || entry.date <= endDate));
  const incomes = visible.filter((entry) => entry.type === 'income');
  const expenses = visible.filter((entry) => entry.type === 'expense');
  const sum = (items) => Number(items.reduce((total, entry) => total + Number(entry.amount || 0), 0).toFixed(2));
  // Lo pagado con gift card no es dinero nuevo: ya entró cuando se vendió la gift card.
  // Y se descuenta la comisión de débito, crédito o Mercado Pago.
  const income = Number(incomes.reduce((total, entry) => total + netAmount(entry), 0).toFixed(2));
  const fees = Number(incomes.reduce((total, entry) => total + Number(entry.feeAmount || 0), 0).toFixed(2));
  const expenseTotal = sum(expenses);
  return {
    income,
    expenses: expenseTotal,
    fees,
    balance: Number((income - expenseTotal).toFixed(2)),
    incomeCount: incomes.length,
    expenseCount: expenses.length,
  };
}

export function readFinancialEntries(storage, key, fallback = []) {
  return readAppointments(storage, key, fallback);
}

export function writeFinancialEntries(storage, key, entries) {
  writeAppointments(storage, key, entries);
}

export function readClientProfiles(storage, key, fallback = []) {
  return readAppointments(storage, key, fallback);
}

export function writeClientProfiles(storage, key, profiles) {
  writeAppointments(storage, key, profiles);
}

export function normalizePhone(phone) {
  return String(phone ?? '').replace(/\D/g, '');
}

// Clave de una clienta: su celular o, si no tiene, una clave propia de 15 dígitos que empieza con 000
// (ningún teléfono real empieza así), para poder guardarla igual en la base compartida.
export function profileKey(profile) {
  return normalizePhone(profile?.phone) || String(profile?.key ?? '');
}

export function newClientKey(random = Math.random) {
  let digits = '000';
  while (digits.length < 15) digits += Math.floor(random() * 10);
  return digits;
}

export function findClientProfile(profiles = [], phone = '') {
  const key = normalizePhone(phone);
  if (!key) return undefined;
  return profiles.find((profile) => normalizePhone(profile.phone) === key);
}

export function upsertClientProfile(profiles = [], input = {}, options = {}) {
  const name = String(input.clientName ?? input.name ?? '').trim();
  const phone = String(input.phone ?? '').trim();
  const phoneKey = normalizePhone(phone);
  if (!name || !phoneKey) {
    throw new Error('Faltan datos requeridos: nombre y teléfono.');
  }

  const existing = findClientProfile(profiles, phone);
  const observationsInput = input.clientObservations ?? input.observations;
  const profile = {
    ...(existing ?? {}),
    id: existing?.id ?? options.id ?? `client-${phoneKey}`,
    name,
    phone,
    allergies: input.allergies !== undefined
      ? String(input.allergies).trim()
      : (existing?.allergies ?? ''),
    observations: observationsInput !== undefined
      ? String(observationsInput).trim()
      : (existing?.observations ?? ''),
    birthday: input.birthday !== undefined
      ? String(input.birthday).trim()
      : (existing?.birthday ?? ''),
    createdAt: existing?.createdAt ?? options.createdAt ?? new Date().toISOString(),
    updatedAt: options.updatedAt ?? new Date().toISOString(),
  };

  if (!existing) return [...profiles, profile];
  return profiles.map((item) => item.id === existing.id ? profile : item);
}

export function readAppointments(storage, key, fallback = []) {
  try {
    const saved = storage.getItem(key);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function writeAppointments(storage, key, appointments) {
  storage.setItem(key, JSON.stringify(appointments));
}

export function escapeHTML(value) {
  const replacements = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return String(value ?? '').replace(/[&<>"']/g, (character) => replacements[character]);
}

export function getServiceProfessionals(serviceId, services = [], professionals = []) {
  const service = services.find((item) => item.id === serviceId);
  const suggestedIds = new Set(service?.professionalIds ?? []);
  return professionals.filter((person) => suggestedIds.has(person.id));
}

export function filterAppointments(appointments = [], filters = {}) {
  const {
    date = '',
    status = 'all',
    professionalId = 'all',
    query = '',
  } = filters;
  const searchTerm = String(query).trim().toLocaleLowerCase('es');

  return appointments.filter((appointment) => {
    const matchesDate = !date || appointment.date === date;
    const matchesStatus = status === 'all' || appointment.status === status;
    const matchesProfessional = professionalId === 'all'
      || appointment.professionalId === professionalId;
    const searchText = [
      appointment.clientName,
      appointment.phone,
      appointment.serviceName,
      appointment.professionalName,
    ].map((value) => String(value ?? '')).join(' ').toLocaleLowerCase('es');
    const matchesQuery = !searchTerm || searchText.includes(searchTerm);

    return matchesDate && matchesStatus && matchesProfessional && matchesQuery;
  });
}

export function setAppointmentStatus(request, status) {
  return { ...request, status };
}

export function createAppointment(input, options = {}) {
  const fields = input && typeof input === 'object' ? input : {};
  const required = ['clientName', 'serviceId', 'date', 'time'];
  const missing = required.filter((key) => !String(fields[key] ?? '').trim());

  if (missing.length) {
    throw new Error('Faltan datos requeridos: clienta, servicio, fecha y hora.');
  }

  const dateValue = String(fields.date).trim();
  const timeValue = String(fields.time).trim();
  const dateParts = dateValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dateNumbers = dateParts?.slice(1).map(Number);
  const utcDate = dateNumbers
    ? new Date(Date.UTC(dateNumbers[0], dateNumbers[1] - 1, dateNumbers[2]))
    : null;
  const validDate = utcDate
    && utcDate.getUTCFullYear() === dateNumbers[0]
    && utcDate.getUTCMonth() + 1 === dateNumbers[1]
    && utcDate.getUTCDate() === dateNumbers[2];
  if (!validDate || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timeValue)) {
    throw new Error('La fecha u hora no tiene un formato válido.');
  }

  const randomId = globalThis.crypto?.randomUUID?.()
    ?? `request-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id: options.id ?? randomId,
    clientName: String(fields.clientName).trim(),
    phone: String(fields.phone ?? '').trim(),
    serviceId: String(fields.serviceId).trim(),
    professionalId: String(fields.professionalId ?? '').trim(),
    date: dateValue,
    time: timeValue,
    source: String(fields.source ?? 'whatsapp').trim(),
    status: 'pending',
    notes: String(fields.notes ?? '').trim(),
    durationMin: normalizeDuration(fields.durationMin),
    ...(String(fields.groupId ?? '').trim() ? { groupId: String(fields.groupId).trim() } : {}),
    createdAt: options.createdAt ?? new Date().toISOString(),
  };
}

// ---------- Duración y superposición de turnos ----------

export function normalizeDuration(value, fallback = 60) {
  const minutes = Math.round(Number(value));
  if (!Number.isFinite(minutes) || minutes < 5 || minutes > 600) return fallback;
  return minutes;
}

export function timeToMinutes(time) {
  const match = String(time ?? '').match(/^(\d{2}):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
}

export function minutesToTime(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Un turno choca con otro del mismo día si sus horarios se superponen y
// comparten el servicio o la profesional. Los cancelados no ocupan lugar.
export function findSlotConflict(appointments = [], candidate = {}, durationOf = (item) => item.durationMin, ignoreId = null) {
  const start = timeToMinutes(candidate.time);
  const end = start + normalizeDuration(durationOf(candidate));
  return appointments.find((item) => {
    if (item.id === ignoreId || item.status === 'cancelled' || item.date !== candidate.date) return false;
    const itemStart = timeToMinutes(item.time);
    const itemEnd = itemStart + normalizeDuration(durationOf(item));
    const overlaps = start < itemEnd && itemStart < end;
    const sameService = item.serviceId === candidate.serviceId;
    const samePro = Boolean(item.professionalId && candidate.professionalId && item.professionalId === candidate.professionalId);
    return overlaps && (sameService || samePro);
  });
}

// Lee importes escritos a mano: "1500", "1.500", "1.500,50", "1500,5" o "1500.5".
export function parseAmountInput(value) {
  let text = String(value ?? '').trim().replace(/\s|\$/g, '');
  if (!text) return NaN;
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(text)) return NaN;
  return Number(text);
}

export function completeServiceSale(appointments, financialEntries, appointmentId, input = {}, options = {}) {
  const appointment = appointments.find((item) => item.id === appointmentId);
  if (!appointment) throw new Error('No se encontró el turno a finalizar.');
  const unpaid = appointment.status === 'completed' && appointment.paymentPending;
  if (appointment.status !== 'confirmed' && !unpaid) {
    throw new Error('Solo se puede registrar el ingreso de un turno confirmado o pendiente de pago.');
  }
  if (financialEntries.some((entry) => entry.type === 'income' && entry.appointmentId === appointmentId)) {
    throw new Error('Este turno ya tiene un ingreso registrado.');
  }

  const income = createIncomeEntry({
    appointmentId,
    date: input.date ?? appointment.date,
    amount: input.amount,
    allowZero: Boolean(input.allowZero),
    paymentMethod: input.paymentMethod,
    serviceName: input.serviceName ?? appointment.serviceName,
    clientName: input.clientName ?? appointment.clientName,
  }, options);
  const updatedAppointments = appointments.map((item) => item.id === appointmentId
    ? { ...item, status: 'completed', incomeId: income.id, paymentPending: false }
    : item);

  return {
    appointments: updatedAppointments,
    financialEntries: [...financialEntries, income],
    income,
  };
}

// ---------- Gift cards ----------
// Sin letras ni números que se confunden (O/0, I/1, L).
const GIFT_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const GIFT_CODE_LENGTH = 5;

// Parte de un ingreso que entró como dinero hoy: sin lo pagado con gift card, cuponera o seña
// (esa plata ya entró cuando se vendió la gift card / cuponera o cuando se cobró la seña).
export function cashAmount(entry) {
  const prepaid = Number(entry?.giftCardAmount || 0) + Number(entry?.couponAmount || 0) + Number(entry?.depositAmount || 0);
  return Math.max(0, Number((Number(entry?.amount || 0) - prepaid).toFixed(2)));
}

// Lo que realmente entra a la caja: lo cobrado menos la comisión del medio de pago.
export function netAmount(entry) {
  return Math.max(0, Number((cashAmount(entry) - Number(entry?.feeAmount || 0)).toFixed(2)));
}

// Agrega la comisión del medio de pago a un ingreso nuevo (débito 7 %, crédito 10 %, Mercado Pago 12 %).
export function withPaymentFee(entry, fees = PAYMENT_FEES) {
  if (!entry || entry.type !== 'income' || entry.feePercent !== undefined) return entry;
  const method = entry.restMethod ?? entry.paymentMethod;
  const percent = Number(fees[method] || 0);
  const base = cashAmount(entry);
  if (!(percent > 0) || !(base > 0)) return entry;
  return { ...entry, feePercent: percent, feeAmount: Number((base * percent / 100).toFixed(2)) };
}

// ---------- Vencimiento de gift cards y cuponeras ----------
export const PREPAID_VALID_DAYS = 45;

export function addDaysISO(dateKey, days) {
  if (!isValidISODate(dateKey)) return '';
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

// Último día en que se puede usar (las vendidas antes de esta regla vencen 45 días después de su venta).
export function prepaidExpiry(item) {
  return item?.expiresOn || addDaysISO(item?.date, PREPAID_VALID_DAYS);
}

export function isPrepaidExpired(item, todayKey) {
  const expiry = prepaidExpiry(item);
  return Boolean(expiry) && String(todayKey) > expiry;
}

export function normalizeGiftCode(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function generateGiftCardCode(existing = [], random = Math.random) {
  const used = new Set(existing.map(normalizeGiftCode));
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    let code = '';
    for (let i = 0; i < GIFT_CODE_LENGTH; i += 1) code += GIFT_CODE_CHARS[Math.floor(random() * GIFT_CODE_CHARS.length)];
    // Siempre letras y números mezclados.
    if (!/[A-Z]/.test(code) || !/[0-9]/.test(code)) continue;
    if (!used.has(code)) return code;
  }
  throw new Error('No se pudo generar un código nuevo.');
}

export function findGiftCard(cards = [], code = '') {
  const key = normalizeGiftCode(code);
  if (!key) return undefined;
  return cards.find((card) => normalizeGiftCode(card.code) === key);
}

export function giftCardUsed(card, entries = []) {
  return Number(entries
    .filter((entry) => entry.type === 'income' && entry.giftCardId === card?.id)
    .reduce((total, entry) => total + Number(entry.giftCardAmount || 0), 0)
    .toFixed(2));
}

export function giftCardBalance(card, entries = []) {
  if (!card || card.cancelled) return 0;
  return Math.max(0, Number((Number(card.amount || 0) - giftCardUsed(card, entries)).toFixed(2)));
}

// Descuento al vender una gift card, cuponera o promoción: de 0 a 100 %.
// Lo que vale (saldo o sesiones) no cambia; solo baja lo que se cobra. Con 100 % es un regalo y no entra dinero.
export function saleDiscount(price, percent) {
  const raw = String(percent ?? '').trim().replace(',', '.').replace('%', '');
  const value = raw === '' ? 0 : Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error('El descuento tiene que ser de 0 a 100 %.');
  const pct = Number(value.toFixed(2));
  const total = Number(price) || 0;
  const paid = pct >= 100 ? 0 : Number((total * (1 - pct / 100)).toFixed(2));
  return { discountPercent: pct, discountAmount: Number((total - paid).toFixed(2)), paid };
}

function discountFields(price, percent) {
  const d = saleDiscount(price, percent);
  return d.discountPercent > 0 ? { discountPercent: d.discountPercent, discountAmount: d.discountAmount, paid: d.paid } : {};
}

function discountNote(item) {
  if (!(item?.discountPercent > 0)) return '';
  return item.discountPercent >= 100 ? ' · regalo (100 % de descuento)' : ` · ${item.discountPercent} % de descuento`;
}

export function createGiftCard(input = {}, options = {}) {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('El monto de la gift card debe ser mayor a $ 0.');
  if (amount > 1000000) throw new Error('El monto de la gift card es demasiado alto.');
  const buyerName = String(input.buyerName ?? '').trim();
  const recipientName = String(input.recipientName ?? '').trim();
  const recipientPhone = String(input.recipientPhone ?? '').trim();
  if (recipientPhone && !recipientName) throw new Error('Escribí el nombre de quien recibe la gift card para guardarla como clienta.');
  const date = String(input.date ?? '').trim();
  if (!isValidISODate(date)) throw new Error('La fecha de la venta no es válida.');
  const paymentMethod = requirePaymentMethod(input.paymentMethod);
  if (paymentMethod === 'giftcard') throw new Error('Elegí cómo pagaron la gift card.');
  const code = String(input.code ?? '').trim();
  if (!code) throw new Error('Falta el código de la gift card.');
  // Gift card de sesiones: X sesiones de un servicio (el monto es lo que se pagó por ellas).
  const sessionMode = input.mode === 'sessions';
  const items = sessionMode ? normalizeCouponItems(input.items) : [];
  if (sessionMode && !items.length) throw new Error('Elegí el servicio y la cantidad de sesiones de la gift card.');
  return {
    id: newEntryId('gift', options),
    code,
    ...(sessionMode ? { mode: 'sessions', items } : {}),
    amount: Number(amount.toFixed(2)),
    buyerName,
    recipientName,
    recipientPhone,
    note: String(input.note ?? '').trim(),
    ...discountFields(amount, input.discountPercent),
    paymentMethod,
    date,
    expiresOn: addDaysISO(date, PREPAID_VALID_DAYS),
    createdAt: options.createdAt ?? new Date().toISOString(),
  };
}

// Ingreso por la venta de la gift card (no está vinculado a un turno).
export function createGiftCardSaleEntry(card, options = {}) {
  return {
    id: newEntryId('income', options),
    type: 'income',
    category: 'giftcard',
    appointmentId: null,
    giftCardSaleId: card.id,
    date: card.date,
    amount: card.paid ?? card.amount,
    ...(card.discountPercent > 0 ? { saleDiscountPercent: card.discountPercent, saleDiscountAmount: card.discountAmount } : {}),
    currency: 'UYU',
    paymentMethod: card.paymentMethod,
    description: `Venta gift card ${card.code}${card.buyerName ? ` — ${card.buyerName}` : ''}${discountNote(card)}`,
    createdAt: options.createdAt ?? new Date().toISOString(),
  };
}

// Reparte lo que se paga con la gift card entre los servicios, en orden, hasta agotarla.
// (key permite usarlo también para la seña: "depositAmount").
// Lo que ya cubrieron otros pagos anticipados (cuponera, seña) no se vuelve a cubrir.
export function splitGiftCardPayment(shares = [], giftAmount = 0, key = 'giftCardAmount') {
  let left = Math.max(0, Number(giftAmount) || 0);
  return shares.map((share) => {
    const covered = Number(share.couponAmount || 0) + (key === 'giftCardAmount' ? Number(share.depositAmount || 0) : 0);
    const use = Math.min(left, Math.max(0, (Number(share.amount) || 0) - covered));
    left = Number((left - use).toFixed(2));
    return { ...share, [key]: Number(use.toFixed(2)) };
  });
}

// ---------- Cuponeras (paquetes de sesiones) ----------
function normalizeCouponItems(items) {
  const merged = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const serviceId = String(item?.serviceId ?? '').trim();
    const sessions = Math.round(Number(item?.sessions));
    if (!serviceId || !Number.isFinite(sessions) || sessions <= 0) continue;
    merged.set(serviceId, Math.min(100, (merged.get(serviceId) ?? 0) + sessions));
  }
  return [...merged.entries()].map(([serviceId, sessions]) => ({ serviceId, sessions }));
}

// Modelo de cuponera (se elige al vender y se puede ajustar para cada clienta).
export function createCouponTemplate(input = {}, options = {}) {
  const name = String(input.name ?? '').trim();
  if (!name) throw new Error('Poné un nombre a la cuponera.');
  const items = normalizeCouponItems(input.items);
  if (!items.length) throw new Error('Agregá al menos un servicio con sus sesiones.');
  const price = Number(input.price);
  if (!Number.isFinite(price) || price <= 0) throw new Error('El precio de la cuponera debe ser mayor a $ 0.');
  return { kind: 'cuponera-modelo', id: options.id ?? newEntryId('cupmodelo', options), name: name.slice(0, 60), items, price: Number(price.toFixed(2)) };
}

export function createCoupon(input = {}, options = {}) {
  const items = normalizeCouponItems(input.items);
  if (!items.length) throw new Error('Agregá al menos un servicio con sus sesiones.');
  const price = Number(input.price);
  if (!Number.isFinite(price) || price <= 0) throw new Error('El precio de la cuponera debe ser mayor a $ 0.');
  if (price > 1000000) throw new Error('El precio de la cuponera es demasiado alto.');
  const recipientName = String(input.recipientName ?? '').trim();
  if (!recipientName) throw new Error('Escribí el nombre de la clienta que va a usar la cuponera.');
  const date = String(input.date ?? '').trim();
  if (!isValidISODate(date)) throw new Error('La fecha de la venta no es válida.');
  const paymentMethod = requirePaymentMethod(input.paymentMethod);
  if (['giftcard', 'cuponera', 'sena'].includes(paymentMethod)) throw new Error('Elegí cómo pagaron la cuponera.');
  const code = String(input.code ?? '').trim();
  if (!code) throw new Error('Falta el código de la cuponera.');
  return {
    kind: 'cuponera',
    id: newEntryId('cupon', options),
    code,
    name: String(input.name ?? '').trim().slice(0, 60) || 'Cuponera',
    items,
    price: Number(price.toFixed(2)),
    recipientName,
    recipientPhone: String(input.recipientPhone ?? '').trim(),
    buyerName: String(input.buyerName ?? '').trim(),
    ...discountFields(price, input.discountPercent),
    paymentMethod,
    date,
    expiresOn: addDaysISO(date, PREPAID_VALID_DAYS),
    createdAt: options.createdAt ?? new Date().toISOString(),
  };
}

export function createCouponSaleEntry(coupon, options = {}) {
  return {
    id: newEntryId('income', options),
    type: 'income',
    category: 'cuponera',
    appointmentId: null,
    couponSaleId: coupon.id,
    date: coupon.date,
    amount: coupon.paid ?? coupon.price,
    ...(coupon.discountPercent > 0 ? { saleDiscountPercent: coupon.discountPercent, saleDiscountAmount: coupon.discountAmount } : {}),
    currency: 'UYU',
    paymentMethod: coupon.paymentMethod,
    description: `Venta cuponera ${coupon.code} — ${coupon.recipientName}${discountNote(coupon)}`,
    createdAt: options.createdAt ?? new Date().toISOString(),
  };
}

export function couponSessionsUsed(coupon, entries = [], serviceId) {
  return entries.filter((entry) => entry.type === 'income' && entry.couponId === coupon?.id && entry.couponServiceId === serviceId).length;
}

// Sesiones de cada servicio: total, usadas y las que quedan.
export function couponRemaining(coupon, entries = []) {
  return (coupon?.items ?? []).map((item) => {
    const used = couponSessionsUsed(coupon, entries, item.serviceId);
    return { ...item, used, left: Math.max(0, item.sessions - used) };
  });
}

export function couponSessionsLeft(coupon, entries = []) {
  if (!coupon || coupon.cancelled) return 0;
  return couponRemaining(coupon, entries).reduce((sum, item) => sum + item.left, 0);
}

// ---------- Seña al agendar ----------
export const DEPOSIT_PERCENTS = [30, 50];

export function depositAmount(total, percent) {
  const value = Number(total) * Number(percent) / 100;
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

export function createDepositEntry(input = {}, options = {}) {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('La seña tiene que ser mayor a $ 0.');
  const paymentMethod = requirePaymentMethod(input.paymentMethod);
  if (['giftcard', 'cuponera', 'sena'].includes(paymentMethod)) throw new Error('Elegí cómo pagó la seña.');
  const date = String(input.date ?? '').trim();
  if (!isValidISODate(date)) throw new Error('La fecha de la seña no es válida.');
  return {
    id: newEntryId('sena', options),
    type: 'income',
    category: 'sena',
    appointmentId: null,
    depositPercent: Number(input.percent) || null,
    date,
    amount: Number(amount.toFixed(2)),
    currency: 'UYU',
    paymentMethod,
    description: String(input.description ?? 'Seña').trim(),
    createdAt: options.createdAt ?? new Date().toISOString(),
  };
}

// ---------- Ausencias de las profesionales ----------
// Un día entero (o varios, con endDate) o un horario de un día en que una profesional no atiende.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function normalizeTimeOff(input = {}) {
  const professionalId = String(input.professionalId ?? '').trim();
  if (!professionalId) throw new Error('Elegí la profesional.');
  const date = String(input.date ?? '');
  if (!DATE_RE.test(date)) throw new Error('Elegí el día.');
  const endDate = input.endDate && String(input.endDate) !== date ? String(input.endDate) : date;
  if (!DATE_RE.test(endDate) || endDate < date) throw new Error('El día “hasta” tiene que ser igual o posterior al primero.');
  const days = Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000);
  if (days > 90) throw new Error('Una ausencia puede durar como máximo 90 días.');
  const allDay = input.allDay !== false && input.allDay !== 'false';
  let from = '';
  let to = '';
  if (!allDay) {
    from = String(input.from ?? '');
    to = String(input.to ?? '');
    if (!TIME_RE.test(from) || !TIME_RE.test(to)) throw new Error('Poné desde qué hora y hasta qué hora no atiende.');
    if (timeToMinutes(to) <= timeToMinutes(from)) throw new Error('La hora “hasta” tiene que ser después de la hora “desde”.');
  }
  const reason = String(input.reason ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
  return { professionalId, date, endDate, allDay, from, to, reason };
}

export function timeOffCoversDate(off, dateKey) {
  return Boolean(off) && !off.deleted && dateKey >= off.date && dateKey <= (off.endDate || off.date);
}

// Minutos del día que ocupa la ausencia ([inicio, fin)).
export function timeOffWindow(off) {
  if (off.allDay !== false) return [0, 24 * 60];
  return [timeToMinutes(off.from), timeToMinutes(off.to)];
}

// Primera ausencia de esa profesional que choca con el horario [start, end) de ese día.
export function findTimeOff(list = [], professionalId, dateKey, start, end) {
  if (!professionalId || !dateKey) return undefined;
  return list.find((off) => {
    if (off.professionalId !== professionalId || !timeOffCoversDate(off, dateKey)) return false;
    const [offStart, offEnd] = timeOffWindow(off);
    if (!Number.isFinite(start)) return off.allDay !== false;
    const stop = Number.isFinite(end) ? end : start + 1;
    return start < offEnd && offStart < stop;
  });
}

// Turnos activos que quedan dentro de una ausencia (para avisar al cargarla).
export function appointmentsDuringTimeOff(appointments = [], off, durationOf = (item) => item.durationMin) {
  if (!off) return [];
  const [offStart, offEnd] = timeOffWindow(off);
  return appointments.filter((item) => {
    if (item.professionalId !== off.professionalId || !timeOffCoversDate(off, item.date)) return false;
    if (item.status !== 'pending' && item.status !== 'confirmed') return false;
    const start = timeToMinutes(item.time);
    const end = start + normalizeDuration(durationOf(item));
    return start < offEnd && offStart < end;
  });
}
