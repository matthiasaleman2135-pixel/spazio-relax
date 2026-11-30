// Conexión a la base de datos compartida (Supabase, proyecto "spazio-relax", São Paulo).
// La clave "anon" es pública por diseño: sin iniciar sesión no permite leer ni escribir nada
// (lo bloquean los permisos y las reglas RLS de la base). Nunca poner acá la clave "service_role".
export const SHARED = {
  url: 'https://ixqrhixcypklupvyjaxw.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml4cXJoaXhjeXBrbHVwdnlqYXh3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM0NjM3NjEsImV4cCI6MjEwOTAzOTc2MX0.qSkRveasMaprxg2bddg7B46wy_sAob6VXYPbqHlDQK8',
};
