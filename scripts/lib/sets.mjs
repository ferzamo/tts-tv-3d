// Sets (assets/3d/sets): comprobaciones de un set (las usan el test y `biblioteca.mjs set revisar`)
// y el pase de revisión que se renderiza para mirarlo antes de guardarlo.
//
// Un set en borrador es assets/3d/sets/<id>.json sin entrada en sets.json: los guiones no lo ven
// hasta `biblioteca.mjs set guardar <id>`.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { DIR_3D, DIR_SETS, RAIZ } from "./rutas.mjs";

export const INDICE_SETS = path.join(DIR_SETS, "sets.json");
export const rutaSet = (id) => path.join(DIR_SETS, `${id}.json`);
export const MARCAS_MIN = 2;
export const CAMARAS_MIN = 1;
/** Proporción del vídeo (vertical 9:16), para saber qué ve una cámara. */
const ASPECTO = 9 / 16;

const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unidad = (a) => {
  const n = Math.hypot(...a) || 1;
  return a.map((x) => x / n);
};

/** Si un punto del set entra en el encuadre de una cámara del set (sin mirar si algo lo tapa). */
export const camaraVe = (c, p) => {
  const delante = unidad(resta(c.mira, c.pos));
  // Una cámara que mira recto arriba o abajo (la cenital) toma -Z como "arriba" de la imagen.
  const derecha = unidad(cruz(delante, Math.abs(delante[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0]));
  const arriba = cruz(derecha, delante);
  const d = resta(p, c.pos);
  const z = punto(d, delante);
  if (z <= 0.05) return false;
  const tanV = Math.tan(((c.fov ?? 40) * Math.PI) / 360);
  return Math.abs(punto(d, arriba) / z) <= tanV && Math.abs(punto(d, derecha) / z) <= tanV * ASPECTO;
};

/** Marcas donde puede estar alguien de pie sin necesitar nada (una silla, un volante…). */
export const marcasLibres = (set) => Object.entries(set.marcas ?? {}).filter(([, m]) => !m.necesita && !m.soloMirar && m.postura !== "sentado");

/**
 * Problemas de un set, en texto. `bib`: { piezas, luces } de la biblioteca; `codigoPiezas`: el
 * texto de src/piezas.ts (las piezas propias están hechas por código).
 */
export const comprobarSet = async (set, { piezas, luces }, codigoPiezas) => {
  const p = [];
  const idsLuces = new Set(luces.map((l) => l.id));
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(set.id ?? "")) p.push(`id "${set.id}": solo minúsculas, números y guiones`);
  if (!set.descripcion?.trim()) p.push("sin descripción");
  if (!set.luces?.length) p.push("sin luces");
  for (const l of set.luces ?? []) if (!idsLuces.has(l)) p.push(`la luz ${l} no existe (hay: ${[...idsLuces].join(", ")})`);

  const idsPiezas = new Set();
  for (const [i, x] of (set.piezas ?? []).entries()) {
    const donde = `pieza ${i} (${x.pieza})`;
    if (x.id) {
      if (idsPiezas.has(x.id)) p.push(`${donde}: id ${x.id} repetido`);
      idsPiezas.add(x.id);
    }
    if (!Array.isArray(x.pos) || x.pos.length !== 3) p.push(`${donde}: pos tiene que ser [x, y, z]`);
    if (x.rot && x.rot.length !== 3) p.push(`${donde}: rot tiene que ser [x, y, z] en grados`);
    if (x.pieza?.startsWith("propias/")) {
      if (!codigoPiezas.includes(`"${x.pieza}"`)) p.push(`${donde}: no está en src/piezas.ts`);
      if (!piezas.some((y) => y.id === x.pieza)) p.push(`${donde}: no está en piezas.json`);
    } else {
      try {
        await fs.access(path.join(DIR_3D, "piezas", `${x.pieza}.glb`));
      } catch {
        p.push(`${donde}: no existe assets/3d/piezas/${x.pieza}.glb`);
      }
    }
  }
  if (!set.piezas?.length) p.push("sin piezas");

  const marcas = Object.entries(set.marcas ?? {});
  const dePie = marcas.filter(([, m]) => !m.soloMirar).length;
  if (dePie < MARCAS_MIN) p.push(`pocas marcas donde ponerse (${dePie}; mínimo ${MARCAS_MIN})`);
  for (const [id, m] of marcas) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) p.push(`marca "${id}": solo minúsculas, números y guiones`);
    if (m.pos?.length !== 3) {
      p.push(`marca ${id}: pos tiene que ser [x, y, z]`);
      continue;
    }
    if (!(Math.abs(m.pos[0]) < 30 && Math.abs(m.pos[2]) < 30 && m.pos[1] > -0.5 && m.pos[1] < 3)) p.push(`marca ${id}: fuera del set`);
    else if (!m.soloMirar && m.pos[1] < -0.05) p.push(`marca ${id}: por debajo del suelo (si es solo para mirar, ponle soloMirar: true)`);
    if (m.mira && !(Math.hypot(m.mira[0], m.mira[2]) > 0)) p.push(`marca ${id}: mira sin dirección`);
  }
  if (!marcasLibres(set).length) p.push("ninguna marca de pie sin `necesita`: nadie podría entrar");

  const camaras = Object.entries(set.camaras ?? {});
  if (camaras.length < CAMARAS_MIN) p.push("sin cámaras");
  if (camaras.length && !set.camaras.general) p.push('falta la cámara "general" (la del plano general)');
  for (const [id, c] of camaras) {
    if (!(c.fov >= 15 && c.fov <= 100)) p.push(`cámara ${id}: fov ${c.fov} (entre 15 y 100)`);
    if (!(Math.hypot(...resta(c.pos, c.mira)) > 0.2)) {
      p.push(`cámara ${id}: mira a sí misma`);
      continue;
    }
    // Que encuadre algo: alguien de pie en una marca (el pecho o la cabeza) o una pieza con id
    // (las cámaras de detalle, como la del monitor).
    const ve =
      marcas.some(([, m]) => m.pos?.length === 3 && (camaraVe(c, [m.pos[0], m.pos[1] + 1.5, m.pos[2]]) || camaraVe(c, [m.pos[0], m.pos[1] + 0.9, m.pos[2]]))) ||
      (set.piezas ?? []).some((x) => x.id && x.pos?.length === 3 && camaraVe(c, [x.pos[0], x.pos[1] + (piezas.find((y) => y.id === x.pieza)?.tamano?.[1] ?? 0.5) / 2, x.pos[2]]));
    if (!ve) p.push(`cámara ${id}: no encuadra ninguna marca ni ninguna pieza con id`);
  }

  for (const [nombre, m] of Object.entries(set.mecanismos ?? {})) {
    if (!idsPiezas.has(m.pieza)) p.push(`el mecanismo ${nombre} usa la pieza ${m.pieza}, que no está`);
    if (!m.estados?.includes(m.inicial)) p.push(`el mecanismo ${nombre} empieza en un estado que no tiene`);
  }
  for (const [nombre, x] of Object.entries(set.pantallas ?? {})) if (!idsPiezas.has(x.pieza)) p.push(`la pantalla ${nombre} usa la pieza ${x.pieza}, que no está`);
  return p;
};

export const leerCodigoPiezas = () => fs.readFile(path.join(RAIZ, "src/piezas.ts"), "utf8");

/** Huella del contenido de un set: `set guardar` exige que se haya revisado tal cual. */
export const huellaSet = (texto) => crypto.createHash("sha256").update(texto).digest("hex").slice(0, 16);

const enMarca = ({ id, marca, animacion }) => ({ id, marca, animacion, destino: null, miraA: null, objeto: null });

/**
 * Guion y dirección del pase de revisión de un set: un plano por cámara del set, uno cenital y un
 * general con cada luz, con gente de pie en las primeras marcas libres para ver la escala.
 */
export const paseDeRevision = (set, bib) => {
  const actores = bib.actores.actores;
  // Hasta 5: de pie en las marcas libres y, si las hay, sentados en dos marcas con silla.
  const sentadas = Object.entries(set.marcas ?? {}).filter(([, m]) => m.postura === "sentado" && m.necesita === "silla" && !m.soloMirar).slice(0, 2);
  const dePie = marcasLibres(set).slice(0, 5 - sentadas.length);
  const reparto = [...dePie.map(([marca]) => ({ marca, animacion: "quieto" })), ...sentadas.map(([marca]) => ({ marca, animacion: "sentado" }))].map((r, i) => ({
    id: `p${i + 1}`,
    actor: actores[i % actores.length].id,
    ...r,
  }));
  const [luz, ...otras] = set.luces;
  const tomas = [
    { plano: "general", camara: null, luz, nombre: "general" },
    ...Object.keys(set.camaras).map((c) => ({ plano: "camara-set", camara: c, luz, nombre: `camara-${c}` })),
    { plano: "cenital", camara: null, luz, nombre: "cenital" },
    ...otras.map((l) => ({ plano: "general", camara: null, luz: l, nombre: `luz-${l}` })),
  ];
  const texto = (i) => `Esta es la toma número ${i + 1} del pase de revisión del set.`;
  const guion = {
    id: `revision-${set.id}`,
    titulo: `Revisión de ${set.id}`,
    hook: texto(0),
    musica: null,
    reparto: reparto.map((r) => ({ id: r.id, nombre: null, actor: r.actor, vestuario: null, colores: {}, accesorios: [] })),
    sets: [set.id],
    frases: tomas.slice(1).map((t, i) => ({ texto: texto(i + 1), set: set.id, luz: t.luz, queSeVe: t.nombre })),
  };
  // La primera toma es el hook, con la luz de la primera frase.
  const direccion = tomas.map((t, frase) => ({
    frase,
    plano: t.plano,
    sujeto: reparto[0]?.id ?? null,
    camara: t.camara,
    movimiento: "fija",
    efecto: "ninguno",
    sonido: null,
    rotulo: null,
    pantalla: null,
    mecanismos: null,
    repite: null,
    actores: reparto.map(enMarca),
    segundoPlano: null,
  }));
  return { guion, direccion, tomas, reparto };
};
