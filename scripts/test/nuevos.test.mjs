// Sets y actores nuevos que pide un guion (scripts/lib/nuevos.mjs).
import assert from "node:assert/strict";
import { test } from "node:test";
import { cargarBiblioteca } from "../lib/catalogo3d.mjs";
import { cargarMusica } from "../lib/catalogos.mjs";
import { encargoSet, entradaActor, problemasSetConstruido } from "../lib/nuevos.mjs";
import { resumenGuion } from "../lib/propuestas.mjs";
import { validarGuion } from "../lib/validar.mjs";
import { guionDePrueba } from "./datos.mjs";

const contexto = async () => ({ bib: await cargarBiblioteca(), musica: await cargarMusica() });

const CAJERA = {
  id: "cajera-mayor",
  descripcion: "Mujer de 58 años, robusta, pelo muy corto canoso",
  edad: 58,
  cuerpo: "mujer-oscura",
  piel: "#8a5a3c",
  pelo: "pelo-rapado-mujer",
  barba: null,
  colorPelo: "#cfcac2",
  forma: { brazos: 0.01, piernas: 0, torso: 0.01, barriga: 0.06 },
  escala: 0.96,
  encorvado: 0.1,
  vestuarioPorDefecto: "uniforme",
  colores: { arriba: "#2f6f5a", abajo: "#2a2a2e", zapatos: "#1c1a18" },
};

const BAR = {
  id: "bar-barrio",
  descripcion: "Bar de barrio: barra larga con taburetes a la izquierda, dos mesas con sillas y una tele en lo alto",
  interior: true,
  luces: ["interior-calido"],
  sitios: [
    { id: "detras-barra", descripcion: "Detrás de la barra, el camarero", sentado: false },
    { id: "taburete", descripcion: "En un taburete de la barra", sentado: true },
    { id: "mesa", descripcion: "En la mesa del fondo", sentado: true },
    { id: "puerta", descripcion: "La puerta de la calle", sentado: false },
  ],
};

/** El guion de prueba con la señora como actriz nueva y la segunda mitad en un bar nuevo. */
const conNuevos = () => {
  const g = guionDePrueba();
  g.actoresNuevos = [structuredClone(CAJERA)];
  g.reparto[1].actor = CAJERA.id;
  g.setsNuevos = [structuredClone(BAR)];
  g.sets = [...g.sets, BAR.id];
  for (const f of g.frases.slice(-4)) Object.assign(f, { set: BAR.id, luz: "interior-calido" });
  return g;
};

test("un guion con un set y una actriz nuevos es válido: se usan como los del catálogo", async () => {
  assert.deepEqual(validarGuion(conNuevos(), await contexto()), []);
});

test("lo nuevo se comprueba: pelo del otro género, límites, ids que ya existen, sin usar o sin sitios", async () => {
  const g = conNuevos();
  Object.assign(g.actoresNuevos[0], { pelo: "pelo-rapado", escala: 1.5, edad: 15, barba: "barba" });
  g.actoresNuevos.push({ ...CAJERA, id: "abuela" });
  g.setsNuevos.push({ ...BAR, id: "oficina", sitios: [] });
  const err = validarGuion(g, await contexto());
  const hay = (texto) => assert.ok(err.some((e) => e.includes(texto)), `falta «${texto}» en:\n${err.join("\n")}`);
  hay("el pelo pelo-rapado es de hombre y el cuerpo de mujer");
  hay("la barba barba es de hombre");
  hay("escala entre");
  hay("edad entre 18 y 95");
  hay('actor nuevo "abuela": ya hay un actor con ese id');
  hay("el actor nuevo abuela no sale en el reparto");
  hay("como mucho 1 set nuevo");
  hay('set nuevo "oficina": ya hay un set con ese id');
  hay("tiene 0 sitios");
});

test("el actor nuevo lleva el género de su cuerpo", async () => {
  const a = entradaActor(CAJERA, await cargarBiblioteca());
  assert.equal(a.genero, "mujer");
  assert.equal(a.pelo, "pelo-rapado-mujer");
});

test("el encargo del set lleva la skill, los sitios y lo que pasa en él; luego se comprueban sus marcas", async () => {
  const g = conNuevos();
  const e = await encargoSet(g, BAR, ["falta la marca mesa"]);
  assert.match(e, /set nuevo bar-barrio --descripcion/);
  assert.match(e, /`taburete`: En un taburete de la barra \(sentado\)/);
  assert.match(e, /Revisar|set revisar/);
  assert.ok(e.includes(g.frases.at(-1).queSeVe));
  assert.match(e, /intento anterior[\s\S]*falta la marca mesa/);
  const bib = { sets: { "bar-barrio": { marcas: { "detras-barra": {}, taburete: {}, puerta: {} } } } };
  assert.deepEqual(problemasSetConstruido(BAR, bib), ["falta la marca mesa (En la mesa del fondo)"]);
  assert.match(problemasSetConstruido(BAR, { sets: {} })[0], /no está guardado/);
});

test("el resumen marca lo nuevo", () => {
  const r = resumenGuion(conNuevos(), { n: 1 }).split("\n");
  assert.match(r[0], /ascensor \+ cuarto-seguridad \+ bar-barrio \(nuevo\)/);
  assert.match(r[3], /la señora del perfume \(nuevo: Mujer de 58 años/);
  assert.equal(r[4], `   Set nuevo, bar-barrio: ${BAR.descripcion}`);
});
