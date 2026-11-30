export const professionals = [
  { id: 'jorge', name: 'Jorge', role: 'Peluquero', initials: 'J', color: '#9A5B26', wash: '#F7EADF' },
  { id: 'carol', name: 'Carol', role: 'Pedicuría · masajes · electroestimulación', initials: 'C', color: '#7A828C', wash: '#EEF0F2' },
  { id: 'monica', name: 'Mónica', role: 'Manicuría · estética · cosmetología · masajes', initials: 'M', color: '#B68B2A', wash: '#FCF3DC' },
  { id: 'yamila', name: 'Yamila', role: 'Manicuría', initials: 'Y', color: '#C9577E', wash: '#FBE8EF', since: 2 },
];

// Versión del equipo: los servicios editados en la app antes de sumar a alguien
// reciben igual a la nueva persona como sugerida (ver allServices en app.mjs).
export const TEAM_VERSION = 2;

const hair = ['jorge'];
const manicure = ['yamila', 'monica'];
const pedicure = ['carol', 'monica'];
const facial = ['monica'];
const massage = ['carol', 'monica'];
const electro = ['carol'];
const aesthetics = ['monica'];

// Lista de servicios y precios del local (noviembre 2026).
// priceFrom: el precio es "desde"; onEvaluation: el costo se define en la evaluación (se escribe al cobrar).
export const services = [
  { id: 'm-descontracturante', name: 'Descontracturante', category: 'Masajes', professionalIds: massage, price: 1190, durationMin: 60 },
  { id: 'm-relajante', name: 'Relajante', category: 'Masajes', professionalIds: massage, price: 1190, durationMin: 60 },
  { id: 'm-drenaje-electro', name: 'Drenaje linfático + electroestim.', category: 'Masajes', professionalIds: massage, price: 1290, durationMin: 60 },
  { id: 'm-modelador-electro', name: 'Modelador manual + electroestim.', category: 'Masajes', professionalIds: massage, price: 1290, durationMin: 60 },
  { id: 'm-pies', name: 'Masaje de pies', category: 'Masajes', professionalIds: massage, price: 790, durationMin: 30 },
  { id: 'm-cuerpo-dos', name: 'Masaje cuerpo completo, dos personas', category: 'Masajes', professionalIds: massage, price: 2900, durationMin: 60 },
  { id: 'm-pareja', name: 'Masaje en pareja', category: 'Masajes', professionalIds: massage, price: 2900, durationMin: 60 },
  { id: 'm-drenante-criogeno', name: 'Combinado drenante + shock criógeno', category: 'Masajes', professionalIds: massage, price: 1990, durationMin: 75 },
  { id: 'pe-plataforma-electrodos', name: 'Plataforma y electrodos', category: 'Plataforma y electrodos', professionalIds: electro, price: 0, durationMin: 30, onEvaluation: true },
  { id: 'o-depilacion-laser', name: 'Depilación láser (evaluación)', category: 'Otros tratamientos', professionalIds: aesthetics, price: 0, durationMin: 60, onEvaluation: true },
  { id: 'o-tatuajes', name: 'Remoción de tatuajes', category: 'Otros tratamientos', professionalIds: aesthetics, price: 0, durationMin: 60, onEvaluation: true },
  { id: 'o-gimnasia-pasiva', name: 'Gimnasia pasiva', category: 'Otros tratamientos', professionalIds: electro, price: 0, durationMin: 60, onEvaluation: true },
  { id: 'o-post-parto', name: 'Tratamiento post parto', category: 'Otros tratamientos', professionalIds: massage, price: 0, durationMin: 60, onEvaluation: true },
  { id: 'f-limpieza-profunda', name: 'Limpieza facial profunda', category: 'Facial', professionalIds: facial, price: 1200, durationMin: 60 },
  { id: 'f-limpieza-aparatologia', name: 'Limpieza facial c/aparatología', category: 'Facial', professionalIds: facial, price: 1590, durationMin: 75 },
  { id: 'f-punta-diamante', name: 'Punta de diamante', category: 'Facial', professionalIds: facial, price: 1590, durationMin: 60 },
  { id: 'f-espatula', name: 'Espátula ultrasónica', category: 'Facial', professionalIds: facial, price: 1290, durationMin: 45 },
  { id: 'f-alta-frecuencia', name: 'Alta frecuencia', category: 'Facial', professionalIds: facial, price: 1290, durationMin: 45 },
  { id: 'f-dermaplaning', name: 'Dermaplaning', category: 'Facial', professionalIds: facial, price: 1690, durationMin: 45 },
  { id: 'f-rosacea', name: 'Tratamiento rosácea', category: 'Facial', professionalIds: facial, price: 1990, durationMin: 60 },
  { id: 'f-lifting', name: 'Lifting sin cirugía', category: 'Facial', professionalIds: facial, price: 1990, durationMin: 60 },
  { id: 'f-dermapen', name: 'Dermapen', category: 'Facial', professionalIds: facial, price: 1690, durationMin: 60 },
  { id: 'f-peeling', name: 'Peeling químico', category: 'Facial', professionalIds: facial, price: 1690, durationMin: 45 },
  { id: 'f-peeling-aparatologia', name: 'Peeling químico + aparatología', category: 'Facial', professionalIds: facial, price: 2200, durationMin: 75 },
  { id: 'p-spa', name: 'Spa de pie completo', category: 'Pedicure', professionalIds: pedicure, price: 1290, durationMin: 60, note: 'Exfoliación y masaje de pies de obsequio' },
  { id: 'p-sin-esmaltado', name: 'Estética de pie sin esmaltado', category: 'Pedicure', professionalIds: pedicure, price: 890, durationMin: 45 },
  { id: 'p-semipermanente', name: 'Estética de pie c/semipermanente', category: 'Pedicure', professionalIds: pedicure, price: 1100, durationMin: 60 },
  { id: 'p-parafina', name: 'Baño de seda (parafina)', category: 'Pedicure', professionalIds: pedicure, price: 1490, durationMin: 45 },
  { id: 'n-rusa', name: 'Manicura rusa', category: 'Manicure', professionalIds: manicure, price: 650, durationMin: 60 },
  { id: 'n-semipermanente', name: 'Semipermanente', category: 'Manicure', professionalIds: manicure, price: 790, durationMin: 45, priceFrom: true },
  { id: 'n-kapping-dipping', name: 'Kapping y dipping (acrílico o gel)', category: 'Manicure', professionalIds: manicure, price: 990, durationMin: 75, priceFrom: true },
  { id: 'n-softgel', name: 'Softgel', category: 'Manicure', professionalIds: manicure, price: 1190, durationMin: 75, priceFrom: true },
  { id: 'n-promo-amigas', name: 'Promo amigas', category: 'Manicure', professionalIds: manicure, price: 1650, durationMin: 75, pairPromo: true },
  { id: 'n-acrilicas', name: 'Acrílicas', category: 'Manicure', professionalIds: manicure, price: 1590, durationMin: 90, priceFrom: true },
  { id: 'h-corte-caballero', name: 'Corte de caballero', category: 'Peluquería', professionalIds: hair, price: 590, durationMin: 30 },
  { id: 'h-corte-dama', name: 'Corte de dama', category: 'Peluquería', professionalIds: hair, price: 750, durationMin: 45, priceFrom: true },
  { id: 'h-color-alfaparf', name: 'Color Alfaparf', category: 'Peluquería', professionalIds: hair, price: 1890, durationMin: 90 },
  { id: 'h-aplicacion-color', name: 'Aplicación de color', category: 'Peluquería', professionalIds: hair, price: 990, durationMin: 60 },
  { id: 'h-claritos', name: 'Claritos, mechitas o reflejos', category: 'Peluquería', professionalIds: hair, price: 2390, durationMin: 120, priceFrom: true },
  { id: 'h-claritos-papel', name: 'Claritos con papel', category: 'Peluquería', professionalIds: hair, price: 2890, durationMin: 150, priceFrom: true },
  { id: 'h-brushing-progresivo', name: 'Brushing progresivo', category: 'Peluquería', professionalIds: hair, price: 1890, durationMin: 150, priceFrom: true },
  { id: 'h-botox', name: 'Botox, lavado y brushing', category: 'Peluquería', professionalIds: hair, price: 1490, durationMin: 90 },
  { id: 'h-ampollas', name: 'Ampollas o máscaras reparadoras', category: 'Peluquería', professionalIds: hair, price: 450, durationMin: 30 },
  { id: 'h-lavado', name: 'Solo lavado', category: 'Peluquería', professionalIds: hair, price: 450, durationMin: 20 },
  { id: 'h-lavado-brushing', name: 'Lavado y brushing', category: 'Peluquería', professionalIds: hair, price: 790, durationMin: 45 },
  { id: 'h-corte-lavado-brushing', name: 'Corte, lavado y brushing', category: 'Peluquería', professionalIds: hair, price: 990, durationMin: 60 },
  { id: 'c-perfilado', name: 'Perfilado de cejas', category: 'Cejas', professionalIds: facial, price: 490, durationMin: 20 },
  { id: 'c-ceja-bozo-menton', name: 'Depilación de ceja, bozo y mentón', category: 'Cejas', professionalIds: facial, price: 690, durationMin: 30 },
  { id: 'lf-cuerpo-entero', name: 'Cuerpo entero · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 2900, durationMin: 90 },
  { id: 'lf-pierna-cavado-full', name: 'Pierna entera y cavado full · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 2390, durationMin: 60 },
  { id: 'lf-media-pierna-cavado-full', name: 'Media pierna y cavado full · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 1390, durationMin: 45 },
  { id: 'lf-pierna-bikini', name: 'Pierna entera y bikini · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 1590, durationMin: 60 },
  { id: 'lf-media-pierna-bikini', name: 'Media pierna y bikini · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 1290, durationMin: 45 },
  { id: 'lf-cavado-integral', name: 'Cavado integral · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 1200, durationMin: 30 },
  { id: 'lf-axilas', name: 'Axilas · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 800, durationMin: 20 },
  { id: 'lf-tira-cola', name: 'Tira de cola · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 400, durationMin: 15 },
  { id: 'lf-gluteos', name: 'Glúteos · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 600, durationMin: 20 },
  { id: 'lf-facial', name: 'Facial completo · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 1600, durationMin: 30 },
  { id: 'lf-bozo-menton', name: 'Bozo y mentón · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 1000, durationMin: 20 },
  { id: 'lf-brazos', name: 'Brazos · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 1200, durationMin: 30 },
  { id: 'lf-medio-brazo', name: 'Medio brazo · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 800, durationMin: 20 },
  { id: 'lf-pecho', name: 'Pecho · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 900, durationMin: 20 },
  { id: 'lf-espalda', name: 'Espalda completa · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 1600, durationMin: 30 },
  { id: 'lf-espalda-baja', name: 'Espalda baja · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 700, durationMin: 20 },
  { id: 'lf-pase-libre', name: 'Pase libre (sin límite de zonas, 2 veces al mes) · láser fem.', category: 'Depilación láser femenino', professionalIds: aesthetics, price: 3490, durationMin: 90 },
  { id: 'lm-cuerpo-entero', name: 'Cuerpo entero · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 3590, durationMin: 90 },
  { id: 'lm-pierna-entera', name: 'Pierna entera · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 2300, durationMin: 60 },
  { id: 'lm-media-pierna', name: 'Media pierna · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 1600, durationMin: 45 },
  { id: 'lm-ingle', name: 'Zona íntima/ingle · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 2300, durationMin: 30 },
  { id: 'lm-axilas', name: 'Axilas · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 1200, durationMin: 20 },
  { id: 'lm-tira-cola', name: 'Tira de cola · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 1200, durationMin: 15 },
  { id: 'lm-espalda', name: 'Espalda completa · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 1800, durationMin: 30 },
  { id: 'lm-espalda-baja', name: 'Espalda baja · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 1100, durationMin: 20 },
  { id: 'lm-hombros', name: 'Hombros · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 1000, durationMin: 20 },
  { id: 'lm-pase-libre', name: 'Pase libre (sin límite de zonas, 2 veces al mes) · láser masc.', category: 'Depilación láser masculino', professionalIds: aesthetics, price: 3490, durationMin: 90 },

  // Servicios de la lista anterior: ya no se ofrecen, pero los turnos viejos siguen mostrando su nombre.
  { deleted: true, id: 'corte-dama-caballero', name: 'Corte Dama / Caballero', category: 'Peluquería', professionalIds: hair, price: 1500, durationMin: 45 },
  { deleted: true, id: 'brushing-planchado', name: 'Brushing y Planchado', category: 'Peluquería', professionalIds: hair, price: 900, durationMin: 40 },
  { deleted: true, id: 'tinta-reflejos', name: 'Tinta y Reflejos', category: 'Peluquería', professionalIds: hair, price: 2400, durationMin: 90 },
  { deleted: true, id: 'balayage-iluminacion', name: 'Balayage e Iluminación', category: 'Peluquería', professionalIds: hair, isNew: true, price: 4200, durationMin: 150 },
  { deleted: true, id: 'bano-brillo-crema', name: 'Baño de Brillo / Crema', category: 'Peluquería', professionalIds: hair, price: 1100, durationMin: 45 },
  { deleted: true, id: 'botox-capilar', name: 'Botox Capilar', category: 'Peluquería', professionalIds: hair, price: 2200, durationMin: 90 },
  { deleted: true, id: 'cauterizacion', name: 'Cauterización', category: 'Peluquería', professionalIds: hair, price: 1900, durationMin: 75 },
  { deleted: true, id: 'progresivos-sin-formol', name: 'Progresivos sin formol', category: 'Peluquería', professionalIds: hair, price: 3800, durationMin: 150 },
  { deleted: true, id: 'manicuria-rusa', name: 'Manicuría Rusa', category: 'Manicuría y Pedicuría', professionalIds: manicure, price: 1100, durationMin: 60 },
  { deleted: true, id: 'esmaltado-semipermanente', name: 'Esmaltado Semipermanente', category: 'Manicuría y Pedicuría', professionalIds: manicure, price: 800, durationMin: 45 },
  { deleted: true, id: 'kapping-acrilico-gel', name: 'Kapping (Acrílico o Gel)', category: 'Manicuría y Pedicuría', professionalIds: manicure, price: 1300, durationMin: 60 },
  { deleted: true, id: 'dipping-system', name: 'Dipping System', category: 'Manicuría y Pedicuría', professionalIds: manicure, price: 1200, durationMin: 60 },
  { deleted: true, id: 'unas-esculpidas', name: 'Uñas Esculpidas', category: 'Manicuría y Pedicuría', professionalIds: manicure, price: 1800, durationMin: 90 },
  { deleted: true, id: 'softgel', name: 'Softgel', category: 'Manicuría y Pedicuría', professionalIds: manicure, isNew: true, price: 1500, durationMin: 75 },
  { deleted: true, id: 'belleza-pies-completa', name: 'Belleza de Pies Completa', category: 'Manicuría y Pedicuría', professionalIds: pedicure, price: 1300, durationMin: 60 },
  { deleted: true, id: 'esmaltado-tradicional', name: 'Esmaltado Tradicional', category: 'Manicuría y Pedicuría', professionalIds: pedicure, price: 500, durationMin: 30 },
  { deleted: true, id: 'limpieza-cutis-profunda', name: 'Limpieza de Cutis Profunda', category: 'Facial y Pestañas', professionalIds: facial, price: 1600, durationMin: 60 },
  { deleted: true, id: 'microdermoabrasion', name: 'Microdermoabrasión (Punta Diamante)', category: 'Facial y Pestañas', professionalIds: facial, price: 1900, durationMin: 60 },
  { deleted: true, id: 'dermaplaning', name: 'Dermaplaning', category: 'Facial y Pestañas', professionalIds: facial, price: 1500, durationMin: 45 },
  { deleted: true, id: 'peeling-quimico-mecanico', name: 'Peeling Químico / Mecánico', category: 'Facial y Pestañas', professionalIds: facial, price: 1800, durationMin: 60 },
  { deleted: true, id: 'lifting-pestanas', name: 'Lifting de Pestañas', category: 'Facial y Pestañas', professionalIds: facial, price: 1400, durationMin: 60 },
  { deleted: true, id: 'extension-pestanas', name: 'Extensión de Pestañas (Pelo a pelo)', category: 'Facial y Pestañas', professionalIds: facial, price: 2200, durationMin: 120 },
  { deleted: true, id: 'perfilado-tinte-cejas', name: 'Perfilado y Tinte de Cejas', category: 'Facial y Pestañas', professionalIds: facial, price: 700, durationMin: 30 },
  { deleted: true, id: 'masaje-relax', name: 'Masaje Relax', category: 'Masajes y Corporal', professionalIds: massage, price: 1600, durationMin: 60 },
  { deleted: true, id: 'masaje-descontracturante', name: 'Masaje Descontracturante', category: 'Masajes y Corporal', professionalIds: massage, price: 1800, durationMin: 60 },
  { deleted: true, id: 'piedras-calientes', name: 'Piedras Calientes', category: 'Masajes y Corporal', professionalIds: massage, price: 2100, durationMin: 75 },
  { deleted: true, id: 'masaje-canas-bambu', name: 'Masaje con Cañas de Bambú', category: 'Masajes y Corporal', professionalIds: massage, price: 2000, durationMin: 75 },
  { deleted: true, id: 'drenaje-linfatico-manual', name: 'Drenaje Linfático Manual', category: 'Masajes y Corporal', professionalIds: massage, price: 1900, durationMin: 60 },
  { deleted: true, id: 'masajes-reductores', name: 'Masajes Reductores', category: 'Masajes y Corporal', professionalIds: massage, price: 1700, durationMin: 60 },
  { deleted: true, id: 'depilacion-roll-on', name: 'Depilación Sistema Roll-On', category: 'Masajes y Corporal', professionalIds: facial, price: 900, durationMin: 45 },
];

export function createDemoAppointments(date) {
  const createdAt = new Date().toISOString();
  return [
    {
      id: 'demo-1', clientName: 'Cliente demo 01', phone: '098 000 001',
      serviceId: 'h-corte-dama', durationMin: 45, professionalId: 'jorge', date, time: '09:30',
      source: 'whatsapp', status: 'confirmed', notes: '', createdAt,
    },
    {
      id: 'demo-2', clientName: 'Cliente demo 02', phone: '098 000 002',
      serviceId: 'n-rusa', durationMin: 60, professionalId: 'monica', date, time: '10:30',
      source: 'whatsapp', status: 'pending', notes: 'Pedido recibido por WhatsApp', createdAt,
    },
    {
      id: 'demo-3', clientName: 'Cliente demo 03', phone: '098 000 003',
      serviceId: 'm-relajante', durationMin: 60, professionalId: 'carol', date, time: '12:00',
      source: 'phone', status: 'pending', notes: '', createdAt,
    },
    {
      id: 'demo-4', clientName: 'Cliente demo 04', phone: '098 000 004',
      serviceId: 'f-limpieza-profunda', durationMin: 60, professionalId: 'monica', date, time: '15:00',
      source: 'phone', status: 'confirmed', notes: '', createdAt,
    },
  ];
}

// Descuentos de ejemplo: se pueden editar, agregar o borrar desde Servicios → Descuentos.
export const defaultDiscounts = [
  { id: 'birthday', name: 'Cumpleaños', type: 'percent', value: 15, order: 1 },
  { id: 'reward', name: 'Premio / clienta frecuente', type: 'percent', value: 10, order: 2 },
  { id: 'holiday', name: 'Festividad', type: 'percent', value: 10, order: 3 },
  { id: '2x1', name: '2x1', type: 'percent', value: 50, order: 4 },
];
