// Sincronización con la base compartida (Supabase).
// La app sigue trabajando con sus listas en memoria; este módulo compara cada lista
// con lo último que se envió y manda solo lo que cambió. Los cambios de otras
// personas llegan en vivo y reemplazan las listas locales.
import { normalizePhone, profileKey } from './domain.mjs';

const TABLES = {
  appointments: {
    table: 'appointments',
    key: 'id',
    keyOf: (item) => item.id,
    toRow: (item) => ({
      id: item.id,
      data: item,
      appointment_date: item.date,
      appointment_time: item.time,
      service_id: item.serviceId,
      professional_id: item.professionalId || null,
      status: item.status,
      duration_min: Number(item.durationMin) || 60,
      updated_at: new Date().toISOString(),
    }),
  },
  clients: {
    table: 'clients',
    key: 'phone_key',
    keyOf: (item) => profileKey(item),
    toRow: (item) => ({ phone_key: profileKey(item), data: item, deleted: false, updated_at: new Date().toISOString() }),
  },
  finances: {
    table: 'financial_entries',
    key: 'id',
    keyOf: (item) => item.id,
    toRow: (item) => ({
      id: item.id,
      data: item,
      entry_type: item.type,
      appointment_id: item.appointmentId || null,
      amount: Number(item.amount),
      entry_date: item.date,
      updated_at: new Date().toISOString(),
    }),
  },
  services: {
    table: 'service_settings',
    key: 'service_id',
    keyOf: (item) => item.serviceId,
    toRow: (item) => ({
      service_id: item.serviceId,
      price: Number(item.price),
      duration_min: Number(item.durationMin),
      updated_at: new Date().toISOString(),
    }),
  },
  catalog: {
    table: 'service_catalog',
    key: 'id',
    keyOf: (item) => item.id,
    toRow: (item) => ({ id: item.id, data: item, updated_at: new Date().toISOString() }),
  },
  giftcards: {
    table: 'gift_cards',
    key: 'id',
    keyOf: (item) => item.id,
    toRow: (item) => ({ id: item.id, data: item, updated_at: new Date().toISOString() }),
  },
  timeoff: {
    table: 'time_off',
    key: 'id',
    keyOf: (item) => item.id,
    toRow: (item) => ({
      id: item.id,
      professional_id: item.professionalId,
      off_date: item.date,
      end_date: item.endDate || item.date,
      data: item,
      updated_at: new Date().toISOString(),
    }),
  },
  settings: {
    table: 'app_settings',
    key: 'id',
    keyOf: (item) => item.id,
    toRow: (item) => ({ id: item.id, data: item, updated_at: new Date().toISOString() }),
  },
  discounts: {
    table: 'discount_settings',
    key: 'id',
    keyOf: (item) => item.id,
    toRow: (item) => ({ id: item.id, data: item, updated_at: new Date().toISOString() }),
  },
};

// 23505 = mismo horario exacto; 23P01 = horarios superpuestos (según la duración).
const SLOT_ERRORS = new Set(['23505', '23P01']);

export class SlotTakenError extends Error {
  constructor(id, reason = 'taken') { super(id); this.reason = reason; }
}

export function createSync(client) {
  const snapshots = { appointments: new Map(), clients: new Map(), finances: new Map(), services: new Map(), discounts: new Map(), catalog: new Map(), giftcards: new Map(), timeoff: new Map(), settings: new Map() };
  const pending = { appointments: null, clients: null, finances: null, services: null, discounts: null, catalog: null, giftcards: null, timeoff: null, settings: null };
  let chain = Promise.resolve();
  let listeners = [];
  let status = 'online';
  const missing = new Set();

  const setStatus = (next) => {
    if (status === next) return;
    status = next;
    for (const listener of listeners) listener({ type: 'status', status });
  };

  function remember(kind, items) {
    const map = new Map();
    for (const item of items) map.set(TABLES[kind].keyOf(item), JSON.stringify(item));
    snapshots[kind] = map;
  }

  async function pullAll() {
    const [a, c, f, s, d, k, g, t, z] = await Promise.all([
      client.from('appointments').select('data'),
      client.from('clients').select('phone_key,data,deleted'),
      client.from('financial_entries').select('data'),
      client.from('service_settings').select('service_id,price,duration_min'),
      client.from('discount_settings').select('data'),
      client.from('service_catalog').select('data'),
      client.from('gift_cards').select('data'),
      client.from('time_off').select('data'),
      client.from('app_settings').select('data'),
    ]);
    for (const result of [a, c, f, s, d, k]) if (result.error) throw result.error;
    // Si la tabla de gift cards todavía no existe en la base, el resto sigue funcionando.
    const giftTableMissing = g.error && (g.error.code === '42P01' || g.error.code === 'PGRST205');
    if (g.error && !giftTableMissing) throw g.error;
    // Lo mismo con las ausencias (tabla nueva de la v5).
    const timeOffMissing = t.error && (t.error.code === '42P01' || t.error.code === 'PGRST205');
    if (t.error && !timeOffMissing) throw t.error;
    // Y con los ajustes del local (tabla nueva de la v6).
    const settingsMissing = z.error && (z.error.code === '42P01' || z.error.code === 'PGRST205');
    if (z.error && !settingsMissing) throw z.error;
    const appointments = a.data.map((row) => row.data);
    const clients = c.data.filter((row) => !row.deleted && row.data).map((row) => row.data);
    const deletedClients = c.data.filter((row) => row.deleted).map((row) => row.phone_key);
    const finances = f.data.map((row) => row.data);
    const services = s.data.map((row) => ({ serviceId: row.service_id, price: Number(row.price), durationMin: Number(row.duration_min) }));
    remember('appointments', appointments);
    remember('clients', clients);
    remember('finances', finances);
    const discounts = d.data.map((row) => row.data).filter(Boolean);
    remember('services', services);
    remember('discounts', discounts);
    const catalog = k.data.map((row) => row.data).filter(Boolean);
    remember('catalog', catalog);
    const giftcards = giftTableMissing ? null : (g.data ?? []).map((row) => row.data).filter(Boolean);
    if (giftcards) remember('giftcards', giftcards);
    const timeoff = timeOffMissing ? null : (t.data ?? []).map((row) => row.data).filter(Boolean);
    if (timeoff) { remember('timeoff', timeoff); missing.delete('timeoff'); } else missing.add('timeoff');
    const settings = settingsMissing ? null : (z.data ?? []).map((row) => row.data).filter(Boolean);
    if (settings) { remember('settings', settings); missing.delete('settings'); } else missing.add('settings');
    setStatus('online');
    return { appointments, clients, deletedClients, finances, services, discounts, catalog, giftcards, timeoff, settings };
  }

  async function sendDiff(kind, items) {
    const spec = TABLES[kind];
    const before = snapshots[kind];
    const nextKeys = new Set();
    const upserts = [];
    for (const item of items) {
      const key = spec.keyOf(item);
      if (!key) continue;
      nextKeys.add(key);
      const json = JSON.stringify(item);
      if (before.get(key) !== json) upserts.push(item);
    }
    const removed = [...before.keys()].filter((key) => !nextKeys.has(key));
    if (!upserts.length && !removed.length) return;

    if (kind === 'appointments') {
      // Primero se liberan horarios (bajas y cancelaciones), después se ocupan los nuevos.
      if (removed.length) {
        const { error } = await client.from(spec.table).delete().in(spec.key, removed);
        if (error) throw error;
      }
      const ordered = [...upserts].sort((x, y) => (x.status === 'cancelled' ? -1 : 0) - (y.status === 'cancelled' ? -1 : 0));
      for (const item of ordered) {
        const { error } = await client.from(spec.table).upsert(spec.toRow(item));
        if (error) {
          // La base rechaza turnos dentro de una ausencia de la profesional (mensaje que empieza con AUSENCIA).
          if (SLOT_ERRORS.has(error.code)) throw new SlotTakenError(item.id, String(error.message ?? '').startsWith('AUSENCIA') ? 'off' : 'taken');
          throw error;
        }
      }
    } else {
      // Un cobro nuevo de un turno se registra con la función atómica del servidor
      // (bloquea el turno y evita que se cobre dos veces).
      const isNewSale = (item) => kind === 'finances' && item.type === 'income' && item.appointmentId && !before.has(item.id);
      for (const item of upserts.filter(isNewSale)) {
        const { error } = await client.rpc('complete_service_sale', { p_entry: item, p_appointment_id: item.appointmentId });
        if (error && error.code !== '23505') throw error;
      }
      const rest = upserts.filter((item) => !isNewSale(item));
      if (rest.length) {
        const { error } = await client.from(spec.table).upsert(rest.map(spec.toRow));
        if (error) throw error;
      }
      if (removed.length) {
        const { error } = kind === 'clients'
          ? await client.from(spec.table).upsert(removed.map((key) => ({ phone_key: key, data: null, deleted: true, updated_at: new Date().toISOString() })))
          : await client.from(spec.table).delete().in(spec.key, removed);
        if (error) throw error;
      }
    }
    remember(kind, items);
  }

  function push(kind, items) {
    pending[kind] = items.map((item) => ({ ...item }));
    chain = chain.then(async () => {
      const latest = pending[kind];
      if (!latest) return;
      pending[kind] = null;
      try {
        await sendDiff(kind, latest);
        setStatus('online');
      } catch (error) {
        if (error instanceof SlotTakenError) {
          for (const listener of listeners) listener({ type: 'slot-taken', id: error.message, reason: error.reason });
          return;
        }
        // Sin conexión u otro problema: se reintenta más tarde con la versión más nueva.
        if (!pending[kind]) pending[kind] = latest;
        // Tabla nueva que todavía no se creó en la base: queda en este celular sin marcar "Sin conexión".
        if ((kind === 'timeoff' || kind === 'settings') && (error?.code === '42P01' || error?.code === 'PGRST205')) { missing.add(kind); pending[kind] = null; return; }
        setStatus('offline');
      }
    });
    return chain;
  }

  function retryPending() {
    for (const kind of Object.keys(pending)) if (pending[kind]) push(kind, pending[kind]);
  }

  function hasPending() {
    return Object.values(pending).some(Boolean);
  }

  function subscribe(onRemoteChange) {
    let timer;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (hasPending()) { schedule(); return; }
        await chain;
        try {
          onRemoteChange(await pullAll());
        } catch {
          setStatus('offline');
        }
      }, 500);
    };
    const channel = client.channel('spazio-relax');
    for (const table of ['appointments', 'clients', 'financial_entries', 'service_settings', 'discount_settings', 'service_catalog', 'gift_cards']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule);
    }
    channel.subscribe();
    // Ausencias en un canal aparte: si la tabla todavía no existe (falta la v5), el resto sigue en vivo.
    client.channel('spazio-relax-ausencias').on('postgres_changes', { event: '*', schema: 'public', table: 'time_off' }, schedule).subscribe();
    client.channel('spazio-relax-ajustes').on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, schedule).subscribe();
    window.addEventListener('online', () => { retryPending(); schedule(); });
    setInterval(() => { if (hasPending()) retryPending(); }, 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
    // Red de seguridad: si la conexión en vivo se cortó (señal débil, celular dormido),
    // igual se buscan los cambios del equipo cada 30 segundos mientras la app está abierta.
    setInterval(() => { if (!document.hidden) schedule(); }, 30000);
    return channel;
  }

  async function ticketNumber(appointmentId) {
    const existing = await client.from('tickets').select('number').eq('appointment_id', appointmentId).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) return existing.data.number;
    const created = await client.from('tickets').insert({ appointment_id: appointmentId }).select('number').single();
    if (!created.error) return created.data.number;
    // Otra persona lo creó al mismo tiempo.
    const again = await client.from('tickets').select('number').eq('appointment_id', appointmentId).single();
    if (again.error) throw again.error;
    return again.data.number;
  }

  return {
    pullAll,
    push,
    subscribe,
    ticketNumber,
    isMissing: (kind) => missing.has(kind),
    onEvent: (listener) => { listeners.push(listener); },
    get status() { return status; },
  };
}
