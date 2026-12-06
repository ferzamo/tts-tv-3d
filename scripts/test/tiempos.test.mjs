import assert from "node:assert/strict";
import { test } from "node:test";
import { HOOK_MIN, INICIO, MARGEN_FINAL, PAUSA_FRASE, PAUSA_PUNTO, montarTiempos, tiemposSimulados } from "../lib/tiempos.mjs";
import { guionDePrueba } from "./datos.mjs";

const item = (kind, frase, text, dur) => ({ kind, frase, text, file: `${frase}.mp3`, duracion: dur + 0.1, words: [{ text, start: 0.05, end: dur }] });

test("pausas: 0,2 s entre frases, 0,35 s tras un punto, y el hook se queda al menos 2 s", () => {
  const t = montarTiempos([item("hook", 0, "Hola.", 1.0), item("frase", 1, "Error.", 0.6), item("frase", 2, "y entonces,", 1.2), item("frase", 3, "fin.", 0.5)]);
  const [h, a, b, c] = t.lines;
  assert.equal(h.start, INICIO);
  assert.equal(a.start, HOOK_MIN);
  assert.equal(Math.round((b.start - a.end) * 1000) / 1000, PAUSA_PUNTO);
  assert.equal(Math.round((c.start - b.end) * 1000) / 1000, PAUSA_FRASE);
  assert.equal(t.duration, Math.round((c.end + MARGEN_FINAL) * 1000) / 1000);
  assert.equal(t.hookEndFrame, Math.round(HOOK_MIN * t.fps));
  assert.deepEqual(t.lines.map((l) => l.frase), [0, 1, 2, 3]);
});

test("los tiempos simulados del ejemplo pasan del minuto", () => {
  const t = tiemposSimulados(guionDePrueba());
  assert.ok(t.simulado);
  assert.ok(t.duration > 60, `${t.duration} s`);
  assert.equal(t.lines.length, guionDePrueba().frases.length + 1);
  assert.ok(t.lines.every((l) => !/\[/.test(l.text)), "sin etiquetas en el texto");
});

test("las palabras censuradas salen tapadas y marcadas, con su puntuación", () => {
  const words = [
    { text: "Se", start: 0, end: 0.2 },
    { text: "cae", start: 0.25, end: 0.5 },
    { text: "el", start: 0.55, end: 0.65 },
    { text: "Pito,", start: 0.7, end: 1.0 },
    { text: "¿pitos?", start: 1.1, end: 1.4 },
    { text: "pitillo", start: 1.5, end: 1.9 },
  ];
  const t = montarTiempos([{ kind: "hook", frase: 0, text: "Se cae el Pito, ¿pitos? pitillo", file: "0.mp3", duracion: 2, words }]);
  const [l] = t.lines;
  assert.equal(l.text, "Se cae el ****, ¿*****? pitillo");
  assert.deepEqual(l.words.map((w) => w.text), ["Se", "cae", "el", "****,", "¿*****?", "pitillo"]);
  assert.deepEqual(l.words.map((w) => !!w.censurada), [false, false, false, true, true, false]);
});
