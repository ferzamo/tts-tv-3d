// Cola de guiones: los elegidos en ./hacer-video.sh esperan en videos/<id>/guion.json con `queued`
// (el instante en que se eligieron) hasta que se publican; sale primero el más antiguo. Uno
// encolado que aún no tiene vídeo en "pendientes" se quedó a medias. Un guion con
// `status: "cancelled"` sale de la cola sin borrarse.
import fs from "node:fs/promises";
import { existe, leerJSON } from "./archivos.mjs";
import { DIR_VIDEOS, rutaGuion } from "./rutas.mjs";

/** Todos los guiones de videos/ (los de la cola, los publicados y los cancelados). */
export const leerGuiones = async () => {
  if (!(await existe(DIR_VIDEOS))) return [];
  const guiones = [];
  for (const d of await fs.readdir(DIR_VIDEOS, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const g = await leerJSON(rutaGuion(d.name), null);
    if (g?.id === d.name) guiones.push(g);
  }
  return guiones;
};

/** Los de la cola, del primero en salir al último: encolados, sin publicar y sin cancelar. */
export const ordenarCola = (guiones, registro) => {
  const publicados = new Set(registro.videos.filter((v) => v.published).map((v) => v.id));
  return guiones
    .filter((g) => g?.queued && g.status !== "cancelled" && !publicados.has(g.id))
    .sort((a, b) => a.queued.localeCompare(b.queued) || a.id.localeCompare(b.id));
};

export const guionesEnCola = async (registro) => ordenarCola(await leerGuiones(), registro);
