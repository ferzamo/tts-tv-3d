// Del guion de un vídeo (videos/<id>/guion.json) a la lista ordenada de lo que se oye:
// el hook (frase 0) y las frases (1…N), todo con la voz del narrador.
import { quitarEtiquetas } from "./etiquetas.mjs";

/**
 * Duración y longitud. Con eleven_v4 el narrador va a ≈2,11 palabras/s; con las pausas entre
 * frases, N palabras ≈ N/2,11 + 7 s. 125-160 palabras ≈ 66-83 s: por encima del minuto (lo que
 * TikTok paga) y sin alargarlo.
 */
export const DURACION_MINIMA = 60;
export const PALABRAS_POR_SEGUNDO = 2.11;
export const PALABRAS_MIN = 125;
export const PALABRAS_MAX = 160;
export const FRASES_MIN = 20;
export const FRASES_MAX = 32;

export const lineasDeGuion = (guion) => [
  { kind: "hook", frase: 0, text: guion.hook },
  ...guion.frases.map((f, i) => ({ kind: "frase", frase: i + 1, text: f.texto })),
];

export const contarPalabrasTexto = (texto) =>
  quitarEtiquetas(texto).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export const contarPalabras = (guion) => lineasDeGuion(guion).reduce((n, l) => n + contarPalabrasTexto(l.text), 0);

/** Segundos estimados del vídeo antes de generar el audio. */
export const estimarDuracion = (guion) => contarPalabras(guion) / PALABRAS_POR_SEGUNDO + 0.3 * guion.frases.length + 2;
