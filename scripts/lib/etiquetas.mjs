// Etiquetas de interpretación de ElevenLabs ("audio tags"): indicaciones entre corchetes
// dentro del texto, como "[crying] ¿Casada?" o "[whispers] Nadie lo sabe". Las entienden
// eleven_v3 y eleven_v4; no se leen en voz alta, pero aparecen en la alineación, así que
// se quitan de los subtítulos, del hook en pantalla y del recuento de palabras.

const ETIQUETA = /\[[^[\]]{1,40}\]/g;
/** Forma válida: palabras en inglés en minúsculas, p. ej. [crying] o [clears throat]. */
export const ETIQUETA_VALIDA = /^\[[a-z][a-z ']{0,29}\]$/;
export const MAX_ETIQUETAS_POR_LINEA = 2;

/** Ejemplos que se le dan a Claude (acepta otras parecidas). */
export const ETIQUETAS_SUGERIDAS = [
  "crying", "sobbing", "sad", "angry", "shouts", "whispers", "sighs", "gasps", "laughs",
  "excited", "nervous", "sarcastic", "mischievously", "tenderly", "curious", "desperate",
];

/** Etiqueta que se añade sola a una línea de personaje sin etiquetas, según su expresión. */
export const ETIQUETA_POR_EXPRESION = {
  crying: "crying",
  sad: "sad",
  angry: "angry",
  surprised: "gasps",
  happy: "excited",
  "in-love": "tenderly",
  smug: "mischievously",
};

export const admiteEtiquetas = (modelo) => /^eleven_v[3-9]/.test(modelo ?? "");

export const etiquetasDe = (texto) => (texto ?? "").match(ETIQUETA) ?? [];

export const quitarEtiquetas = (texto) =>
  (texto ?? "").replace(ETIQUETA, " ").replace(/\s+/g, " ").replace(/\s+([,.;:!?…])/g, "$1").trim();

/**
 * Texto que se envía a ElevenLabs para una línea. Con un modelo que no entiende
 * etiquetas, se quitan. Si una línea de personaje no trae ninguna, se le pone la de
 * su expresión. Al narrador solo le llegan las que escribió Claude.
 */
export const textoParaVoz = (linea, modelo) => {
  if (!admiteEtiquetas(modelo)) return quitarEtiquetas(linea.text);
  const texto = linea.text.trim();
  if (etiquetasDe(texto).length || linea.speaker === "narrator") return texto;
  const etiqueta = ETIQUETA_POR_EXPRESION[linea.emocion];
  return etiqueta ? `[${etiqueta}] ${texto}` : texto;
};
