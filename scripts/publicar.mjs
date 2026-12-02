// Publica el vídeo preparado en local más antiguo (ver scripts/preparar.mjs y lib/pendientes.mjs).
// Lo ejecuta el workflow en cada franja, antes que nada: si hay vídeo preparado, publicar tarda
// segundos y no se renderiza nada en Actions ni se llama a la API de Claude.
//
//   node scripts/publicar.mjs sacar    descarga el más antiguo a salida/ (video.mp4, descripcion.txt
//                                      y estado.json, lo mismo que deja diario.mjs) y escribe en
//                                      $GITHUB_OUTPUT `preparado`, `renderizar`, `artefacto` y `quedan`.
//                                      Si no queda ninguno, avisa por Telegram (una vez por franja) y,
//                                      con RESPALDO=renderizar (o lanzado a mano), pide el render en Actions.
//   node scripts/publicar.mjs borrar   después de marcarlo y guardar el estado: lo borra de la
//                                      release y avisa por Telegram si quedan pocos.
//
// Sin dependencias de npm: el job de publicar no hace `npm ci`.
import fs from "node:fs/promises";
import path from "node:path";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { configHorario, configRespaldo } from "./lib/config.mjs";
import { franjaDeTexto } from "./lib/dia.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { agruparAssets, assetsDe, estaPublicada, releasePendientes } from "./lib/pendientes.mjs";
import { guardarRegistro, leerRegistro } from "./lib/registro.mjs";
import { DESCRIPCION, DIR_SALIDA, ESTADO, PUBLICAR, VIDEO, dirHistoria, esPrincipal } from "./lib/rutas.mjs";
import { avisar } from "./lib/telegram.mjs";

const COMANDO = "<code>npm run preparar -- plan 9</code>";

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

/** ¿Se lanzó a mano para generar sí o sí? (workflow_dispatch sin modo "programado"). */
const lanzadoAMano = () => process.env.EVENTO === "workflow_dispatch" && process.env.MODO !== "programado";

/**
 * Qué hacer en una franja sin vídeos preparados: renderizar en Actions (RESPALDO=renderizar, o
 * lanzado a mano) o solo avisar. El aviso se manda una vez por franja: la franja queda apuntada
 * en registro.json (avisos.sinPreparados) y el workflow lo guarda con el resto del estado.
 */
export const sinPreparados = async ({ registro, respaldo, franjaTexto, manual, avisarFn = avisar }) => {
  const renderizar = respaldo === "renderizar" || manual;
  const franja = franjaDeTexto(franjaTexto);
  const yaAvisado = franjaTexto && registro.avisos?.sinPreparados === franjaTexto;
  let apuntado = false;
  if (!yaAvisado) {
    const texto = renderizar
      ? `⚠️ No quedan vídeos preparados: ${deLaFranja(franja)} lo genera GitHub Actions (con la API de Claude para la dirección). Prepara más en tu ordenador: ${COMANDO}`
      : `⚠️ No quedan vídeos preparados: ${deLaFranja(franja)} no sale hasta que prepares más (${COMANDO}). Cuando estén subidos, puedes lanzar el workflow a mano para no esperar a la siguiente franja.`;
    if ((await avisarFn(texto)) && franjaTexto) {
      registro.avisos = { ...(registro.avisos ?? {}), sinPreparados: franjaTexto };
      apuntado = true;
    }
  }
  return { renderizar, apuntado };
};

const sacar = async () => {
  const gh = clienteGitHub();
  const release = await releasePendientes(gh);
  const { videos } = agruparAssets(await assetsDe(gh, release));
  const registro = await leerRegistro();

  // Los que ya están publicados sobran (p. ej. falló el borrado justo después de publicar).
  const vigentes = [];
  for (const v of videos) {
    if (!estaPublicada(registro, v.historia, v.parte)) vigentes.push(v);
    else {
      console.log(`Ya publicado, se borra de la release: ${v.mp4.name}`);
      await borrarSiQueda(gh, v.mp4);
      await borrarSiQueda(gh, v.json);
    }
  }

  const [v] = vigentes;
  if (!v) {
    const { renderizar, apuntado } = await sinPreparados({
      registro,
      respaldo: configRespaldo(),
      franjaTexto: process.env.FRANJA?.trim() ?? "",
      manual: lanzadoAMano(),
    });
    if (apuntado) await guardarRegistro(registro);
    console.log(`No hay vídeos preparados: ${renderizar ? "se genera en Actions" : "solo se avisa (RESPALDO=avisar)"}.`);
    await salidas({ preparado: false, renderizar, quedan: 0 });
    return;
  }

  if (!(await existe(path.join(dirHistoria(v.historia), "historia.json")))) {
    throw new Error(`El vídeo ${v.mp4.name} es de historias/${v.historia}/, que no está en el repo: haz push de historias/ desde donde lo preparaste`);
  }
  await fs.mkdir(DIR_SALIDA, { recursive: true });
  const meta = await gh.leerAssetJSON(v.json);
  await gh.descargarAsset(v.mp4, VIDEO);
  const { size } = await fs.stat(VIDEO);
  if (size !== v.mp4.size) throw new Error(`La descarga de ${v.mp4.name} está incompleta (${size} de ${v.mp4.size} bytes)`);
  await fs.writeFile(DESCRIPCION, `${meta.descripcion.trim()}\n`);
  await escribirJSON(ESTADO, { historia: v.historia, parte: v.parte, total: meta.total, duracion: meta.duracion });
  const quedan = vigentes.length - 1;
  await escribirJSON(PUBLICAR, { assets: [v.mp4, v.json].map(({ id, name }) => ({ id, name })), quedan });

  const artefacto = `tiktok-${v.historia}-parte-${v.parte}-de-${meta.total}`;
  console.log(`Preparado en local: «${meta.titulo}», parte ${v.parte} de ${meta.total} (${(size / 1024 / 1024).toFixed(1)} MB). Quedan ${quedan} más.`);
  await salidas({ preparado: true, renderizar: false, artefacto, quedan });
};

const borrar = async () => {
  const { assets, quedan } = await leerJSON(PUBLICAR);
  const gh = clienteGitHub();
  for (const a of assets) await borrarSiQueda(gh, a);
  console.log(`Borrado de la release: ${assets.map((a) => a.name).join(", ")}. Quedan ${quedan} preparados.`);

  // Aviso cuando quede menos de un día de vídeos.
  const { horas } = configHorario();
  if (quedan >= horas.length) return;
  const siguiente =
    configRespaldo() === "renderizar" ? "el siguiente lo generará GitHub Actions (con la API de Claude)" : "el siguiente no saldrá hasta que prepares más";
  await avisar(
    quedan === 0
      ? `📭 Era el último vídeo preparado: ${siguiente}. Prepara más en tu ordenador: ${COMANDO}`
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
