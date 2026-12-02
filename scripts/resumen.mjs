// Escribe ESTADO.md: una tabla con los vídeos publicados (y si llegaron a Telegram), los
// preparados que esperan en la release "pendientes" y los guiones que esperan en la cola.
//
// Lo ejecuta el workflow cada vez que publica un vídeo y lo commitea con el estado. Solo lo
// commitea el workflow: así, como con registro.json, nunca choca con un push hecho en local.
// Sin dependencias de npm: el job de publicar no hace `npm ci`.
//
//   node scripts/resumen.mjs     (en local, con el token de `gh`) reescribe ESTADO.md
import fs from "node:fs/promises";
import { leerGuiones, ordenarCola } from "./lib/cola.mjs";
import { configHorario } from "./lib/config.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { agruparAssets, assetsDe, releasePendientes } from "./lib/pendientes.mjs";
import { estaPublicado, leerRegistro, publicados } from "./lib/registro.mjs";
import { RESUMEN, esPrincipal } from "./lib/rutas.mjs";

/** El estado de cada vídeo, tal cual sale en ESTADO.md. */
export const ESTADOS = {
  telegram: "✅ Publicado · en Telegram",
  sinTelegram: "✅ Publicado · no llegó a Telegram",
  preparado: "📦 Vídeo hecho, esperando en Releases",
  guion: "📝 Guion elegido, sin vídeo todavía",
};

const franja = (p) => `${p.date}${p.hora === null || p.hora === undefined ? "" : ` ${String(p.hora).padStart(2, "0")}:00`}`;

/**
 * El Markdown de ESTADO.md: primero lo publicado (lo más nuevo arriba), luego los preparados en el
 * orden en que saldrán y al final el resto de la cola.
 *   registro    videos/registro.json
 *   guiones     [guion.json] de videos/
 *   preparados  [id] de la release "pendientes", en orden
 *   cuando      fecha y hora de la actualización, ya en texto
 */
export const resumir = ({ registro, guiones, preparados, cuando }) => {
  const vigentes = preparados.filter((id) => !estaPublicado(registro, id));
  const cola = ordenarCola(guiones, registro).filter((g) => !vigentes.includes(g.id));
  const titulo = (id) => guiones.find((g) => g.id === id)?.titulo ?? id;
  const l = ["# Estado de los vídeos", "", `Actualizado el ${cuando}.`, "", "| Vídeo | Tema | Cuándo | Estado |", "|---|---|---|---|"];
  for (const v of publicados(registro).reverse()) {
    l.push(`| ${v.titulo} | ${v.tema} | ${franja(v.published)} | ${v.published.telegram === true ? ESTADOS.telegram : ESTADOS.sinTelegram} |`);
  }
  for (const id of vigentes) l.push(`| ${titulo(id)} | ${guiones.find((g) => g.id === id)?.tema ?? ""} | | ${ESTADOS.preparado} |`);
  for (const g of cola) l.push(`| ${g.titulo} | ${g.tema} | | ${ESTADOS.guion} |`);
  return `${l.join("\n")}\n`;
};

/** "1 dic 2026, 08:06 (Europe/Madrid)" */
const fechaYHora = (fecha, zona) =>
  `${new Intl.DateTimeFormat("es-ES", { timeZone: zona, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(fecha)} (${zona})`;

if (esPrincipal(import.meta)) {
  try {
    const gh = clienteGitHub();
    const { videos } = agruparAssets(await assetsDe(gh, await releasePendientes(gh)));
    const texto = resumir({
      registro: await leerRegistro(),
      guiones: await leerGuiones(),
      preparados: videos.map((v) => v.video),
      cuando: fechaYHora(new Date(), configHorario().zona),
    });
    await fs.writeFile(RESUMEN, texto);
    console.log(`ESTADO.md actualizado.\n\n${texto}`);
  } catch (e) {
    console.error(`No se pudo actualizar ESTADO.md: ${e.message}`);
    process.exit(1);
  }
}
