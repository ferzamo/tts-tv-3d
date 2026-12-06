// Efectos de sonido sintetizados por código (licencia «propio»): pedos, el «ding» del ascensor,
// un disco rayado, grillos… Se generan en assets/efectos/<id>.mp3 y se apuntan en su catálogo.
// Sirven mientras la clave de ElevenLabs no tenga permiso de sound_generation; con permiso,
// scripts/efectos.mjs puede rehacer cualquiera desde su `prompt` (y entonces deja de ser propio).
//
// Uso: node scripts/efectos-propios.mjs [id…]   (sin ids, todos)
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { escribirJSON, leerJSON } from "./lib/archivos.mjs";
import { CATALOGO_EFECTOS, DIR_EFECTOS, RAIZ, esPrincipal } from "./lib/rutas.mjs";

const SR = 44100;

// ───────────── Utilidades ─────────────

/** Azar con semilla (mulberry32): el mismo efecto sale siempre igual. */
const azar = (semilla) => {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const muestras = (segundos) => new Float32Array(Math.round(segundos * SR));

const ruido = (n, semilla) => {
  const r = azar(semilla);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = r() * 2 - 1;
  return x;
};

/** Filtro biquad (RBJ) con la frecuencia que puede cambiar en cada muestra: f(i) → Hz. */
const biquad = (x, tipo, frecuencia, q = 0.707) => {
  const y = new Float32Array(x.length);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const f = Math.min(SR * 0.45, Math.max(10, typeof frecuencia === "function" ? frecuencia(i / SR) : frecuencia));
    const w = (2 * Math.PI * f) / SR;
    const cos = Math.cos(w);
    const alfa = Math.sin(w) / (2 * q);
    let b0, b1, b2;
    if (tipo === "paso-bajo") [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
    else if (tipo === "paso-alto") [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
    else [b0, b1, b2] = [alfa, 0, -alfa]; // paso-banda
    const a0 = 1 + alfa;
    const a1 = -2 * cos;
    const a2 = 1 - alfa;
    const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
};

/** Oscilador con frecuencia variable: f(t) → Hz; forma: seno, sierra o pulso. */
const oscilador = (n, f, forma = "seno", ancho = 0.5) => {
  const x = new Float32Array(n);
  let fase = 0;
  for (let i = 0; i < n; i++) {
    fase = (fase + f(i / SR) / SR) % 1;
    x[i] = forma === "seno" ? Math.sin(2 * Math.PI * fase) : forma === "sierra" ? 2 * fase - 1 : fase < ancho ? 1 : -1;
  }
  return x;
};

const envolvente = (x, fn) => {
  for (let i = 0; i < x.length; i++) x[i] *= fn(i / SR);
  return x;
};

const mezclar = (largo, ...pistas) => {
  const y = new Float32Array(largo);
  for (const [x, g = 1, desde = 0] of pistas) {
    const d = Math.round(desde * SR);
    for (let i = 0; i < x.length && i + d < largo; i++) y[i + d] += x[i] * g;
  }
  return y;
};

/** Eco corto de habitación (unas copias retrasadas y apagadas). */
const sala = (x, cantidad = 0.25) => {
  const y = Float32Array.from(x);
  for (const [ms, g] of [
    [23, 0.6],
    [41, 0.45],
    [67, 0.32],
    [97, 0.22],
    [139, 0.14],
  ]) {
    const d = Math.round((ms / 1000) * SR);
    for (let i = d; i < y.length; i++) y[i] += x[i - d] * g * cantidad;
  }
  return y;
};

const ataqueCaida = (ataque, caida) => (t) => (t < ataque ? t / ataque : Math.exp(-(t - ataque) / caida));
const suave = (x) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

// ───────────── Efectos ─────────────

/**
 * Pedo: un tren de pulsos de periodo irregular (el «brrr»), con aleteo de volumen, filtrado
 * grave y una resonancia; al final, un soplido. `notas`: [segundo, Hz] por los que pasa el tono.
 */
const pedo = ({ duracion, notas, semilla, aleteo = 28, cola = 0.12 }) => {
  const n = Math.round(duracion * SR);
  const r = azar(semilla);
  const tono = (t) => {
    for (let k = 1; k < notas.length; k++) {
      if (t <= notas[k][0]) {
        const [t0, f0] = notas[k - 1];
        const [t1, f1] = notas[k];
        return f0 + (f1 - f0) * suave((t - t0) / (t1 - t0));
      }
    }
    return notas[notas.length - 1][1];
  };
  const pulsos = new Float32Array(n);
  let fase = 0;
  let jitter = 1;
  for (let i = 0; i < n; i++) {
    const anterior = fase;
    fase += (tono(i / SR) * jitter) / SR;
    if (Math.floor(fase) !== Math.floor(anterior)) jitter = 0.82 + r() * 0.36;
    const f = fase % 1;
    pulsos[i] = f < 0.28 ? Math.sin((f / 0.28) * Math.PI) : -0.18;
  }
  const grave = biquad(pulsos, "paso-bajo", 650, 0.9);
  const cuerpo = biquad(pulsos, "paso-banda", 210, 3.5);
  const ra = azar(semilla + 7);
  let aleteoFase = 0;
  const mezcla = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    aleteoFase += (aleteo * (0.85 + 0.3 * ra())) / SR;
    const a = 0.72 + 0.28 * Math.sin(2 * Math.PI * aleteoFase);
    const env = Math.min(1, t / 0.025) * Math.min(1, (duracion - cola - t) / 0.06 + 0.0001);
    mezcla[i] = (grave[i] * 0.9 + cuerpo[i] * 0.55) * a * Math.max(0, env);
  }
  const soplo = envolvente(biquad(ruido(Math.round((cola + 0.1) * SR), semilla + 3), "paso-banda", 900, 0.8), ataqueCaida(0.01, cola / 2.5));
  return sala(mezclar(n + Math.round(0.15 * SR), [mezcla, 1], [soplo, 0.35, duracion - cola - 0.02]), 0.18);
};

const EFECTOS = {
  "pedo-corto": {
    descripcion: "Pedo corto y seco, de los que se oyen en un sitio cerrado.",
    prompt: "A short loud fart sound, comedic, dry, close mic, no voice",
    volumen: 0.6,
    generar: () => pedo({ duracion: 0.75, notas: [[0, 118], [0.25, 104], [0.55, 92], [0.75, 120]], semilla: 11 }),
  },
  "pedo-largo": {
    descripcion: "Pedo largo que sube y baja de tono, de comedia.",
    prompt: "A long comedic fart that changes pitch up and down, wet and squeaky at the end, no voice",
    volumen: 0.6,
    generar: () => pedo({ duracion: 1.8, notas: [[0, 90], [0.5, 120], [0.9, 85], [1.4, 140], [1.8, 170]], semilla: 23, aleteo: 22, cola: 0.18 }),
  },
  "disco-rayado": {
    descripcion: "Disco rayado (scratch de vinilo): la música se corta en seco.",
    prompt: "Vinyl record scratch, quick back and forth, comedic stop, no music, no voice",
    volumen: 0.45,
    generar: () => {
      const n = Math.round(0.55 * SR);
      const barrido = (t) => (t < 0.14 ? 300 + 2600 * suave(t / 0.14) : t < 0.32 ? 2900 - 2500 * suave((t - 0.14) / 0.18) : 400 + 1500 * suave((t - 0.32) / 0.1));
      const roce = envolvente(biquad(ruido(n, 5), "paso-banda", barrido, 2.2), (t) => Math.min(1, t / 0.01) * (t < 0.45 ? 1 : Math.max(0, 1 - (t - 0.45) / 0.08)));
      const tono = envolvente(oscilador(n, (t) => barrido(t) / 5, "sierra"), (t) => 0.5 * Math.min(1, t / 0.01) * Math.max(0, 1 - t / 0.5));
      return mezclar(n, [roce, 1.4], [biquad(tono, "paso-bajo", 2500), 0.5]);
    },
  },
  olfateo: {
    descripcion: "Tres aspiraciones cortas por la nariz: alguien olfatea el aire.",
    prompt: "A person sniffing the air three times through the nose, close mic, no voice",
    volumen: 0.5,
    generar: () => {
      const n = Math.round(1.0 * SR);
      const pistas = [0, 0.26, 0.5].map((t0, k) => [
        envolvente(biquad(ruido(Math.round(0.17 * SR), 40 + k), "paso-banda", (t) => 2200 + 2600 * t / 0.17, 1.3), (t) => Math.sin(Math.PI * Math.min(1, t / 0.17)) ** 1.5),
        k === 2 ? 1.1 : 0.85,
        t0,
      ]);
      return sala(mezclar(n, ...pistas), 0.12);
    },
  },
  grillos: {
    descripcion: "Grillos en silencio: el momento incómodo.",
    prompt: "Crickets chirping in an awkward silence at night, no other sounds",
    volumen: 0.35,
    generar: () => {
      const dur = 3.2;
      const n = Math.round(dur * SR);
      const grillo = (f, periodo, desfase, semilla) => {
        const r = azar(semilla);
        const portadora = oscilador(n, () => f);
        const golpes = new Float32Array(n);
        for (let c = desfase; c < dur - 0.2; c += periodo * (0.9 + 0.2 * r())) {
          for (let p = 0; p < 4; p++) {
            const t0 = c + p * 0.034;
            for (let i = Math.round(t0 * SR); i < Math.round((t0 + 0.022) * SR) && i < n; i++) golpes[i] = Math.sin((Math.PI * (i / SR - t0)) / 0.022);
          }
        }
        return portadora.map((v, i) => v * golpes[i]);
      };
      const viento = envolvente(biquad(ruido(n, 9), "paso-bajo", 500), () => 0.06);
      const y = mezclar(n, [grillo(4650, 0.52, 0.1, 1), 0.5], [grillo(4380, 0.61, 0.33, 2), 0.32], [viento, 1]);
      return sala(envolvente(y, (t) => Math.min(1, t / 0.3) * Math.min(1, (dur - t) / 0.5)), 0.3);
    },
  },
  movil: {
    descripcion: "Mensaje enviado: un «fiuu» que sube y un toque corto.",
    prompt: "Smartphone message sent sound: short upward whoosh and a soft pop, no voice",
    volumen: 0.4,
    generar: () => {
      const n = Math.round(0.6 * SR);
      const fiu = envolvente(biquad(ruido(Math.round(0.28 * SR), 31), "paso-banda", (t) => 600 + 4200 * (t / 0.28) ** 1.6, 3), (t) => Math.sin(Math.PI * Math.min(1, t / 0.28)));
      const pop = envolvente(oscilador(Math.round(0.25 * SR), (t) => 1250 - 500 * Math.min(1, t / 0.05)), ataqueCaida(0.003, 0.05));
      return mezclar(n, [fiu, 0.9], [pop, 0.7, 0.24]);
    },
  },
  impacto: {
    descripcion: "Golpe de efecto corto y grave: el gancho del principio y los golpes de zoom.",
    prompt: "Short dramatic cinematic impact hit, deep boom with a quick whoosh into it, punchy, no music, no voice",
    volumen: 0.4,
    generar: () => {
      const n = Math.round(1.3 * SR);
      const boom = envolvente(oscilador(n, (t) => 38 + 70 * Math.exp(-t / 0.08)), ataqueCaida(0.004, 0.38));
      const golpe = envolvente(biquad(ruido(Math.round(0.25 * SR), 3), "paso-bajo", 2600), ataqueCaida(0.002, 0.035));
      const cola = envolvente(biquad(ruido(n, 4), "paso-bajo", 380), ataqueCaida(0.005, 0.3));
      return sala(mezclar(n, [boom, 1], [golpe, 0.7], [cola, 0.5]), 0.25);
    },
  },
  barrido: {
    descripcion: "Barrido de aire para los cambios de sitio.",
    prompt: "Fast whoosh swish transition, clean air swipe, short",
    volumen: 0.3,
    generar: () => {
      const d = 0.6;
      return envolvente(biquad(ruido(Math.round(d * SR), 8), "paso-banda", (t) => 350 + 3000 * Math.sin(Math.PI * Math.min(1, t / d)) ** 2, 1.4), (t) => Math.sin(Math.PI * Math.min(1, t / d)) ** 2);
    },
  },
  "ascensor-ding": {
    descripcion: "El «ding» del ascensor al llegar a la planta.",
    prompt: "Elevator arrival ding, single clear bell chime, no voice",
    volumen: 0.4,
    generar: () => {
      const n = Math.round(1.8 * SR);
      const f = 880;
      const parciales = [
        [1, 1, 0.75],
        [2, 0.28, 0.45],
        [2.76, 0.16, 0.3],
        [5.4, 0.06, 0.15],
      ];
      return sala(mezclar(n, ...parciales.map(([m, g, d]) => [envolvente(oscilador(n, () => f * m), ataqueCaida(0.003, d)), g])), 0.3);
    },
  },
  "puertas-ascensor": {
    descripcion: "Las puertas del ascensor deslizándose, con el golpe suave al final.",
    prompt: "Elevator doors sliding open, smooth mechanical whir and a soft thud at the end, no voice",
    volumen: 0.35,
    generar: () => {
      const d = 1.3;
      const n = Math.round(d * SR);
      const roce = envolvente(biquad(ruido(n, 12), "paso-bajo", 420), (t) => Math.sin(Math.PI * Math.min(1, t / 1.1)) * 0.9);
      const motor = envolvente(biquad(oscilador(n, () => 72, "sierra"), "paso-bajo", 300), (t) => 0.18 * Math.sin(Math.PI * Math.min(1, t / 1.1)));
      const tope = envolvente(oscilador(Math.round(0.2 * SR), (t) => 70 - 25 * t), ataqueCaida(0.003, 0.05));
      return sala(mezclar(n, [roce, 1], [motor, 1], [tope, 0.6, 1.08]), 0.2);
    },
  },
  caida: {
    descripcion: "Alguien que se cae al suelo: golpe sordo.",
    prompt: "A person falling onto the floor, heavy body thud, no voice",
    volumen: 0.5,
    generar: () => {
      const n = Math.round(0.8 * SR);
      const golpe = envolvente(oscilador(n, (t) => 45 + 40 * Math.exp(-t / 0.05)), ataqueCaida(0.003, 0.14));
      const ropa = envolvente(biquad(ruido(n, 21), "paso-bajo", 900), ataqueCaida(0.004, 0.08));
      return sala(mezclar(n, [golpe, 1], [ropa, 0.6]), 0.2);
    },
  },
  pitido: {
    descripcion: "Pitido de censura (1 kHz) que tapa una palabra. Lo pone solo el montaje sobre las palabras censuradas.",
    prompt: "TV censor bleep, pure 1 kHz sine tone, no voice",
    volumen: 0.2,
    soloMontaje: true,
    generar: () => {
      // Largo de sobra: el montaje lo corta al final de cada palabra.
      const d = 2;
      return envolvente(oscilador(Math.round(d * SR), () => 1000), (t) => Math.min(1, t / 0.005, (d - t) / 0.005));
    },
  },
  destello: {
    descripcion: "Destello brillante: un platillo al revés que acaba en chispa.",
    prompt: "Bright camera flash sparkle with a short reverse cymbal swell ending in a soft hit, no voice",
    volumen: 0.3,
    generar: () => {
      const n = Math.round(1.1 * SR);
      const platillo = envolvente(biquad(ruido(n, 17), "paso-alto", 4200), (t) => (t < 0.7 ? (t / 0.7) ** 3 : Math.exp(-(t - 0.7) / 0.08)));
      const chispa = mezclar(Math.round(0.4 * SR), [envolvente(oscilador(Math.round(0.4 * SR), () => 2637), ataqueCaida(0.002, 0.1)), 0.5], [envolvente(oscilador(Math.round(0.4 * SR), () => 3951), ataqueCaida(0.002, 0.07)), 0.35]);
      return mezclar(n, [platillo, 0.8], [chispa, 1, 0.7]);
    },
  },
};

/** Normaliza a −1 dBFS de pico, escribe un WAV de 16 bits y lo pasa a mp3 con el ffmpeg de Remotion. */
const guardar = async (id, x) => {
  let pico = 0;
  for (const v of x) pico = Math.max(pico, Math.abs(v));
  const g = pico > 0 ? 0.89 / pico : 1;
  const wav = Buffer.alloc(44 + x.length * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + x.length * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SR, 24);
  wav.writeUInt32LE(SR * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i] * g)) * 32767), 44 + i * 2);
  const tmp = path.join(os.tmpdir(), `efecto-${id}-${process.pid}.wav`);
  await fs.writeFile(tmp, wav);
  const destino = path.join(DIR_EFECTOS, `${id}.mp3`);
  execFileSync("npx", ["remotion", "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", tmp, "-c:a", "libmp3lame", "-b:a", "128k", destino], { cwd: RAIZ });
  await fs.rm(tmp, { force: true });
  return x.length / SR;
};

export const generarEfectosPropios = async (ids = Object.keys(EFECTOS)) => {
  await fs.mkdir(DIR_EFECTOS, { recursive: true });
  const catalogo = await leerJSON(CATALOGO_EFECTOS, []);
  for (const id of ids) {
    const e = EFECTOS[id];
    if (!e) throw new Error(`No sé sintetizar «${id}» (hay: ${Object.keys(EFECTOS).join(", ")})`);
    const duracion = await guardar(id, e.generar());
    const entrada = { id, description: e.descripcion, prompt: e.prompt, duracion: Math.round(duracion * 100) / 100, volumen: e.volumen, ...(e.soloMontaje ? { soloMontaje: true } : {}), licencia: "propio", fuente: "scripts/efectos-propios.mjs" };
    const i = catalogo.findIndex((c) => c.id === id);
    if (i >= 0) catalogo[i] = { ...catalogo[i], ...entrada };
    else catalogo.push(entrada);
    console.log(`  ${id}: ${duracion.toFixed(2)} s`);
  }
  await escribirJSON(CATALOGO_EFECTOS, catalogo);
};

if (esPrincipal(import.meta)) await generarEfectosPropios(process.argv.slice(2).length ? process.argv.slice(2) : undefined);
