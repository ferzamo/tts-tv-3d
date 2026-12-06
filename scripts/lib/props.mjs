// Construye los datos que recibe la plantilla de Remotion (ver src/tipos.ts) y deja en salida/
// (la carpeta pública de Remotion) los archivos que va a cargar: los GLB que usa el vídeo, la
// música y los efectos.
import fs from "node:fs/promises";
import path from "node:path";
import { existe, leerJSON } from "./archivos.mjs";
import { cargarBiblioteca } from "./catalogo3d.mjs";
import { tapar } from "./censura.mjs";
import { quitarEtiquetas } from "./etiquetas.mjs";
import {
  CATALOGO_EFECTOS,
  CATALOGO_MUSICA,
  DIR_3D,
  DIR_3D_SALIDA,
  DIR_EFECTOS,
  DIR_EFECTOS_SALIDA,
  DIR_MUSICA,
  DIR_MUSICA_SALIDA,
} from "./rutas.mjs";

/**
 * Volumen de la música bajo la voz. Las pistas están igualadas a -20 LUFS (scripts/musica.mjs)
 * y la voz de ElevenLabs sale a unos -20 LUFS: 0,2 la deja unos 14 dB por debajo.
 */
export const VOLUMEN_MUSICA = 0.2;

/** Calidad del render: "alta" en el Mac (GPU), "rapida" en Actions (por software). */
export const calidadRender = () => {
  const v = (process.env.CALIDAD_RENDER ?? "").trim();
  if (v === "alta" || v === "rapida") return v;
  return process.env.GITHUB_ACTIONS ? "rapida" : "alta";
};

const r2 = (x) => Math.round(x * 100) / 100;

/** Segundos de vídeo, después de que entre el relevo, en los que empieza el fundido cruzado. */
export const RELEVO_TRAS = 12;

/**
 * Cómo suena la pista dentro del vídeo (la música empieza con el vídeo). Las pistas con final
 * propio (`ending`) se colocan para que ese final caiga donde acaba la voz; si la pista es
 * corta, a mitad de vídeo entra un relevo con fundido cruzado (ver src/Video3D.tsx).
 */
export const colocarMusica = (pista, finVoz) => {
  if (!pista?.ending) return { desde: 0, repetir: true, relevo: null };
  const sobra = pista.ending - finVoz;
  if (sobra >= 0) return { desde: r2(sobra), repetir: false, relevo: null };
  const en = -sobra + RELEVO_TRAS;
  return { desde: 0, repetir: false, relevo: { en: r2(en), desde: r2(en + sobra) } };
};

const semillaDe = (texto) => {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return h % 100000;
};

/** Efectos del catálogo con su mp3, copiados a salida/efectos: { id: { archivo, volumen } }. */
export const prepararEfectos = async () => {
  const catalogo = await leerJSON(CATALOGO_EFECTOS, []);
  await fs.rm(DIR_EFECTOS_SALIDA, { recursive: true, force: true });
  const res = {};
  for (const e of catalogo) {
    const origen = path.join(DIR_EFECTOS, `${e.id}.mp3`);
    if (!(await existe(origen))) continue;
    await fs.mkdir(DIR_EFECTOS_SALIDA, { recursive: true });
    await fs.copyFile(origen, path.join(DIR_EFECTOS_SALIDA, `${e.id}.mp3`));
    res[e.id] = { archivo: `efectos/${e.id}.mp3`, volumen: e.volumen ?? 0.4 };
  }
  return res;
};

const prepararMusica = async (id) => {
  await fs.rm(DIR_MUSICA_SALIDA, { recursive: true, force: true });
  await fs.mkdir(DIR_MUSICA_SALIDA, { recursive: true });
  await fs.copyFile(path.join(DIR_MUSICA, `${id}.mp3`), path.join(DIR_MUSICA_SALIDA, `${id}.mp3`));
  return `musica/${id}.mp3`;
};

/** Copia a salida/3d los archivos de la biblioteca (rutas relativas a assets/3d). */
const copiar3d = async (archivos) => {
  await fs.rm(DIR_3D_SALIDA, { recursive: true, force: true });
  for (const rel of new Set(archivos)) {
    const destino = path.join(DIR_3D_SALIDA, rel);
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.copyFile(path.join(DIR_3D, rel), destino);
  }
};

/** El reparto del guion con todo resuelto desde la biblioteca (cuerpo, pelo, vestuario…). */
export const resolverReparto = (guion, bib) => {
  const res = {};
  for (const r of guion.reparto) {
    const actor = bib.actores.actores.find((a) => a.id === r.actor);
    if (!actor) throw new Error(`El reparto de ${guion.id} usa el actor "${r.actor}", que no está en actores.json`);
    const cuerpo = bib.actores.cuerpos[actor.cuerpo];
    const vestuarioId = r.vestuario ?? actor.vestuarioPorDefecto;
    const vestuario = bib.actores.vestuarios[vestuarioId];
    if (!vestuario) throw new Error(`Vestuario desconocido: ${vestuarioId}`);
    res[r.id] = {
      id: r.id,
      nombre: r.nombre ?? null,
      actor,
      cuerpo: { archivo: cuerpo.archivo, altura: cuerpo.altura },
      pelo: actor.pelo ? bib.actores.pelos[actor.pelo].archivo : null,
      barba: actor.barba ? bib.actores.pelos[actor.barba].archivo : null,
      vestuarioId,
      vestuario,
      colores: { ...actor.colores, ...(r.colores ?? {}) },
      accesorios: r.accesorios ?? [],
    };
  }
  return res;
};

/**
 * @param {object} o
 * @param {object} o.guion      contenido de videos/<id>/guion.json
 * @param {object[]} o.direccion contenido de videos/<id>/direccion.json (puede faltar alguna frase)
 * @param {object} o.tiempos    contenido de salida/tiempos.json
 * @param {object} [o.bib]      la biblioteca (cargarBiblioteca), si ya está cargada o lleva un set en borrador
 */
export const construirProps = async ({ guion, direccion, tiempos, bib: dada }) => {
  const bib = dada ?? (await cargarBiblioteca());
  const reparto = resolverReparto(guion, bib);
  const idsSets = [...new Set(guion.frases.map((f) => f.set))];
  const sets = {};
  for (const id of idsSets) {
    if (!bib.sets[id]) throw new Error(`El guion usa el set "${id}", que no está en assets/3d/sets`);
    sets[id] = bib.sets[id];
  }
  const piezasGlb = Object.values(sets).flatMap((s) => s.piezas.map((p) => p.pieza)).filter((p) => !p.startsWith("propias/"));
  await copiar3d([
    "animaciones/animaciones.glb",
    ...Object.values(reparto).flatMap((r) => [r.cuerpo.archivo, r.pelo, r.barba].filter(Boolean)),
    ...piezasGlb.map((p) => `piezas/${p}.glb`),
  ]);

  let musica = null;
  if (guion.musica) {
    try {
      const catalogo = await leerJSON(CATALOGO_MUSICA, []);
      const pista = catalogo.find((m) => m.id === guion.musica);
      if (!pista) throw new Error("no está en el catálogo");
      musica = { id: guion.musica, archivo: await prepararMusica(guion.musica), volumen: VOLUMEN_MUSICA, ...colocarMusica(pista, tiempos.lines.at(-1)?.end ?? 0) };
    } catch (e) {
      console.warn(`  sin música: no se pudo preparar "${guion.musica}" (${e.message})`);
    }
  }

  return {
    id: guion.id,
    titulo: guion.titulo,
    hook: tapar(quitarEtiquetas(guion.hook)),
    semilla: semillaDe(guion.id),
    calidad: calidadRender(),
    frases: guion.frases,
    reparto,
    sets,
    luces: Object.fromEntries(bib.luces.map((l) => [l.id, l])),
    animaciones: Object.fromEntries(bib.animaciones.map((a) => [a.id, a])),
    objetos: Object.fromEntries(bib.objetos.map((o) => [o.id, o])),
    direccion: (direccion ?? []).map((p) => (p.rotulo ? { ...p, rotulo: tapar(p.rotulo) } : p)),
    tiempos,
    musica,
    efectos: await prepararEfectos(),
  };
};
