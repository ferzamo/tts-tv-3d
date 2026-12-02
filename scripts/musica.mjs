// Prepara una pista de música de fondo para assets/musica/: se queda con los primeros
// DURACION_MAX segundos (con fundido de salida si recorta), iguala el volumen a VOLUMEN_LUFS
// para que todas suenen igual de fuerte y la guarda en mp3. Si no la recorta y tiene final
// propio, dice dónde empieza (su "ending"). No toca el catálogo: la pista hay que añadirla a
// mano a assets/musica/catalogo.json con su ambiente, descripción y, si lo tiene, su "ending".
//
// Uso: node scripts/musica.mjs <entrada.mp3> <id> [<entrada.mp3> <id>…]
// Usa el ffmpeg que trae Remotion (npx remotion ffmpeg), así que no hace falta instalarlo.
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { duracion, filtroVolumen, medirVolumen, remotion } from "./lib/ffmpeg.mjs";
import { DIR_MUSICA, RAIZ, esPrincipal } from "./lib/rutas.mjs";

/** Ningún vídeo pasa de ~100 s; si alguno dura más, la plantilla repite la pista. */
export const DURACION_MAX = 110;
/** Volumen al que se igualan las pistas; la plantilla lo baja después bajo las voces. */
export const VOLUMEN_LUFS = -20;
const FUNDIDO = 3;
const ID = /^[a-z0-9][a-z0-9-]{0,60}$/;

const OBJETIVO = { lufs: VOLUMEN_LUFS, pico: -1.5, lra: 20 };
const medir = (archivo) => medirVolumen(archivo, { ...OBJETIVO, segundos: DURACION_MAX });

const VENTANA = 0.5;

/** Nivel (dB RMS) de la pista en ventanas de VENTANA segundos. */
const niveles = (archivo) => {
  const wav = execFileSync(
    "npx",
    ["remotion", "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", archivo, "-vn", "-map_metadata", "-1", "-fflags", "+bitexact", "-ac", "1", "-ar", "8000", "-f", "wav", "-c:a", "pcm_s16le", "-"],
    { cwd: RAIZ, maxBuffer: 1 << 28 },
  );
  const d = wav.indexOf("data") + 8;
  const x = new Int16Array(wav.buffer.slice(wav.byteOffset + d, wav.byteOffset + d + Math.floor((wav.length - d) / 2) * 2));
  const n = 8000 * VENTANA;
  const r = [];
  for (let i = 0; i + n <= x.length; i += n) {
    let e = 0;
    for (let j = i; j < i + n; j++) e += (x[j] / 32768) ** 2;
    r.push(10 * Math.log10(e / n + 1e-12));
  }
  return r;
};

/**
 * Si la pista tiene final propio (se va apagando antes de que acabe el archivo), el segundo en
 * que empieza ese final: el último momento que todavía suena fuerte (como mucho 6 dB por debajo
 * de su nivel típico); después solo queda la cola. null si suena fuerte hasta el final.
 * Va en el catálogo como "ending": la plantilla lo coloca donde acaba la última frase, para que
 * la cola suene bajo el "Continuará…".
 */
export const finalPropio = (archivo) => {
  const n = niveles(archivo);
  const tipico = [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)];
  let i = n.length - 1;
  while (i > 0 && n[i] < tipico - 6) i--;
  const ending = (i + 1) * VENTANA;
  return n.length * VENTANA - ending >= 1.5 ? ending : null;
};

export const prepararPista = async (entrada, id) => {
  if (!ID.test(id)) throw new Error(`id no válido: "${id}" (minúsculas, números y guiones)`);
  const destino = path.join(DIR_MUSICA, `${id}.mp3`);
  await fs.mkdir(DIR_MUSICA, { recursive: true });
  const original = duracion(entrada);
  const m = medir(entrada);
  const filtros = [
    filtroVolumen(m, OBJETIVO),
    "aresample=44100",
  ];
  if (original > DURACION_MAX) {
    const desde = DURACION_MAX - FUNDIDO;
    filtros.push(`volume='if(gt(t,${desde}),max(0,(${DURACION_MAX}-t)/${FUNDIDO}),1)':eval=frame`);
  }
  remotion("ffmpeg", [
    "-y", "-loglevel", "error",
    "-t", String(DURACION_MAX), "-i", entrada,
    "-af", filtros.join(","),
    "-map_metadata", "-1", "-vn",
    "-c:a", "libmp3lame", "-b:a", "128k", "-ar", "44100",
    destino,
  ]);
  const final = medir(destino);
  const total = duracion(destino);
  const recortada = original > DURACION_MAX;
  return { id, destino, duracion: Math.round(total), recortada, ending: recortada ? null : finalPropio(destino), lufs: Number(final.input_i) };
};

if (esPrincipal(import.meta)) {
  const args = process.argv.slice(2);
  if (!args.length || args.length % 2) {
    console.error("Uso: node scripts/musica.mjs <entrada.mp3> <id> [<entrada.mp3> <id>…]");
    process.exit(1);
  }
  for (let i = 0; i < args.length; i += 2) {
    const r = await prepararPista(args[i], args[i + 1]);
    console.log(`${r.id}: ${r.duracion} s${r.recortada ? " (recortada)" : ""}, ${r.lufs} LUFS → ${path.relative(RAIZ, r.destino)}`);
    if (r.ending) console.log(`  tiene final propio, que empieza a los ${r.ending} s → pon "ending": ${r.ending} en su entrada del catálogo`);
  }
  console.log("Añade las pistas nuevas a assets/musica/catalogo.json con su ambiente y descripción.");
}
