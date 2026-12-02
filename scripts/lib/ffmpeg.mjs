// ffmpeg y ffprobe que trae Remotion (npx remotion ffmpeg / ffprobe): no hace falta instalarlos,
// ni en local ni en GitHub Actions. Es una compilación reducida, pero tiene loudnorm y volume.
import { execFileSync, spawnSync } from "node:child_process";
import { RAIZ } from "./rutas.mjs";

/** Ejecuta ffmpeg o ffprobe y devuelve su salida estándar. */
export const remotion = (herramienta, args) =>
  execFileSync("npx", ["remotion", herramienta, "-hide_banner", ...args], {
    cwd: RAIZ,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1 << 26,
  });

/** Ejecuta ffmpeg y devuelve lo que escribe en stderr (ahí van las medidas de loudnorm). */
const ffmpegStderr = (args) => {
  const r = spawnSync("npx", ["remotion", "ffmpeg", "-hide_banner", "-nostats", ...args], { cwd: RAIZ, encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`ffmpeg falló: ${(r.stderr ?? r.error?.message ?? "").slice(-400)}`);
  return r.stderr;
};

/**
 * Mide el volumen del audio con loudnorm (primera pasada). Devuelve sus medidas como texto:
 * input_i (LUFS integrados), input_tp (pico real), input_lra, input_thresh y target_offset.
 * `segundos` limita la medida al principio del archivo.
 */
export const medirVolumen = (archivo, { lufs, pico, lra, segundos } = {}) => {
  const salida = ffmpegStderr([
    ...(segundos ? ["-t", String(segundos)] : []),
    "-i", archivo, "-vn",
    "-af", `loudnorm=I=${lufs}:TP=${pico}:LRA=${lra}:print_format=json`,
    "-f", "null", "-",
  ]);
  return JSON.parse(salida.slice(salida.lastIndexOf("{"), salida.lastIndexOf("}") + 1));
};

/** Filtro loudnorm de la segunda pasada, con las medidas de la primera. */
export const filtroVolumen = (m, { lufs, pico, lra }) =>
  `loudnorm=I=${lufs}:TP=${pico}:LRA=${lra}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;

export const duracion = (archivo) =>
  Number(remotion("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", archivo]).trim());
