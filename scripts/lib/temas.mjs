// Temas de los vídeos (temas.md, en la raíz): cada apartado `## Nombre` es un tema, con una línea
// opcional `Opciones: …` y texto libre que se le pasa a Claude al escribir el guion. Cada guion
// nuevo coge uno al azar, distinto del del guion anterior.
//
// Opciones: `famosos sí` / `famosos no` (si el tema admite un famoso, ver famosos.md) y `datos`
// (el guion trae `datos` reales con su fuente).
import fs from "node:fs/promises";
import { TEMAS } from "./rutas.mjs";
import { normalizar, slug } from "./validar.mjs";

const leerOpcion = (texto) => {
  const o = normalizar(texto);
  if (o === "famosos si") return ["famosos", true];
  if (o === "famosos no") return ["famosos", false];
  if (o === "datos") return ["datos", true];
  return null;
};

/** Lee los temas del texto de temas.md. Lo que hay antes del primer `## ` se ignora. */
export const parsearTemas = (texto) => {
  const temas = [];
  let actual = null;
  for (const linea of texto.replace(/\r\n/g, "\n").split("\n")) {
    const titulo = /^##\s+(.+?)\s*$/.exec(linea);
    if (titulo) {
      actual = { id: slug(titulo[1]), nombre: titulo[1], opciones: { famosos: false, datos: false }, lineas: [] };
      temas.push(actual);
      continue;
    }
    if (!actual) continue;
    const opciones = /^opciones\s*:\s*(.*)$/i.exec(linea.trim());
    if (opciones && !actual.lineas.some((l) => l.trim())) {
      for (const o of opciones[1].split(",").map((x) => x.trim()).filter(Boolean)) {
        const par = leerOpcion(o);
        if (!par) throw new Error(`temas.md, «${actual.nombre}»: opción desconocida "${o}" (valen: famosos sí, famosos no, datos)`);
        actual.opciones[par[0]] = par[1];
      }
      continue;
    }
    actual.lineas.push(linea);
  }
  const res = temas.map(({ lineas, ...t }) => ({ ...t, texto: lineas.join("\n").trim() }));
  const ids = new Set();
  for (const t of res) {
    if (!t.id) throw new Error(`temas.md: el tema «${t.nombre}» necesita un nombre con letras`);
    if (ids.has(t.id)) throw new Error(`temas.md: hay dos temas que se llaman «${t.nombre}»`);
    if (!t.texto) throw new Error(`temas.md: el tema «${t.nombre}» no tiene descripción`);
    ids.add(t.id);
  }
  return res;
};

export const leerTemas = async (ruta = TEMAS) => {
  const temas = parsearTemas(await fs.readFile(ruta, "utf8"));
  if (!temas.length) throw new Error("temas.md no tiene ningún tema (apartados que empiecen por «## »)");
  return temas;
};

/** Un tema al azar, nunca el del guion anterior (si hay más de uno). */
export const elegirTema = (temas, { anterior = null } = {}, azar = Math.random) => {
  const candidatos = temas.filter((t) => t.id !== anterior);
  const lista = candidatos.length ? candidatos : temas;
  return lista[Math.floor(azar() * lista.length) % lista.length];
};

/** El tema de un guion por su id; si se borró de temas.md, el primero, para poder seguir con él. */
export const temaDe = (temas, id) => temas.find((t) => t.id === id) ?? temas[0];
