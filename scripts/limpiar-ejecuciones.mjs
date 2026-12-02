// Borra del historial de Actions las ejecuciones programadas que no hicieron nada.
//
// Como GitHub se salta muchas ejecuciones del cron, el workflow se despierta cada 5 minutos
// y casi siempre termina en "¿Toca hoy?" sin generar nada: sin limpiar, la pestaña Actions se
// llenaría de cientos de ejecuciones vacías y costaría encontrar las que tienen vídeo.
//
// Solo borra ejecuciones del cron (no las lanzadas a mano), terminadas hace más de una hora, que
// acabaron bien o canceladas (las que se quedan en cola detrás de otra) y que no dejaron ningún
// vídeo (sin artefactos). Nunca las que fallaron. La duración no vale para distinguirlas:
// publicar un vídeo preparado en local también tarda menos de un minuto.
// Lo ejecuta el workflow con su GITHUB_TOKEN (permiso actions: write); si falla, no pasa nada.
import { esPrincipal } from "./lib/rutas.mjs";

const UNA_HORA = 3600_000;
const MAX_BORRADOS = 40;
/** Cuántas candidatas se miran como mucho en cada limpieza (una llamada a la API por cada una). */
const MAX_REVISADAS = 60;

/** ¿Es una ejecución programada terminada que se podría borrar si no dejó vídeo? */
export const esCandidata = (run, ahora = Date.now(), actual = null) => {
  if (run.id === actual || run.event !== "schedule" || run.status !== "completed") return false;
  if (!["success", "cancelled", "skipped"].includes(run.conclusion)) return false;
  return ahora - Date.parse(run.updated_at) > UNA_HORA;
};

const api = async (ruta, { method = "GET" } = {}) => {
  const r = await fetch(`${process.env.GITHUB_API_URL ?? "https://api.github.com"}${ruta}`, {
    method,
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
    },
  });
  if (!r.ok) throw new Error(`${method} ${ruta}: HTTP ${r.status}`);
  return r.status === 204 ? null : r.json();
};

export const limpiar = async () => {
  const repo = process.env.GITHUB_REPOSITORY;
  const workflow = process.env.WORKFLOW_ARCHIVO ?? "diario.yml";
  const actual = Number(process.env.GITHUB_RUN_ID) || null;
  const { workflow_runs: runs } = await api(
    `/repos/${repo}/actions/workflows/${workflow}/runs?event=schedule&status=completed&per_page=100`,
  );
  const candidatas = runs.filter((r) => esCandidata(r, Date.now(), actual)).slice(0, MAX_REVISADAS);
  let borradas = 0;
  for (const r of candidatas) {
    if (borradas >= MAX_BORRADOS) break;
    // Las que publicaron o generaron un vídeo tienen su artefacto: esas se quedan.
    const { total_count: artefactos } = await api(`/repos/${repo}/actions/runs/${r.id}/artifacts?per_page=1`);
    if (artefactos > 0) continue;
    await api(`/repos/${repo}/actions/runs/${r.id}`, { method: "DELETE" });
    borradas++;
  }
  console.log(`Ejecuciones vacías borradas: ${borradas}.`);
};

if (esPrincipal(import.meta)) {
  try {
    await limpiar();
  } catch (e) {
    console.warn(`No se pudo limpiar el historial: ${e.message}`);
  }
}
