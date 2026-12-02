// Publica el vídeo preparado en local más antiguo (ver scripts/preparar.mjs y lib/pendientes.mjs).
// Lo ejecuta el workflow en cada franja. Actions nunca genera vídeos (ni llama a la API de Claude
// ni a ElevenLabs): todos se hacen en local. Si no queda ninguno preparado, solo avisa.
//
//   node scripts/publicar.mjs sacar    descarga el más antiguo a salida/ (video.mp4, descripcion.txt
//                                      y estado.json) y escribe en $GITHUB_OUTPUT `preparado`,
//                                      `artefacto` y `quedan`. Si no queda ninguno, avisa por
//                                      Telegram (una vez por franja) y la franja se queda sin vídeo.
//   node scripts/publicar.mjs borrar   después de marcarlo y guardar el estado: lo borra de la
//                                      release y avisa por Telegram si quedan pocos.
//
// Sin dependencias de npm: el job de publicar no hace `npm ci`.
import fs from "node:fs/promises";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { configHorario } from "./lib/config.mjs";
import { franjaDeTexto } from "./lib/dia.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { agruparAssets, assetsDe, releasePendientes } from "./lib/pendientes.mjs";
import { estaPublicado, guardarRegistro, leerRegistro } from "./lib/registro.mjs";
import { DESCRIPCION, DIR_SALIDA, ESTADO, PUBLICAR, VIDEO, esPrincipal, rutaGuion } from "./lib/rutas.mjs";
import { avisar } from "./lib/telegram.mjs";

const COMANDO = "<code>./preparar-todo.sh 3</code>";

const salidas = async (valores) => {
  const texto = Object.entries(valores).map(([k, v]) => `${k}=${v}\n`).join("");
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, texto);
};

const borrarSiQueda = async (gh, asset) => {
  try {
    await gh.borrarAsset(asset);
  } catch (e) {
    if (e.status !== 404) throw e;
  }
};

/** "las 12:00" de la franja, o "este" si se lanzó a mano fuera de ellas. */
const deLaFranja = (franja) => (franja ? `el vídeo de las ${franja.hora}:00` : "este vídeo");

/**
 * Una franja sin vídeos preparados: solo se avisa por Telegram (nada se genera en Actions). El
 * aviso se manda una vez por franja: la franja queda apuntada en registro.json
 * (avisos.sinPreparados) y el workflow lo guarda con el resto del estado.
 */
export const sinPreparados = async ({ registro, franjaTexto, avisarFn = avisar }) => {
  const franja = franjaDeTexto(franjaTexto);
  const yaAvisado = franjaTexto && registro.avisos?.sinPreparados === franjaTexto;
  let apuntado = false;
  if (!yaAvisado) {
    const texto = `⚠️ No quedan vídeos preparados: ${deLaFranja(franja)} no sale hasta que prepares más (${COMANDO}). Cuando estén subidos, puedes lanzar el workflow a mano para no esperar a la siguiente franja.`;
    if ((await avisarFn(texto)) && franjaTexto) {
      registro.avisos = { ...(registro.avisos ?? {}), sinPreparados: franjaTexto };
      apuntado = true;
    }
  }
  return { apuntado };
};

const sacar = async () => {
  const gh = clienteGitHub();
  const release = await releasePendientes(gh);
  const { videos } = agruparAssets(await assetsDe(gh, release));
  const registro = await leerRegistro();

  // Los que ya están publicados sobran (p. ej. falló el borrado justo después de publicar).
  const vigentes = [];
  for (const v of videos) {
    if (!estaPublicado(registro, v.video)) vigentes.push(v);
    else {
      console.log(`Ya publicado, se borra de la release: ${v.mp4.name}`);
      await borrarSiQueda(gh, v.mp4);
      await borrarSiQueda(gh, v.json);
    }
  }

  const [v] = vigentes;
  if (!v) {
    const { apuntado } = await sinPreparados({ registro, franjaTexto: process.env.FRANJA?.trim() ?? "" });
    if (apuntado) await guardarRegistro(registro);
    console.log("No hay vídeos preparados: solo se avisa por Telegram.");
    await salidas({ preparado: false, quedan: 0 });
    return;
  }

  if (!(await existe(rutaGuion(v.video)))) {
    throw new Error(`El vídeo ${v.mp4.name} es de videos/${v.video}/, que no está en el repo: haz push de videos/ desde donde lo preparaste`);
  }
  await fs.mkdir(DIR_SALIDA, { recursive: true });
  const meta = await gh.leerAssetJSON(v.json);
  await gh.descargarAsset(v.mp4, VIDEO);
  const { size } = await fs.stat(VIDEO);
  if (size !== v.mp4.size) throw new Error(`La descarga de ${v.mp4.name} está incompleta (${size} de ${v.mp4.size} bytes)`);
  await fs.writeFile(DESCRIPCION, `${meta.descripcion.trim()}\n`);
  await escribirJSON(ESTADO, { video: v.video, duracion: meta.duracion });
  const quedan = vigentes.length - 1;
  await escribirJSON(PUBLICAR, { assets: [v.mp4, v.json].map(({ id, name }) => ({ id, name })), quedan });

  const artefacto = `tiktok-${v.video}`;
  console.log(`Preparado en local: «${meta.titulo}» (${(size / 1024 / 1024).toFixed(1)} MB). Quedan ${quedan} más.`);
  await salidas({ preparado: true, artefacto, quedan });
};

const borrar = async () => {
  const { assets, quedan } = await leerJSON(PUBLICAR);
  const gh = clienteGitHub();
  for (const a of assets) await borrarSiQueda(gh, a);
  console.log(`Borrado de la release: ${assets.map((a) => a.name).join(", ")}. Quedan ${quedan} preparados.`);

  // Aviso cuando quede menos de un día de vídeos.
  const { horas } = configHorario();
  if (quedan >= horas.length) return;
  await avisar(
    quedan === 0
      ? `📭 Era el último vídeo preparado: el siguiente no saldrá hasta que prepares más en tu ordenador (${COMANDO}).`
      : `⏳ Quedan ${quedan} ${quedan === 1 ? "vídeo preparado" : "vídeos preparados"} (menos de un día). Prepara más en tu ordenador: ${COMANDO}`,
  );
};

if (esPrincipal(import.meta)) {
  const ordenes = { sacar, borrar };
  const orden = ordenes[process.argv[2]];
  if (!orden) {
    console.error("Uso: node scripts/publicar.mjs sacar | borrar");
    process.exit(1);
  }
  try {
    await orden();
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
}
