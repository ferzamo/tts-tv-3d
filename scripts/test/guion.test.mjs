import assert from "node:assert/strict";
import { test } from "node:test";
import { cargarBiblioteca } from "../lib/catalogo3d.mjs";
import { cargarMusica } from "../lib/catalogos.mjs";
import { contarPalabras, estimarDuracion, lineasDeGuion } from "../lib/guion.mjs";
import { premisasParecidas, validarGuion } from "../lib/validar.mjs";
import { guionDePrueba } from "./datos.mjs";

const contexto = async (extra = {}) => ({ bib: await cargarBiblioteca(), musica: await cargarMusica(), ...extra });

test("el guion de ejemplo es válido y dura más de un minuto", async () => {
  const g = guionDePrueba();
  assert.deepEqual(validarGuion(g, await contexto()), []);
  assert.equal(contarPalabras(g), 159);
  assert.ok(estimarDuracion(g) > 60);
  const lineas = lineasDeGuion(g);
  assert.equal(lineas[0].kind, "hook");
  assert.equal(lineas.length, g.frases.length + 1);
  assert.deepEqual(lineas.map((l) => l.frase), lineas.map((_, i) => i));
});

test("la validación encuentra ids que no existen, sets que no están en el guion y luces que el set no tiene", async () => {
  const g = guionDePrueba();
  g.reparto[0].actor = "inventado";
  g.reparto[1].accesorios = ["gorra", "sombrero"];
  g.frases[0].set = "playa";
  g.frases[1].luz = "velas";
  g.musica = "no-existe";
  const err = validarGuion(g, await contexto());
  assert.ok(err.some((e) => e.includes('el actor "inventado" no existe')));
  assert.ok(err.some((e) => e.includes('el accesorio "sombrero" no existe')));
  assert.ok(err.some((e) => e.includes('el set "playa" no está en sets del guion')));
  assert.ok(err.some((e) => e.includes('no tiene la luz "velas"')));
  assert.ok(err.some((e) => e.includes('la música "no-existe"')));
});

test("una gorra no cabe con melena y un vídeo sin permiso no lleva famoso", async () => {
  const g = guionDePrueba();
  g.reparto[1].actor = "joven-mujer";
  g.reparto[1].accesorios = ["gorra"];
  g.famosos = [{ nombre: "Alguien", porQue: "por probar" }];
  const err = validarGuion(g, await contexto({ permiteFamoso: false }));
  assert.ok(err.some((e) => e.includes("«gorra» no le cabe con su pelo")));
  assert.ok(err.some((e) => e.includes("no podía llevar famoso")));
});

test("longitud, frases, etiquetas y llamadas al espectador", async () => {
  const g = guionDePrueba();
  g.frases = g.frases.slice(0, 10);
  g.hook = "[whispers] [sighs] Si te tiras un pedo en un ascensor lleno de gente importante, tienes cuatro segundos.";
  g.frases[0].texto = "[Susurrando] Sígueme para más consejos como este.";
  g.caption = "[sighs] Comenta si te ha pasado #humor";
  const err = validarGuion(g, await contexto());
  assert.ok(err.some((e) => e.includes("palabras y deben ser entre")));
  assert.ok(err.some((e) => e.includes("frases y deben ser entre")));
  assert.ok(err.some((e) => e.includes("el hook tiene más de")));
  assert.ok(err.some((e) => e.includes("etiqueta mal escrita [Susurrando]")));
  assert.ok(err.some((e) => e.includes("hook: como mucho 1 etiqueta")));
  assert.ok(err.some((e) => e.includes("frase 1: pide interactuar")));
  assert.ok(err.some((e) => e.includes("el caption no puede llevar etiquetas")));
});

test("no repite título ni premisa de lo reciente", async () => {
  const g = guionDePrueba();
  const recientes = [
    { id: "a", titulo: "Cómo tirarte un PEDO sin que te echen la culpa", premisa: "otra cosa" },
    { id: "b", titulo: "Otra", premisa: "Guía muy seria, paso a paso, para sobrevivir a un pedo en un ascensor" },
  ];
  const err = validarGuion(g, await contexto({ recientes }));
  assert.ok(err.some((e) => e.includes("el título repite el de a")));
  assert.ok(err.some((e) => e.includes("la premisa se parece demasiado a la de b")));
  assert.equal(premisasParecidas("Un oficinista en una isla desierta", "Busquets en la Edad Media"), false);
});
