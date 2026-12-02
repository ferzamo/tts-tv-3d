import assert from "node:assert/strict";
import { test } from "node:test";
import { quitarEtiquetas, textoParaVoz } from "../lib/etiquetas.mjs";
import { contarPalabrasTexto } from "../lib/guion.mjs";
import { palabrasDesdeAlineacion } from "../lib/tiempos.mjs";

const alineacion = (texto) => ({
  characters: [...texto],
  character_start_times_seconds: [...texto].map((_, i) => i * 0.05),
  character_end_times_seconds: [...texto].map((_, i) => i * 0.05 + 0.04),
});

test("las etiquetas no llegan a los subtítulos ni cuentan como palabras", () => {
  const w = palabrasDesdeAlineacion(alineacion("[crying] ¿Casada? Yo te esperé... [clears throat] como una tonta."));
  assert.deepEqual(w.map((x) => x.text), ["¿Casada?", "Yo", "te", "esperé...", "como", "una", "tonta."]);
  assert.equal(quitarEtiquetas("[whispers] Nadie lo sabe [sighs]."), "Nadie lo sabe.");
  assert.equal(contarPalabrasTexto("[crying] ¿Casada? Yo te esperé."), 4);
});

test("al narrador le llegan sus etiquetas con eleven_v4 y ninguna con un modelo sin etiquetas", () => {
  const linea = { speaker: "narrator", text: "[whispers] Paso cuatro, el más importante." };
  assert.equal(textoParaVoz(linea, "eleven_v4"), "[whispers] Paso cuatro, el más importante.");
  assert.equal(textoParaVoz(linea, "eleven_multilingual_v2"), "Paso cuatro, el más importante.");
});
