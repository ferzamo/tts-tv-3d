import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { cargarEfectos } from "../efectos.mjs";
import { DIR_EFECTOS } from "../lib/rutas.mjs";

test("el catálogo de efectos de sonido está completo y cada mp3 tiene su entrada", async () => {
  const efectos = await cargarEfectos();
  const ids = efectos.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, "ids repetidos");
  for (const e of efectos) {
    assert.match(e.id, /^[a-z0-9][a-z0-9-]*$/);
    assert.ok(e.description?.trim(), `${e.id}: falta la descripción`);
    assert.ok(e.prompt?.trim(), `${e.id}: falta el prompt para generarlo`);
    assert.ok(e.duracion > 0 && e.duracion <= 5, `${e.id}: duración fuera de rango`);
    assert.ok(e.volumen > 0 && e.volumen <= 1, `${e.id}: volumen fuera de rango`);
  }
  // Un efecto sin mp3 simplemente no suena; un mp3 sin entrada en el catálogo es un error.
  const mp3 = fs.existsSync(DIR_EFECTOS) ? fs.readdirSync(DIR_EFECTOS).filter((f) => f.endsWith(".mp3")) : [];
  for (const f of mp3) assert.ok(ids.includes(f.slice(0, -4)), `${f} no está en el catálogo`);
});
