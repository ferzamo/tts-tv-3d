// Sets y actores nuevos (README, sección 9): un guion usa los del catálogo cuando encajan y, si la
// historia pide un sitio o un personaje que no hay, los declara en `setsNuevos` y `actoresNuevos`.
// ./hacer-video.sh los crea antes de rodar (los actores son parámetros; el set lo construye Claude
// Code con la skill set-nuevo) y se quedan en el catálogo para otros vídeos.
import fs from "node:fs/promises";
import path from "node:path";
import { escribirJSON, leerJSON } from "./archivos.mjs";
import { ACTORES, RAIZ } from "./rutas.mjs";

export const SETS_NUEVOS_MAX = 1;
export const ACTORES_NUEVOS_MAX = 3;
export const SITIOS_MIN = 3;
export const SITIOS_MAX = 8;
/** Límites de los parámetros de un actor nuevo: [mínimo, máximo]. */
export const LIMITES_ACTOR = {
  edad: [18, 95],
  escala: [0.85, 1.12],
  encorvado: [0, 0.4],
  brazos: [-0.03, 0.03],
  piernas: [-0.03, 0.03],
  torso: [-0.03, 0.03],
  barriga: [0, 0.1],
};

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HEX = /^#[0-9a-f]{6}$/i;

/** Pelos (sin las barbas) y barbas del catálogo, con el género del cuerpo al que se ajustan. */
export const pelosDe = (bib) => Object.entries(bib.actores.pelos).filter(([, p]) => !p.barba).map(([id]) => id);
export const barbasDe = (bib) => Object.entries(bib.actores.pelos).filter(([, p]) => p.barba).map(([id]) => id);

/** La entrada de actores.json de un actor nuevo (el género sale del cuerpo). */
export const entradaActor = (a, bib) => ({
  id: a.id,
  descripcion: a.descripcion,
  genero: bib.actores.cuerpos[a.cuerpo]?.genero ?? null,
  edad: a.edad,
  cuerpo: a.cuerpo,
  piel: a.piel,
  pelo: a.pelo ?? null,
  barba: a.barba ?? null,
  colorPelo: a.colorPelo,
  forma: a.forma,
  escala: a.escala,
  encorvado: a.encorvado,
  vestuarioPorDefecto: a.vestuarioPorDefecto,
  colores: a.colores,
});

const fuera = (v, [min, max]) => typeof v !== "number" || !Number.isFinite(v) || v < min || v > max;

/** Problemas de un actor nuevo. */
export const validarActorNuevo = (a, bib) => {
  const err = [];
  const donde = `actor nuevo "${a.id}"`;
  const { cuerpos, pelos, vestuarios, actores } = bib.actores;
  if (!ID.test(a.id ?? "")) err.push(`${donde}: id no válido (minúsculas, números y guiones)`);
  if (actores.some((x) => x.id === a.id)) err.push(`${donde}: ya hay un actor con ese id en el catálogo; úsalo o cambia el id`);
  if (!a.descripcion?.trim()) err.push(`${donde}: falta la descripción`);
  const cuerpo = cuerpos[a.cuerpo];
  if (!cuerpo) err.push(`${donde}: el cuerpo "${a.cuerpo}" no existe (hay: ${Object.keys(cuerpos).join(", ")})`);
  if (fuera(a.edad, LIMITES_ACTOR.edad) || !Number.isInteger(a.edad)) err.push(`${donde}: edad entre ${LIMITES_ACTOR.edad.join(" y ")} (solo adultos)`);
  for (const campo of ["piel", "colorPelo"]) if (!HEX.test(a[campo] ?? "")) err.push(`${donde}: ${campo} tiene que ser un color hex`);
  for (const k of ["arriba", "abajo", "zapatos"]) if (!HEX.test(a.colores?.[k] ?? "")) err.push(`${donde}: colores.${k} tiene que ser un color hex`);
  if (a.pelo) {
    if (!pelosDe(bib).includes(a.pelo)) err.push(`${donde}: el pelo "${a.pelo}" no existe`);
    else if (cuerpo && pelos[a.pelo].genero && pelos[a.pelo].genero !== cuerpo.genero) err.push(`${donde}: el pelo ${a.pelo} es de ${pelos[a.pelo].genero} y el cuerpo de ${cuerpo.genero}`);
  }
  if (a.barba) {
    if (!barbasDe(bib).includes(a.barba)) err.push(`${donde}: la barba "${a.barba}" no existe`);
    else if (cuerpo && pelos[a.barba].genero && pelos[a.barba].genero !== cuerpo.genero) err.push(`${donde}: la barba ${a.barba} es de ${pelos[a.barba].genero}`);
  }
  for (const k of ["brazos", "piernas", "torso", "barriga"]) {
    if (fuera(a.forma?.[k], LIMITES_ACTOR[k])) err.push(`${donde}: forma.${k} entre ${LIMITES_ACTOR[k].join(" y ")}`);
  }
  for (const k of ["escala", "encorvado"]) if (fuera(a[k], LIMITES_ACTOR[k])) err.push(`${donde}: ${k} entre ${LIMITES_ACTOR[k].join(" y ")}`);
  if (!vestuarios[a.vestuarioPorDefecto]) err.push(`${donde}: el vestuario "${a.vestuarioPorDefecto}" no existe`);
  return err;
};

/** Problemas de un set nuevo (lo que pide el guion; el set en sí se comprueba al construirlo). */
export const validarSetNuevo = (s, bib) => {
  const err = [];
  const donde = `set nuevo "${s.id}"`;
  if (!ID.test(s.id ?? "")) err.push(`${donde}: id no válido (minúsculas, números y guiones)`);
  if (bib.sets[s.id]) err.push(`${donde}: ya hay un set con ese id en el catálogo; úsalo o cambia el id`);
  if (!s.descripcion?.trim()) err.push(`${donde}: falta la descripción`);
  const luces = new Set(bib.luces.map((l) => l.id));
  if (!s.luces?.length) err.push(`${donde}: sin luces`);
  for (const l of s.luces ?? []) if (!luces.has(l)) err.push(`${donde}: la luz "${l}" no existe`);
  const sitios = s.sitios ?? [];
  if (sitios.length < SITIOS_MIN || sitios.length > SITIOS_MAX) err.push(`${donde}: tiene ${sitios.length} sitios y deben ser entre ${SITIOS_MIN} y ${SITIOS_MAX}`);
  const ids = new Set();
  for (const x of sitios) {
    if (!ID.test(x.id ?? "")) err.push(`${donde}: el sitio "${x.id}" no tiene un id válido`);
    if (ids.has(x.id)) err.push(`${donde}: sitio "${x.id}" repetido`);
    ids.add(x.id);
  }
  return err;
};

/**
 * Lo nuevo de un guion: sus problemas y la biblioteca con lo nuevo añadido, para validar el resto
 * del guion como si ya existiera. Devuelve { errores, sets, actores }.
 */
export const conNuevos = (g, bib) => {
  const setsNuevos = g.setsNuevos ?? [];
  const actoresNuevos = g.actoresNuevos ?? [];
  const errores = [];
  if (setsNuevos.length > SETS_NUEVOS_MAX) errores.push(`como mucho ${SETS_NUEVOS_MAX} set nuevo por vídeo`);
  if (actoresNuevos.length > ACTORES_NUEVOS_MAX) errores.push(`como mucho ${ACTORES_NUEVOS_MAX} actores nuevos por vídeo`);
  for (const s of setsNuevos) {
    errores.push(...validarSetNuevo(s, bib));
    if (!(g.sets ?? []).includes(s.id)) errores.push(`el set nuevo ${s.id} no está en sets del guion`);
  }
  for (const a of actoresNuevos) {
    errores.push(...validarActorNuevo(a, bib));
    if (!(g.reparto ?? []).some((r) => r.actor === a.id)) errores.push(`el actor nuevo ${a.id} no sale en el reparto`);
  }
  for (const lista of [setsNuevos, actoresNuevos]) {
    const ids = lista.map((x) => x.id);
    for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) errores.push(`"${id}" está repetido en lo nuevo`);
  }
  return {
    errores,
    sets: { ...bib.sets, ...Object.fromEntries(setsNuevos.filter((s) => !bib.sets[s.id]).map((s) => [s.id, { ...s, marcas: {}, nuevo: true }])) },
    actores: [...bib.actores.actores, ...actoresNuevos.filter((a) => !bib.actores.actores.some((x) => x.id === a.id)).map((a) => entradaActor(a, bib))],
  };
};

/** Añade a actores.json los actores nuevos del guion que aún no están. Devuelve sus ids. */
export const guardarActoresNuevos = async (guion, bib) => {
  const catalogo = await leerJSON(ACTORES);
  const nuevos = (guion.actoresNuevos ?? []).filter((a) => !catalogo.actores.some((x) => x.id === a.id));
  if (!nuevos.length) return [];
  catalogo.actores.push(...nuevos.map((a) => entradaActor(a, bib)));
  await escribirJSON(ACTORES, catalogo);
  return nuevos.map((a) => a.id);
};

const SKILL_SET = path.join(RAIZ, ".claude/skills/set-nuevo/SKILL.md");

/** Herramientas de Claude Code al construir un set: editar archivos, el comando de sets y tsc. */
export const HERRAMIENTAS_SET = ["Read", "Edit", "Write", "Glob", "Grep", "Bash(node scripts/biblioteca.mjs set:*)", "Bash(npm run tipos)"];

/**
 * Encargo para Claude Code (con herramientas) de construir un set que pide un guion: la skill
 * set-nuevo, lo que pide el guion y lo que pasa en él. `problemas`: los del intento anterior.
 */
export const encargoSet = async (guion, s, problemas = []) => {
  const skill = (await fs.readFile(SKILL_SET, "utf8")).replace(/^---[\s\S]*?---\s*/, "");
  const frases = guion.frases.filter((f) => f.set === s.id);
  const reparto = guion.reparto.map((r) => r.nombre ?? r.id).join(", ");
  return `Construye el set nuevo «${s.id}» para un vídeo que ya está escrito. Aquí no hay nadie a quien preguntar: decide tú y termínalo.

# Cómo se hace un set (skill set-nuevo)

${skill}
# Lo que pide el guion «${guion.titulo}»

- id: ${s.id}
- Descripción: ${s.descripcion}
- ${s.interior ? "Interior" : "Exterior"}. Luces: ${s.luces.join(", ")}.
- Sitios (marcas, con estos ids; puedes añadir más):
${s.sitios.map((x) => `  - \`${x.id}\`: ${x.descripcion}${x.sentado ? " (sentado)" : ""}`).join("\n")}
- Salen en el vídeo: ${reparto}.
- Lo que pasa aquí (lo que dice el narrador y lo que se ve):
${frases.map((f, i) => `  ${i + 1}. «${f.texto}» — ${f.queSeVe}`).join("\n")}

# Reglas de este encargo

- Empieza con \`node scripts/biblioteca.mjs set nuevo ${s.id} --descripcion "…" --luces ${s.luces.join(",")}\`. Si ya hay un borrador de un intento anterior, sigue con él.
- Si te falta una pieza (un mostrador, una nevera, un sofá…), hazla tú por código en \`src/piezas.ts\` con las primitivas que hay (cajas, cilindros, texturas de \`src/texturas.ts\`) y su entrada en \`assets/3d/piezas/piezas.json\` (licencia "propio", descripcion y tamano). Nada de descargar ni importar archivos. Mejor pocas piezas grandes que se reconozcan que muchos detalles. Si tocas \`src/\`, \`npm run tipos\` tiene que pasar.
- No toques nada más: ni el guion, ni otros sets, ni otras piezas que ya existen. No hagas commits.
- Revisa con \`set revisar\` y mira cada JPG con Read hasta que se vea bien. Termina con \`node scripts/biblioteca.mjs set guardar ${s.id}\`.
- Al acabar, responde en una o dos frases qué has construido (y qué piezas nuevas has hecho, si alguna).${problemas.length ? `\n\n# Lo que falló en el intento anterior\n\n- ${problemas.join("\n- ")}` : ""}`;
};

/** Lo que le falta a un set ya construido para el guion: guardado y con las marcas de sus sitios. */
export const problemasSetConstruido = (s, bib) => {
  const set = bib.sets[s.id];
  if (!set) return [`el set ${s.id} no está guardado en sets.json (\`node scripts/biblioteca.mjs set guardar ${s.id}\`)`];
  return s.sitios.filter((x) => !set.marcas?.[x.id]).map((x) => `falta la marca ${x.id} (${x.descripcion})`);
};
