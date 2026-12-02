// Efectos de sonido (assets/efectos/): biblioteca fija que se genera una sola vez con ElevenLabs
// (Sound Effects) a partir del prompt de cada efecto en el catálogo. Cada efecto se recorta para
// que empiece justo en el golpe (sin silencio delante) y se iguala de volumen; la plantilla los
// coloca en su momento (src/Sonidos.tsx) a su `volumen` del catálogo.
//
// Uso (gasta créditos de ElevenLabs; la clave necesita el permiso sound_generation):
//   node --env-file=.env scripts/efectos.mjs              genera los que falten
//   node --env-file=.env scripts/efectos.mjs bofetada     (re)genera esos aunque ya existan
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { existe, leerJSON } from "./lib/archivos.mjs";
import { exigir } from "./lib/config.mjs";
import { remotion } from "./lib/ffmpeg.mjs";
import { CATALOGO_EFECTOS, DIR_EFECTOS, RAIZ, esPrincipal } from "./lib/rutas.mjs";

/** Nivel máximo (dB RMS en ventanas de 50 ms) al que se iguala cada efecto, y su pico máximo. */
export const NIVEL_EFECTO = -14;
const PICO = -1;
/** Por debajo de esto (dBFS) se considera silencio al principio del efecto. */
const UMBRAL_SILENCIO = -40;
const HZ = 44100;

/** Muestras (mono, −1…1) de un archivo de audio. */
const muestras = (archivo) => {
  const wav = execFileSync(
    "npx",
    ["remotion", "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", archivo, "-vn", "-ac", "1", "-ar", String(HZ), "-f", "wav", "-c:a", "pcm_s16le", "-"],
    { cwd: RAIZ, maxBuffer: 1 << 28 },
  );
  const d = wav.indexOf("data") + 8;
  const x = new Int16Array(wav.buffer.slice(wav.byteOffset + d, wav.byteOffset + d + Math.floor((wav.length - d) / 2) * 2));
  return Float32Array.from(x, (v) => v / 32768);
};

const db = (v) => 20 * Math.log10(Math.max(v, 1e-9));

/** Dónde empieza a sonar (s), nivel máximo (dB RMS en 50 ms) y pico (dBFS). */
export const analizar = (x) => {
  const umbral = 10 ** (UMBRAL_SILENCIO / 20);
  let inicio = 0;
  while (inicio < x.length && Math.abs(x[inicio]) < umbral) inicio++;
  const n = Math.round(HZ * 0.05);
  let maximo = 0;
  let pico = 0;
  for (let i = inicio; i < x.length; i += Math.round(n / 2)) {
    let e = 0;
    const fin = Math.min(x.length, i + n);
    for (let j = i; j < fin; j++) {
      e += x[j] * x[j];
      pico = Math.max(pico, Math.abs(x[j]));
    }
    maximo = Math.max(maximo, Math.sqrt(e / Math.max(1, fin - i)));
  }
  // Unos milisegundos antes de que suene, para no comerse el ataque.
  return { inicio: Math.max(0, inicio / HZ - 0.01), nivel: db(maximo), pico: db(pico) };
};

/** Recorta el silencio del principio e iguala el volumen. Devuelve lo que ha medido. */
export const prepararEfecto = (entrada, destino) => {
  const a = analizar(muestras(entrada));
  const ganancia = Math.min(NIVEL_EFECTO - a.nivel, PICO - a.pico);
  remotion("ffmpeg", [
    "-y", "-loglevel", "error",
    "-i", entrada,
    "-af", `atrim=start=${a.inicio.toFixed(3)},volume=${ganancia.toFixed(2)}dB,aresample=${HZ}`,
    "-map_metadata", "-1", "-vn", "-ac", "1",
    "-c:a", "libmp3lame", "-b:a", "160k",
    destino,
  ]);
  return { ...a, ganancia };
};

/** Pide el efecto a ElevenLabs (Sound Effects). Devuelve el mp3 tal cual. */
export const generarEfecto = async (efecto, apiKey) => {
  const res = await fetch("https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128", {
    method: "POST",
    headers: { "xi-api-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify({ text: efecto.prompt, duration_seconds: efecto.duracion, prompt_influence: 0.6 }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`ElevenLabs respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return Buffer.from(await res.arrayBuffer());
};

export const cargarEfectos = () => leerJSON(CATALOGO_EFECTOS, []);

if (esPrincipal(import.meta)) {
  const apiKey = exigir("ELEVENLABS_API_KEY");
  const catalogo = await cargarEfectos();
  const pedidos = process.argv.slice(2);
  const desconocidos = pedidos.filter((id) => !catalogo.some((e) => e.id === id));
  if (desconocidos.length) throw new Error(`No están en el catálogo: ${desconocidos.join(", ")}`);
  await fs.mkdir(DIR_EFECTOS, { recursive: true });
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "efectos-"));
  for (const e of catalogo) {
    const destino = path.join(DIR_EFECTOS, `${e.id}.mp3`);
    if (pedidos.length ? !pedidos.includes(e.id) : await existe(destino)) continue;
    const bruto = path.join(tmp, `${e.id}.mp3`);
    await fs.writeFile(bruto, await generarEfecto(e, apiKey));
    const m = prepararEfecto(bruto, destino);
    console.log(`${e.id}: recortado ${m.inicio.toFixed(2)} s, nivel ${m.nivel.toFixed(1)} dB, ganancia ${m.ganancia.toFixed(1)} dB`);
  }
  await fs.rm(tmp, { recursive: true, force: true });
}
