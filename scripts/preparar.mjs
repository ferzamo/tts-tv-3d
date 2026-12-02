// Vídeos preparados en local: el audio, la dirección y el render de los próximos vídeos de la cola
// se hacen en tu ordenador (en el Mac, Remotion usa la GPU con ANGLE) y los vídeos se suben a la
// release borrador "pendientes" de GitHub (scripts/lib/pendientes.mjs). En cada franja, el
// workflow publica el más antiguo en segundos (scripts/publicar.mjs) y solo renderiza en Actions si
// no queda ninguno.
//
// No llama a la API de Claude: la dirección (y alargar un guion que se quede corto) queda como
// encargo en salida/preparar/<orden>-<tipo>/, con el mismo prompt, el mismo schema y las mismas
// validaciones que la API, para que lo responda Claude Code. Solo se paga ElevenLabs (y lo ya
// generado está en .cache/elevenlabs).
//
//   npm run preparar                  lo preparado en GitHub, la cola y el plan a medias
//   npm run preparar -- plan [N]      1. coge los N siguientes de la cola que no estén ya preparados
//                                        (3 por defecto), genera su audio y deja los encargos
//   npm run preparar -- seguir        2. aplica las respuestas a los encargos (respuesta.json); cuando
//                                        no falta ninguna, renderiza y sube los vídeos, en orden
//   npm run preparar -- descartar     olvida el plan a medias (lo ya subido se queda en GitHub)
//
// Después de subir: commit y push de videos/ (la dirección y los alargados van ahí).
//
// Todo de una vez y sin intervención, también sin la API de Claude:
//   ./preparar-todo.sh <días>         (= node --env-file=.env scripts/preparar.mjs todo <días>)
// Deja preparados los vídeos de esos días (3 al día, contando los que ya hay en GitHub). Si la cola
// se acaba, Claude Code escribe guiones nuevos (skill guion-para-la-cola). Lo que harías tú en
// Claude Code lo hace Claude Code sin interfaz (`claude -p`, lib/claude-code.mjs), con tu
// suscripción. Hace los commits y los push.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { claudeCode, llamadasClaudeCode } from "./lib/claude-code.mjs";
import { guionesEnCola } from "./lib/cola.mjs";
import { configHorario } from "./lib/config.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { DURACION_MINIMA, PALABRAS_MIN, PALABRAS_POR_SEGUNDO, contarPalabras } from "./lib/guion.mjs";
import { agruparAssets, assetsDe, nombreAsset, releasePendientes, siguienteOrden } from "./lib/pendientes.mjs";
import { estaPublicado, leerRegistro } from "./lib/registro.mjs";
import { DIR_PREPARADOS, DIR_PREPARAR, RAIZ, VIDEO, dirVideo, esPrincipal, rutaGuion } from "./lib/rutas.mjs";
import { comprobarDireccion, encargoDireccion, normalizarDireccion } from "./direccion.mjs";
import { comprobarAlargado, prepararAlargado } from "./guion.mjs";
import { renderizarVideo } from "./render.mjs";
import { generarAudio, prepararVideo } from "./voz.mjs";

const PLAN = path.join(DIR_PREPARAR, "plan.json");
const POR_DEFECTO = 3;
const MAXIMO = 30;

const rel = (ruta) => path.relative(RAIZ, ruta);
const fallar = (mensaje) => {
  console.error(mensaje);
  process.exit(1);
};
const leerGuion = (id) => leerJSON(rutaGuion(id));
const rutaDireccion = (id) => path.join(dirVideo(id), "direccion.json");
const etiqueta = (v) => `${String(v.orden).padStart(4, "0")} · «${v.titulo}»`;

/** Huella del texto de un guion: si cambia (p. ej. se alarga), un encargo hecho antes ya no vale. */
const huella = (g) => crypto.createHash("sha256").update(JSON.stringify([g.hook, g.frases, g.reparto, g.sets])).digest("hex").slice(0, 16);

// --- Encargos para Claude Code ---------------------------------------------------------------

const dirEncargo = (v, tipo) => path.join(DIR_PREPARAR, `${String(v.orden).padStart(4, "0")}-${tipo}`);

const TITULOS = {
  alargar: (v) => `alargar «${v.titulo}»`,
  direccion: (v) => `dirección de «${v.titulo}»`,
};
const QUE_DEVOLVER = {
  alargar: () => "el guion completo, alargado",
  direccion: () => "un plano para cada frase",
};

/** Escribe un encargo (prompt.md, system.md, peticion.md, schema.json y contexto.json) y lo devuelve como bloqueo. */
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

/**
 * Aplica la respuesta a un encargo, si la hay. `aplicar(guion, datos)` devuelve { errores } o
 * { hecho } (y guarda lo que toque). Devuelve:
 *   { hecho }     aplicada (el encargo se borra)
 *   { bloqueo }   falta la respuesta o no pasa la validación (queda en errores.md)
 *   {}            no había encargo, o era de una versión anterior del guion (se borra)
 */
const aplicarRespuesta = async (v, tipo, guion, aplicar) => {
  const dir = dirEncargo(v, tipo);
  if (!(await existe(dir))) return {};
  const contexto = await leerJSON(path.join(dir, "contexto.json"));
  if (contexto.huella !== huella(guion)) {
    await fs.rm(dir, { recursive: true, force: true });
    return {};
  }
  const rutaRespuesta = path.join(dir, "respuesta.json");
  if (!(await existe(rutaRespuesta))) return { bloqueo: { listo: false, encargo: dir } };
  let datos;
  try {
    datos = JSON.parse(await fs.readFile(rutaRespuesta, "utf8"));
  } catch (e) {
    await fs.writeFile(path.join(dir, "errores.md"), `- respuesta.json no es un JSON válido: ${e.message}\n`);
    console.warn(`  ${rel(rutaRespuesta)} no es un JSON válido: ${e.message}`);
    return { bloqueo: { listo: false, encargo: dir, errores: true } };
  }
  const r = await aplicar(guion, datos);
  if (r.errores) {
    await fs.writeFile(path.join(dir, "errores.md"), r.errores.map((e) => `- ${e}`).join("\n") + "\n");
    console.warn(`  ${rel(rutaRespuesta)} no pasa la validación (${r.errores.length} problemas):\n    - ${r.errores.join("\n    - ")}`);
    return { bloqueo: { listo: false, encargo: dir, errores: true } };
  }
  await fs.rm(dir, { recursive: true, force: true });
  return { hecho: r.hecho };
};

const aplicarAlargado = async (guion, datos) => {
  const r = await comprobarAlargado(guion, datos);
  if (r.errores) return r;
  await escribirJSON(rutaGuion(guion.id), r.guion);
  // La dirección de antes ya no vale: las frases han cambiado.
  await fs.rm(rutaDireccion(guion.id), { force: true });
  return { hecho: r.guion };
};

const aplicarDireccion = async (guion, datos) => {
  const direccion = normalizarDireccion(datos.planos ?? []);
  const errores = await comprobarDireccion(direccion, guion);
  if (errores.length) return { errores };
  await escribirJSON(rutaDireccion(guion.id), direccion);
  return { hecho: direccion };
};

const encargarAlargado = async (v, guion, { palabras, motivo }) => {
  console.log(`  se queda corto (${motivo}): hay que alargarlo`);
  return encargar(v, "alargar", { ...(await prepararAlargado({ guion, palabras, motivo })), contexto: { huella: huella(guion) } });
};

/**
 * Deja un vídeo listo para renderizar, como diario.mjs pero sin la API: alarga el guion si se
 * queda corto (de palabras o de audio) y le pone la dirección. Lo que tiene que hacer Claude Code
 * queda como encargo. Devuelve { listo: true, duracion } o { listo: false, encargo }.
 */
const revisar = async (v) => {
  let guion = await leerGuion(v.video);

  // 1. Si se pidió alargarlo, aplicar la respuesta.
  const alargado = await aplicarRespuesta(v, "alargar", guion, aplicarAlargado);
  if (alargado.bloqueo) return alargado.bloqueo;
  if (alargado.hecho) {
    guion = alargado.hecho;
    console.log(`  alargado: ${contarPalabras(guion)} palabras`);
  }

  // 2. Antes de pagar el audio: ¿llega a las palabras mínimas?
  const palabras = contarPalabras(guion);
  if (palabras < PALABRAS_MIN) return encargarAlargado(v, guion, { motivo: `tiene ${palabras} palabras y el mínimo son ${PALABRAS_MIN}` });

  // 3. Audio (lo ya generado sale de .cache/elevenlabs) y su duración real.
  const tiempos = await generarAudio({ guion });
  if (tiempos.duration < DURACION_MINIMA) {
    const faltan = Math.ceil((DURACION_MINIMA + 4 - tiempos.duration) * PALABRAS_POR_SEGUNDO);
    return encargarAlargado(v, guion, { palabras: palabras + faltan, motivo: `el audio dura ${tiempos.duration.toFixed(1)} s y el mínimo son ${DURACION_MINIMA}` });
  }

  // 4. Dirección (no cambia el audio).
  const dirigido = await aplicarRespuesta(v, "direccion", guion, aplicarDireccion);
  if (dirigido.bloqueo) return dirigido.bloqueo;
  if (dirigido.hecho) console.log(`  dirigido: ${dirigido.hecho.length} planos`);
  if (!(await existe(rutaDireccion(v.video)))) {
    return encargar(v, "direccion", { ...(await encargoDireccion(guion, tiempos)), contexto: { huella: huella(guion) } });
  }
  return { listo: true, duracion: tiempos.duration };
};

// --- GitHub ----------------------------------------------------------------------------------

/**
 * Error porque GitHub cambió mientras se preparaba (p. ej. Actions publicó un vídeo):
 * `./preparar-todo.sh` vuelve a planificar con el estado nuevo; a mano, se descarta el plan.
 */
const conflicto = (mensaje) => Object.assign(new Error(mensaje), { conflicto: true });

const normalizarRegistro = (r) => ({ videos: r.videos ?? [], avisos: r.avisos ?? {} });

/** Lo que hay en GitHub: el registro de la rama principal y los vídeos ya preparados. */
const estadoRemoto = async (gh, { crear = false } = {}) => {
  const rama = await gh.ramaPrincipal();
  const registro = normalizarRegistro(JSON.parse(await gh.leerArchivo("videos/registro.json", rama)));
  const release = await releasePendientes(gh, { crear });
  const assets = await assetsDe(gh, release);
  return { rama, registro, release, assets, ...agruparAssets(assets) };
};

/**
 * Justo antes de subir un vídeo: que no esté publicado ni preparado ya (p. ej. si Actions lo
 * renderizó mientras tanto). Borra las subidas a medias de ese mismo vídeo. Devuelve el estado de
 * GitHub y `yaSubido` (si ya estaba subido entero: p. ej. se cortó justo después de subirlo).
 */
const comprobarAntesDeSubir = async (gh, v) => {
  const remoto = await estadoRemoto(gh, { crear: true });
  if (estaPublicado(remoto.registro, v.video)) throw conflicto(`«${v.titulo}» ya se publicó (¿lo generó Actions mientras tanto?). Descarta el plan y haz otro.`);
  const preparado = remoto.videos.find((x) => x.video === v.video);
  if (preparado && preparado.orden === v.orden) return { ...remoto, yaSubido: true };
  if (preparado) throw conflicto(`«${v.titulo}» ya está preparado en GitHub (${preparado.mp4.name}). Descarta el plan y haz otro.`);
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
  const datos = await prepararVideo(v.video);
  if (datos.tiempos.duration < DURACION_MINIMA) throw new Error(`El audio dura ${datos.tiempos.duration.toFixed(1)} s: vuelve a ejecutar \`seguir\``);
  console.log("  renderizando…");
  const inicio = Date.now();
  const { duracion } = await renderizarVideo({ datos });
  if (duracion < DURACION_MINIMA) throw new Error(`El vídeo dura ${duracion.toFixed(1)} s`);
  const { size } = await fs.stat(VIDEO);
  console.log(`  vídeo: ${duracion.toFixed(1)} s, ${(size / 1024 / 1024).toFixed(1)} MB, en ${Math.round((Date.now() - inicio) / 60_000)} min`);

  // Y otra vez justo antes de subir, por si algo cambió durante el render.
  const { release, yaSubido } = await comprobarAntesDeSubir(gh, v);
  if (!yaSubido) {
    const guion = await leerGuion(v.video);
    const meta = path.join(DIR_PREPARAR, nombreAsset(v, "json"));
    await escribirJSON(meta, { orden: v.orden, video: v.video, titulo: guion.titulo, duracion: datos.tiempos.duration, descripcion: guion.caption.trim(), preparado: new Date().toISOString() });
    // Primero el vídeo y luego el JSON: sin el JSON, la subida no cuenta.
    await gh.subirAsset(release, nombreAsset(v, "mp4"), VIDEO, "video/mp4");
    await gh.subirAsset(release, nombreAsset(v, "json"), meta, "application/json");
    await fs.rm(meta, { force: true });
  }
  await fs.mkdir(DIR_PREPARADOS, { recursive: true });
  await fs.copyFile(VIDEO, path.join(DIR_PREPARADOS, nombreAsset(v, "mp4")));
  console.log(`  subido a GitHub (copia en ${rel(path.join(DIR_PREPARADOS, nombreAsset(v, "mp4")))})`);
};

/** Los guiones de la cola que aún no están preparados ni publicados, en orden. */
const porPreparar = async (registro, remoto) => {
  const preparados = new Set(remoto.videos.map((v) => v.video));
  return (await guionesEnCola(registro)).filter((g) => !preparados.has(g.id));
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
    for (const b of bloqueados) console.log(`  - ${rel(path.join(b.encargo, "prompt.md"))} → respuesta.json${b.errores ? " (corrige lo de errores.md)" : ""}`);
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
  console.log(`Falta subir la dirección (y lo alargado) que queda en videos/:\n  git add videos && git commit -m "Vídeos preparados en local" && git pull --rebase && git push`);
};

const ordenPlan = async () => {
  const n = Number(process.argv[3] ?? POR_DEFECTO);
  if (!Number.isInteger(n) || n < 1 || n > MAXIMO) fallar(`N tiene que ser un número entre 1 y ${MAXIMO}.`);
  const anterior = await leerPlan();
  if (anterior?.videos.some((v) => !v.subido)) fallar("Hay un plan a medias: termínalo con `npm run preparar -- seguir` o descártalo con `npm run preparar -- descartar`.");

  const gh = clienteGitHub();
  const remoto = await estadoRemoto(gh);
  const registro = await leerRegistro();
  if (JSON.stringify(registro) !== JSON.stringify(remoto.registro)) {
    fallar(`Tu videos/registro.json no es el de GitHub (${remoto.rama}): el workflow lo cambia al publicar. Haz \`git pull --rebase\` y vuelve a empezar.`);
  }
  const siguientes = (await porPreparar(registro, remoto)).slice(0, n);
  if (!siguientes.length) fallar("No hay nada que preparar: la cola está vacía. Escribe guiones con la skill guion-para-la-cola.");

  let orden = siguienteOrden(remoto.assets);
  const plan = { creado: new Date().toISOString(), videos: siguientes.map((g) => ({ orden: orden++, video: g.id, titulo: g.titulo, subido: false })) };
  const pendientes = remoto.videos.filter((p) => !estaPublicado(registro, p.video));
  console.log(`Ya preparados en GitHub: ${pendientes.length}. Plan de ${plan.videos.length} más:`);
  for (const v of plan.videos) console.log(`  ${etiqueta(v)}`);
  if (siguientes.length < n) console.log(`\nLa cola se acaba: solo hay ${siguientes.length} de ${n}. Escribe más con la skill guion-para-la-cola.`);
  await fs.rm(DIR_PREPARAR, { recursive: true, force: true });
  await escribirJSON(PLAN, plan);
  await ordenSeguir(plan);
};

const ordenEstado = async () => {
  const gh = clienteGitHub();
  const remoto = await estadoRemoto(gh);
  const registro = await leerRegistro();
  const titulo = async (id) => (await leerJSON(rutaGuion(id), null))?.titulo ?? id;
  const { horas } = configHorario();
  const vigentes = remoto.videos.filter((v) => !estaPublicado(remoto.registro, v.video));
  console.log(`Preparados en GitHub: ${vigentes.length} (${(vigentes.length / horas.length).toFixed(1)} días a ${horas.length} al día), en el orden en que se publicarán:`);
  for (const v of remoto.videos) {
    const ya = estaPublicado(remoto.registro, v.video) ? " (ya publicado: el workflow lo borrará)" : "";
    console.log(`  ${String(v.orden).padStart(4, "0")} · «${await titulo(v.video)}»${ya}`);
  }
  if (remoto.incompletos.length) console.log(`  + ${remoto.incompletos.length} assets de subidas a medias (se reemplazan al volver a subir)`);
  if (JSON.stringify(registro) !== JSON.stringify(remoto.registro)) console.log(`\nTu registro local no está al día con ${remoto.rama}: haz \`git pull --rebase\`.`);
  console.log(`\nGuiones en la cola sin preparar: ${(await porPreparar(registro, remoto)).length}.`);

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
/** Veces que se responde un mismo vídeo (alargar, corregir, dirigir…) antes de rendirse. */
const MAX_RESPUESTAS = 6;

const git = (...args) => {
  const r = spawnSync("git", args, { cwd: RAIZ, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
};

/** Commitea lo que haya cambiado en videos/ y assets/ (solo eso) y sincroniza: pull --rebase y push. */
const sincronizar = (mensaje) => {
  const rutas = ["videos", "assets"];
  git("add", "-A", "--", ...rutas);
  if (spawnSync("git", ["diff", "--cached", "--quiet", "--", ...rutas], { cwd: RAIZ }).status !== 0) {
    git("commit", "-q", "-m", mensaje, "--", ...rutas);
    console.log(`  commit: ${mensaje}`);
  }
  git("pull", "-q", "--rebase", "--autostash");
  if (git("rev-list", "--count", "@{upstream}..HEAD") !== "0") git("push", "-q");
};

const leerSiHay = async (ruta) => ((await existe(ruta)) ? fs.readFile(ruta, "utf8") : null);

/**
 * Responde un encargo con Claude Code sin interfaz: el mismo prompt (system y petición) y el mismo
 * schema que recibiría la API, sin herramientas. Si la respuesta anterior no pasó la validación,
 * se le devuelve con sus problemas (errores.md) para que la corrija.
 */
const responderEncargo = async (dir) => {
  let peticion = await fs.readFile(path.join(dir, "peticion.md"), "utf8");
  const errores = await leerSiHay(path.join(dir, "errores.md"));
  const anterior = await leerSiHay(path.join(dir, "respuesta.json"));
  if (errores && anterior) peticion += `\n\n---\n\nYa respondiste esto:\n\n${anterior}\nNo pasa la validación:\n${errores}\nCorrígelo y devuelve la respuesta completa otra vez.`;
  const r = await claudeCode({ prompt: peticion, systemFile: path.join(dir, "system.md"), schema: await leerJSON(path.join(dir, "schema.json")), effort: "medium" });
  await escribirJSON(path.join(dir, "respuesta.json"), r.structured_output);
  await fs.rm(path.join(dir, "errores.md"), { force: true });
};

/** Lo que se le pide a Claude Code para escribir un guion nuevo para la cola. */
const PEDIDO_GUION = `Escribe UN guion nuevo para la cola de este proyecto. Lee entero .claude/skills/guion-para-la-cola/SKILL.md y sigue sus pasos: encargo (sin --tema), guion hasta que valide y guardar. No crees sets nuevos: usa los del catálogo.

Reglas de esta ejecución:
- La ha lanzado un script y nadie va a contestar preguntas: decide tú y termina el trabajo.
- No hagas nada con git (ni pull, ni commit, ni push) ni con la API de Claude: de eso se encarga el script.
- Los únicos comandos que puedes ejecutar son \`node scripts/cola.mjs …\`.
- Cuando \`cola.mjs guardar\` haya dejado el guion en la cola, responde solo con su id.`;

/** Escribe un guion nuevo con Claude Code, lo deja en la cola y lo sube. */
const guionNuevoParaLaCola = async (registro) => {
  console.log("\nLa cola se acaba: Claude Code escribe un guion nuevo…");
  const antes = new Set((await guionesEnCola(registro)).map((g) => g.id));
  await claudeCode({ prompt: PEDIDO_GUION, effort: "high", minutos: 30, allowedTools: ["Read", "Write", "Edit", "Glob", "Grep", "Skill", "Bash(node scripts/cola.mjs:*)"] });
  const g = (await guionesEnCola(registro)).find((x) => !antes.has(x.id));
  if (!g) throw new Error("Claude Code terminó sin dejar ningún guion nuevo en la cola (lo que hizo está en salida/encargo/)");
  console.log(`  «${g.titulo}» (${g.tema}), en la cola`);
  // Ya, antes de subir su vídeo: el workflow necesita su guion.json para publicarlo.
  sincronizar(`Guion para la cola: «${g.titulo}» (${g.tema})`);
};

/**
 * Una ronda: sincroniza, coge lo que falta para llegar a `objetivo` vídeos preparados (escribiendo
 * guiones si la cola se acaba) y prepara, renderiza y sube cada vídeo, en orden.
 */
const rondaTodo = async (gh, objetivo) => {
  sincronizar("Vídeos preparados en local");
  const anterior = await leerPlan();
  if (anterior?.videos.some((v) => !v.subido)) console.log("Descarto el plan a medias que había: se rehace con el estado de ahora.");
  await fs.rm(DIR_PREPARAR, { recursive: true, force: true });

  const remoto = await estadoRemoto(gh);
  await limpiarCopias(remoto);
  const registro = await leerRegistro();
  if (JSON.stringify(registro) !== JSON.stringify(remoto.registro)) throw conflicto(`videos/registro.json acaba de cambiar en GitHub (${remoto.rama})`);
  const pendientes = remoto.videos.filter((p) => !estaPublicado(registro, p.video));
  const { horas } = configHorario();
  const falta = objetivo - pendientes.length;
  console.log(`\nPreparados en GitHub: ${pendientes.length} de ${objetivo} (${objetivo / horas.length} días a ${horas.length} al día).`);
  if (falta <= 0) {
    console.log("No falta ninguno.");
    return;
  }
  while ((await porPreparar(registro, remoto)).length < falta) await guionNuevoParaLaCola(registro);

  let orden = siguienteOrden(remoto.assets);
  const videos = (await porPreparar(registro, remoto)).slice(0, falta).map((g) => ({ orden: orden++, video: g.id, titulo: g.titulo, subido: false }));
  await escribirJSON(PLAN, { creado: new Date().toISOString(), todo: true, videos });
  console.log(`Plan de ${videos.length} ${videos.length === 1 ? "vídeo" : "vídeos"}:`);
  for (const v of videos) console.log(`  ${etiqueta(v)}`);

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
    // La dirección de este vídeo, ya: si algo falla después, no se pierde.
    sincronizar(`Dirección de «${v.titulo}»`);
  }
  await fs.rm(DIR_PREPARAR, { recursive: true, force: true });
  sincronizar(`Vídeos preparados en local: ${videos.length} ${videos.length === 1 ? "vídeo" : "vídeos"}`);
};

const ordenTodo = async () => {
  const dias = Number(process.argv[3]);
  if (!Number.isInteger(dias) || dias < 1 || dias > DIAS_MAX) fallar(`Uso: ./preparar-todo.sh <días>, entre 1 y ${DIAS_MAX} (p. ej. 3: deja preparados los vídeos de 3 días, contando los que ya hay).`);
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
  console.log("Plan descartado. Lo ya subido sigue en GitHub; la dirección ya aplicada sigue en videos/.");
};

if (esPrincipal(import.meta)) {
  const ordenes = { estado: ordenEstado, plan: ordenPlan, seguir: () => ordenSeguir(), descartar: ordenDescartar, todo: ordenTodo };
  const orden = process.argv[2] ?? "estado";
  if (!ordenes[orden]) fallar(`Orden desconocida "${orden}". Valen: ${Object.keys(ordenes).join(", ")}`);
  try {
    await ordenes[orden]();
  } catch (e) {
    console.error(`\nError: ${e.stack ?? e.message}`);
    process.exit(1);
  }
}
