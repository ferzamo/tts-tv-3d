// ¿Toca generar un vídeo ahora? Lo ejecuta el primer job del workflow cada vez que GitHub
// lo despierta (cron cada 5 minutos), con un checkout mínimo (scripts/ e historias/registro.json),
// sin npm ci.
//
// Cada día hay una franja por hora de HORAS_GENERACION (en ZONA_HORARIA). Toca si ahora es la
// hora de una franja o una de las VENTANA_HORAS siguientes (sin pisar la próxima) y esa franja
// todavía no tiene vídeo. Lanzado a mano, toca siempre (salvo con modo "programado"). Escribe en
// $GITHUB_OUTPUT `toca` y `franja` ("2026-12-01 08"), que marcar-publicada.mjs apunta en el registro.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configHorario } from "./lib/config.mjs";
import { VENTANA_HORAS, franjaATexto, franjaDe } from "./lib/dia.mjs";

const REGISTRO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "historias", "registro.json");

/**
 * ¿Tiene ya vídeo esa franja? Las partes publicadas guardan su franja en `date` + `hora`.
 * Las de antes de las franjas no tienen `hora` y cuentan como la primera franja de su día;
 * las lanzadas a mano fuera de toda franja llevan `hora: null` y no ocupan ninguna.
 */
export const franjaHecha = (registro, franja, horas) =>
  registro.stories.some((s) =>
    s.published.some((p) => p.date === franja.dia && (p.hora === undefined ? horas[0] : p.hora) === franja.hora),
  );

export const decidir = ({ ahora, horas, zona, registro, evento, modo }) => {
  const franja = franjaDe(ahora, horas, zona);
  // Lanzado a mano genera siempre; con modo "programado" (un programador externo) se comporta
  // como el cron: solo dentro de una franja que aún no tenga vídeo.
  if (evento === "workflow_dispatch" && modo !== "programado") return { toca: true, franja, motivo: "lanzado a mano" };
  if (!franja) {
    const lista = horas.map((h) => `${h}:00`).join(", ");
    return { toca: false, franja, motivo: `fuera de las franjas (${lista} en ${zona}, con hasta ${VENTANA_HORAS} horas para reintentar)` };
  }
  const nombre = `${franja.hora}:00 del ${franja.dia}`;
  return franjaHecha(registro, franja, horas)
    ? { toca: false, franja, motivo: `el vídeo de las ${nombre} ya está hecho` }
    : { toca: true, franja, motivo: `toca el vídeo de las ${nombre}` };
};

const principal = path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
if (principal) {
  const { horas, zona } = configHorario();
  let registro = { stories: [] };
  try {
    registro = JSON.parse(await fs.readFile(REGISTRO, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const { toca, franja, motivo } = decidir({ ahora: new Date(), horas, zona, registro, evento: process.env.EVENTO, modo: process.env.MODO });
  console.log(`${toca ? "Toca generar" : "No toca"}: ${motivo}.`);
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `toca=${toca}\nfranja=${franjaATexto(franja)}\n`);
}
