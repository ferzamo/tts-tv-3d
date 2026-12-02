// Hacer un vídeo en local, de principio a fin (README, sección 15):
//
//   ./hacer-video.sh        (= caffeinate -i node --env-file=.env scripts/hacer-video.mjs)
//
// 1. Claude Code (`claude -p`, con tu suscripción: nada de API) escribe 3 guiones de temas
//    distintos, con el prompt, el schema y las validaciones de scripts/guion.mjs, y se enseña un
//    resumen de cada uno.
// 2. Eliges uno y, si quieres, pides cambios: Claude Code lo reescribe y lo vuelves a ver.
// 3. Se guarda en videos/<id>/. Si el guion pide un set o actores nuevos, se crean (el set lo
//    construye Claude Code con la skill set-nuevo) y se quedan en el catálogo para otros vídeos.
// 4. Se genera la voz (ElevenLabs), Claude Code lo alarga si se queda corto y lo dirige, se
//    renderiza con la GPU y se sube a la release "pendientes": el workflow lo publica en la
//    siguiente franja libre. Copia en preparados/.
//
// Hace los commits y los push de videos/ y de lo que cree (actores, sets y sus piezas). Si algo falla a medias, volver a ejecutarlo
// ofrece terminar ese vídeo. Los encargos que responde Claude Code quedan en salida/encargo/
// (guiones) y salida/preparar/ (alargar y dirigir) mientras dura.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import readline from "node:readline/promises";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { cargarBiblioteca } from "./lib/catalogo3d.mjs";
import { claudeCode, llamadasClaudeCode } from "./lib/claude-code.mjs";
import { guionesEnCola } from "./lib/cola.mjs";
import { configHorario } from "./lib/config.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { DURACION_MINIMA, PALABRAS_MIN, PALABRAS_POR_SEGUNDO, contarPalabras } from "./lib/guion.mjs";
import { agruparAssets, assetsDe, leerNombreAsset, nombreAsset, releasePendientes, siguienteOrden } from "./lib/pendientes.mjs";
import { elegirTemas, leerConfirmacion, leerEleccion, resumenGuion } from "./lib/propuestas.mjs";
import { estaPublicado, leerRegistro, recientes, reglasVariedad } from "./lib/registro.mjs";
import { DIR_ENCARGO, DIR_PREPARADOS, DIR_PREPARAR, DIR_REVISION, RAIZ, VIDEO, dirVideo, esPrincipal, rutaGuion } from "./lib/rutas.mjs";
import { HERRAMIENTAS_SET, encargoSet, guardarActoresNuevos, problemasSetConstruido } from "./lib/nuevos.mjs";
import { leerTemas, temaDe } from "./lib/temas.mjs";
import { comprobarDireccion, encargoDireccion, normalizarDireccion } from "./direccion.mjs";
import { comprobarAlargado, comprobarGuion, paraClaude, prepararAlargado, prepararEncargo } from "./guion.mjs";
import { renderizarVideo } from "./render.mjs";
import { generarAudio, prepararVideo } from "./voz.mjs";

/** Guiones que se proponen cada vez. */
const PROPUESTAS = 3;
/** Veces que Claude Code corrige un guion que no pasa la validación. */
const INTENTOS_GUION = 3;
/** Veces que se responde un encargo del vídeo (alargar, corregir, dirigir…) antes de rendirse. */
const MAX_RESPUESTAS = 6;
/** Veces que Claude Code intenta construir un set nuevo. */
const INTENTOS_SET = 2;
/** Lo que se commitea: los guiones y, cuando se crean, los actores o el set con sus piezas nuevas. */
const RUTAS_VIDEO = ["videos"];
const RUTAS_ACTORES = [...RUTAS_VIDEO, "assets/3d/actores/actores.json"];
const RUTAS_SET = [...RUTAS_VIDEO, "assets/3d/sets", "assets/3d/piezas/piezas.json", "src/piezas.ts", "src/texturas.ts"];

const rel = (ruta) => path.relative(RAIZ, ruta);
const fallar = (mensaje) => {
  console.error(mensaje);
  process.exit(1);
};
const leerGuion = (id) => leerJSON(rutaGuion(id));
const rutaDireccion = (id) => path.join(dirVideo(id), "direccion.json");

const preguntar = async (texto) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(texto)).trim();
  } finally {
    rl.close();
  }
};

// --- Git ---------------------------------------------------------------------------------------

const git = (...args) => {
  const r = spawnSync("git", args, { cwd: RAIZ, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
};

/** Commitea lo que haya cambiado en `rutas` (solo eso) y sincroniza: pull --rebase y push. */
const sincronizar = (mensaje, rutas = RUTAS_VIDEO) => {
  git("add", "-A", "--", ...rutas);
  if (spawnSync("git", ["diff", "--cached", "--quiet", "--", ...rutas], { cwd: RAIZ }).status !== 0) {
    git("commit", "-q", "-m", mensaje, "--", ...rutas);
    console.log(`  commit: ${mensaje}`);
  }
  git("pull", "-q", "--rebase", "--autostash");
  if (git("rev-list", "--count", "@{upstream}..HEAD") !== "0") git("push", "-q");
};

// --- GitHub ------------------------------------------------------------------------------------

/** Error porque GitHub cambió mientras se preparaba (p. ej. el vídeo ya se publicó). */
const conflicto = (mensaje) => Object.assign(new Error(mensaje), { conflicto: true });

/** Lo que hay en la release "pendientes": { release, assets, videos, incompletos }. */
const estadoRelease = async (gh, { crear = false } = {}) => {
  const release = await releasePendientes(gh, { crear });
  const assets = await assetsDe(gh, release);
  return { release, assets, ...agruparAssets(assets) };
};

/**
 * Justo antes de subir: que no esté publicado ni preparado ya. Borra las subidas a medias de ese
 * mismo vídeo. Devuelve la release y `yaSubido` (si ya estaba subido entero con este orden).
 */
const comprobarAntesDeSubir = async (gh, v) => {
  const rama = await gh.ramaPrincipal();
  const registro = JSON.parse(await gh.leerArchivo("videos/registro.json", rama));
  if (estaPublicado(registro, v.video)) throw conflicto(`«${v.titulo}» ya está publicado`);
  const remoto = await estadoRelease(gh, { crear: true });
  const preparado = remoto.videos.find((x) => x.video === v.video);
  if (preparado && preparado.orden === v.orden) return { ...remoto, yaSubido: true };
  if (preparado) throw conflicto(`«${v.titulo}» ya está en "pendientes" (${preparado.mp4.name})`);
  for (const a of remoto.incompletos) if (leerNombreAsset(a.name)?.video === v.video) await gh.borrarAsset(a);
  return { ...remoto, yaSubido: false };
};

/** Borra de preparados/ las copias de lo que ya no está en la release (lo publicado). */
const limpiarCopias = async (remoto) => {
  const enRelease = new Set(remoto.videos.map((v) => v.mp4.name));
  for (const f of await fs.readdir(DIR_PREPARADOS).catch(() => [])) {
    if (f.endsWith(".mp4") && !enRelease.has(f)) await fs.rm(path.join(DIR_PREPARADOS, f), { force: true });
  }
};

// --- Guiones: propuestas, elección y cambios ----------------------------------------------------

/**
 * Claude Code escribe (o reescribe) un guion con el prompt de sistema y el schema del encargo. Si no
 * pasa la validación, se le devuelve con sus problemas. Devuelve { guion } o { errores }.
 */
const escribirGuion = async ({ dir, system, peticion, schema, comprobar }) => {
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const systemFile = path.join(dir, "system.md");
  await fs.writeFile(systemFile, system);
  await escribirJSON(path.join(dir, "schema.json"), schema);
  let prompt = peticion;
  let errores = [];
  for (let intento = 1; intento <= INTENTOS_GUION; intento++) {
    await fs.writeFile(path.join(dir, "peticion.md"), prompt);
    let datos;
    try {
      datos = (await claudeCode({ prompt, systemFile, schema, effort: "high", minutos: 20 })).structured_output;
    } catch (e) {
      errores = [e.message];
      continue;
    }
    await escribirJSON(path.join(dir, "respuesta.json"), datos);
    const r = await comprobar(datos);
    if (r.guion) return r;
    errores = r.errores;
    prompt = `${peticion}\n\n---\n\nYa respondiste esto:\n\n${JSON.stringify(datos, null, 1)}\n\nNo pasa la validación:\n- ${errores.join("\n- ")}\n\nCorrígelo y devuelve el guion completo otra vez.`;
  }
  return { errores };
};

/** Una ronda de propuestas: un guion por tema, en paralelo. Devuelve las que validan. */
const proponer = async (ctx, sesion) => {
  const temas = await leerTemas();
  const bib = await cargarBiblioteca();
  const { temaAnterior } = reglasVariedad(recientes(ctx.registro, ctx.cola), Object.keys(bib.sets));
  const elegidos = elegirTemas(temas, { anterior: temaAnterior, yaPropuestos: sesion.temas, n: PROPUESTAS });
  for (const t of elegidos) sesion.temas.add(t.id);
  const evitar = sesion.ideas.length
    ? `\n\nEn esta misma sesión ya se han propuesto estas ideas y no han convencido: no las repitas ni te parezcas a ellas.\n${sesion.ideas.map((i) => `- ${i}`).join("\n")}`
    : "";
  console.log(`\nClaude Code escribe ${elegidos.length} guiones (${elegidos.map((t) => t.nombre).join(", ")}). Tarda unos minutos…`);
  const ahora = new Date();
  const resultados = await Promise.all(
    elegidos.map(async (tema, i) => {
      const { system, usuario, schema, encargo } = await prepararEncargo({ ...ctx, tema, ahora });
      const r = await escribirGuion({
        dir: path.join(DIR_ENCARGO, `propuesta-${i + 1}`),
        system,
        peticion: usuario + evitar,
        schema,
        comprobar: (datos) => comprobarGuion(datos, encargo, ctx),
      });
      return { ...r, tema, encargo, system, schema };
    }),
  );
  for (const r of resultados.filter((x) => !x.guion)) console.warn(`  El de «${r.tema.nombre}» no ha salido bien: ${r.errores.slice(0, 3).join("; ")}`);
  const validas = resultados.filter((x) => x.guion);
  sesion.ideas.push(...validas.map((p) => `«${p.guion.titulo}»: ${p.guion.premisa}`));
  return validas;
};

const mostrar = (propuestas) => {
  for (const [i, p] of propuestas.entries()) console.log(`\n${resumenGuion(p.guion, { n: i + 1, tema: p.tema.nombre })}`);
};

/**
 * Aplica los cambios que pide quien elige y le enseña el resultado, hasta que lo acepte. Devuelve
 * el guion aceptado o null (vuelve a las propuestas). Los cambios se quedan en la propuesta.
 */
const conCambios = async (p, cambios, ctx) => {
  while (cambios) {
    console.log("\nClaude Code aplica los cambios…");
    const r = await escribirGuion({
      dir: path.join(DIR_ENCARGO, "cambios"),
      system: p.system,
      schema: p.schema,
      peticion: `Este guion lo escribiste tú:\n\n${JSON.stringify(paraClaude(p.guion), null, 1)}\n\nQuien lo va a producir pide estos cambios: «${cambios}». Aplícalos y devuelve el guion completo, cumpliendo todas las reglas (actualiza también el resumen).`,
      comprobar: (datos) => comprobarGuion(datos, p.encargo, ctx),
    });
    if (r.guion) {
      p.guion = r.guion;
      console.log(`\n${resumenGuion(p.guion, { tema: p.tema.nombre })}`);
    } else {
      console.warn(`\nNo ha salido (${r.errores.slice(0, 3).join("; ")}). Sigue como estaba:\n\n${resumenGuion(p.guion, { tema: p.tema.nombre })}`);
    }
    const c = leerConfirmacion(await preguntar("\n¿Lo hago así? [Enter] sí · escribe más cambios · «no» para volver a las propuestas: "));
    if (c.tipo === "si") return p.guion;
    if (c.tipo === "volver") return null;
    cambios = c.cambios;
  }
  return p.guion;
};

/** Propuestas → elección (con cambios) → el guion elegido, o null si se sale. */
const elegirGuion = async (ctx) => {
  const sesion = { temas: new Set(), ideas: [] };
  for (;;) {
    const propuestas = await proponer(ctx, sesion);
    if (!propuestas.length) {
      const r = await preguntar("\nNo ha salido ninguno. ¿Lo intento otra vez? [Enter] sí · «salir»: ");
      if (/^(q|salir|n|no)$/i.test(r)) return null;
      continue;
    }
    mostrar(propuestas);
    for (;;) {
      const e = leerEleccion(await preguntar(`\nElige 1-${propuestas.length} (puedes añadir cambios: «2, que el jefe sea una mujer») · «otros» · «salir»: `), propuestas.length);
      if (!e) {
        console.log("No te he entendido.");
        continue;
      }
      if (e.tipo === "salir") return null;
      if (e.tipo === "otros") break;
      const guion = await conCambios(propuestas[e.numero - 1], e.cambios, ctx);
      if (guion) return guion;
      mostrar(propuestas);
    }
  }
};

// --- Lo nuevo: actores y sets que pide el guion ---------------------------------------------------

/** El error de `npm run tipos`, o null si pasa. */
const errorDeTipos = () => {
  const r = spawnSync("npm", ["run", "-s", "tipos"], { cwd: RAIZ, encoding: "utf8" });
  return r.status === 0 ? null : `${r.stdout}${r.stderr}`.trim().split("\n").slice(-15).join("\n");
};

/** Lo que le falta a un set que pide el guion: guardado, con sus marcas y, si hay piezas nuevas, que compilen. */
const problemasDelSet = async (s) => {
  const problemas = problemasSetConstruido(s, await cargarBiblioteca());
  const tipos = spawnSync("git", ["diff", "--quiet", "HEAD", "--", "src"], { cwd: RAIZ }).status !== 0 ? errorDeTipos() : null;
  if (tipos) problemas.push(`npm run tipos falla:\n${tipos}`);
  return problemas;
};

/** Claude Code construye un set que pide el guion (con la skill set-nuevo) y lo guarda en el catálogo. */
const construirSet = async (guion, s, problemas) => {
  console.log(`\nSet nuevo «${s.id}»: lo construye Claude Code (piezas, marcas y cámaras, mirando sus fotogramas). Tarda un rato…`);
  // Lo que falta de un intento anterior (no hay nada si el set aún no existe: se empieza de cero).
  if (problemas.length === 1 && problemas[0].includes("no está guardado")) problemas = [];
  for (let intento = 1; intento <= INTENTOS_SET; intento++) {
    const r = await claudeCode({ prompt: await encargoSet(guion, s, problemas), allowedTools: HERRAMIENTAS_SET, effort: "high", minutos: 60 });
    problemas = await problemasDelSet(s);
    if (!problemas.length) {
      console.log(`  ${(r.result ?? "Hecho.").trim()}\n  Sus fotogramas: ${rel(path.join(DIR_REVISION, `set-${s.id}`))}/`);
      return;
    }
    console.warn(`  no ha quedado bien:\n    - ${problemas.join("\n    - ")}`);
  }
  throw new Error(`Claude Code no ha conseguido construir el set ${s.id}`);
};

/**
 * Crea lo nuevo que pide el guion (actores en actores.json y sets construidos) y lo quita del
 * guion: desde ahí es parte del catálogo, para este vídeo y para los siguientes.
 */
const crearNuevos = async (guion) => {
  if (guion.actoresNuevos?.length) {
    const ids = await guardarActoresNuevos(guion, await cargarBiblioteca());
    if (ids.length) console.log(`\nActores nuevos en el catálogo: ${ids.join(", ")}`);
    delete guion.actoresNuevos;
    await escribirJSON(rutaGuion(guion.id), guion);
    sincronizar(`Actores nuevos para «${guion.titulo}»: ${ids.join(", ") || "ya estaban"}`, RUTAS_ACTORES);
  }
  while (guion.setsNuevos?.length) {
    const s = guion.setsNuevos[0];
    const problemas = await problemasDelSet(s);
    if (problemas.length) await construirSet(guion, s, problemas);
    guion.setsNuevos = guion.setsNuevos.slice(1);
    if (!guion.setsNuevos.length) delete guion.setsNuevos;
    await escribirJSON(rutaGuion(guion.id), guion);
    sincronizar(`Set nuevo: ${s.id} (para «${guion.titulo}»)`, RUTAS_SET);
  }
};

// --- El vídeo: alargar, dirigir, render y subida -------------------------------------------------

/** Huella del texto de un guion: si cambia (p. ej. se alarga), un encargo hecho antes ya no vale. */
const huella = (g) => crypto.createHash("sha256").update(JSON.stringify([g.hook, g.frases, g.reparto, g.sets])).digest("hex").slice(0, 16);

const dirEncargo = (v, tipo) => path.join(DIR_PREPARAR, `${String(v.orden).padStart(4, "0")}-${tipo}`);

/** Deja un encargo (system.md, peticion.md, schema.json, contexto.json) para que lo responda Claude Code. */
const encargar = async (v, tipo, { system, usuario, schema, contexto }) => {
  const dir = dirEncargo(v, tipo);
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  await escribirJSON(path.join(dir, "schema.json"), schema);
  await escribirJSON(path.join(dir, "contexto.json"), contexto);
  await fs.writeFile(path.join(dir, "system.md"), system);
  await fs.writeFile(path.join(dir, "peticion.md"), usuario);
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
  const r = await aplicar(guion, await leerJSON(rutaRespuesta));
  if (r.errores) {
    await fs.writeFile(path.join(dir, "errores.md"), r.errores.map((e) => `- ${e}`).join("\n") + "\n");
    console.warn(`  la respuesta no pasa la validación (${r.errores.length} problemas):\n    - ${r.errores.slice(0, 8).join("\n    - ")}`);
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
  console.log(`  se queda corto (${motivo}): Claude Code lo alarga`);
  return encargar(v, "alargar", { ...(await prepararAlargado({ guion, palabras, motivo })), contexto: { huella: huella(guion) } });
};

/**
 * Deja el vídeo listo para renderizar: lo alarga si se queda corto (de palabras o de audio) y le
 * pone la dirección. Devuelve { listo: true } o { listo: false, encargo } (lo responde Claude Code).
 */
const revisar = async (v) => {
  let guion = await leerGuion(v.video);

  const alargado = await aplicarRespuesta(v, "alargar", guion, aplicarAlargado);
  if (alargado.bloqueo) return alargado.bloqueo;
  if (alargado.hecho) {
    guion = alargado.hecho;
    console.log(`  alargado: ${contarPalabras(guion)} palabras`);
  }

  // Antes de pagar el audio: ¿llega a las palabras mínimas?
  const palabras = contarPalabras(guion);
  if (palabras < PALABRAS_MIN) return encargarAlargado(v, guion, { motivo: `tiene ${palabras} palabras y el mínimo son ${PALABRAS_MIN}` });

  // Audio (lo ya generado sale de .cache/elevenlabs) y su duración real.
  const tiempos = await generarAudio({ guion });
  if (tiempos.duration < DURACION_MINIMA) {
    const faltan = Math.ceil((DURACION_MINIMA + 4 - tiempos.duration) * PALABRAS_POR_SEGUNDO);
    return encargarAlargado(v, guion, { palabras: palabras + faltan, motivo: `el audio dura ${tiempos.duration.toFixed(1)} s y el mínimo son ${DURACION_MINIMA}` });
  }

  // Dirección (no cambia el audio).
  const dirigido = await aplicarRespuesta(v, "direccion", guion, aplicarDireccion);
  if (dirigido.bloqueo) return dirigido.bloqueo;
  if (dirigido.hecho) console.log(`  dirigido: ${dirigido.hecho.length} planos`);
  if (!(await existe(rutaDireccion(v.video)))) {
    console.log("  Claude Code lo dirige…");
    return encargar(v, "direccion", { ...(await encargoDireccion(guion, tiempos)), contexto: { huella: huella(guion) } });
  }
  return { listo: true };
};

const leerSiHay = async (ruta) => ((await existe(ruta)) ? fs.readFile(ruta, "utf8") : null);

/**
 * Responde un encargo con Claude Code sin interfaz: el prompt (system y petición) y el schema, sin
 * herramientas. Si la respuesta anterior no pasó la validación, se le devuelve con sus problemas.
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

/** Renderiza el vídeo y lo sube a la release, con su JSON. Devuelve el nombre del mp4. */
const producir = async (gh, v) => {
  if ((await comprobarAntesDeSubir(gh, v)).yaSubido) {
    console.log("  ya estaba subido");
    return nombreAsset(v, "mp4");
  }
  const datos = await prepararVideo(v.video);
  console.log("  renderizando…");
  const inicio = Date.now();
  const { duracion } = await renderizarVideo({ datos });
  if (duracion < DURACION_MINIMA) throw new Error(`El vídeo dura ${duracion.toFixed(1)} s`);
  const { size } = await fs.stat(VIDEO);
  console.log(`  vídeo: ${duracion.toFixed(1)} s, ${(size / 1024 / 1024).toFixed(1)} MB, en ${Math.round((Date.now() - inicio) / 60_000)} min`);

  // Otra vez justo antes de subir, por si algo cambió durante el render.
  const { release, yaSubido } = await comprobarAntesDeSubir(gh, v);
  if (!yaSubido) {
    const guion = await leerGuion(v.video);
    await fs.mkdir(DIR_PREPARAR, { recursive: true });
    const meta = path.join(DIR_PREPARAR, nombreAsset(v, "json"));
    await escribirJSON(meta, { orden: v.orden, video: v.video, titulo: guion.titulo, duracion: datos.tiempos.duration, descripcion: guion.caption.trim(), preparado: new Date().toISOString() });
    // Primero el vídeo y luego el JSON: sin el JSON, la subida no cuenta.
    await gh.subirAsset(release, nombreAsset(v, "mp4"), VIDEO, "video/mp4");
    await gh.subirAsset(release, nombreAsset(v, "json"), meta, "application/json");
    await fs.rm(meta, { force: true });
  }
  await fs.mkdir(DIR_PREPARADOS, { recursive: true });
  await fs.copyFile(VIDEO, path.join(DIR_PREPARADOS, nombreAsset(v, "mp4")));
  return nombreAsset(v, "mp4");
};

/** Del guion (ya en videos/<id>/) al vídeo subido a "pendientes". */
const hacerVideo = async (gh, guion) => {
  await crearNuevos(guion);
  const remoto = await estadoRelease(gh, { crear: true });
  const v = { orden: siguienteOrden(remoto.assets), video: guion.id, titulo: guion.titulo };
  console.log(`\n«${guion.titulo}»`);
  await comprobarAntesDeSubir(gh, v);
  for (let n = 0; ; n++) {
    const r = await revisar(v);
    if (r.listo) break;
    if (n >= MAX_RESPUESTAS) throw new Error(`Claude Code no consigue dejar listo el vídeo: mira ${rel(r.encargo)}`);
    if (r.errores) console.log("  Claude Code corrige lo que no pasó la validación…");
    await responderEncargo(r.encargo);
  }
  const mp4 = await producir(gh, v);
  await fs.rm(DIR_PREPARAR, { recursive: true, force: true });
  sincronizar(`Vídeo hecho: «${guion.titulo}»`);
  const { videos } = await estadoRelease(gh);
  const { horas } = configHorario();
  console.log(`\nListo: «${guion.titulo}» está en "pendientes" (${videos.length} ${videos.length === 1 ? "vídeo" : "vídeos"} esperando).`);
  console.log(`Se publica en la siguiente franja libre (${horas.map((h) => `${h}:00`).join(", ")}). Copia: ${rel(path.join(DIR_PREPARADOS, mp4))}`);
};

// --- Principal ---------------------------------------------------------------------------------

const principal = async () => {
  if (!process.stdin.isTTY) fallar("hacer-video te pregunta qué guion hacer: ejecútalo en una terminal (./hacer-video.sh).");
  const gh = clienteGitHub();
  const rama = await gh.ramaPrincipal();
  if (git("branch", "--show-current") !== rama) fallar(`Estás en otra rama: cámbiate a ${rama} (el workflow solo ve lo que hay ahí).`);
  // Aquí nada usa la API de Claude: sin la clave, una llamada por error fallaría en vez de cobrar.
  delete process.env.ANTHROPIC_API_KEY;
  const inicio = Date.now();
  try {
    sincronizar("Vídeos hechos en local");
    const remoto = await estadoRelease(gh);
    await limpiarCopias(remoto);
    const registro = await leerRegistro();
    let cola = await guionesEnCola(registro);

    // Un guion que se quedó a medias (encolado, pero sin vídeo en "pendientes").
    const enRelease = new Set(remoto.videos.map((x) => x.video));
    const aMedias = cola.find((g) => !enRelease.has(g.id));
    if (aMedias) {
      const temas = await leerTemas();
      console.log(`\nHay un vídeo a medias:\n\n${resumenGuion(aMedias, { tema: temaDe(temas, aMedias.tema).nombre })}`);
      const r = leerConfirmacion(await preguntar("\n¿Lo termino? [Enter] sí · «no» para descartarlo y proponer guiones nuevos: "));
      if (r.tipo !== "volver") return await hacerVideo(gh, aMedias);
      await escribirJSON(rutaGuion(aMedias.id), { ...aMedias, status: "cancelled" });
      sincronizar(`Fuera de la cola: «${aMedias.titulo}»`);
      cola = await guionesEnCola(registro);
    }

    const guion = await elegirGuion({ registro, cola });
    if (!guion) {
      console.log("Nada que hacer.");
      return;
    }
    for (const campo of ["actoresNuevos", "setsNuevos"]) if (!guion[campo]?.length) delete guion[campo];
    guion.queued = new Date().toISOString();
    await escribirJSON(rutaGuion(guion.id), guion);
    await fs.rm(DIR_ENCARGO, { recursive: true, force: true });
    // Ya, antes del vídeo: el workflow necesita su guion.json para publicarlo.
    sincronizar(`Guion: «${guion.titulo}» (${guion.tema})`);
    await hacerVideo(gh, guion);
  } catch (e) {
    // Lo hecho hasta aquí no se pierde: lo subido sigue en GitHub y el guion y la dirección se
    // commitean. Un set a medias no: se queda en local y se termina al volver a ejecutarlo.
    try {
      sincronizar("Vídeo hecho en local (a medias)");
    } catch {}
    console.error(`\nError: ${e.stack ?? e.message}\nVuelve a ejecutar ./hacer-video.sh: te ofrecerá terminar este vídeo.`);
    process.exitCode = 1;
  } finally {
    console.log(`\nTiempo: ${Math.round((Date.now() - inicio) / 60_000)} min. Claude Code: ${llamadasClaudeCode.total} llamadas, de tu suscripción (sin API).`);
  }
};

if (esPrincipal(import.meta)) await principal();
