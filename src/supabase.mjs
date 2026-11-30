import { normalizePhone } from './domain.mjs';

const SUPABASE_JS_URL = 'https://esm.sh/@supabase/supabase-js@2.57.4';

export function isSupabaseConfigured(config = {}) {
  const urlValue = String(config.url ?? '').trim();
  const anonKey = String(config.anonKey ?? '').trim();
  if (!urlValue || !anonKey) return false;
  try {
    const url = new URL(urlValue);
    const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname);
    return (url.protocol === 'https:' || (isLocal && url.protocol === 'http:'))
      && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export async function createSupabaseClient(config = {}) {
  if (!isSupabaseConfigured(config)) {
    throw new Error('Configura la URL del proyecto y la clave anon pública de Supabase.');
  }
  const { createClient } = await import(SUPABASE_JS_URL);
  return createClient(String(config.url).trim(), String(config.anonKey).trim(), {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
  });
}

export function appointmentToRow(appointment, clientId) {
  const time = String(appointment.time ?? '').slice(0, 5);
  return {
    id: appointment.id,
    client_id: clientId,
    client_name: String(appointment.clientName ?? '').trim(),
    phone: String(appointment.phone ?? '').trim(),
    service_id: String(appointment.serviceId ?? '').trim(),
    professional_id: String(appointment.professionalId ?? '').trim() || null,
    appointment_date: appointment.date,
    appointment_time: time.length === 5 ? `${time}:00` : time,
    source: appointment.source ?? 'whatsapp',
    status: appointment.status ?? 'pending',
    notes: appointment.notes ?? '',
    created_at: appointment.createdAt,
  };
}

export function appointmentFromRow(row) {
  return {
    id: row.id,
    clientName: row.client_name,
    phone: row.phone,
    serviceId: row.service_id,
    professionalId: row.professional_id ?? '',
    date: String(row.appointment_date).slice(0, 10),
    time: String(row.appointment_time).slice(0, 5),
    source: row.source,
    status: row.status,
    notes: row.notes ?? '',
    createdAt: row.created_at,
  };
}

export function clientProfileToRow(profile) {
  return {
    phone_key: normalizePhone(profile.phone),
    name: String(profile.name ?? profile.clientName ?? '').trim(),
    phone: String(profile.phone ?? '').trim(),
    allergies: String(profile.allergies ?? '').trim(),
    observations: String(profile.observations ?? profile.clientObservations ?? '').trim(),
    updated_at: profile.updatedAt,
  };
}

export function clientProfileFromRow(row) {
  return {
    id: `client-${row.phone_key}`,
    name: row.name,
    phone: row.phone,
    allergies: row.allergies ?? '',
    observations: row.observations ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function financialEntryToRow(entry) {
  return {
    id: entry.id,
    entry_type: entry.type,
    category: entry.category,
    appointment_id: entry.appointmentId ?? null,
    entry_date: entry.date,
    amount: Number(entry.amount),
    currency: entry.currency ?? 'UYU',
    payment_method: entry.paymentMethod,
    description: String(entry.description ?? '').trim(),
    created_at: entry.createdAt,
  };
}

export function financialEntryFromRow(row) {
  return {
    id: row.id,
    type: row.entry_type,
    category: row.category,
    appointmentId: row.appointment_id ?? null,
    date: String(row.entry_date).slice(0, 10),
    amount: Number(row.amount),
    currency: row.currency ?? 'UYU',
    paymentMethod: row.payment_method,
    description: row.description ?? '',
    createdAt: row.created_at,
  };
}
