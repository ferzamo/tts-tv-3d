// Guiones hechos en local para la cola, sin pagar la API: los escribe Claude Code (o quien sea) con
// el mismo prompt, el mismo schema y las mismas validaciones que la API (scripts/guion.mjs). Los
// vídeos salen de la cola por orden (el más antiguo primero).
//
//   node scripts/cola.mjs                          lo publicado últimamente y la cola
//   node scripts/cola.mjs encargo [--tema <id>]    1. elige tema y deja el prompt en salida/encargo/
//   node scripts/cola.mjs guion                    2. valida salida/encargo/guion.json (palabras, duración)
//   node scripts/cola.mjs guardar                  3. lo encola en videos/<id>/guion.json
//   node scripts/cola.mjs cancelar <id>            saca un guion de la cola sin borrarlo
//
// Después de guardar, commit y push de videos/ (y assets/ si hay sets nuevos) para que lo vea el workflow.
import fs from "node:fs/promises";
import path from "node:path";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { guionesEnCola } from "./lib/cola.mjs";
import { contarPalabras, estimarDuracion } from "./lib/guion.mjs";
import { leerRegistro, publicados } from "./lib/registro.mjs";
import { DIR_ENCARGO, RAIZ, esPrincipal, rutaGuion } from "./lib/rutas.mjs";
import { leerTemas } from "./lib/temas.mjs";
import { comprobarGuion, prepararEncargo } from "./guion.mjs";

const ENCARGO = path.join(DIR_ENCARGO, "encargo.json");
const RESPUESTA = path.join(DIR_ENCARGO, "guion.json");
const SCHEMA = path.join(DIR_ENCARGO, "schema.json");
const PROMPT = path.join(DIR_ENCARGO, "prompt.md");

const rel = (ruta) => path.relative(RAIZ, ruta);
const argumento = (nombre) => {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const fallar = (mensaje) => {
  console.error(mensaje);
  process.exit(1);
};

const contexto = async () => {
  const registro = await leerRegistro();
  return { registro, cola: await guionesEnCola(registro) };
};

const ordenLista = async () => {
  const { registro, cola } = await contexto();
  const ultimos = publicados(registro).slice(-5);
  console.log(`Publicados últimamente (${ultimos.length} de ${publicados(registro).length}):`);
  for (const v of ultimos) console.log(`  - ${v.published.date} «${v.titulo}» (${v.tema})`);
  console.log(`\nEn la cola (${cola.length}), en el orden en que saldrán:`);
  for (const g of cola) console.log(`  - «${g.titulo}» (${g.tema}, ${g.sets.join(" + ")}), encolado el ${g.queued.slice(0, 10)}`);
  if (!cola.length) console.log("  (vacía: el respaldo de Actions escribiría el guion con la API)");
};

/** Escribe el encargo en salida/encargo/. */
export const escribirEncargo = async ({ tema } = {}) => {
  const { registro, cola } = await contexto();
  const { system, usuario, schema, encargo } = await prepararEncargo({ registro, cola, tema });
  await fs.rm(DIR_ENCARGO, { recursive: true, force: true });
  await escribirJSON(ENCARGO, { preparado: new Date().toISOString(), ...encargo, temaForzado: Boolean(tema) });
  await escribirJSON(SCHEMA, schema);
  await fs.writeFile(
    PROMPT,
    `# Encargo de guion (${encargo.tema})

Escribe el guion como si fueras Claude por la API: sigue las instrucciones y la petición de abajo
y deja la respuesta en \`${rel(RESPUESTA)}\`, un JSON que cumpla \`${rel(SCHEMA)}\`.
Después: \`node scripts/cola.mjs guion\` (y, si vale, \`node scripts/cola.mjs guardar\`).

## Instrucciones (system)

${system}

## Petición (user)

${usuario}
`,
  );
  return encargo;
};

const ordenEncargo = async () => {
  const idTema = argumento("--tema");
  const temas = await leerTemas();
  const tema = idTema ? temas.find((t) => t.id === idTema) : undefined;
  if (idTema && !tema) fallar(`No hay ningún tema "${idTema}" (hay: ${temas.map((t) => t.id).join(", ")})`);
  const e = await escribirEncargo({ tema });
  console.log(`Encargo de guion: tema ${e.tema}; sets ${e.setsPermitidos.join(", ")}${e.setsEnDescanso.length ? ` (descansan ${e.setsEnDescanso.join(", ")})` : ""}; famoso: ${e.puedeFamoso ? "puede" : "no"}.`);
  console.log(`Listo: ${rel(PROMPT)}. La respuesta va en ${rel(RESPUESTA)}.`);
};

/** Valida la respuesta al encargo. Devuelve el guion (con id, sin encolar) o termina con los errores. */
const validarRespuesta = async () => {
  if (!(await existe(ENCARGO))) fallar("No hay encargo: empieza con `node scripts/cola.mjs encargo`.");
  if (!(await existe(RESPUESTA))) fallar(`Falta la respuesta: ${rel(RESPUESTA)}.`);
  const encargo = await leerJSON(ENCARGO);
  if (encargo.temaForzado) encargo.temaAnterior = null;
  const { guion, errores } = await comprobarGuion(await leerJSON(RESPUESTA), encargo, await contexto());
  if (errores) fallar(`El guion no pasa la validación (${errores.length} problemas):\n  - ${errores.join("\n  - ")}`);
  return guion;
};

const ordenGuion = async () => {
  const g = await validarRespuesta();
  console.log(`«${g.titulo}» vale: ${g.frases.length} frases, ${contarPalabras(g)} palabras, ~${Math.round(estimarDuracion(g))} s; reparto ${g.reparto.map((r) => `${r.id} (${r.actor})`).join(", ")}; sets ${g.sets.join(", ")}.`);
  console.log(`Si te gusta: node scripts/cola.mjs guardar (quedará en videos/${g.id}/).`);
};

const ordenGuardar = async () => {
  // Se valida otra vez contra el registro y la cola de ahora, por si algo cambió desde el encargo.
  const g = await validarRespuesta();
  g.queued = new Date().toISOString();
  await escribirJSON(rutaGuion(g.id), g);
  await fs.rm(DIR_ENCARGO, { recursive: true, force: true });
  console.log(`«${g.titulo}» está en la cola: videos/${g.id}/guion.json.`);
  console.log("Falta subirlo: commit de videos/ (y assets/ si creaste sets), `git pull --rebase` y push.");
};

const ordenCancelar = async () => {
  const id = process.argv[3];
  if (!id || !(await existe(rutaGuion(id)))) fallar("Uso: node scripts/cola.mjs cancelar <id> (un id de videos/)");
  const g = await leerJSON(rutaGuion(id));
  g.status = "cancelled";
  await escribirJSON(rutaGuion(id), g);
  console.log(`«${g.titulo}» sale de la cola (status: cancelled). Si ya estaba preparado, bórralo también de la release "pendientes".`);
};

if (esPrincipal(import.meta)) {
  const ordenes = { lista: ordenLista, encargo: ordenEncargo, guion: ordenGuion, guardar: ordenGuardar, cancelar: ordenCancelar };
  const orden = process.argv[2] ?? "lista";
  if (!ordenes[orden]) fallar(`Orden desconocida "${orden}". Valen: ${Object.keys(ordenes).join(", ")}`);
  await ordenes[orden]();
}
