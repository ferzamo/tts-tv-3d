// Cola de historias hechas en local (scripts/cola.mjs): las escribe y las dibuja Claude Code, sin
// pagar la API, y esperan su turno en historias/<id>/ con `queued` (el instante en que se
// encolaron) y sin entrada en el registro. Cuando el vídeo diario tiene que empezar una historia,
// coge la primera de la cola y la añade al registro; solo si la cola está vacía la inventa con la API.
import fs from "node:fs/promises";
import path from "node:path";
import { leerJSON } from "./archivos.mjs";
import { DIR_HISTORIAS } from "./rutas.mjs";

/** Las historias de la cola, de la primera en salir a la última: las encoladas que aún no están en el registro. */
export const ordenarCola = (historias, registro) => {
  const empezadas = new Set(registro.stories.map((s) => s.id));
  return historias
    .filter((h) => h?.queued && !empezadas.has(h.id))
    .sort((a, b) => a.queued.localeCompare(b.queued) || a.id.localeCompare(b.id));
};

/** Lee la cola de historias/. */
export const historiasEnCola = async (registro) => {
  const historias = [];
  for (const d of await fs.readdir(DIR_HISTORIAS, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const h = await leerJSON(path.join(DIR_HISTORIAS, d.name, "historia.json"), null);
    if (h?.id === d.name) historias.push(h);
  }
  return ordenarCola(historias, registro);
};
