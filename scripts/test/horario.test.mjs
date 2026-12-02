import assert from "node:assert/strict";
import { test } from "node:test";
import { franjaATexto, franjaDe, franjaDeTexto } from "../lib/dia.mjs";
import { decidir } from "../toca-hoy.mjs";

const Z = "Europe/Madrid";
const H = [8, 12, 16];
const vacio = { stories: [] };
const con = (...published) => ({ stories: [{ published }] });
const toca = (iso, registro = vacio, horas = H) => decidir({ ahora: new Date(iso), horas, zona: Z, registro }).toca;

test("tres franjas al día: cada una es su hora y las tres siguientes (hora de Madrid)", () => {
  // 1 de diciembre: Madrid está en UTC+1.
  assert.equal(toca("2026-12-01T06:17:00Z"), false); // 07:17
  assert.equal(toca("2026-12-01T07:17:00Z"), true); // 08:17
  assert.equal(toca("2026-12-01T10:17:00Z"), true); // 11:17
  assert.equal(toca("2026-12-01T11:17:00Z"), true); // 12:17
  assert.equal(toca("2026-12-01T14:57:00Z"), true); // 15:57
  assert.equal(toca("2026-12-01T15:17:00Z"), true); // 16:17
  assert.equal(toca("2026-12-01T18:17:00Z"), true); // 19:17
  assert.equal(toca("2026-12-01T19:17:00Z"), false); // 20:17
  assert.deepEqual(franjaDe(new Date("2026-12-01T12:05:00Z"), H, Z), { dia: "2026-12-01", hora: 12 }); // 13:05
});

test("respeta el horario de verano", () => {
  // 1 de julio: Madrid está en UTC+2, así que las 08:05 son las 06:05 UTC.
  assert.deepEqual(franjaDe(new Date("2026-07-01T06:05:00Z"), H, Z), { dia: "2026-07-01", hora: 8 });
});

test("un vídeo por franja: la de las 12 no cuenta como hecha por el de las 8", () => {
  const a12 = "2026-12-01T11:17:00Z";
  assert.equal(toca(a12, con({ part: 1, date: "2026-12-01", hora: 8 })), true);
  assert.equal(toca(a12, con({ part: 1, date: "2026-12-01", hora: 8 }, { part: 2, date: "2026-12-01", hora: 12 })), false);
  assert.equal(toca(a12, con({ part: 2, date: "2026-11-30", hora: 12 })), true);
});

test("las partes de antes de las franjas ocupan la primera del día; las manuales sin franja, ninguna", () => {
  const a8 = "2026-12-01T07:17:00Z";
  assert.equal(toca(a8, con({ part: 1, date: "2026-12-01" })), false);
  assert.equal(toca("2026-12-01T11:17:00Z", con({ part: 1, date: "2026-12-01" })), true);
  assert.equal(toca(a8, con({ part: 1, date: "2026-12-01", hora: null })), true);
});

test("las ventanas no se pisan si las horas están muy juntas", () => {
  assert.deepEqual(franjaDe(new Date("2026-12-01T08:30:00Z"), [8, 9], Z), { dia: "2026-12-01", hora: 9 }); // 09:30
  assert.deepEqual(franjaDe(new Date("2026-12-01T07:30:00Z"), [8, 9], Z), { dia: "2026-12-01", hora: 8 }); // 08:30
});

test("lanzado a mano genera siempre; en modo programado, como el cron", () => {
  const r = decidir({ ahora: new Date("2026-12-01T03:00:00Z"), horas: H, zona: Z, registro: vacio, evento: "workflow_dispatch" });
  assert.equal(r.toca, true);
  assert.equal(r.franja, null);
  const programado = (iso, registro) =>
    decidir({ ahora: new Date(iso), horas: H, zona: Z, registro, evento: "workflow_dispatch", modo: "programado" }).toca;
  assert.equal(programado("2026-12-01T03:00:00Z", vacio), false); // 04:00, fuera de franja
  assert.equal(programado("2026-12-01T07:05:00Z", vacio), true); // 08:05
  assert.equal(programado("2026-12-01T07:05:00Z", con({ part: 1, date: "2026-12-01", hora: 8 })), false); // ya hecho
});

test("si una ventana cruza la medianoche, la ejecución de las 00:xx cuenta para el día anterior", () => {
  const madrugada = new Date("2026-12-01T23:17:00Z"); // 00:17 del día 2 en Madrid
  assert.deepEqual(franjaDe(madrugada, [23], Z), { dia: "2026-12-01", hora: 23 });
  assert.equal(toca("2026-12-01T23:17:00Z", con({ part: 1, date: "2026-12-01", hora: 23 }), [23]), false);
});

test("la franja pasa de un job a otro como texto", () => {
  assert.equal(franjaATexto({ dia: "2026-12-01", hora: 8 }), "2026-12-01 08");
  assert.deepEqual(franjaDeTexto("2026-12-01 08"), { dia: "2026-12-01", hora: 8 });
  assert.equal(franjaATexto(null), "");
  assert.equal(franjaDeTexto(""), null);
});
