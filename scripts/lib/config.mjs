// Toda la configuración sale de process.env (en local, de .env con --env-file;
// en GitHub Actions, de los secrets y variables que pone el workflow).
// Las voces no van aquí: están en voces.json (ver scripts/lib/voces.mjs).

const texto = (nombre) => (process.env[nombre] ?? "").trim();

const entero = (nombre, porDefecto, min, max) => {
  const v = texto(nombre);
  if (!v) return porDefecto;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${nombre} tiene que ser un entero entre ${min} y ${max} (vale "${v}")`);
  }
  return n;
};

export const exigir = (nombre) => {
  const v = texto(nombre);
  if (!v) throw new Error(`Falta la variable ${nombre} (en .env o en los secrets de GitHub)`);
  return v;
};

/** Modelo de voz. eleven_v4 entiende etiquetas de interpretación como [crying]. */
export const modeloVoz = () => texto("ELEVENLABS_MODEL_ID") || "eleven_v4";

export const configElevenLabs = () => ({
  apiKey: exigir("ELEVENLABS_API_KEY"),
  modelo: modeloVoz(),
});

export const configPartes = () => {
  const min = entero("PARTES_MIN", 2, 1, 20);
  const max = entero("PARTES_MAX", 6, 1, 20);
  if (min > max) throw new Error(`PARTES_MIN (${min}) no puede ser mayor que PARTES_MAX (${max})`);
  return { min, max };
};

/**
 * Qué hace el workflow en una franja sin vídeos preparados en local (scripts/publicar.mjs):
 * "renderizar" lo genera en Actions como antes (dirección con la API) y avisa por Telegram;
 * "avisar" solo avisa por Telegram (la franja se queda sin vídeo hasta que prepares más).
 */
export const RESPALDOS = ["renderizar", "avisar"];

export const configRespaldo = () => {
  const v = texto("RESPALDO") || RESPALDOS[0];
  if (!RESPALDOS.includes(v)) throw new Error(`RESPALDO tiene que ser ${RESPALDOS.join(" o ")} (vale "${v}")`);
  return v;
};

/** Horas locales (0-23) a las que se genera un vídeo cada día: HORAS_GENERACION="8,12,16". */
export const HORAS_POR_DEFECTO = "8,12,16";

export const configHorario = () => {
  const bruto = texto("HORAS_GENERACION") || HORAS_POR_DEFECTO;
  const horas = [...new Set(bruto.split(",").map((h) => h.trim()).filter(Boolean).map(Number))].sort((a, b) => a - b);
  if (!horas.length || horas.some((h) => !Number.isInteger(h) || h < 0 || h > 23)) {
    throw new Error(`HORAS_GENERACION tiene que ser una lista de horas entre 0 y 23 separadas por comas, p. ej. 8,12,16 (vale "${bruto}")`);
  }
  return { horas, zona: texto("ZONA_HORARIA") || "Europe/Madrid" };
};
