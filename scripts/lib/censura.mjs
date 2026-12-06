// Palabras que se censuran solas en el montaje, como en la tele: el narrador las dice, pero en
// el vídeo se silencian y suena encima el efecto `pitido`; en pantalla (subtítulos, hook y
// rótulos) salen tapadas con asteriscos. El guion las conserva tal cual.

/** Sin tildes ni mayúsculas. */
export const PALABRAS_CENSURADAS = new Set(["pito", "pitos", "pitito", "pititos"]);

const normalizar = (palabra) =>
  palabra
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Las letras de una palabra, sin la puntuación de alrededor. */
const PARTES = /^([^\p{L}]*)([\p{L}]+)([^\p{L}]*)$/u;

/** true si la palabra (con o sin puntuación pegada) está censurada. */
export const censurada = (palabra) => {
  const m = PARTES.exec(palabra ?? "");
  return !!m && PALABRAS_CENSURADAS.has(normalizar(m[2]));
};

/** La palabra tapada con asteriscos, con su puntuación: «pito,» → «****,». */
const taparPalabra = (palabra) => {
  const m = PARTES.exec(palabra);
  return m && PALABRAS_CENSURADAS.has(normalizar(m[2])) ? `${m[1]}${"*".repeat(m[2].length)}${m[3]}` : palabra;
};

/** Un texto con las palabras censuradas tapadas. */
export const tapar = (texto) => (texto ?? "").split(/(\s+)/).map(taparPalabra).join("");
