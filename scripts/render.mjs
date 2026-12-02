// Remotion → salida/video.mp4 (y fotogramas sueltos para revisar planos).
//
// Uso: npm run render                         renderiza salida/props.json (lo deja scripts/voz.mjs)
//      npm run render -- --fotogramas 0,120   solo esos fotogramas, en salida/revision/
//      npm run render -- --planos             un fotograma de cada plano (a mitad), en salida/revision/
//                         --escala 1          a tamaño real (por defecto, a la mitad)
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { existe, leerJSON } from "./lib/archivos.mjs";
import { filtroVolumen, medirVolumen, remotion } from "./lib/ffmpeg.mjs";
import { DIR_REVISION, DIR_SALIDA, ENTRADA_REMOTION, PROPS, VIDEO, esPrincipal } from "./lib/rutas.mjs";

/**
 * Empaqueta el proyecto de Remotion. La carpeta pública es salida/, así que el
 * audio tiene que estar generado antes de llamar a esto (se copia al empaquetar).
 */
export const empaquetar = async () => {
  await fs.mkdir(DIR_SALIDA, { recursive: true });
  // No copiar el vídeo anterior dentro del paquete.
  await fs.rm(VIDEO, { force: true });
  await ensureBrowser();
  return bundle({ entryPoint: ENTRADA_REMOTION, publicDir: DIR_SALIDA });
};

/**
 * Volumen final de cada vídeo: −14 LUFS, el habitual en redes sociales (las voces de ElevenLabs
 * salen a unos −20, que en el móvil se oye bajo). Pico objetivo −2 dBTP: al codificar en AAC
 * sube hasta ~−1, sin llegar a saturar.
 */
export const VOLUMEN_VIDEO = { lufs: -14, pico: -2, lra: 11 };

/**
 * Iguala el volumen de todo el audio del vídeo (voces y música a la vez, sin cambiar la mezcla)
 * con loudnorm en dos pasadas. La imagen se copia sin volver a codificarla.
 */
export const normalizarVolumen = async (archivo) => {
  const m = medirVolumen(archivo, VOLUMEN_VIDEO);
  const temporal = archivo.replace(/\.mp4$/, ".volumen.mp4");
  remotion("ffmpeg", [
    "-y", "-loglevel", "error",
    "-i", archivo,
    "-map", "0:v:0", "-map", "0:a:0",
    "-c:v", "copy",
    "-af", `${filtroVolumen(m, VOLUMEN_VIDEO)},aresample=48000`,
    "-c:a", "aac", "-b:a", "192k",
    "-movflags", "+faststart",
    temporal,
  ]);
  await fs.rename(temporal, archivo);
  const final = medirVolumen(archivo, VOLUMEN_VIDEO);
  return { antes: Number(m.input_i), despues: Number(final.input_i), pico: Number(final.input_tp) };
};

/**
 * Fotogramas a la vez. El 3D carga la GPU (o la CPU en Actions): más de 3-4 pestañas a la vez no
 * renderiza más rápido y puede quedarse sin memoria. CONCURRENCIA_RENDER lo cambia.
 */
const concurrencia = () => {
  const v = Number(process.env.CONCURRENCIA_RENDER);
  if (Number.isInteger(v) && v > 0) return v;
  return Math.max(1, Math.min(4, Math.floor((os.availableParallelism?.() ?? os.cpus().length) / 2)));
};

/**
 * OpenGL de Chrome para el render. En un Mac, "angle" usa la GPU y renderiza mucho más rápido que
 * el swangle por software de los runners de Actions (lo de por defecto). REMOTION_GL lo cambia
 * (angle, swangle, egl, swiftshader, vulkan, angle-egl).
 */
export const glRender = (plataforma = process.platform, valor = process.env.REMOTION_GL) =>
  valor?.trim() || (plataforma === "darwin" ? "angle" : null);

const opcionesChromium = () => {
  const gl = glRender();
  return gl ? { gl } : {};
};

/** MB a los que apunta el vídeo como mucho (Telegram admite 50). */
export const MB_OBJETIVO = 45;
/** Bitrate máximo de vídeo (kbps) para no pasar de MB_OBJETIVO, descontando el audio (192k). */
export const tasaMaxima = (duracion) => Math.max(1500, Math.min(8000, Math.floor((MB_OBJETIVO * 8 * 1024) / Math.max(1, duracion) - 200)));

export const renderizarVideo = async ({ datos, serveUrl, salida = VIDEO }) => {
  const url = serveUrl ?? (await empaquetar());
  const inputProps = { datos };
  const composition = await selectComposition({ serveUrl: url, id: "Video3D", inputProps, chromiumOptions: opcionesChromium(), timeoutInMilliseconds: 120_000 });
  let ultimo = -1;
  await renderMedia({
    composition,
    serveUrl: url,
    codec: "h264",
    crf: 20,
    // Tope de bitrate para que el vídeo quepa en Telegram (50 MB) con margen.
    encodingMaxRate: `${tasaMaxima(datos.tiempos.duration)}k`,
    encodingBufferSize: `${2 * tasaMaxima(datos.tiempos.duration)}k`,
    imageFormat: "jpeg",
    jpegQuality: 90,
    audioBitrate: "192k",
    outputLocation: salida,
    inputProps,
    concurrency: concurrencia(),
    chromiumOptions: opcionesChromium(),
    timeoutInMilliseconds: 180_000,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== ultimo) {
        ultimo = pct;
        console.log(`  render ${pct} %`);
      }
    },
  });
  const v = await normalizarVolumen(salida);
  console.log(`  volumen: ${v.antes} → ${v.despues} LUFS (pico ${v.pico} dBTP)`);
  return { salida, duracion: composition.durationInFrames / composition.fps };
};

/** Renderiza fotogramas sueltos de una composición (Video3D o Galeria) en JPEG. */
export const renderizarFotogramas = async ({ serveUrl, id = "Video3D", inputProps, frames, dir, escala = 0.5 }) => {
  const url = serveUrl ?? (await empaquetar());
  const composition = await selectComposition({ serveUrl: url, id, inputProps, chromiumOptions: opcionesChromium(), timeoutInMilliseconds: 120_000 });
  await fs.mkdir(dir, { recursive: true });
  const salidas = [];
  for (const frame of frames) {
    const output = path.join(dir, `f${String(frame).padStart(5, "0")}.jpg`);
    await renderStill({ composition, serveUrl: url, output, inputProps, scale: escala, frame, imageFormat: "jpeg", jpegQuality: 85, chromiumOptions: opcionesChromium(), timeoutInMilliseconds: 120_000 });
    salidas.push(output);
  }
  return salidas;
};

const argumento = (nombre) => {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

if (esPrincipal(import.meta)) {
  if (!(await existe(PROPS))) {
    console.error("No hay salida/props.json: ejecuta antes `node --env-file=.env scripts/voz.mjs --video <id>`.");
    process.exit(1);
  }
  const datos = await leerJSON(PROPS);
  const simulado = datos.tiempos.simulado ? " (tiempos simulados, sin audio)" : "";
  if (argumento("--fotogramas") || process.argv.includes("--planos")) {
    let frames = (argumento("--fotogramas") ?? "").split(",").filter(Boolean).map(Number);
    if (process.argv.includes("--planos")) {
      // Un fotograma por frase, a mitad de lo que se oye.
      const fps = datos.tiempos.fps;
      frames = datos.tiempos.lines.map((l) => Math.round(((l.start + l.end) / 2) * fps));
    }
    const t0 = Date.now();
    const escala = Number(argumento("--escala") ?? 0.5);
    const salidas = await renderizarFotogramas({ inputProps: { datos }, frames, dir: DIR_REVISION, escala });
    console.log(`${salidas.length} fotogramas en ${path.relative(process.cwd(), DIR_REVISION)} (${((Date.now() - t0) / 1000).toFixed(1)} s)${simulado}`);
  } else {
    console.log(`Renderizando «${datos.titulo}»${simulado}…`);
    const t0 = Date.now();
    const { salida, duracion } = await renderizarVideo({ datos });
    console.log(`Vídeo listo: ${path.relative(process.cwd(), salida)} (${duracion.toFixed(1)} s de vídeo en ${((Date.now() - t0) / 60000).toFixed(1)} min)`);
  }
}
