// Fechas y horas en la zona horaria configurada (sin dependencias: Intl).

const partes = (fecha, zona) => {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(fecha);
  const v = Object.fromEntries(f.map((p) => [p.type, p.value]));
  return { fecha: `${v.year}-${v.month}-${v.day}`, hora: Number(v.hour) };
};

export const fechaLocal = (fecha, zona) => partes(fecha, zona).fecha;
export const horaLocal = (fecha, zona) => partes(fecha, zona).hora;

/** Cada franja dura la hora configurada y las 2 siguientes, para reintentar si algo falla. */
/** Horas de margen tras la de cada franja: GitHub se salta muchas ejecuciones programadas. */
export const VENTANA_HORAS = 3;

/** Horas extra de la ventana de la franja `hora`: hasta VENTANA_HORAS, sin pisar la siguiente. */
const margen = (hora, horas) => {
  const i = horas.indexOf(hora);
  const siguiente = i + 1 < horas.length ? horas[i + 1] : horas[0] + 24;
  return Math.min(VENTANA_HORAS, siguiente - hora - 1);
};

/**
 * Franja de generación a la que pertenece un momento: `{ dia, hora }` si cae en la ventana de
 * alguna de las horas configuradas (`horas`, ordenadas), o null. `dia` es la fecha local en
 * que empezó la franja: si una ventana cruza la medianoche (p. ej. a las 23), la ejecución de
 * las 00:xx sigue contando para el día anterior.
 */
export const franjaDe = (fecha, horas, zona) => {
  const actual = horaLocal(fecha, zona);
  let mejor = null;
  for (const h of horas) {
    const desde = (actual - h + 24) % 24;
    if (desde <= margen(h, horas) && (!mejor || desde < mejor.desde)) mejor = { hora: h, desde };
  }
  if (!mejor) return null;
  return { dia: fechaLocal(new Date(fecha.getTime() - mejor.desde * 3600_000), zona), hora: mejor.hora };
};

/** "2026-12-01 08" ↔ { dia, hora }: así pasa la franja de un job del workflow a otro. */
export const franjaATexto = (f) => (f ? `${f.dia} ${String(f.hora).padStart(2, "0")}` : "");
export const franjaDeTexto = (t) => {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2})$/.exec((t ?? "").trim());
  return m ? { dia: m[1], hora: Number(m[2]) } : null;
};
