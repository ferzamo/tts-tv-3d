// Vídeos preparados en local: el audio, la dirección de escena y el render de las próximas partes
// se hacen en tu ordenador (en un Mac, Remotion usa la GPU: ver glRender en render.mjs) y los vídeos
// se suben a la release borrador "pendientes" de GitHub (scripts/lib/pendientes.mjs). En cada
// franja, el workflow publica el más antiguo en segundos (scripts/publicar.mjs) y solo renderiza en
// Actions si no queda ninguno.
//
// No llama a la API de Claude: la dirección de escena (y alargar una parte que se quede corta)
// queda como encargo en salida/preparar/<orden>-<tipo>/, con el mismo prompt, el mismo schema y
// las mismas validaciones que la API, para que lo responda Claude Code. Solo se paga ElevenLabs,
// como siempre (y lo ya generado está en .cache/elevenlabs).
//
//   npm run preparar                  lo preparado en GitHub, la cola y el plan a medias
//   npm run preparar -- plan [N]      1. decide los próximos N vídeos (3 por defecto) con las mismas
//                                        reglas de turnos que el vídeo diario, contando los que ya
//                                        están preparados; genera su audio y deja los encargos
//   npm run preparar -- seguir        2. aplica las respuestas a los encargos (respuesta.json); cuando
//                                        no falta ninguna, renderiza y sube los vídeos, en orden
//   npm run preparar -- descartar     olvida el plan a medias (lo ya subido se queda en GitHub)
//
// Después de subir: commit y push de historias/ (la dirección y los alargados van en historia.json).
//
// Todo de una vez y sin intervención, también sin la API de Claude:
//   ./preparar-todo.sh <días>         (= node --env-file=.env scripts/preparar.mjs todo <días>)
// Deja preparados los vídeos de esos días (3 al día, contando los que ya hay en GitHub): sigue las
// historias en curso, empieza las de la cola y, si la cola se acaba, escribe y dibuja historias
// nuevas. Lo que harías tú en Claude Code (los encargos y las historias) lo hace Claude Code sin
// interfaz (`claude -p`, lib/claude-code.mjs), con tu suscripción. Hace los commits y los push.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { historiasEnCola } from "./lib/cola.mjs";
import { configHorario } from "./lib/config.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { DURACION_MINIMA, PALABRAS_MIN, PALABRAS_POR_SEGUNDO, contarPalabras } from "./lib/guion.mjs";
import {
  agruparAssets,
  assetsDe,
  estaPublicada,
  nombreAsset,
  releasePendientes,
  siguienteOrden,
} from "./lib/pendientes.mjs";
import { construirProps } from "./lib/props.mjs";
import { conPendientes, leerRegistro, planificarVarios } from "./lib/registro.mjs";
import { DIR_PREPARADOS, DIR_PREPARAR, PROPS, RAIZ, VIDEO, dirHistoria } from "./lib/rutas.mjs";
import { idTema, leerTemas } from "./lib/temas.mjs";
import { claudeCode, llamadasClaudeCode } from "./lib/claude-code.mjs";
import { comprobarDireccion, faltaDireccion, prepararDireccion, resumirDireccion } from "./direccion.mjs";
import { comprobarAlargado, prepararAlargado } from "./historia.mjs";
import { renderizarVideo } from "./render.mjs";
import { generarAudio } from "./voz.mjs";

const PLAN = path.join(DIR_PREPARAR, "plan.json");
const POR_DEFECTO = 3;
const MAXIMO = 30;

const rel = (ruta) => path.relative(RAIZ, ruta);
const fallar = (mensaje) => {
  console.error(mensaje);
  process.exit(1);
};
const rutaHistoria = (id) => path.join(dirHistoria(id), "historia.json");
const leerHistoria = (id) => leerJSON(rutaHistoria(id));
const parteDe = (historia, n) => historia.parts.find((p) => p.part === n);
const etiqueta = (v) => `${String(v.orden).padStart(4, "0")} · «${v.titulo}», parte ${v.parte} de ${v.total}`;

/** Huella de una parte: si cambia (p. ej. se alarga), un encargo hecho antes ya no vale. */
const huella = (parte) => crypto.createHash("sha256").update(JSON.stringify(parte)).digest("hex").slice(0, 16);

// --- Encargos para Claude Code ---------------------------------------------------------------

const dirEncargo = (v, tipo) => path.join(DIR_PREPARAR, `${String(v.orden).padStart(4, "0")}-${tipo}`);

const TITULOS = {
  alargar: (v) => `alargar la parte ${v.parte} de «${v.titulo}»`,
  direccion: (v) => `dirección de escena de la parte ${v.parte} de «${v.titulo}»`,
};
const QUE_DEVOLVER = {
  alargar: (v) => `la parte ${v.parte} completa, alargada`,
  direccion: () => "la dirección de todas las escenas y líneas",
};

/** Escribe un encargo (prompt.md, schema.json y contexto.json) y lo devuelve como bloqueo. */
const encargar = async (v, tipo, { system, usuario, schema, contexto }) => {
  const dir = dirEncargo(v, tipo);
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  await escribirJSON(path.join(dir, "schema.json"), schema);
  await escribirJSON(path.join(dir, "contexto.json"), contexto);
  // Las dos mitades del prompt por separado, para responderlo con `claude -p` (./preparar-todo.sh).
  await fs.writeFile(path.join(dir, "system.md"), system);
  await fs.writeFile(path.join(dir, "peticion.md"), usuario);
  await fs.writeFile(
    path.join(dir, "prompt.md"),
    `# Encargo: ${TITULOS[tipo](v)} (vídeo ${String(v.orden).padStart(4, "0")})

Responde como si fueras Claude por la API: sigue las instrucciones y la petición de abajo y deja
${QUE_DEVOLVER[tipo](v)} en \`${rel(path.join(dir, "respuesta.json"))}\`, un JSON que cumpla
\`${rel(path.join(dir, "schema.json"))}\`. Después: \`npm run preparar -- seguir\`. Si la respuesta no
pasa la validación, los problemas quedan en \`${rel(path.join(dir, "errores.md"))}\`: corrige la respuesta.

## Instrucciones (system)

${system}

## Petición (user)

${usuario}
`,
  );
  console.log(`  encargo: ${rel(path.join(dir, "prompt.md"))}`);
  return { listo: false, encargo: dir };
};

const encargarAlargado = async (v, historia, { palabras, motivo }) => {
  const n = v.parte;
  console.log(`  la parte se queda corta (${motivo}): hay que alargarla`);
  const e = await prepararAlargado({ historia, numeroParte: n, palabras, motivo });
  return encargar(v, "alargar", { ...e, contexto: { ...e.contexto, huella: huella(parteDe(historia, n)) } });
};

const encargarDireccion = async (v, historia) => {
  const n = v.parte;
  const e = await prepararDireccion({ historia, numeroParte: n });
  return encargar(v, "direccion", { ...e, contexto: { huella: huella(parteDe(historia, n)) } });
};

/**
 * Aplica la respuesta a un encargo, si la hay. Devuelve:
 *   { historia }           aplicada y guardada (el encargo se borra)
 *   { bloqueo }            falta la respuesta o no pasa la validación (queda en errores.md)
 *   {}                     no había encargo, o era de una versión anterior de la parte (se borra)
 */
const aplicarRespuesta = async (v, tipo, historia, comprobar) => {
  const dir = dirEncargo(v, tipo);
  if (!(await existe(dir))) return {};
  const contexto = await leerJSON(path.join(dir, "contexto.json"));
  if (contexto.huella !== huella(parteDe(historia, v.parte))) {
    await fs.rm(dir, { recursive: true, force: true });
    return {};
  }
  const rutaRespuesta = path.join(dir, "respuesta.json");
  if (!(await existe(rutaRespuesta))) return { bloqueo: { listo: false, encargo: dir } };
  let datos;
  try {
    datos = JSON.parse(await fs.readFile(rutaRespuesta, "utf8"));
  } catch (e) {
    datos = null;
    await fs.writeFile(path.join(dir, "errores.md"), `- respuesta.json no es un JSON válido: ${e.message}\n`);
    console.warn(`  ${rel(rutaRespuesta)} no es un JSON válido: ${e.message}`);
    return { bloqueo: { listo: false, encargo: dir, errores: true } };
  }
  const r = await comprobar(historia, v.parte, datos, contexto);
  if (r.errores) {
    await fs.writeFile(path.join(dir, "errores.md"), r.errores.map((e) => `- ${e}`).join("\n") + "\n");
    console.warn(`  ${rel(rutaRespuesta)} no pasa la validación (${r.errores.length} problemas):\n    - ${r.errores.join("\n    - ")}`);
    return { bloqueo: { listo: false, encargo: dir, errores: true } };
  }
  await escribirJSON(rutaHistoria(v.historia), r.historia);
  await fs.rm(dir, { recursive: true, force: true });
  return { historia: r.historia };
};

/**
 * Deja un vídeo listo para renderizar, como diario.mjs pero sin la API: alarga la parte si se
 * queda corta (de palabras o de audio) y le pone la dirección de escena. Lo que tiene que hacer
 * Claude Code queda como encargo. Devuelve { listo: true, duracion } o { listo: false, encargo }.
 */
const revisar = async (v) => {
  let historia = await leerHistoria(v.historia);
  const n = v.parte;

  // 1. Si se pidió alargarla, aplicar la respuesta.
  const alargado = await aplicarRespuesta(v, "alargar", historia, comprobarAlargado);
  if (alargado.bloqueo) return alargado.bloqueo;
  if (alargado.historia) {
    historia = alargado.historia;
    console.log(`  parte alargada: ${contarPalabras(parteDe(historia, n))} palabras`);
  }

  // 2. Antes de pagar el audio: ¿llega a las palabras mínimas?
  const palabras = contarPalabras(parteDe(historia, n));
  if (palabras < PALABRAS_MIN) {
    return encargarAlargado(v, historia, { motivo: `tiene ${palabras} palabras y el mínimo son ${PALABRAS_MIN}` });
  }

  // 3. Audio (lo ya generado sale de .cache/elevenlabs) y su duración real.
  const tiempos = await generarAudio({ historia, numeroParte: n, dir: dirHistoria(v.historia) });
  if (tiempos.duration < DURACION_MINIMA) {
    const faltan = Math.ceil((DURACION_MINIMA + 4 - tiempos.duration) * PALABRAS_POR_SEGUNDO);
    return encargarAlargado(v, historia, {
      palabras: palabras + faltan,
      motivo: `el audio dura ${tiempos.duration.toFixed(1)} s y el mínimo son ${DURACION_MINIMA}`,
    });
  }

  // 4. Dirección de escena (no cambia el audio).
  const dirigido = await aplicarRespuesta(v, "direccion", historia, comprobarDireccion);
  if (dirigido.bloqueo) return dirigido.bloqueo;
  if (dirigido.historia) {
    historia = dirigido.historia;
    console.log(`  dirigida: ${resumirDireccion(parteDe(historia, n))}`);
  }
  if (faltaDireccion(parteDe(historia, n))) return encargarDireccion(v, historia);

  return { listo: true, duracion: tiempos.duration };
};

// --- GitHub ----------------------------------------------------------------------------------

/**
 * Error porque GitHub cambió mientras se preparaba (p. ej. Actions publicó o renderizó un vídeo):
 * `./preparar-todo.sh` vuelve a planificar con el estado nuevo; a mano, se descarta el plan.
 */
const conflicto = (mensaje) => Object.assign(new Error(mensaje), { conflicto: true });

/** Lo que hay en GitHub: el registro de la rama principal y los vídeos ya preparados. */
const estadoRemoto = async (gh, { crear = false } = {}) => {
  const rama = await gh.ramaPrincipal();
  const registro = JSON.parse(await gh.leerArchivo("historias/registro.json", rama));
  const release = await releasePendientes(gh, { crear });
  const assets = await assetsDe(gh, release);
  return { rama, registro, release, assets, ...agruparAssets(assets) };
};

/**
 * Justo antes de subir un vídeo: que su parte no esté publicada ni preparada ya (p. ej. si
 * Actions renderizó mientras tanto) y que la anterior esté publicada o preparada. Borra las
 * subidas a medias de ese mismo vídeo. Devuelve el estado de GitHub y `yaSubido` (si ya estaba
 * subido entero: p. ej. se cortó justo después de subirlo).
 */
const comprobarAntesDeSubir = async (gh, v) => {
  const remoto = await estadoRemoto(gh, { crear: true });
  if (estaPublicada(remoto.registro, v.historia, v.parte)) {
    throw conflicto(`La parte ${v.parte} de «${v.titulo}» ya se publicó (¿lo generó Actions mientras tanto?). Descarta el plan y haz otro.`);
  }
  const mismo = (x) => x.historia === v.historia && x.parte === v.parte;
  const preparado = remoto.videos.find(mismo);
  if (preparado && preparado.orden === v.orden) return { ...remoto, yaSubido: true };
  if (preparado) throw conflicto(`La parte ${v.parte} de «${v.titulo}» ya está preparada en GitHub (${preparado.mp4.name}). Descarta el plan y haz otro.`);
  const anterior = v.parte - 1;
  if (anterior >= 1 && !estaPublicada(remoto.registro, v.historia, anterior) && !remoto.videos.some((x) => x.historia === v.historia && x.parte === anterior)) {
    throw conflicto(`La parte ${anterior} de «${v.titulo}» no está publicada ni preparada: no se sube la ${v.parte} para no saltársela.`);
  }
  for (const a of remoto.incompletos) {
    if (a.name === nombreAsset(v, "mp4") || a.name === nombreAsset(v, "json")) await gh.borrarAsset(a);
  }
  return { ...remoto, yaSubido: false };
};

/** Borra de preparados/ las copias de lo que ya no está en la release (lo publicado). */
const limpiarCopias = async (remoto) => {
  const enRelease = new Set(remoto.videos.map((v) => v.mp4.name));
  for (const f of await fs.readdir(DIR_PREPARADOS).catch(() => [])) {
    if (f.endsWith(".mp4") && !enRelease.has(f)) await fs.rm(path.join(DIR_PREPARADOS, f), { force: true });
  }
};

/** Renderiza un vídeo listo y lo sube a la release, con su JSON. */
const producir = async (gh, v) => {
  // Antes de gastar minutos de render: ¿sigue haciendo falta?
  if ((await comprobarAntesDeSubir(gh, v)).yaSubido) {
    console.log("  ya estaba subido");
    return;
  }
  const historia = await leerHistoria(v.historia);
  const parte = parteDe(historia, v.parte);
  const dir = dirHistoria(v.historia);
  const tiempos = await generarAudio({ historia, numeroParte: v.parte, dir });
  if (tiempos.duration < DURACION_MINIMA) throw new Error(`El audio dura ${tiempos.duration.toFixed(1)} s: vuelve a ejecutar \`seguir\``);
  const datos = await construirProps({ historia, numeroParte: v.parte, tiempos, dir });
  await escribirJSON(PROPS, datos);
  console.log("  renderizando…");
  const inicio = Date.now();
  const { duracion } = await renderizarVideo({ datos });
  if (duracion < DURACION_MINIMA) throw new Error(`El vídeo dura ${duracion.toFixed(1)} s`);
  const { size } = await fs.stat(VIDEO);
  console.log(`  vídeo: ${duracion.toFixed(1)} s, ${(size / 1024 / 1024).toFixed(1)} MB, en ${Math.round((Date.now() - inicio) / 1000)} s`);

  // Y otra vez justo antes de subir, por si algo cambió durante el render.
  const { release, yaSubido } = await comprobarAntesDeSubir(gh, v);
  if (!yaSubido) {
    const meta = path.join(DIR_PREPARAR, nombreAsset(v, "json"));
    await escribirJSON(meta, {
      orden: v.orden,
      historia: v.historia,
      titulo: historia.title,
      parte: v.parte,
      total: historia.parts.length,
      duracion: tiempos.duration,
      descripcion: parte.caption.trim(),
      preparado: new Date().toISOString(),
    });
    // Primero el vídeo y luego el JSON: sin el JSON, la subida no cuenta.
    await gh.subirAsset(release, nombreAsset(v, "mp4"), VIDEO, "video/mp4");
    await gh.subirAsset(release, nombreAsset(v, "json"), meta, "application/json");
    await fs.rm(meta, { force: true });
  }
  await fs.mkdir(DIR_PREPARADOS, { recursive: true });
  await fs.copyFile(VIDEO, path.join(DIR_PREPARADOS, nombreAsset(v, "mp4")));
  console.log(`  subido a GitHub (copia en ${rel(path.join(DIR_PREPARADOS, nombreAsset(v, "mp4")))})`);
};

// --- Órdenes ---------------------------------------------------------------------------------

const leerPlan = () => leerJSON(PLAN, null);

const ordenSeguir = async (plan) => {
  plan ??= await leerPlan();
  if (!plan) fallar("No hay ningún plan: empieza con `npm run preparar -- plan [N]`.");
  const faltan = plan.videos.filter((v) => !v.subido);

  const bloqueados = [];
  for (const v of faltan) {
    console.log(`\n${etiqueta(v)}`);
    const r = await revisar(v);
    if (!r.listo) bloqueados.push({ v, ...r });
  }
  if (bloqueados.length) {
    const uno = bloqueados.length === 1;
    console.log(`\n${uno ? "Falta 1 encargo" : `Faltan ${bloqueados.length} encargos`} para Claude Code (no se renderiza nada hasta tenerlos todos):`);
    for (const b of bloqueados) {
      console.log(`  - ${rel(path.join(b.encargo, "prompt.md"))} → respuesta.json${b.errores ? " (corrige lo de errores.md)" : ""}`);
    }
    console.log("Respóndelos y ejecuta `npm run preparar -- seguir`.");
    return;
  }

  if (faltan.length) {
    console.log(`\nTodo listo: renderizo y subo ${faltan.length} ${faltan.length === 1 ? "vídeo" : "vídeos"}, en orden.`);
    const gh = clienteGitHub();
    for (const v of faltan) {
      console.log(`\n${etiqueta(v)}`);
      await producir(gh, v);
      v.subido = true;
      await escribirJSON(PLAN, plan);
    }
  }
  await fs.rm(DIR_PREPARAR, { recursive: true, force: true });
  console.log(`\nListo: ${plan.videos.length} ${plan.videos.length === 1 ? "vídeo preparado" : "vídeos preparados"} en GitHub.`);
  console.log(
    "Falta subir la dirección (y lo alargado) que queda en historia.json:\n" +
      `  git add historias && git commit -m "Vídeos preparados en local" && git pull --rebase && git push`,
  );
};

const ordenPlan = async () => {
  const n = Number(process.argv[3] ?? POR_DEFECTO);
  if (!Number.isInteger(n) || n < 1 || n > MAXIMO) fallar(`N tiene que ser un número entre 1 y ${MAXIMO}.`);
  const anterior = await leerPlan();
  if (anterior?.videos.some((v) => !v.subido)) {
    fallar("Hay un plan a medias: termínalo con `npm run preparar -- seguir` o descártalo con `npm run preparar -- descartar`.");
  }

  const gh = clienteGitHub();
  const remoto = await estadoRemoto(gh);
  const registro = await leerRegistro();
  if (JSON.stringify(registro) !== JSON.stringify(remoto.registro)) {
    fallar(`Tu historias/registro.json no es el de GitHub (${remoto.rama}): el workflow lo cambia al publicar. Haz \`git pull --rebase\` y vuelve a empezar.`);
  }

  // Los ya publicados que siguen en la release (si falló su borrado) no cuentan: el workflow los borra.
  const pendientes = remoto.videos.filter((p) => !estaPublicada(registro, p.historia, p.parte));
  const historias = new Map();
  for (const p of pendientes) {
    if (historias.has(p.historia) || registro.stories.some((s) => s.id === p.historia)) continue;
    if (!(await existe(rutaHistoria(p.historia)))) fallar(`Hay un vídeo preparado de historias/${p.historia}/ y no la tienes: haz \`git pull --rebase\`.`);
    historias.set(p.historia, await leerHistoria(p.historia));
  }
  const futuro = conPendientes(registro, pendientes, historias);
  const { videos, agotada } = planificarVarios(futuro, await historiasEnCola(futuro), n);
  if (!videos.length) fallar("No hay nada que preparar: la cola de historias está vacía. Encola alguna con la skill historia-para-la-cola.");

  let orden = siguienteOrden(remoto.assets);
  const plan = { creado: new Date().toISOString(), videos: videos.map((v) => ({ orden: orden++, ...v, subido: false })) };
  const { horas } = configHorario();
  console.log(`Ya preparados en GitHub: ${pendientes.length}. Plan de ${plan.videos.length} más (${horas.length} al día):`);
  for (const v of plan.videos) console.log(`  ${etiqueta(v)}${v.nueva ? " (empieza, de la cola)" : ""}`);
  if (agotada) console.log(`\nLa cola de historias se acaba: solo salen ${videos.length} de ${n}. Encola más con la skill historia-para-la-cola.`);
  await fs.rm(DIR_PREPARAR, { recursive: true, force: true });
  await escribirJSON(PLAN, plan);
  await ordenSeguir(plan);
};

const ordenEstado = async () => {
  const gh = clienteGitHub();
  const remoto = await estadoRemoto(gh);
  const registro = await leerRegistro();
  const titulo = async (id) => (await leerJSON(rutaHistoria(id), null))?.title ?? id;
  const { horas } = configHorario();
  const vigentes = remoto.videos.filter((v) => !estaPublicada(remoto.registro, v.historia, v.parte));
  console.log(`Preparados en GitHub: ${vigentes.length} (${(vigentes.length / horas.length).toFixed(1)} días a ${horas.length} al día), en el orden en que se publicarán:`);
  for (const v of remoto.videos) {
    const ya = estaPublicada(remoto.registro, v.historia, v.parte) ? " (ya publicado: el workflow lo borrará)" : "";
    console.log(`  ${String(v.orden).padStart(4, "0")} · «${await titulo(v.historia)}», parte ${v.parte}${ya}`);
  }
  if (remoto.incompletos.length) console.log(`  + ${remoto.incompletos.length} assets de subidas a medias (se reemplazan al volver a subir)`);
  if (JSON.stringify(registro) !== JSON.stringify(remoto.registro)) console.log(`\nTu registro local no está al día con ${remoto.rama}: haz \`git pull --rebase\`.`);

  const historias = new Map();
  for (const p of vigentes) {
    if (!registro.stories.some((s) => s.id === p.historia) && (await existe(rutaHistoria(p.historia)))) historias.set(p.historia, await leerHistoria(p.historia));
  }
  try {
    const cola = await historiasEnCola(conPendientes(remoto.registro, vigentes, historias));
    console.log(`\nHistorias en la cola sin empezar: ${cola.length}.`);
  } catch (e) {
    console.log(`\nNo puedo contar la cola: ${e.message}`);
  }

  const plan = await leerPlan();
  if (plan) {
    console.log("\nPlan a medias (`npm run preparar -- seguir`):");
    for (const v of plan.videos) {
      const encargos = [];
      for (const tipo of ["alargar", "direccion"]) {
        const dir = dirEncargo(v, tipo);
        if (await existe(dir)) encargos.push(`${tipo}${(await existe(path.join(dir, "respuesta.json"))) ? " respondido" : " sin responder"}`);
      }
      console.log(`  ${etiqueta(v)}: ${v.subido ? "subido" : encargos.length ? `encargos: ${encargos.join(", ")}` : "pendiente"}`);
    }
  }

  await limpiarCopias(remoto);
};

// --- Todo de una vez, con Claude Code sin interfaz (./preparar-todo.sh) ----------------------

const DIAS_MAX = 20;
/** Veces que se vuelve a planificar si GitHub cambia a mitad (Actions publica mientras tanto). */
const RONDAS = 3;

const git = (...args) => {
  const r = spawnSync("git", args, { cwd: RAIZ, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
};

/**
 * Commitea lo que haya cambiado en historias/ y assets/ (solo eso, aunque haya más cosas
 * preparadas para commit) y sincroniza con GitHub: pull --rebase y push.
 */
const sincronizar = (mensaje) => {
  const rutas = ["historias", "assets"];
  git("add", "-A", "--", ...rutas);
  if (spawnSync("git", ["diff", "--cached", "--quiet", "--", ...rutas], { cwd: RAIZ }).status !== 0) {
    git("commit", "-q", "-m", mensaje, "--", ...rutas);
    console.log(`  commit: ${mensaje}`);
  }
  git("pull", "-q", "--rebase", "--autostash");
  if (git("rev-list", "--count", "@{upstream}..HEAD") !== "0") git("push", "-q");
};

const leerSiHay = async (ruta) => ((await existe(ruta)) ? fs.readFile(ruta, "utf8") : null);

/** Veces que se responde un mismo vídeo (alargar, corregir, dirigir…) antes de rendirse. */
const MAX_RESPUESTAS = 6;

/**
 * Responde un encargo con Claude Code sin interfaz: el mismo prompt (system y petición) y el mismo
 * schema que recibiría la API, sin herramientas. Si la respuesta anterior no pasó la validación,
 * se le devuelve con sus problemas (errores.md) para que la corrija.
 */
const responderEncargo = async (dir) => {
  let peticion = await fs.readFile(path.join(dir, "peticion.md"), "utf8");
  const errores = await leerSiHay(path.join(dir, "errores.md"));
  const anterior = await leerSiHay(path.join(dir, "respuesta.json"));
  if (errores && anterior) {
    peticion += `\n\n---\n\nYa respondiste esto:\n\n${anterior}\nNo pasa la validación:\n${errores}\nCorrígelo y devuelve la respuesta completa otra vez.`;
  }
  const r = await claudeCode({
    prompt: peticion,
    systemFile: path.join(dir, "system.md"),
    schema: await leerJSON(path.join(dir, "schema.json")),
    effort: "medium",
  });
  await escribirJSON(path.join(dir, "respuesta.json"), r.structured_output);
  await fs.rm(path.join(dir, "errores.md"), { force: true });
};

/** Lo que se le pide a Claude Code para escribir y dibujar una historia nueva para la cola. */
const PEDIDO_HISTORIA = `Crea UNA historia nueva para la cola de este proyecto. Lee entero .claude/skills/historia-para-la-cola/SKILL.md y sigue sus pasos 2 a 6: encargo (sin --tema), historia hasta que valide, dibujos, revisión mirando cada PNG con el Read hasta que se vean bien, y guardar.

Reglas de esta ejecución:
- La ha lanzado un script y nadie va a contestar preguntas: decide tú y termina el trabajo.
- No hagas nada con git (ni pull, ni commit, ni push) ni con la API de Claude: de eso se encarga el script.
- Los únicos comandos que puedes ejecutar son \`node --env-file=.env scripts/cola.mjs …\`.
- Cuando \`cola.mjs guardar\` haya dejado la historia en la cola, responde solo con su id.`;

/** Escribe y dibuja una historia nueva con Claude Code, la deja en la cola y la sube. */
const historiaNuevaParaLaCola = async (registro) => {
  console.log("\nLa cola se acaba: Claude Code escribe y dibuja una historia nueva (tarda un rato)…");
  const antes = new Set((await historiasEnCola(registro)).map((h) => h.id));
  await claudeCode({
    prompt: PEDIDO_HISTORIA,
    effort: "high",
    minutos: 60,
    allowedTools: ["Read", "Write", "Edit", "Glob", "Grep", "Skill", "Bash(node --env-file=.env scripts/cola.mjs:*)"],
  });
  const h = (await historiasEnCola(registro)).find((x) => !antes.has(x.id));
  if (!h) throw new Error("Claude Code terminó sin dejar ninguna historia nueva en la cola (lo que hizo está en salida/encargo/)");
  console.log(`  «${h.title}» (${h.parts.length} partes), en la cola`);
  const tema = (await leerTemas()).find((t) => t.id === idTema(h))?.nombre.toLowerCase() ?? idTema(h);
  // Ya, antes de subir ningún vídeo suyo: el workflow necesita su historia.json para publicarlo.
  sincronizar(`Historia para la cola: «${h.title}» (${tema}, ${h.parts.length} partes)`);
};

/**
 * Una ronda: sincroniza, planifica lo que falta para llegar a `objetivo` vídeos preparados
 * (inventando historias si la cola se acaba) y prepara, renderiza y sube cada vídeo, en orden.
 */
const rondaTodo = async (gh, objetivo) => {
  // Lo que quedara de una ejecución anterior (dirección, alargados) y lo último de GitHub.
  sincronizar("Vídeos preparados en local");
  const anterior = await leerPlan();
  if (anterior?.videos.some((v) => !v.subido)) console.log("Descarto el plan a medias que había: se rehace con el estado de ahora.");
  await fs.rm(DIR_PREPARAR, { recursive: true, force: true });

  const remoto = await estadoRemoto(gh);
  await limpiarCopias(remoto);
  const registro = await leerRegistro();
  if (JSON.stringify(registro) !== JSON.stringify(remoto.registro)) {
    throw conflicto(`historias/registro.json acaba de cambiar en GitHub (${remoto.rama})`);
  }
  const pendientes = remoto.videos.filter((p) => !estaPublicada(registro, p.historia, p.parte));
  const { horas } = configHorario();
  const falta = objetivo - pendientes.length;
  console.log(`\nPreparados en GitHub: ${pendientes.length} de ${objetivo} (${objetivo / horas.length} días a ${horas.length} al día).`);
  if (falta <= 0) {
    console.log("No falta ninguno.");
    return;
  }

  const historias = new Map();
  for (const p of pendientes) {
    if (historias.has(p.historia) || registro.stories.some((s) => s.id === p.historia)) continue;
    historias.set(p.historia, await leerHistoria(p.historia));
  }
  const futuro = conPendientes(registro, pendientes, historias);
  let plan;
  for (let nuevas = 0; ; nuevas++) {
    const { videos, agotada } = planificarVarios(futuro, await historiasEnCola(futuro), falta);
    if (!agotada) {
      plan = videos;
      break;
    }
    if (nuevas >= falta) throw new Error("Las historias nuevas no bastan para planificar los vídeos que faltan");
    await historiaNuevaParaLaCola(registro);
  }

  let orden = siguienteOrden(remoto.assets);
  const videos = plan.map((v) => ({ orden: orden++, ...v, subido: false }));
  await escribirJSON(PLAN, { creado: new Date().toISOString(), todo: true, videos });
  console.log(`Plan de ${videos.length} ${videos.length === 1 ? "vídeo" : "vídeos"}:`);
  for (const v of videos) console.log(`  ${etiqueta(v)}${v.nueva ? " (empieza, de la cola)" : ""}`);

  for (const [i, v] of videos.entries()) {
    console.log(`\n[${i + 1}/${videos.length}] ${etiqueta(v)}`);
    // Antes de gastar en ElevenLabs: ¿sigue haciendo falta? (producir lo vuelve a mirar)
    await comprobarAntesDeSubir(gh, v);
    // Como `seguir`, pero los encargos (alargar, dirigir) los responde Claude Code al momento.
    for (let n = 0; ; n++) {
      const r = await revisar(v);
      if (r.listo) break;
      if (n >= MAX_RESPUESTAS) throw new Error(`Claude Code no consigue dejar listo el vídeo: mira ${rel(r.encargo)}`);
      console.log(`  Claude Code responde ${path.basename(r.encargo)}${r.errores ? " (corrige lo que no pasó la validación)" : ""}…`);
      await responderEncargo(r.encargo);
    }
    await producir(gh, v);
    v.subido = true;
    await escribirJSON(PLAN, { creado: new Date().toISOString(), todo: true, videos });
  }
  await fs.rm(DIR_PREPARAR, { recursive: true, force: true });
  sincronizar(`Vídeos preparados en local: ${videos.length} ${videos.length === 1 ? "vídeo" : "vídeos"}`);
};

const ordenTodo = async () => {
  const dias = Number(process.argv[3]);
  if (!Number.isInteger(dias) || dias < 1 || dias > DIAS_MAX) {
    fallar(`Uso: ./preparar-todo.sh <días>, entre 1 y ${DIAS_MAX} (p. ej. 3: deja preparados los vídeos de 3 días, contando los que ya hay).`);
  }
  const gh = clienteGitHub();
  const rama = await gh.ramaPrincipal();
  if (git("branch", "--show-current") !== rama) fallar(`Estás en otra rama: cámbiate a ${rama} (el workflow solo ve lo que hay ahí).`);
  const objetivo = dias * configHorario().horas.length;
  // Aquí nada usa la API de Claude: sin la clave, una llamada por error fallaría en vez de cobrar.
  delete process.env.ANTHROPIC_API_KEY;
  const inicio = Date.now();
  try {
    for (let ronda = 1; ; ronda++) {
      try {
        await rondaTodo(gh, objetivo);
        break;
      } catch (e) {
        if (!e.conflicto || ronda >= RONDAS) throw e;
        console.warn(`\n${e.message}. GitHub cambió mientras preparaba: vuelvo a planificar (ronda ${ronda + 1} de ${RONDAS}).`);
      }
    }
  } catch (e) {
    // Lo hecho hasta aquí no se pierde: lo subido sigue en GitHub y lo dirigido se commitea.
    try {
      sincronizar("Vídeos preparados en local (a medias)");
    } catch {}
    console.error(`\nError: ${e.stack ?? e.message}\nVuelve a ejecutar ./preparar-todo.sh ${dias}: sigue desde lo que ya está subido.`);
    process.exitCode = 1;
  } finally {
    console.log(`\nTiempo: ${Math.round((Date.now() - inicio) / 60_000)} min. Claude Code: ${llamadasClaudeCode.total} llamadas, de tu suscripción (sin API). ElevenLabs: lo de cada audio nuevo.`);
  }
};

const ordenDescartar = async () => {
  await fs.rm(DIR_PREPARAR, { recursive: true, force: true });
  console.log("Plan descartado. Lo ya subido sigue en GitHub; la dirección ya aplicada sigue en historia.json.");
};

const ordenes = { estado: ordenEstado, plan: ordenPlan, seguir: () => ordenSeguir(), descartar: ordenDescartar, todo: ordenTodo };
const orden = process.argv[2] ?? "estado";
if (!ordenes[orden]) fallar(`Orden desconocida "${orden}". Valen: ${Object.keys(ordenes).join(", ")}`);
try {
  await ordenes[orden]();
} catch (e) {
  console.error(`\nError: ${e.stack ?? e.message}`);
  process.exit(1);
}
