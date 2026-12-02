import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { cargarBiblioteca } from "../lib/catalogo3d.mjs";
import { DIR_3D } from "../lib/rutas.mjs";
import { camaraVe, comprobarSet, leerCodigoPiezas, paseDeRevision } from "../lib/sets.mjs";

test("los sets usan piezas y luces que existen, con marcas y cámaras sensatas", async () => {
  const bib = await cargarBiblioteca();
  const codigo = await leerCodigoPiezas();
  assert.ok(Object.keys(bib.sets).length >= 1);
  for (const s of Object.values(bib.sets)) assert.deepEqual(await comprobarSet(s, bib, codigo), [], `set ${s.id}`);
});

test("comprobarSet encuentra los fallos típicos de un set", async () => {
  const bib = await cargarBiblioteca();
  const set = structuredClone(bib.sets["cuarto-seguridad"]);
  set.luces.push("discoteca");
  set.piezas.push({ pieza: "propias/no-existe", pos: [0, 0, 0] });
  set.marcas.flotando = { pos: [0, 5, 0] };
  set.camaras.fuera = { pos: [0, 2.5, 20], mira: [0, 2.5, 30], fov: 40 };
  set.camaras.loca = { pos: [0, 1, 0], mira: [0, 1, 0], fov: 200 };
  const p = (await comprobarSet(set, bib, await leerCodigoPiezas())).join("\n");
  assert.match(p, /la luz discoteca no existe/);
  assert.match(p, /propias\/no-existe\): no está en src\/piezas.ts/);
  assert.match(p, /marca flotando: fuera del set/);
  assert.match(p, /cámara fuera: no encuadra ninguna marca/);
  assert.match(p, /cámara loca: fov 200/);
  assert.match(p, /cámara loca: mira a sí misma/);
});

test("camaraVe: delante y dentro del encuadre vertical", () => {
  const c = { pos: [0, 1.6, 4], mira: [0, 1.6, 0], fov: 40 };
  assert.ok(camaraVe(c, [0, 1.6, 0]));
  assert.ok(!camaraVe(c, [0, 1.6, 8]), "detrás");
  assert.ok(!camaraVe(c, [3, 1.6, 0]), "fuera por el lado (el vídeo es estrecho)");
  assert.ok(camaraVe(c, [0.5, 1.6, 0]));
  const cenital = { pos: [0, 5, 0], mira: [0, 0, 0], fov: 50 };
  assert.ok(camaraVe(cenital, [0, 0, 0]) && !camaraVe(cenital, [0, 6, 0]));
});

test("el pase de revisión tiene una toma por cámara, la cenital y una por luz extra", async () => {
  const bib = await cargarBiblioteca();
  const set = bib.sets.ascensor;
  const { guion, direccion, tomas, reparto } = paseDeRevision(set, bib);
  assert.equal(tomas.length, 2 + Object.keys(set.camaras).length + set.luces.length - 1);
  assert.equal(direccion.length, guion.frases.length + 1);
  assert.ok(reparto.length >= 1 && reparto.length <= 5);
  for (const r of reparto) assert.equal(r.animacion === "sentado", Boolean(set.marcas[r.marca].necesita));
  const cuarto = paseDeRevision(bib.sets["cuarto-seguridad"], bib).reparto;
  assert.ok(cuarto.some((r) => r.marca === "silla" && r.animacion === "sentado"));
  assert.ok(!cuarto.some((r) => r.marca === "monitor"), "nadie en una marca soloMirar");
  assert.deepEqual(direccion.filter((d) => d.plano === "camara-set").map((d) => d.camara), Object.keys(set.camaras));
});

test("el índice de sets y cada set coinciden", async () => {
  const indice = JSON.parse(await fs.readFile(path.join(DIR_3D, "sets/sets.json"), "utf8"));
  for (const s of indice) {
    const set = JSON.parse(await fs.readFile(path.join(DIR_3D, "sets", `${s.id}.json`), "utf8"));
    assert.equal(set.id, s.id);
    assert.deepEqual(set.luces, s.luces, `${s.id}: luces distintas en sets.json`);
  }
});
