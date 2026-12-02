// Guiones (README, sección 19): el prompt, el schema (sale de los catálogos), el encargo con las
// reglas de variedad y la comprobación. Lo mismo sirve para la API (respaldo de Actions,
// escribirGuion) y para Claude Code en local (scripts/cola.mjs encargo → guion → guardar).
import fs from "node:fs/promises";
import { leerJSON } from "./lib/archivos.mjs";
import { cargarBiblioteca } from "./lib/catalogo3d.mjs";
import { cargarMusica } from "./lib/catalogos.mjs";
import { pedir } from "./lib/claude.mjs";
import { configHorario } from "./lib/config.mjs";
import { fechaLocal } from "./lib/dia.mjs";
import { FRASES_MAX, FRASES_MIN, PALABRAS_MAX, PALABRAS_MIN, contarPalabras } from "./lib/guion.mjs";
import { VENTANA_REPETIDOS, recientes, reglasVariedad } from "./lib/registro.mjs";
import { FAMOSOS } from "./lib/rutas.mjs";
import { elegirTema, leerTemas, temaDe } from "./lib/temas.mjs";
import { FRASE_MAX_PALABRAS, HOOK_MAX_PALABRAS, REPARTO_MAX, SETS_MAX, slug, validarGuion } from "./lib/validar.mjs";

/** Reintentos cuando la respuesta no pasa la validación (con la lista de problemas). */
export const REINTENTOS = 2;

const texto = (description) => ({ type: "string", ...(description ? { description } : {}) });
const unoDe = (valores, description) => ({ type: "string", enum: valores, ...(description ? { description } : {}) });
const nulable = (s) => ({ anyOf: [s, { type: "null" }] });
const objeto = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const lista = (items, description) => ({ type: "array", items, ...(description ? { description } : {}) });

/** Schema de la respuesta: un guion sin id ni tema (los pone el encargo). */
export const esquemaGuion = (bib, musica) => {
  const { actores } = bib;
  const luces = bib.luces.map((l) => l.id);
  const sets = Object.keys(bib.sets);
  const color = texto("Color hex, p. ej. #2b2f3a");
  return objeto({
    titulo: texto("Título del vídeo, como lo diría el narrador («Cómo tirarte un pedo sin que te echen la culpa»)"),
    premisa: texto("La idea en una frase"),
    famosos: lista(objeto({ nombre: texto(), porQue: texto("Por qué la gracia sale de quién es") }), "0 o 1 famosos"),
    datos: lista(objeto({ afirmacion: texto(), fuente: texto("Dónde se puede comprobar") }), "Solo en temas con datos; si no, []"),
    hook: texto(`Primera frase, la que sale en grande (como mucho ${HOOK_MAX_PALABRAS} palabras)`),
    caption: texto("Descripción para TikTok con 3-5 hashtags, sin llamadas a comentar ni seguir"),
    musica: unoDe(musica.map((m) => m.id), "Pista de fondo del catálogo"),
    reparto: lista(
      objeto({
        id: texto("Slug corto en minúsculas: tu, senora, becario…"),
        nombre: nulable(texto("Cómo lo llama el narrador («la señora del perfume»); null para «tú»")),
        actor: unoDe(actores.actores.map((a) => a.id)),
        vestuario: unoDe(Object.keys(actores.vestuarios)),
        colores: objeto({ arriba: color, abajo: color }),
        accesorios: lista(unoDe(Object.keys(actores.accesorios))),
      }),
      `1-${REPARTO_MAX} personajes; el primero es el protagonista`,
    ),
    sets: lista(unoDe(sets), `1-${SETS_MAX} sets`),
    frases: lista(
      objeto({
        texto: texto(`Lo que dice el narrador (como mucho ${FRASE_MAX_PALABRAS} palabras)`),
        set: unoDe(sets),
        luz: unoDe(luces),
        queSeVe: texto("Qué se ve, con actores del reparto, objetos y acciones del catálogo"),
      }),
      `${FRASES_MIN}-${FRASES_MAX} frases después del hook`,
    ),
  });
};

const linea = (id, d) => `- \`${id}\`: ${d}`;

/** El catálogo en texto, para el prompt. */
export const catalogoEnTexto = (bib, musica) => {
  const { actores } = bib;
  const marcas = (s) => Object.entries(s.marcas).map(([id, m]) => (m.descripcion ? `${id} (${m.descripcion})` : id)).join(", ");
  return `## Actores
${actores.actores.map((a) => linea(a.id, `${a.descripcion}. Vestuario por defecto: ${a.vestuarioPorDefecto}`)).join("\n")}

## Vestuarios
${Object.entries(actores.vestuarios).map(([id, v]) => linea(id, v.descripcion)).join("\n")}

## Accesorios
${Object.entries(actores.accesorios).map(([id, a]) => linea(id, `${a.descripcion}${a.noConPelo?.length ? ` (no con ${a.noConPelo.join(" ni ")})` : ""}`)).join("\n")}

## Sets
${Object.values(bib.sets).map((s) => linea(s.id, `${s.descripcion}. Luces: ${s.luces.join(", ")}. Sitios: ${marcas(s)}${s.mecanismos ? `. Se mueve: ${Object.entries(s.mecanismos).map(([n, m]) => `${n} (${m.estados.join("/")})`).join(", ")}` : ""}${s.pantallas ? `. Pantallas: ${Object.keys(s.pantallas).join(", ")}` : ""}`)).join("\n")}

## Luces
${bib.luces.map((l) => linea(l.id, l.descripcion ?? l.id)).join("\n")}

## Objetos (en la mano)
${bib.objetos.map((o) => linea(o.id, o.descripcion)).join("\n")}

## Acciones (animaciones)
${bib.animaciones.map((a) => linea(a.id, `${a.descripcion}${a.necesita ? ` (necesita ${a.necesita})` : ""}${a.manos !== "libres" ? " (manos ocupadas)" : ""}`)).join("\n")}

## Música
${musica.map((m) => linea(m.id, `${m.description} (${m.mood})`)).join("\n")}`;
};

/** Instrucciones de sistema (README, sección 19.2). */
export const promptSistema = ({ bib, musica, tema, puedeFamoso, famososMd }) => `Escribes guiones de vídeos verticales de humor para TikTok, de más de un minuto, animados en 3D y contados por un solo narrador en off: un hombre maduro de voz pulida que cuenta disparates con la seriedad de un documental. Ningún personaje habla: todo lo dice el narrador. Nadie va a revisar lo que escribas: se produce tal cual.

Estructura:
- Hook: una frase que se entienda en 2 segundos y obligue a quedarse («Si te tiras un pedo en un ascensor, tienes cuatro segundos.»). Como mucho ${HOOK_MAX_PALABRAS} palabras.
- Planteamiento: lo que hace la mayoría, o la situación, en 2-4 frases.
- Desarrollo: pasos, tipos o escenas que van subiendo de absurdo. Frases cortas, ritmo de corte cada 2-3 segundos. Alterna frases largas con golpes secos de una o dos palabras («Error.»).
- Remate: un giro final que lo tuerce todo y cierra el vídeo. Sin moraleja.

Tono: seco, serio, preciso, como si fuera ciencia. Nunca explica el chiste. Frases citables. Español neutro que se entienda igual en España y Latinoamérica; nada de modismos de un solo país. Etiquetas de voz de ElevenLabs (en inglés, minúsculas y entre corchetes, p. ej. [whispers], [sighs]): como mucho 4 en todo el vídeo y nunca más de una por frase; mejor ninguna que una de más.

Cada frase tiene que poder rodarse con lo que hay: los actores, vestuarios, objetos, sets y acciones del catálogo de abajo. Escribe en queSeVe acciones físicas visibles (correr, caerse, olfatear, señalar, huir, mirar el móvil), no pensamientos, y nombra a los personajes por su id del reparto. Cada 2-3 frases, algo se mueve o cambia de plano. Cada frase pasa en uno de los sets del guion (1-${SETS_MAX}) con una de las luces de ese set. El reparto: 1-${REPARTO_MAX} personajes, el primero es el protagonista; «tú» lleva nombre null. Elige vestuario y colores que se distingan entre sí.

Prohibido: preguntas o llamadas al espectador («comenta», «sígueme», «¿y tú?»); menores; sexo; violencia gráfica; drogas y alcohol; burlas a colectivos; marcas reales; política. Humor blanco o pícaro: los pedos y el ridículo, sí.

Tema: «${tema.nombre}».
${tema.texto}
${tema.opciones.datos ? "\nSolo datos reales, conocidos y comprobables; cada uno en `datos` con su fuente. Si no estás seguro de un dato, no lo uses.\n" : ""}
Famosos: este vídeo ${puedeFamoso ? "puede llevar un famoso. Úsalo solo si la gracia sale de quién es; si no, no lo metas" : "no puede llevar ningún famoso: `famosos` va vacío y en el guion no sale ninguna persona real"}.${puedeFamoso ? `\n\n${famososMd}` : ""}

Longitud: entre ${PALABRAS_MIN} y ${PALABRAS_MAX} palabras contando el hook (sin contar etiquetas), en ${FRASES_MIN}-${FRASES_MAX} frases después del hook, cada una de ${FRASE_MAX_PALABRAS} palabras como mucho. Así dura más de un minuto.

# Catálogo

${catalogoEnTexto(bib, musica)}`;

/**
 * Prepara el encargo de un guion: elige el tema (si no viene) y aplica las reglas de variedad
 * sobre lo reciente (registro + cola). Devuelve { system, usuario, schema, encargo }.
 */
export const prepararEncargo = async ({ registro, cola, tema, ahora = new Date() }) => {
  const bib = await cargarBiblioteca();
  const musica = await cargarMusica();
  const temas = await leerTemas();
  const lista = recientes(registro, cola);
  const reglas = reglasVariedad(lista, Object.keys(bib.sets));
  tema ??= elegirTema(temas, { anterior: reglas.temaAnterior });
  const puedeFamoso = tema.opciones.famosos && reglas.famosoPermitido;
  const fecha = fechaLocal(ahora, configHorario().zona);
  const famososMd = await fs.readFile(FAMOSOS, "utf8");
  const contados = lista.slice(-VENTANA_REPETIDOS).map((v) => ({ titulo: v.titulo, premisa: v.premisa, tema: v.tema }));

  const usuario = `Fecha de hoy: ${fecha}.

Lo que ya se ha contado (${contados.length}), para no repetir título, premisa ni chiste principal:
${contados.length ? JSON.stringify(contados, null, 1) : "(nada todavía)"}

Sets que puedes usar: ${reglas.setsPermitidos.join(", ")}.${reglas.setsEnDescanso.length ? ` Descansan (salieron hace poco, no los uses): ${reglas.setsEnDescanso.join(", ")}.` : ""}
${reglas.protagonistaVetado ? `El protagonista no puede ser el actor ${reglas.protagonistaVetado} (lo ha sido en los dos últimos vídeos).\n` : ""}
Escribe un guion nuevo del tema «${tema.nombre}», distinto de todo lo anterior.`;

  return {
    system: promptSistema({ bib, musica, tema, puedeFamoso, famososMd }),
    usuario,
    schema: esquemaGuion(bib, musica),
    encargo: { fecha, tema: tema.id, puedeFamoso, ...reglas },
  };
};

/**
 * Valida la respuesta a un encargo contra el catálogo, las reglas de variedad del encargo y lo
 * reciente (por si algo cambió desde el encargo). Devuelve { guion } (listo para guion.json, sin
 * guardar ni encolar) o { errores }.
 */
export const comprobarGuion = async (datos, encargo, { registro, cola }) => {
  const bib = await cargarBiblioteca();
  const temas = await leerTemas();
  const tema = temaDe(temas, encargo.tema);
  const guion = {
    id: `${encargo.fecha}-${slug(datos.titulo ?? "").split("-").slice(0, 7).join("-")}`,
    tema: tema.id,
    ...datos,
    famosos: datos.famosos ?? [],
    datos: datos.datos ?? [],
    created: encargo.fecha,
  };
  const errores = validarGuion(guion, {
    bib,
    musica: await cargarMusica(),
    temas,
    permiteFamoso: encargo.puedeFamoso,
    recientes: recientes(registro, cola),
  });
  if (tema.id === encargo.temaAnterior && temas.length > 1) errores.push(`el tema «${tema.nombre}» repite el del vídeo anterior`);
  for (const s of guion.sets ?? []) {
    if (encargo.setsEnDescanso?.includes(s)) errores.push(`el set ${s} descansa (salió hace poco); usa uno de: ${encargo.setsPermitidos.join(", ")}`);
  }
  if (encargo.protagonistaVetado && guion.reparto?.[0]?.actor === encargo.protagonistaVetado) {
    errores.push(`el protagonista no puede ser ${encargo.protagonistaVetado} por tercera vez seguida`);
  }
  if (cola.some((g) => g.id === guion.id) || registro.videos.some((v) => v.id === guion.id)) errores.push(`ya hay un vídeo con el id ${guion.id}: cambia el título`);
  return errores.length ? { errores } : { guion };
};

/**
 * Pide a Claude (API) un guion nuevo, lo valida y, si falla, le devuelve los problemas (hasta
 * REINTENTOS veces). No guarda nada. Solo para el respaldo de Actions: en local se hace con
 * Claude Code (scripts/cola.mjs).
 */
export const escribirGuion = async ({ registro, cola, tema, ahora = new Date() }) => {
  const { system, usuario, schema, encargo } = await prepararEncargo({ registro, cola, tema, ahora });
  console.log(`  tema: ${encargo.tema}; sets: ${encargo.setsPermitidos.join(", ")}; famoso: ${encargo.puedeFamoso ? "puede" : "no"}`);
  const messages = [{ role: "user", content: usuario }];
  for (let intento = 0; ; intento++) {
    const { mensaje, datos } = await pedir({ system, messages, schema, effort: "high", etiqueta: `guion ${intento + 1}` });
    const { guion, errores } = await comprobarGuion(datos, encargo, { registro, cola });
    if (guion) return guion;
    console.warn(`  el guion no pasa la validación (${errores.length} problemas):\n    - ${errores.slice(0, 12).join("\n    - ")}`);
    if (intento >= REINTENTOS) throw new Error(`Claude no escribió un guion válido tras ${REINTENTOS + 1} intentos`);
    messages.push(
      { role: "assistant", content: mensaje.content },
      { role: "user", content: `El guion tiene estos problemas:\n- ${errores.join("\n- ")}\n\nCorrígelos y devuelve el guion completo otra vez.` },
    );
  }
};

/** Lee un guion.json ya guardado. */
export const leerGuion = (ruta) => leerJSON(ruta);

/** Lo que se le enseña a Claude de un guion ya escrito (sin los campos de la cola). */
const paraClaude = ({ id, tema, created, queued, status, ...resto }) => resto;

/**
 * Encargo para alargar un guion encolado que se queda corto (de palabras o de audio): el mismo
 * prompt de sistema y el mismo schema que al escribirlo. `palabras`: a cuántas debería llegar.
 */
export const prepararAlargado = async ({ guion, palabras, motivo }) => {
  const bib = await cargarBiblioteca();
  const musica = await cargarMusica();
  const tema = temaDe(await leerTemas(), guion.tema);
  const famososMd = await fs.readFile(FAMOSOS, "utf8");
  const objetivo = Math.min(PALABRAS_MAX, Math.max(palabras ?? 0, PALABRAS_MIN + 5));
  const usuario = `Este guion ya está escrito, pero se queda corto: ${motivo}. Alárgalo hasta unas ${objetivo} palabras contando el hook (sin pasar de ${PALABRAS_MAX}): añade frases al desarrollo (un paso, un tipo o una escena más, o un golpe seco) sin cambiar el hook, el remate (las dos últimas frases), el título ni el reparto. Devuelve el guion completo.

${JSON.stringify(paraClaude(guion), null, 1)}`;
  return {
    system: promptSistema({ bib, musica, tema, puedeFamoso: (guion.famosos ?? []).length > 0, famososMd }),
    usuario,
    schema: esquemaGuion(bib, musica),
  };
};

/** Valida un guion alargado. Devuelve { guion } (con el id y los datos de la cola del original) o { errores }. */
export const comprobarAlargado = async (guion, datos) => {
  const nuevo = { ...datos, id: guion.id, tema: guion.tema, created: guion.created, ...(guion.queued ? { queued: guion.queued } : {}), famosos: datos.famosos ?? [], datos: datos.datos ?? [] };
  const errores = validarGuion(nuevo, {
    bib: await cargarBiblioteca(),
    musica: await cargarMusica(),
    temas: await leerTemas(),
    permiteFamoso: (guion.famosos ?? []).length > 0,
  });
  if (contarPalabras(nuevo) <= contarPalabras(guion)) errores.push(`no es más largo que antes (${contarPalabras(guion)} palabras)`);
  return errores.length ? { errores } : { guion: nuevo };
};

/** Alarga un guion con la API (respaldo de Actions), con reintentos. No guarda nada. */
export const alargarGuion = async ({ guion, palabras, motivo }) => {
  const { system, usuario, schema } = await prepararAlargado({ guion, palabras, motivo });
  const messages = [{ role: "user", content: usuario }];
  for (let intento = 0; ; intento++) {
    const { mensaje, datos } = await pedir({ system, messages, schema, effort: "medium", etiqueta: `alargar ${intento + 1}` });
    const r = await comprobarAlargado(guion, datos);
    if (r.guion) return r.guion;
    console.warn(`  el guion alargado no pasa la validación:\n    - ${r.errores.slice(0, 12).join("\n    - ")}`);
    if (intento >= REINTENTOS) throw new Error(`Claude no alargó el guion tras ${REINTENTOS + 1} intentos`);
    messages.push(
      { role: "assistant", content: mensaje.content },
      { role: "user", content: `Tiene estos problemas:\n- ${r.errores.join("\n- ")}\n\nCorrígelos y devuelve el guion completo otra vez.` },
    );
  }
};
