import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { cargarBiblioteca } from "../lib/catalogo3d.mjs";
import { DIR_3D, RAIZ } from "../lib/rutas.mjs";

test("los sets usan piezas y luces que existen, con marcas y cámaras sensatas", async () => {
  const { sets, piezas, luces } = await cargarBiblioteca();
  const codigo = await fs.readFile(path.join(RAIZ, "src/piezas.ts"), "utf8");
  const idsLuces = new Set(luces.map((l) => l.id));
  assert.ok(Object.keys(sets).length >= 1);
  for (const s of Object.values(sets)) {
    const donde = `set ${s.id}`;
    assert.ok(s.descripcion?.trim(), `${donde}: sin descripción`);
    for (const l of s.luces) assert.ok(idsLuces.has(l), `${donde}: la luz ${l} no existe`);
    const idsPiezas = new Set();
    for (const p of s.piezas) {
      if (p.id) idsPiezas.add(p.id);
      if (p.pieza.startsWith("propias/")) {
        assert.ok(codigo.includes(`"${p.pieza}"`), `${donde}: la pieza ${p.pieza} no está en src/piezas.ts`);
        assert.ok(piezas.some((x) => x.id === p.pieza), `${donde}: la pieza ${p.pieza} no está en piezas.json`);
      } else {
        await fs.access(path.join(DIR_3D, "piezas", `${p.pieza}.glb`));
      }
    }
    assert.ok(Object.keys(s.marcas).length >= 2, `${donde}: pocas marcas`);
    for (const [id, m] of Object.entries(s.marcas)) {
      assert.equal(m.pos.length, 3, `${donde}, marca ${id}`);
      assert.ok(Math.abs(m.pos[0]) < 30 && Math.abs(m.pos[2]) < 30 && m.pos[1] > -0.5 && m.pos[1] < 3, `${donde}, marca ${id}: fuera del set`);
      if (m.mira) assert.ok(Math.hypot(m.mira[0], m.mira[2]) > 0, `${donde}, marca ${id}: mira sin dirección`);
    }
    assert.ok(Object.keys(s.camaras).length >= 1, `${donde}: sin cámaras`);
    for (const [id, c] of Object.entries(s.camaras)) {
      assert.ok(c.fov >= 15 && c.fov <= 100, `${donde}, cámara ${id}: fov`);
      assert.ok(Math.hypot(c.pos[0] - c.mira[0], c.pos[1] - c.mira[1], c.pos[2] - c.mira[2]) > 0.2, `${donde}, cámara ${id}: mira a sí misma`);
    }
    for (const [nombre, m] of Object.entries(s.mecanismos ?? {})) {
      assert.ok(idsPiezas.has(m.pieza), `${donde}: el mecanismo ${nombre} usa la pieza ${m.pieza}, que no está`);
      assert.ok(m.estados.includes(m.inicial), `${donde}: ${nombre} empieza en un estado que no tiene`);
    }
    for (const [nombre, p] of Object.entries(s.pantallas ?? {})) assert.ok(idsPiezas.has(p.pieza), `${donde}: la pantalla ${nombre} usa la pieza ${p.pieza}, que no está`);
  }
});

test("el índice de sets y cada set coinciden", async () => {
  const indice = JSON.parse(await fs.readFile(path.join(DIR_3D, "sets/sets.json"), "utf8"));
  for (const s of indice) {
    const set = JSON.parse(await fs.readFile(path.join(DIR_3D, "sets", `${s.id}.json`), "utf8"));
    assert.equal(set.id, s.id);
    assert.deepEqual(set.luces, s.luces, `${s.id}: luces distintas en sets.json`);
  }
});
