// Respaldo de Actions (README, sección 15.5): cuando no queda ningún vídeo preparado en local,
// el primero de la cola (o, si está vacía, un guion que escribe Claude con la API) → audio →
// dirección (API) → vídeo con CALIDAD_RENDER=rapida.
//
// No lo marca como publicado: eso lo hace scripts/marcar-publicada.mjs en el workflow, después de
// subir el artefacto. Así, probarlo en local no toca el registro.
//
// En local (gasta API y ElevenLabs): npm run diario
import fs from "node:fs/promises";
import path from "node:path";
import { escribirJSON, existe } from "./lib/archivos.mjs";
import { dolares, gasto } from "./lib/claude.mjs";
import { guionesEnCola } from "./lib/cola.mjs";
import { DURACION_MINIMA, PALABRAS_MIN, PALABRAS_POR_SEGUNDO, contarPalabras } from "./lib/guion.mjs";
import { leerRegistro } from "./lib/registro.mjs";
import { DESCRIPCION, ESTADO, VIDEO, dirVideo, esPrincipal, rutaGuion } from "./lib/rutas.mjs";
import { dirigir } from "./direccion.mjs";
import { alargarGuion, escribirGuion } from "./guion.mjs";
import { renderizarVideo } from "./render.mjs";
import { generarAudio, prepararVideo } from "./voz.mjs";

const INTENTOS_ALARGAR = 2;

/** El guion de hoy: el primero de la cola; si está vacía, uno nuevo de Claude (que se guarda en videos/). */
const guionDeHoy = async () => {
  const registro = await leerRegistro();
  const cola = await guionesEnCola(registro);
  if (cola.length) {
    console.log(`Sale «${cola[0].titulo}», de la cola (quedan ${cola.length - 1} detrás).`);
    return cola[0];
  }
  console.log("La cola está vacía: Claude escribe un guion nuevo.");
  const guion = await escribirGuion({ registro, cola });
  guion.queued = new Date().toISOString();
  await escribirJSON(rutaGuion(guion.id), guion);
  console.log(`  «${guion.titulo}» (${guion.tema}), guardado en videos/${guion.id}/`);
  return guion;
};

export const diario = async () => {
  let guion = await guionDeHoy();
  const guardar = async (g) => {
    await escribirJSON(rutaGuion(g.id), g);
    await fs.rm(path.join(dirVideo(g.id), "direccion.json"), { force: true });
    return g;
  };

  // 1. Antes de pagar el audio: ¿llega a las palabras mínimas?
  const palabras = contarPalabras(guion);
  if (palabras < PALABRAS_MIN) guion = await guardar(await alargarGuion({ guion, motivo: `tiene ${palabras} palabras y el mínimo son ${PALABRAS_MIN}` }));

  // 2. Audio, y comprobación de la duración real.
  let tiempos = await generarAudio({ guion });
  for (let intento = 1; tiempos.duration < DURACION_MINIMA; intento++) {
    if (intento > INTENTOS_ALARGAR) throw new Error(`Dura ${tiempos.duration.toFixed(1)} s tras alargarlo ${INTENTOS_ALARGAR} veces: no se publica`);
    const faltan = Math.ceil((DURACION_MINIMA + 4 - tiempos.duration) * PALABRAS_POR_SEGUNDO);
    guion = await guardar(await alargarGuion({ guion, palabras: contarPalabras(guion) + faltan, motivo: `el audio dura ${tiempos.duration.toFixed(1)} s y el mínimo son ${DURACION_MINIMA}` }));
    tiempos = await generarAudio({ guion });
  }

  // 3. Dirección (no cambia el audio). Si no hay una válida, el montaje automático.
  const rutaDireccion = path.join(dirVideo(guion.id), "direccion.json");
  if (!(await existe(rutaDireccion))) {
    const direccion = await dirigir(guion, tiempos);
    if (direccion.length) await escribirJSON(rutaDireccion, direccion);
  }

  // 4. Vídeo (el audio sale de la caché de esta misma ejecución).
  const datos = await prepararVideo(guion.id);
  console.log("Renderizando…");
  const { duracion } = await renderizarVideo({ datos });
  if (duracion < DURACION_MINIMA) throw new Error(`El vídeo dura ${duracion.toFixed(1)} s: no se publica`);

  // 5. Descripción para TikTok y estado para marcar-publicada.mjs.
  await fs.writeFile(DESCRIPCION, `${guion.caption.trim()}\n`);
  await escribirJSON(ESTADO, { video: guion.id, duracion: datos.tiempos.duration });
  const artefacto = `tiktok-${guion.id}`;
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `artefacto=${artefacto}\n`);

  console.log(`\nListo: ${path.relative(process.cwd(), VIDEO)} (${duracion.toFixed(1)} s) → artefacto ${artefacto}`);
  if (gasto.llamadas) console.log(`Claude: ${gasto.llamadas} llamadas, ~${dolares().toFixed(2)} $`);
  return { guion, artefacto };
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
