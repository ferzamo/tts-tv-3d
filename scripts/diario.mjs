// Un día completo: historia en curso (o una nueva) → siguiente parte → audio → vídeo.
//
// No marca la parte como publicada: eso lo hace scripts/marcar-publicada.mjs en el
// workflow, después de subir el artefacto. Así, probarlo en local no avanza la historia.
//
// En local: npm run diario
import fs from "node:fs/promises";
import path from "node:path";
import { escribirJSON, leerJSON } from "./lib/archivos.mjs";
import { dolares, gasto } from "./lib/claude.mjs";
import { historiasEnCola } from "./lib/cola.mjs";
import { DURACION_MINIMA, PALABRAS_MIN, PALABRAS_POR_SEGUNDO, contarPalabras } from "./lib/guion.mjs";
import { construirProps } from "./lib/props.mjs";
import {
  cerrarTerminadas,
  guardarRegistro,
  historiasEnCurso,
  leerRegistro,
  planificar,
  siguienteParte,
} from "./lib/registro.mjs";
import { DESCRIPCION, ESTADO, PROPS, VIDEO, dirHistoria, esPrincipal } from "./lib/rutas.mjs";
import { generarAssets } from "./assets.mjs";
import { dirigirParte } from "./direccion.mjs";
import { alargarParte, guardarHistoria, inventarHistoria } from "./historia.mjs";
import { renderizarVideo } from "./render.mjs";
import { generarAudio } from "./voz.mjs";

const INTENTOS_ALARGAR = 2;

const leerHistoria = (id) => leerJSON(path.join(dirHistoria(id), "historia.json"));

/**
 * La historia del vídeo de hoy: los vídeos se turnan entre las historias en curso (como mucho
 * HISTORIAS_SIMULTANEAS a la vez, ver planificar). Si toca empezar otra, la primera de la cola
 * (hecha en local, con sus assets) o, si no hay, una que Claude inventa con todos sus assets.
 */
const historiaDeHoy = async () => {
  const registro = await leerRegistro();
  if (cerrarTerminadas(registro)) await guardarRegistro(registro);
  const plan = planificar(registro);
  const enCurso = historiasEnCurso(registro);
  console.log(`Historias en curso: ${enCurso.length ? enCurso.map((s) => `«${s.title}»`).join(", ") : "ninguna"}.`);
  if (plan.entrada) {
    console.log(`Toca «${plan.entrada.title}» (${plan.motivo}).`);
    return leerHistoria(plan.entrada.id);
  }

  // Primero las hechas en local, que ya están pagadas (scripts/cola.mjs); la API solo si no queda ninguna.
  const cola = await historiasEnCola(registro);
  if (cola.length) {
    const [historia] = cola;
    console.log(`Empieza «${historia.title}», de la cola (${plan.motivo}; quedan ${cola.length - 1} en la cola).`);
    await guardarHistoria(historia, registro);
    return historia;
  }

  console.log(`La cola está vacía: Claude inventa una historia nueva (${plan.motivo}).`);
  let historia = await inventarHistoria({ registro });
  console.log(`  «${historia.title}» (${historia.parts.length} partes, ${historia.setting})`);
  historia = await generarAssets(historia);
  await guardarHistoria(historia, registro);
  return historia;
};

export const diario = async () => {
  let historia = await historiaDeHoy();
  const registro = await leerRegistro();
  const entrada = registro.stories.find((s) => s.id === historia.id);
  const numero = siguienteParte(entrada);
  const total = historia.parts.length;
  const dir = dirHistoria(historia.id);
  console.log(`Parte ${numero} de ${total} de «${historia.title}»`);

  // 1. Antes de pagar el audio: ¿llega a las palabras mínimas?
  const palabras = contarPalabras(historia.parts.find((p) => p.part === numero));
  if (palabras < PALABRAS_MIN) {
    historia = await alargarParte({ historia, numeroParte: numero, motivo: "no llega al mínimo de palabras" });
  }

  // 2. Audio, y comprobación de la duración real.
  let tiempos = await generarAudio({ historia, numeroParte: numero, dir });
  for (let intento = 1; tiempos.duration < DURACION_MINIMA; intento++) {
    if (intento > INTENTOS_ALARGAR) {
      throw new Error(`La parte ${numero} dura ${tiempos.duration.toFixed(1)} s tras alargarla ${INTENTOS_ALARGAR} veces: no se publica`);
    }
    const actuales = contarPalabras(historia.parts.find((p) => p.part === numero));
    const faltan = Math.ceil((DURACION_MINIMA + 4 - tiempos.duration) * PALABRAS_POR_SEGUNDO);
    historia = await alargarParte({
      historia,
      numeroParte: numero,
      palabras: actuales + faltan,
      motivo: `el audio dura ${tiempos.duration.toFixed(1)} s y el mínimo son ${DURACION_MINIMA}`,
    });
    tiempos = await generarAudio({ historia, numeroParte: numero, dir });
  }

  // 3. Dirección de escena (acciones, objetos, reacciones, planos): no cambia el audio, así que
  //    va después, cuando la parte ya no se va a alargar. Si falla, el vídeo sale igual, con la
  //    acción de escena y la actuación automática.
  try {
    historia = await dirigirParte({ historia, numeroParte: numero });
  } catch (e) {
    console.warn(`  sin dirección de escena: ${e.message}`);
  }

  // 4. Vídeo.
  const datos = await construirProps({ historia, numeroParte: numero, tiempos, dir });
  await escribirJSON(PROPS, datos);
  console.log("Renderizando…");
  const { duracion } = await renderizarVideo({ datos });
  if (duracion < DURACION_MINIMA) throw new Error(`El vídeo dura ${duracion.toFixed(1)} s: no se publica`);

  // 5. Descripción para TikTok y estado para marcar-publicada.mjs.
  const parte = historia.parts.find((p) => p.part === numero);
  await fs.writeFile(DESCRIPCION, `${parte.caption.trim()}\n`);
  await escribirJSON(ESTADO, { historia: historia.id, parte: numero, total, duracion: tiempos.duration });

  const artefacto = `tiktok-${historia.id}-parte-${numero}-de-${total}`;
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `artefacto=${artefacto}\n`);

  console.log(`\nListo: ${path.relative(process.cwd(), VIDEO)} (${duracion.toFixed(1)} s) → artefacto ${artefacto}`);
  if (gasto.llamadas) console.log(`Claude: ${gasto.llamadas} llamadas, ~${dolares().toFixed(2)} $`);
  return { historia, numero, total, artefacto };
};

if (esPrincipal(import.meta)) {
  try {
    await diario();
  } catch (e) {
    console.error(`\nError: ${e.stack ?? e.message}`);
    if (gasto.llamadas) console.error(`Claude: ${gasto.llamadas} llamadas, ~${dolares().toFixed(2)} $`);
    process.exit(1);
  }
}
