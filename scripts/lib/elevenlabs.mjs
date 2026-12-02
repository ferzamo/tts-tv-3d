// Cliente mínimo de ElevenLabs: texto a voz con tiempos por carácter y datos de voces.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { esperar } from "./archivos.mjs";
import { DIR_CACHE_AUDIO } from "./rutas.mjs";

const BASE = "https://api.elevenlabs.io/v1";
export const FORMATO = "mp3_44100_128";

class ErrorElevenLabs extends Error {
  constructor(status, cuerpo) {
    super(`ElevenLabs respondió ${status}: ${cuerpo.slice(0, 400)}`);
    this.status = status;
  }
}

const llamar = async (apiKey, ruta, init = {}) => {
  for (let intento = 1; ; intento++) {
    let res;
    try {
      res = await fetch(`${BASE}${ruta}`, {
        ...init,
        headers: { "xi-api-key": apiKey, "content-type": "application/json", ...(init.headers ?? {}) },
        signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      if (intento >= 4) throw e;
      await esperar(2000 * intento);
      continue;
    }
    if (res.ok) return res.json();
    const cuerpo = await res.text();
    // 429 (límite de concurrencia), 409 (ElevenLabs está añadiendo a la cuenta una voz de la
    // Voice Library que se usa por primera vez) y 5xx se reintentan; el resto es un error de verdad.
    if ((res.status === 429 || res.status === 409 || res.status >= 500) && intento < 5) {
      const espera = Number(res.headers.get("retry-after")) * 1000 || 2500 * intento;
      await esperar(espera);
      continue;
    }
    throw new ErrorElevenLabs(res.status, cuerpo);
  }
};

/**
 * Genera una línea con `with-timestamps`. Devuelve `{ audio: Buffer, alignment }`.
 * Guarda una copia en .cache/elevenlabs para no pagar dos veces lo mismo al probar en local.
 */
export const hablar = async ({ apiKey, voiceId, modelo, texto, anterior, siguiente, cache = true }) => {
  const cuerpo = {
    text: texto,
    model_id: modelo,
    ...(anterior ? { previous_text: anterior } : {}),
    ...(siguiente ? { next_text: siguiente } : {}),
  };
  const clave = crypto.createHash("sha256").update(JSON.stringify({ voiceId, FORMATO, cuerpo })).digest("hex").slice(0, 32);
  const rutaCache = path.join(DIR_CACHE_AUDIO, `${clave}.json`);
  if (cache) {
    try {
      const g = JSON.parse(await fs.readFile(rutaCache, "utf8"));
      return { audio: Buffer.from(g.audio_base64, "base64"), alignment: g.alignment, cacheado: true };
    } catch {
      /* no está en caché */
    }
  }
  const r = await llamar(apiKey, `/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=${FORMATO}`, {
    method: "POST",
    body: JSON.stringify(cuerpo),
  });
  if (!r.audio_base64 || !r.alignment?.characters) {
    throw new Error(`Respuesta de ElevenLabs sin audio o sin alignment para: "${texto.slice(0, 60)}"`);
  }
  if (cache) {
    await fs.mkdir(DIR_CACHE_AUDIO, { recursive: true });
    await fs.writeFile(rutaCache, JSON.stringify({ audio_base64: r.audio_base64, alignment: r.alignment }));
  }
  return { audio: Buffer.from(r.audio_base64, "base64"), alignment: r.alignment, cacheado: false };
};

/** Nombre, etiquetas y descripción de una voz, para describirla cuando no hay _PERFIL. */
export const describirVoz = async (apiKey, voiceId) => {
  const v = await llamar(apiKey, `/voices/${encodeURIComponent(voiceId)}`);
  const etiquetas = Object.entries(v.labels ?? {})
    .filter(([, val]) => val)
    .map(([k, val]) => `${k}: ${val}`)
    .join(", ");
  return [v.name, etiquetas, v.description].filter(Boolean).join(" · ");
};

// ───────────── Duración de un mp3 (MPEG-1/2 Layer III) recorriendo sus frames ─────────────

const BITRATES = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const MUESTREO = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

export const duracionMp3 = (buf) => {
  let i = 0;
  if (buf.length > 10 && buf.toString("latin1", 0, 3) === "ID3") {
    const tam = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
    i = 10 + tam;
  }
  let segundos = 0;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) {
      i++;
      continue;
    }
    const version = (buf[i + 1] >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
    const capa = (buf[i + 1] >> 1) & 3; // 1 = Layer III
    const br = (buf[i + 2] >> 4) & 15;
    const sr = (buf[i + 2] >> 2) & 3;
    const relleno = (buf[i + 2] >> 1) & 1;
    if (version === 1 || capa !== 1 || br === 0 || br === 15 || sr === 3) {
      i++;
      continue;
    }
    const kbps = BITRATES[version === 3 ? 1 : 2][br];
    const hz = MUESTREO[version][sr];
    const muestras = version === 3 ? 1152 : 576;
    const largo = Math.floor(((muestras / 8) * kbps * 1000) / hz) + relleno;
    if (largo < 4) {
      i++;
      continue;
    }
    segundos += muestras / hz;
    i += largo;
  }
  return segundos;
};
