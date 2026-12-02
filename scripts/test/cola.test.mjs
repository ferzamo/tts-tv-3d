// Registro, cola, reglas de variedad, assets de "pendientes", temas y ESTADO.md: lo que decide qué
// vídeo sale y con qué se escribe el siguiente.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ordenarCola } from "../lib/cola.mjs";
import { agruparAssets, leerNombreAsset, nombreAsset, siguienteOrden } from "../lib/pendientes.mjs";
import { DESCANSO_SETS, entradaRegistro, estaPublicado, marcarPublicado, publicados, recientes, reglasVariedad } from "../lib/registro.mjs";
import { elegirTema, parsearTemas, temaDe } from "../lib/temas.mjs";
import { ESTADOS, resumir } from "../resumen.mjs";
import { guionDePrueba } from "./datos.mjs";

const SETS = ["ascensor", "cuarto-seguridad", "oficina", "cocina", "bar", "gimnasio"];
const v = (id, o = {}) => ({ id, tema: "sin-que-te-pillen", titulo: id, sets: ["ascensor"], protagonista: "protagonista", famosos: [], ...o });
const guion = (id, o = {}) => {
  const { queued, ...g } = guionDePrueba();
  return { ...g, id, titulo: `Título ${id}`, ...o };
};

test("marcarPublicado apunta la franja una sola vez", () => {
  const registro = { videos: [], avisos: {} };
  const g = guionDePrueba();
  const ahora = new Date("2026-12-02T07:10:00Z");
  const r = marcarPublicado({ registro, guion: g, ahora, fecha: "2026-12-02", franja: { dia: "2026-12-02", hora: 8 }, run: 42, telegram: true });
  assert.equal(r.yaEstaba, false);
  assert.deepEqual(r.entrada.published, { date: "2026-12-02", hora: 8, at: ahora.toISOString(), run: 42, telegram: true });
  assert.equal(r.entrada.protagonista, "protagonista");
  assert.deepEqual(r.entrada.sets, g.sets);
  assert.ok(estaPublicado(registro, g.id));
  const otra = marcarPublicado({ registro, guion: g, ahora: new Date("2026-12-02T11:00:00Z"), fecha: "2026-12-02", franja: { dia: "2026-12-02", hora: 12 } });
  assert.equal(otra.yaEstaba, true);
  assert.equal(registro.videos.length, 1);
  assert.equal(registro.videos[0].published.hora, 8);
});

test("marcarPublicado fuera de franja: el día de hoy y sin hora", () => {
  const registro = { videos: [], avisos: {} };
  const { entrada } = marcarPublicado({ registro, guion: guionDePrueba(), ahora: new Date("2026-12-02T03:00:00Z"), fecha: "2026-12-02", franja: null });
  assert.equal(entrada.published.date, "2026-12-02");
  assert.equal(entrada.published.hora, null);
  assert.ok(!("telegram" in entrada.published));
});

test("publicados va por orden de publicación y recientes pone detrás la cola", () => {
  const registro = {
    videos: [
      { ...v("b"), published: { date: "2026-12-01", hora: 12, at: "2026-12-01T11:05:00Z" } },
      { ...v("a"), published: { date: "2026-12-01", hora: 8, at: "2026-12-01T07:05:00Z" } },
      { ...v("sin-publicar"), published: null },
    ],
  };
  assert.deepEqual(publicados(registro).map((x) => x.id), ["a", "b"]);
  const cola = [guion("c"), guion("a")];
  assert.deepEqual(recientes(registro, cola).map((x) => x.id), ["a", "b", "c"]);
});

test("reglas: el tema no se repite y un set descansa los 4 vídeos siguientes", () => {
  const lista = [v("1", { sets: ["oficina"] }), v("2", { sets: ["cocina"] }), v("3", { sets: ["bar"] }), v("4", { sets: ["gimnasio"] }), v("5", { sets: ["ascensor", "cuarto-seguridad"], tema: "curiosidades" })];
  const r = reglasVariedad(lista, SETS);
  assert.equal(r.temaAnterior, "curiosidades");
  assert.equal(DESCANSO_SETS, 4);
  assert.deepEqual(r.setsPermitidos, ["oficina"]);
  assert.deepEqual(r.setsEnDescanso.sort(), ["ascensor", "bar", "cocina", "cuarto-seguridad", "gimnasio"]);
});

test("reglas: si descansan todos, valen los que llevan más sin usarse", () => {
  const lista = [v("1", { sets: ["ascensor"] }), v("2", { sets: ["cuarto-seguridad"] }), v("3", { sets: ["ascensor"] })];
  assert.deepEqual(reglasVariedad(lista, ["ascensor", "cuarto-seguridad"]).setsPermitidos, ["cuarto-seguridad"]);
  assert.deepEqual(reglasVariedad([], ["ascensor"]).setsPermitidos, ["ascensor"]);
  assert.equal(reglasVariedad([], SETS).temaAnterior, null);
});

test("reglas: el mismo protagonista no sale tres veces seguidas", () => {
  assert.equal(reglasVariedad([v("1"), v("2")], SETS).protagonistaVetado, "protagonista");
  assert.equal(reglasVariedad([v("1"), v("2", { protagonista: "abuela" })], SETS).protagonistaVetado, null);
  assert.equal(reglasVariedad([v("1")], SETS).protagonistaVetado, null);
});

test("reglas: famosos nunca dos seguidos y como mucho 3 en los 12 últimos", () => {
  const famoso = (id) => v(id, { famosos: ["Alguien"] });
  assert.equal(reglasVariedad([v("1"), famoso("2")], SETS).famosoPermitido, false);
  assert.equal(reglasVariedad([famoso("1"), v("2")], SETS).famosoPermitido, true);
  const tres = [famoso("1"), v("2"), famoso("3"), v("4"), famoso("5"), v("6")];
  assert.equal(reglasVariedad(tres, SETS).famosoPermitido, false);
  const lejos = [famoso("0"), ...Array.from({ length: 11 }, (_, i) => v(`x${i}`)), famoso("a"), v("b"), famoso("c"), v("d")];
  assert.equal(reglasVariedad(lejos, SETS).famosoPermitido, true);
});

test("la cola: encolados, sin cancelados ni publicados, del más antiguo al más nuevo", () => {
  const registro = { videos: [{ ...v("publicado"), published: { date: "2026-12-01", hora: 8 } }] };
  const guiones = [
    guion("tercero", { queued: "2026-12-03T10:00:00Z" }),
    guion("primero", { queued: "2026-12-01T10:00:00Z" }),
    guion("cancelado", { queued: "2026-11-01T10:00:00Z", status: "cancelled" }),
    guion("publicado", { queued: "2026-11-02T10:00:00Z" }),
    guion("sin-encolar"),
    guion("segundo", { queued: "2026-12-02T10:00:00Z" }),
  ];
  assert.deepEqual(ordenarCola(guiones, registro).map((g) => g.id), ["primero", "segundo", "tercero"]);
});

test("los assets de pendientes: nombre, orden y subidas a medias", () => {
  const id = "2026-12-02-como-tirarte-un-pedo-sin-que-te";
  assert.equal(nombreAsset({ orden: 7, video: id }, "mp4"), `0007.${id}.mp4`);
  assert.deepEqual(leerNombreAsset(`0007.${id}.json`), { orden: 7, video: id, ext: "json" });
  assert.equal(leerNombreAsset("otra-cosa.mp4"), null);
  assert.equal(leerNombreAsset(`0007.${id}.png`), null);
  const assets = [`0002.${id}.mp4`, `0002.${id}.json`, "0001.2026-12-01-otro.json", "0001.2026-12-01-otro.mp4", "0003.2026-12-03-a-medias.mp4"].map((name) => ({ name }));
  const { videos, incompletos } = agruparAssets(assets);
  assert.deepEqual(videos.map((x) => x.orden), [1, 2]);
  assert.equal(videos[1].video, id);
  assert.deepEqual(incompletos.map((a) => a.name), ["0003.2026-12-03-a-medias.mp4"]);
  assert.equal(siguienteOrden(assets), 4);
  assert.equal(siguienteOrden([]), 1);
});

test("temas.md: opciones, ids y errores", () => {
  const temas = parsearTemas(`# Temas

## Sin que te pillen
Opciones: famosos no
Guías absurdas.

## Curiosidades de verdad
Opciones: datos, famosos sí
Datos reales contados muy serios.

## Qué pasaría si…
Hipótesis.
`);
  assert.deepEqual(temas.map((t) => t.id), ["sin-que-te-pillen", "curiosidades-de-verdad", "que-pasaria-si"]);
  assert.deepEqual(temas[0].opciones, { famosos: false, datos: false });
  assert.deepEqual(temas[1].opciones, { famosos: true, datos: true });
  assert.equal(temas[1].texto, "Datos reales contados muy serios.");
  assert.throws(() => parsearTemas("## A\nOpciones: música\nTexto"), /opción desconocida/);
  assert.throws(() => parsearTemas("## A\nTexto\n## A\nOtro"), /dos temas/);
  assert.throws(() => parsearTemas("## A\n"), /no tiene descripción/);
  for (let i = 0; i < 20; i++) assert.notEqual(elegirTema(temas, { anterior: "sin-que-te-pillen" }, () => i / 20).id, "sin-que-te-pillen");
  assert.equal(elegirTema([temas[0]], { anterior: "sin-que-te-pillen" }).id, "sin-que-te-pillen");
  assert.equal(temaDe(temas, "borrado").id, "sin-que-te-pillen");
});

test("ESTADO.md: publicados (lo nuevo arriba), preparados y la cola", () => {
  const g1 = guion("publicado-1", { queued: "2026-11-30T10:00:00Z" });
  const g2 = guion("publicado-2", { queued: "2026-11-30T11:00:00Z" });
  const g3 = guion("preparado", { queued: "2026-12-01T10:00:00Z" });
  const g4 = guion("en-cola", { queued: "2026-12-01T11:00:00Z" });
  const registro = { videos: [] };
  marcarPublicado({ registro, guion: g1, ahora: new Date("2026-12-01T07:05:00Z"), fecha: "2026-12-01", franja: { dia: "2026-12-01", hora: 8 }, telegram: true });
  marcarPublicado({ registro, guion: g2, ahora: new Date("2026-12-01T11:05:00Z"), fecha: "2026-12-01", franja: { dia: "2026-12-01", hora: 12 }, telegram: false });
  const md = resumir({ registro, guiones: [g1, g2, g3, g4], preparados: ["publicado-1", "preparado"], cuando: "2 de diciembre" });
  const filas = md.split("\n").filter((l) => l.startsWith("| Título"));
  assert.deepEqual(filas, [
    `| Título publicado-2 | sin-que-te-pillen | 2026-12-01 12:00 | ${ESTADOS.sinTelegram} |`,
    `| Título publicado-1 | sin-que-te-pillen | 2026-12-01 08:00 | ${ESTADOS.telegram} |`,
    `| Título preparado | sin-que-te-pillen | | ${ESTADOS.preparado} |`,
    `| Título en-cola | sin-que-te-pillen | | ${ESTADOS.guion} |`,
  ]);
});

test("la entrada del registro de un guion", () => {
  const e = entradaRegistro({ ...guionDePrueba(), famosos: [{ nombre: "Napoleón", porque: "x" }] });
  assert.deepEqual(e.famosos, ["Napoleón"]);
  assert.equal(e.published, null);
  assert.equal(e.created, guionDePrueba().id.slice(0, 10));
});

test("sin vídeos preparados solo se avisa, una vez por franja (nunca se genera nada en Actions)", async () => {
  const { sinPreparados } = await import("../publicar.mjs");
  const avisos = [];
  const avisarFn = async (t) => (avisos.push(t), true);
  const registro = { videos: [], avisos: {} };
  const r = await sinPreparados({ registro, franjaTexto: "2026-12-03 08", avisarFn });
  assert.deepEqual(r, { apuntado: true });
  assert.equal(registro.avisos.sinPreparados, "2026-12-03 08");
  assert.match(avisos[0], /No quedan vídeos preparados: el vídeo de las 8:00 no sale hasta que prepares más/);
  assert.doesNotMatch(avisos[0], /API|Actions lo genera/);
  assert.deepEqual(await sinPreparados({ registro, franjaTexto: "2026-12-03 08", avisarFn }), { apuntado: false });
  assert.equal(avisos.length, 1, "la misma franja no avisa dos veces");
  await sinPreparados({ registro, franjaTexto: "2026-12-03 12", avisarFn });
  assert.equal(avisos.length, 2);
});
