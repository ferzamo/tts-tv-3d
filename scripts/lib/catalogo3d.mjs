// Comprobaciones de la biblioteca 3D (las usa el test y `biblioteca.mjs comprobar`):
// cada archivo de assets/3d tiene su entrada en catalogo.json con licencia CC0-1.0 o propio,
// ningún GLB pasa de 4 MB, y los catálogos apuntan a cosas que existen.
import fs from "node:fs/promises";
import path from "node:path";
import { leerJSON } from "./archivos.mjs";
import { ACTORES, ANIMACIONES, CATALOGO_3D, DIR_3D, DIR_SETS, LUCES, OBJETOS, PIEZAS } from "./rutas.mjs";

export const LICENCIAS = ["CC0-1.0", "propio"];
export const MAX_GLB = 4 * 1024 * 1024;
export const MAX_OTRO = 2 * 1024 * 1024;

/** Archivos que son datos (catálogos y sets en JSON), no assets con licencia. */
const esDato = (rel) => rel.endsWith(".json");

const listar = async (dir, base = dir) => {
  const res = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const ruta = path.join(dir, e.name);
    if (e.isDirectory()) res.push(...(await listar(ruta, base)));
    else if (e.name !== ".DS_Store") res.push(path.relative(base, ruta).split(path.sep).join("/"));
  }
  return res;
};

export const comprobarCatalogo = async () => {
  const problemas = [];
  const catalogo = await leerJSON(CATALOGO_3D, []);
  const porArchivo = new Map(catalogo.map((e) => [e.archivo, e]));
  for (const rel of await listar(DIR_3D)) {
    if (esDato(rel)) continue;
    const e = porArchivo.get(rel);
    if (!e) problemas.push(`${rel}: no tiene entrada en catalogo.json`);
    else {
      if (!LICENCIAS.includes(e.licencia)) problemas.push(`${rel}: licencia ${e.licencia} (solo ${LICENCIAS.join(" o ")})`);
      if (e.licencia !== "propio" && !(e.fuente && e.url)) problemas.push(`${rel}: falta la fuente o la url`);
    }
    const { size } = await fs.stat(path.join(DIR_3D, rel));
    const max = rel.endsWith(".glb") ? MAX_GLB : MAX_OTRO;
    if (size > max) problemas.push(`${rel}: ${(size / 1048576).toFixed(1)} MB (máximo ${(max / 1048576).toFixed(0)} MB)`);
  }
  for (const e of catalogo) {
    try {
      await fs.access(path.join(DIR_3D, e.archivo));
    } catch {
      problemas.push(`catalogo.json: ${e.archivo} no existe`);
    }
  }
  return problemas;
};

/** Todos los catálogos de la biblioteca, para validar guiones y montar el vídeo. */
export const cargarBiblioteca = async () => {
  const sets = {};
  const indice = await leerJSON(path.join(DIR_SETS, "sets.json"), []);
  for (const s of indice) sets[s.id] = { ...s, ...(await leerJSON(path.join(DIR_SETS, `${s.id}.json`))) };
  return {
    actores: await leerJSON(ACTORES, { cuerpos: {}, pelos: {}, actores: [] }),
    animaciones: await leerJSON(ANIMACIONES, []),
    piezas: await leerJSON(PIEZAS, []),
    objetos: await leerJSON(OBJETOS, []),
    luces: await leerJSON(LUCES, []),
    sets,
  };
};
