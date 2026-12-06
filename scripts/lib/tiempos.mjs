// Línea de tiempo del vídeo: el hook y las frases una detrás de otra, con sus palabras en
// tiempo global. Las palabras censuradas (scripts/lib/censura.mjs) llegan tapadas y marcadas.
import { censurada, tapar } from "./censura.mjs";
import { quitarEtiquetas } from "./etiquetas.mjs";
import { lineasDeGuion } from "./guion.mjs";

export const FPS = 30;
export const INICIO = 0.15;
/** Pausa entre frases; tras un punto (fin de idea) un poco más larga, para el corte. */
export const PAUSA_FRASE = 0.2;
export const PAUSA_PUNTO = 0.35;
export const MARGEN_FINAL = 1.5;
/** El hook se queda en pantalla al menos esto. */
export const HOOK_MIN = 2.0;

const r3 = (x) => Math.round(x * 1000) / 1000;

/**
 * Agrupa la alineación por caracteres de ElevenLabs (`alignment`, que respeta el texto
 * original) en palabras separadas por espacios: `{ text, start, end }` en segundos locales.
 * Las etiquetas de interpretación ([whispers]…) no se leen y se descartan.
 */
export const palabrasDesdeAlineacion = (al) => {
  const palabras = [];
  let actual = null;
  let enEtiqueta = false;
  al.characters.forEach((ch, i) => {
    if (ch === "[") enEtiqueta = true;
    if (enEtiqueta || /\s/.test(ch)) {
      if (ch === "]") enEtiqueta = false;
      if (actual) palabras.push(actual);
      actual = null;
      return;
    }
    if (!actual) actual = { text: "", start: al.character_start_times_seconds[i], end: al.character_end_times_seconds[i] };
    actual.text += ch;
    actual.end = al.character_end_times_seconds[i];
  });
  if (actual) palabras.push(actual);
  return palabras;
};

/** Tiempos inventados (≈2,3 palabras/s) para previsualizar sin gastar en ElevenLabs. */
export const palabrasSimuladas = (texto) => {
  const palabras = [];
  let t = 0;
  for (const w of quitarEtiquetas(texto).split(/\s+/).filter(Boolean)) {
    const dur = 0.065 * w.length + 0.1;
    palabras.push({ text: w, start: r3(t), end: r3(t + dur) });
    t += dur + 0.04 + (/[.!?…]$/.test(w) ? 0.3 : /[,;:]$/.test(w) ? 0.15 : 0);
  }
  return palabras;
};

/**
 * Monta la línea de tiempo. `items` son las líneas de `lineasDeGuion` con
 * `{ file, duracion, words }` (palabras en segundos locales de su mp3).
 */
export const montarTiempos = (items, { fps = FPS, simulado = false } = {}) => {
  let t = INICIO;
  const lines = [];
  items.forEach((it, i) => {
    const start = t;
    const finHabla = it.words.length ? it.words[it.words.length - 1].end : it.duracion;
    const dur = Math.min(it.duracion ?? finHabla + 0.12, finHabla + 0.12);
    const end = start + dur;
    lines.push({
      kind: it.kind,
      frase: it.frase,
      text: tapar(quitarEtiquetas(it.text)),
      file: it.file ?? null,
      start: r3(start),
      end: r3(end),
      // Las censuradas (scripts/lib/censura.mjs) salen tapadas y marcadas: ahí se silencia la voz y suena el pitido.
      words: it.words.map((w) => ({
        text: tapar(w.text),
        start: r3(start + w.start),
        end: r3(start + w.end),
        ...(censurada(w.text) ? { censurada: true } : {}),
      })),
    });
    if (!items[i + 1]) return;
    if (it.kind === "hook") t = Math.max(end + 0.3, HOOK_MIN);
    else t = end + (/[.!?…]["»”]?$/.test(quitarEtiquetas(it.text)) ? PAUSA_PUNTO : PAUSA_FRASE);
  });

  const finHabla = lines[lines.length - 1].end;
  const duracion = finHabla + MARGEN_FINAL;
  const hook = lines.find((l) => l.kind === "hook");
  return {
    fps,
    durationInFrames: Math.ceil(duracion * fps),
    duration: r3(duracion),
    hookEndFrame: Math.round(Math.max(HOOK_MIN, (hook?.end ?? 0) + 0.1) * fps),
    finalStartFrame: Math.round((finHabla + 0.35) * fps),
    simulado,
    lines,
  };
};

export const tiemposSimulados = (guion) =>
  montarTiempos(
    lineasDeGuion(guion).map((l) => {
      const words = palabrasSimuladas(l.text);
      return { ...l, file: null, words, duracion: (words[words.length - 1]?.end ?? 0) + 0.1 };
    }),
    { simulado: true },
  );
