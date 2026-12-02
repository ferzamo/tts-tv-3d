import fs from "node:fs/promises";
import path from "node:path";

export const leerJSON = async (ruta, porDefecto) => {
  try {
    return JSON.parse(await fs.readFile(ruta, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT" && porDefecto !== undefined) return porDefecto;
    throw e;
  }
};

export const escribirJSON = async (ruta, datos) => {
  await fs.mkdir(path.dirname(ruta), { recursive: true });
  await fs.writeFile(ruta, JSON.stringify(datos, null, 2) + "\n");
};

export const existe = async (ruta) => {
  try {
    await fs.access(ruta);
    return true;
  } catch {
    return false;
  }
};

/** Ejecuta tareas con un máximo de `n` a la vez, conservando el orden de los resultados. */
export const enParalelo = async (items, n, fn) => {
  const res = new Array(items.length);
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < items.length) {
      const i = siguiente++;
      res[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, trabajador));
  return res;
};

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
