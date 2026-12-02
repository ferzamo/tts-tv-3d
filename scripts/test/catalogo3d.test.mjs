import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { cargarBiblioteca, comprobarCatalogo } from "../lib/catalogo3d.mjs";
import { io } from "../lib/gltf.mjs";
import { DIR_3D, RAIZ } from "../lib/rutas.mjs";

test("cada archivo de assets/3d tiene su entrada, licencia CC0 o propia y tamaño permitido", async () => {
  assert.deepEqual(await comprobarCatalogo(), []);
});

test("los actores usan cuerpos, pelos, vestuarios y accesorios que existen", async () => {
  const { actores } = await cargarBiblioteca();
  const accesoriosEnCodigo = await fs.readFile(path.join(RAIZ, "src/accesorios.ts"), "utf8");
  for (const a of actores.actores) {
    assert.ok(actores.cuerpos[a.cuerpo], `${a.id}: cuerpo ${a.cuerpo}`);
    if (a.pelo) assert.ok(actores.pelos[a.pelo], `${a.id}: pelo ${a.pelo}`);
    if (a.barba) assert.ok(actores.pelos[a.barba], `${a.id}: barba ${a.barba}`);
    assert.ok(actores.vestuarios[a.vestuarioPorDefecto], `${a.id}: vestuario ${a.vestuarioPorDefecto}`);
    assert.match(a.piel, /^#[0-9a-f]{6}$/i);
    assert.ok(a.escala > 0.7 && a.escala < 1.2, `${a.id}: escala`);
  }
  for (const id of Object.keys(actores.accesorios)) assert.ok(accesoriosEnCodigo.includes(`case "${id}"`), `accesorio ${id} sin código`);
  for (const v of Object.values(actores.vestuarios)) {
    for (const k of ["manga", "cuello", "cintura", "pierna", "tunica"]) assert.ok(v[k] >= 0 && v[k] <= 1, `${v.descripcion}: ${k}`);
  }
});

test("cada animación del catálogo tiene su clip y cada gesto su código", async () => {
  const { animaciones } = await cargarBiblioteca();
  const doc = await (await io()).read(path.join(DIR_3D, "animaciones/animaciones.glb"));
  const clips = new Set(doc.getRoot().listAnimations().map((a) => a.getName()));
  const gestos = await fs.readFile(path.join(RAIZ, "src/gestos.ts"), "utf8");
  const ids = animaciones.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, "ids repetidos");
  for (const a of animaciones) {
    assert.ok(clips.has(a.clip), `${a.id}: falta el clip ${a.clip}`);
    assert.ok(a.descripcion?.trim(), `${a.id}: sin descripción`);
    if (a.avanza) assert.ok(a.velocidad > 0, `${a.id}: avanza sin velocidad`);
    if (a.gesto) assert.ok(gestos.includes(`"${a.gesto}":`) || gestos.includes(`  ${a.gesto}:`), `${a.id}: el gesto ${a.gesto} no está en src/gestos.ts`);
  }
});

test("cada objeto del catálogo se sabe construir", async () => {
  const { objetos } = await cargarBiblioteca();
  const codigo = await fs.readFile(path.join(RAIZ, "src/accesorios.ts"), "utf8");
  for (const o of objetos) assert.ok(codigo.includes(`case "${o.id}"`), `${o.id}: sin código en src/accesorios.ts`);
});

test("cada pelo dice a qué cuerpo se ajusta y los actores llevan el de su género", async () => {
  const { actores } = await cargarBiblioteca();
  for (const [id, p] of Object.entries(actores.pelos)) assert.ok(["hombre", "mujer"].includes(p.genero), `${id}: genero`);
  for (const a of actores.actores) {
    assert.equal(a.genero, actores.cuerpos[a.cuerpo].genero, `${a.id}: genero del cuerpo`);
    for (const k of ["pelo", "barba"]) if (a[k]) assert.equal(actores.pelos[a[k]].genero, a.genero, `${a.id}: ${k}`);
  }
});
