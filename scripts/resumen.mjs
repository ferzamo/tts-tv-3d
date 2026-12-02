// Escribe ESTADO.md: cada historia con sus partes y el estado de cada una (publicada y si llegó a
// Telegram, vídeo hecho esperando en la release "pendientes", solo guion o cancelada).
//
// Lo ejecuta el workflow cada vez que publica un vídeo y lo commitea con el estado. Solo lo
// commitea el workflow: así, como con registro.json, nunca choca con un push hecho en local.
// Sin dependencias de npm: el job de publicar no hace `npm ci`.
//
//   node scripts/resumen.mjs     (en local, con el token de `gh`) reescribe ESTADO.md
import fs from "node:fs/promises";
import path from "node:path";
import { leerJSON } from "./lib/archivos.mjs";
import { ordenarCola } from "./lib/cola.mjs";
import { configHorario } from "./lib/config.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { agruparAssets, assetsDe, estaPublicada, releasePendientes } from "./lib/pendientes.mjs";
import { leerRegistro } from "./lib/registro.mjs";
import { DIR_HISTORIAS, RESUMEN, dirHistoria, esPrincipal } from "./lib/rutas.mjs";

/** El estado de cada parte, tal cual sale en ESTADO.md. */
export const ESTADOS = {
  telegram: "✅ Publicada · en Telegram",
  sinTelegram: "✅ Publicada · no llegó a Telegram",
  preparada: "📦 Vídeo hecho, esperando en Releases",
  guion: "📝 Solo guion",
  cancelada: "✖️ Cancelada",
};

/**
 * El Markdown de ESTADO.md: una fila por parte de cada historia, con su estado. Primero las del
 * registro (en curso, terminadas y canceladas), luego las que empiezan con un vídeo ya preparado
 * y al final la cola, en el orden en que empezará.
 *   registro    historias/registro.json
 *   historias   [historia.json] de historias/
 *   preparados  [{ historia, parte }] de la release "pendientes"
 *   cuando      fecha y hora de la actualización, ya en texto
 */
export const resumir = ({ registro, historias, preparados, cuando }) => {
  const vigentes = preparados.filter((p) => !estaPublicada(registro, p.historia, p.parte));
  const preparadas = (id) => vigentes.filter((p) => p.historia === id).map((p) => p.parte);

  const filas = registro.stories.map((s) => ({ ...s, preparadas: preparadas(s.id) }));
  for (const id of new Set(vigentes.map((p) => p.historia))) {
    if (filas.some((s) => s.id === id)) continue;
    const h = historias.find((x) => x.id === id);
    if (h) filas.push({ id, title: h.title, parts: h.parts.length, status: "in-progress", published: [], preparadas: preparadas(id) });
  }
  const cola = ordenarCola(historias, { stories: filas }).map((h) => ({ id: h.id, title: h.title, parts: h.parts.length, status: "queued", published: [], preparadas: [] }));

  const estado = (s, n) => {
    const p = s.published.find((x) => x.part === n);
    if (p) return p.telegram === true ? ESTADOS.telegram : ESTADOS.sinTelegram;
    if (s.preparadas.includes(n)) return ESTADOS.preparada;
    return s.status === "cancelled" ? ESTADOS.cancelada : ESTADOS.guion;
  };

  const l = ["# Estado de los vídeos", "", `Actualizado el ${cuando}.`, "", "| Historia | Parte | Estado |", "|---|---|---|"];
  for (const s of [...filas, ...cola]) {
    for (let n = 1; n <= s.parts; n++) l.push(`| ${n === 1 ? s.title : ""} | ${n}/${s.parts} | ${estado(s, n)} |`);
  }
  return `${l.join("\n")}\n`;
};

/** "1 dic 2026, 08:06 (Europe/Madrid)" */
const fechaYHora = (fecha, zona) =>
  `${new Intl.DateTimeFormat("es-ES", { timeZone: zona, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(fecha)} (${zona})`;

const leerHistorias = async () => {
  const historias = [];
  for (const d of await fs.readdir(DIR_HISTORIAS, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const h = await leerJSON(path.join(dirHistoria(d.name), "historia.json"), null);
    if (h?.id === d.name) historias.push(h);
  }
  return historias;
};

if (esPrincipal(import.meta)) {
  try {
    const gh = clienteGitHub();
    const { videos } = agruparAssets(await assetsDe(gh, await releasePendientes(gh)));
    const texto = resumir({
      registro: await leerRegistro(),
      historias: await leerHistorias(),
      preparados: videos.map(({ historia, parte }) => ({ historia, parte })),
      cuando: fechaYHora(new Date(), configHorario().zona),
    });
    await fs.writeFile(RESUMEN, texto);
    console.log(`ESTADO.md actualizado.\n\n${texto}`);
  } catch (e) {
    console.error(`No se pudo actualizar ESTADO.md: ${e.message}`);
    process.exit(1);
  }
}
