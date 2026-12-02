import assert from "node:assert/strict";
import { test } from "node:test";
import { esCandidata } from "../limpiar-ejecuciones.mjs";

const AHORA = Date.parse("2026-11-29T18:00:00Z");
const run = (extra) => ({
  id: 1,
  event: "schedule",
  status: "completed",
  conclusion: "success",
  run_started_at: "2026-11-29T15:00:00Z",
  updated_at: "2026-11-29T15:00:25Z",
  ...extra,
});

test("solo son candidatas las ejecuciones programadas terminadas hace más de una hora que no fallaron", () => {
  assert.equal(esCandidata(run(), AHORA), true);
  assert.equal(esCandidata(run({ conclusion: "cancelled", updated_at: "2026-11-29T15:00:01Z" }), AHORA), true);
  // La duración no cuenta (publicar un vídeo preparado es rápido): lo decide si dejó artefacto.
  assert.equal(esCandidata(run({ updated_at: "2026-11-29T15:11:00Z" }), AHORA), true);
  // Las que fallan, las lanzadas a mano, las recientes y la propia se quedan.
  assert.equal(esCandidata(run({ conclusion: "failure" }), AHORA), false);
  assert.equal(esCandidata(run({ event: "workflow_dispatch" }), AHORA), false);
  assert.equal(esCandidata(run({ updated_at: "2026-11-29T17:30:00Z", run_started_at: "2026-11-29T17:29:40Z" }), AHORA), false);
  assert.equal(esCandidata(run({ status: "in_progress" }), AHORA), false);
  assert.equal(esCandidata(run(), AHORA, 1), false);
});
