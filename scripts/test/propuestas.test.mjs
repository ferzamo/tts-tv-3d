// Las propuestas de ./hacer-video.sh: temas, resumen de cada guion y lo que contesta quien elige.
import assert from "node:assert/strict";
import { test } from "node:test";
import { elegirTemas, leerConfirmacion, leerEleccion, resumenGuion } from "../lib/propuestas.mjs";
import { guionDePrueba } from "./datos.mjs";

const TEMAS = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, nombre: id.toUpperCase() }));

test("tres temas distintos, nunca el del último vídeo", () => {
  for (let i = 0; i < 20; i++) {
    const azar = (() => {
      let x = i;
      return () => ((x = (x * 9301 + 49297) % 233280) / 233280);
    })();
    const t = elegirTemas(TEMAS, { anterior: "c", n: 3, azar }).map((x) => x.id);
    assert.equal(t.length, 3);
    assert.equal(new Set(t).size, 3);
    assert.ok(!t.includes("c"));
  }
});

test("al pedir otros, primero los temas que no se han propuesto", () => {
  const t = elegirTemas(TEMAS, { anterior: "a", yaPropuestos: new Set(["b", "c", "d"]), n: 3 }).map((x) => x.id);
  assert.deepEqual(t.slice(0, 2).sort(), ["e", "f"]);
  assert.ok(["b", "c", "d"].includes(t[2]));
});

test("con pocos temas se repiten, y sin temas no hay propuestas", () => {
  assert.deepEqual(elegirTemas([{ id: "a" }], { anterior: "a", n: 3 }).map((x) => x.id), ["a", "a", "a"]);
  assert.deepEqual(elegirTemas([], { n: 3 }), []);
});

test("el resumen: título, tema, duración y sets, de qué va, cómo empieza y quién sale", () => {
  const g = { ...guionDePrueba(), resumen: "Guía para sobrevivir a un pedo en el ascensor; al final lo ve el de seguridad." };
  const r = resumenGuion(g, { n: 2, tema: "Sin que te pillen" }).split("\n");
  assert.equal(r.length, 4);
  assert.match(r[0], /^2\) «Cómo tirarte un pedo sin que te echen la culpa» · Sin que te pillen · ~\d+ s · ascensor \+ cuarto-seguridad$/);
  assert.equal(r[1], "   Guía para sobrevivir a un pedo en el ascensor; al final lo ve el de seguridad.");
  assert.equal(r[2], "   Empieza: «Si te tiras un pedo en un ascensor, tienes cuatro segundos.»");
  assert.match(r[3], /^   Salen: tú \(protagonista\), la señora del perfume \(abuela\), el becario \(joven\)/);
  // Sin resumen (guiones de antes), la premisa.
  assert.equal(resumenGuion(guionDePrueba()).split("\n")[1], guionDePrueba().premisa);
});

test("lo que contesta quien elige", () => {
  assert.deepEqual(leerEleccion("2", 3), { tipo: "elegir", numero: 2, cambios: "" });
  assert.deepEqual(leerEleccion(" 3: que el jefe sea una mujer ", 3), { tipo: "elegir", numero: 3, cambios: "que el jefe sea una mujer" });
  assert.deepEqual(leerEleccion("el 1, más corto y en la oficina", 3), { tipo: "elegir", numero: 1, cambios: "más corto y en la oficina" });
  assert.deepEqual(leerEleccion("otros", 3), { tipo: "otros" });
  assert.deepEqual(leerEleccion("salir", 3), { tipo: "salir" });
  assert.equal(leerEleccion("4", 3), null);
  assert.equal(leerEleccion("me gusta el segundo", 3), null);
});

test("al ver los cambios: Enter o sí lo hace, no vuelve, otra cosa son más cambios", () => {
  assert.deepEqual(leerConfirmacion(""), { tipo: "si" });
  assert.deepEqual(leerConfirmacion("Sí"), { tipo: "si" });
  assert.deepEqual(leerConfirmacion("no"), { tipo: "volver" });
  assert.deepEqual(leerConfirmacion("que acabe en el bar"), { tipo: "cambios", cambios: "que acabe en el bar" });
});
