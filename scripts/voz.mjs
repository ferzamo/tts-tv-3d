// ElevenLabs → salida/audio/*.mp3 + salida/tiempos.json + salida/props.json
//
// Uso en local (gasta créditos de ElevenLabs salvo lo que ya esté en .cache/elevenlabs):
//   node --env-file=.env scripts/voz.mjs --video <id>
//   node scripts/voz.mjs --video <id> --simulado     tiempos inventados, sin audio ni gasto
import fs from "node:fs/promises";
import path from "node:path";
import { enParalelo, escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { configElevenLabs } from "./lib/config.mjs";
import { duracionMp3, hablar } from "./lib/elevenlabs.mjs";
import { admiteEtiquetas, quitarEtiquetas } from "./lib/etiquetas.mjs";
import { contarPalabras, lineasDeGuion } from "./lib/guion.mjs";
import { construirProps } from "./lib/props.mjs";
import { DIR_AUDIO, PROPS, RAIZ, TIEMPOS, ULTIMO, dirVideo, esPrincipal, rutaGuion } from "./lib/rutas.mjs";
import { montarTiempos, palabrasDesdeAlineacion, tiemposSimulados } from "./lib/tiempos.mjs";
import { narradorDe } from "./lib/voces.mjs";

/**
 * Genera el audio del vídeo (una llamada por frase, con las vecinas como contexto para que la
 * entonación siga) y su línea de tiempo.
 */
export const generarAudio = async ({ guion, cache = true }) => {
  const { apiKey, modelo } = configElevenLabs();
  const voiceId = await narradorDe(guion);
  const lineas = lineasDeGuion(guion);
  await fs.rm(DIR_AUDIO, { recursive: true, force: true });
  await fs.mkdir(DIR_AUDIO, { recursive: true });

  let nuevas = 0;
  const items = await enParalelo(lineas, 2, async (l, i) => {
    const r = await hablar({
      apiKey,
      modelo,
      voiceId,
      texto: admiteEtiquetas(modelo) ? l.text.trim() : quitarEtiquetas(l.text),
      anterior: lineas[i - 1] ? quitarEtiquetas(lineas[i - 1].text) : undefined,
      siguiente: lineas[i + 1] ? quitarEtiquetas(lineas[i + 1].text) : undefined,
      cache,
    });
    if (!r.cacheado) nuevas++;
    const file = `frase-${String(i).padStart(3, "0")}.mp3`;
    await fs.writeFile(path.join(DIR_AUDIO, file), r.audio);
    return { ...l, file, duracion: duracionMp3(r.audio), words: palabrasDesdeAlineacion(r.alignment) };
  });

  const tiempos = montarTiempos(items);
  const caracteres = lineas.reduce((n, l) => n + l.text.length, 0);
  console.log(`  audio: ${lineas.length} frases (${nuevas} nuevas, ~${caracteres} caracteres), ${contarPalabras(guion)} palabras, ${tiempos.duration.toFixed(1)} s`);
  return tiempos;
};

/** Audio (o tiempos simulados) + props del vídeo, listos para el studio o el render. */
export const prepararVideo = async (id, { simulado = false, cache = true } = {}) => {
  const guion = await leerJSON(rutaGuion(id));
  const rutaDireccion = path.join(dirVideo(id), "direccion.json");
  const direccion = (await existe(rutaDireccion)) ? await leerJSON(rutaDireccion) : [];
  const tiempos = simulado ? tiemposSimulados(guion) : await generarAudio({ guion, cache });
  if (simulado) await fs.rm(DIR_AUDIO, { recursive: true, force: true });
  await escribirJSON(TIEMPOS, tiempos);
  await escribirJSON(ULTIMO, { video: id, dir: path.relative(RAIZ, dirVideo(id)) });
  const props = await construirProps({ guion, direccion, tiempos });
  await escribirJSON(PROPS, props);
  return props;
};

const argumento = (nombre) => {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

if (esPrincipal(import.meta)) {
  const id = argumento("--video");
  if (!id) {
    console.error("Uso: node --env-file=.env scripts/voz.mjs --video <id> [--simulado] [--sin-cache]");
    process.exit(1);
  }
  const props = await prepararVideo(id, { simulado: process.argv.includes("--simulado"), cache: !process.argv.includes("--sin-cache") });
  console.log(`Listo (${props.tiempos.duration.toFixed(1)} s${props.tiempos.simulado ? ", tiempos simulados" : ""}). Previsualiza con \`npm run studio\` o renderiza con \`npm run render\`.`);
}
