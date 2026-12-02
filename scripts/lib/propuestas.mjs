// Las propuestas de guion de ./hacer-video.sh: qué temas se proponen, cómo se resume cada guion
// para elegir sin leerlo entero y cómo se entiende lo que contesta quien elige.
import { quitarEtiquetas } from "./etiquetas.mjs";
import { estimarDuracion } from "./guion.mjs";

/**
 * Los temas de una ronda de propuestas: distintos entre sí y del último vídeo, y primero los que aún
 * no se han propuesto en esta sesión (al pedir «otros»). Si hay pocos temas, se repiten.
 */
export const elegirTemas = (temas, { anterior = null, yaPropuestos = new Set(), n = 3, azar = Math.random } = {}) => {
  const validos = temas.filter((t) => t.id !== anterior);
  const base = validos.length ? validos : temas;
  const barajar = (l) =>
    l
      .map((t) => [azar(), t])
      .sort((a, b) => a[0] - b[0])
      .map(([, t]) => t);
  const orden = [...barajar(base.filter((t) => !yaPropuestos.has(t.id))), ...barajar(base.filter((t) => yaPropuestos.has(t.id)))];
  return orden.length ? Array.from({ length: n }, (_, i) => orden[i % orden.length]) : [];
};

/** Cómo se llama a alguien del reparto en el resumen. */
const llamar = (r) => r.nombre ?? (r.id === "tu" ? "tú" : r.id);

/**
 * Unas pocas líneas para elegir un guion sin leerlo entero. `n`: su número en la lista. Lo que hay
 * que crear (set o actores nuevos) va marcado como nuevo, con su descripción.
 */
export const resumenGuion = (g, { n, tema } = {}) => {
  const setsNuevos = new Map((g.setsNuevos ?? []).map((s) => [s.id, s]));
  const actoresNuevos = new Map((g.actoresNuevos ?? []).map((a) => [a.id, a]));
  const cabeza = `${n ? `${n}) ` : ""}«${g.titulo}»`;
  const sets = (g.sets ?? []).map((s) => (setsNuevos.has(s) ? `${s} (nuevo)` : s)).join(" + ");
  const datos = [tema, `~${Math.round(estimarDuracion(g))} s`, sets].filter(Boolean).join(" · ");
  const sangria = n ? "   " : "";
  const famosos = (g.famosos ?? []).length ? ` · famoso: ${g.famosos.map((f) => f.nombre).join(", ")}` : "";
  const actor = (r) => (actoresNuevos.has(r.actor) ? `nuevo: ${actoresNuevos.get(r.actor).descripcion}` : r.actor);
  return [
    `${cabeza} · ${datos}`,
    `${sangria}${g.resumen ?? g.premisa}`,
    `${sangria}Empieza: «${quitarEtiquetas(g.hook).trim()}»`,
    `${sangria}Salen: ${(g.reparto ?? []).map((r) => `${llamar(r)} (${actor(r)})`).join(", ")}${famosos}`,
    ...[...setsNuevos.values()].map((s) => `${sangria}Set nuevo, ${s.id}: ${s.descripcion}`),
  ].join("\n");
};

const SI = /^(s|si|sí|vale|ok|venga|dale|adelante)$/i;
const NO = /^(n|no|volver|atr[aá]s)$/i;

/**
 * Lo que contesta quien elige entre `n` propuestas:
 *   { tipo: "elegir", numero, cambios }   «2», «2: que el jefe sea una mujer», «el 3, más corto»
 *   { tipo: "otros" }                      otras propuestas
 *   { tipo: "salir" }
 *   null                                   no se entiende
 */
export const leerEleccion = (texto, n) => {
  const t = texto.trim();
  if (/^(q|salir|nada|ninguno)$/i.test(t)) return { tipo: "salir" };
  if (/^(o|otros|otras|m[aá]s|r)$/i.test(t)) return { tipo: "otros" };
  const m = /^(?:el|la)?\s*(\d+)\s*[:.,;)\-–]?\s*([\s\S]*)$/i.exec(t);
  if (!m) return null;
  const numero = Number(m[1]);
  if (numero < 1 || numero > n) return null;
  return { tipo: "elegir", numero, cambios: m[2].trim() };
};

/** Lo que contesta al ver un guion con cambios: { tipo: "si" } | { tipo: "volver" } | { tipo: "cambios", cambios }. */
export const leerConfirmacion = (texto) => {
  const t = texto.trim();
  if (!t || SI.test(t)) return { tipo: "si" };
  if (NO.test(t)) return { tipo: "volver" };
  return { tipo: "cambios", cambios: t };
};
