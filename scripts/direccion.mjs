// Dirección (README, sección 20): un encargo por vídeo, después del audio, con la duración real de
// cada frase. Devuelve un plano por frase (y a veces un segundo plano dentro de la frase). Si la
// dirección falla del todo, el vídeo sale con el montaje automático (src/montaje.ts): las frases
// sin plano se montan solas.
import { cargarBiblioteca } from "./lib/catalogo3d.mjs";
import { cargarEfectos, cargarValoresDireccion } from "./lib/catalogos.mjs";
import { pedir } from "./lib/claude.mjs";
import { contarPalabrasTexto, lineasDeGuion } from "./lib/guion.mjs";
import { validarDireccion } from "./lib/validar.mjs";

export const REINTENTOS = 2;
/** Una frase más larga que esto se parte en dos planos (segundoPlano). */
export const PARTIR_DESDE_S = 3.5;

const texto = (description) => ({ type: "string", ...(description ? { description } : {}) });
const unoDe = (valores, description) => ({ type: "string", enum: valores, ...(description ? { description } : {}) });
const nulable = (s) => ({ anyOf: [s, { type: "null" }] });
const objeto = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const lista = (items, description) => ({ type: "array", items, ...(description ? { description } : {}) });

/** Lo que se le cuenta de cada set del guion: sitios, cámaras, lo que se mueve y las pantallas. */
const setsDelGuion = (guion, bib) =>
  Object.fromEntries(
    guion.sets.map((id) => {
      const s = bib.sets[id];
      return [
        id,
        {
          descripcion: s.descripcion,
          marcas: Object.fromEntries(Object.entries(s.marcas).map(([m, v]) => [m, [v.descripcion, v.postura === "sentado" ? "con silla: para animaciones sentado" : null, v.soloMirar ? "solo para miraA: nadie se pone ahí" : null].filter(Boolean).join("; ") || ""])),
          camaras: Object.fromEntries(Object.entries(s.camaras).map(([c, v]) => [c, v.descripcion ?? ""])),
          mecanismos: Object.fromEntries(Object.entries(s.mecanismos ?? {}).map(([m, v]) => [m, `${v.estados.join(" o ")} (empieza ${v.inicial})`])),
          pantallas: Object.fromEntries(Object.entries(s.pantallas ?? {}).map(([p, v]) => [p, v.descripcion ?? ""])),
        },
      ];
    }),
  );

/** Schema de la respuesta: { planos: [...] }. marcas, cámaras y pantallas van como enum de todos los sets del guion; se valida en código que sean del set de la frase. */
export const esquemaDireccion = (guion, bib, valores, efectos) => {
  const sets = guion.sets.map((id) => bib.sets[id]);
  const todas = (clave) => [...new Set(sets.flatMap((s) => Object.keys(s[clave] ?? {})))];
  const reparto = guion.reparto.map((r) => r.id);
  const marcas = todas("marcas");
  const actor = objeto({
    id: unoDe(reparto),
    marca: unoDe(marcas, "Dónde está al empezar el plano (una marca del set de la frase)"),
    animacion: unoDe(bib.animaciones.map((a) => a.id)),
    destino: nulable(unoDe(marcas, "Adónde va (solo con animaciones que avanzan: andar, correr…)")),
    miraA: nulable(texto(`Id de otro actor, una marca, o ${valores.miradas.join("/")}`)),
    objeto: nulable(unoDe(bib.objetos.map((o) => o.id))),
  });
  const camposPlano = {
    plano: unoDe(valores.planos),
    sujeto: nulable(unoDe(reparto, "A quién encuadra (tiene que salir en el plano)")),
    camara: nulable(unoDe(todas("camaras"), "Solo con plano camara-set")),
    movimiento: unoDe(valores.movimientos),
    efecto: unoDe(valores.efectos),
    sonido: nulable(unoDe(efectos.map((e) => e.id))),
    rotulo: nulable(texto("Texto corto en MAYÚSCULAS («PASO 1», «ERROR»), 16 caracteres como mucho")),
    pantalla: nulable(objeto({ donde: unoDe(todas("pantallas").length ? todas("pantallas") : ["-"]), muestra: texto("Cámara del set que se ve en la pantalla"), set: unoDe(guion.sets) })),
    mecanismos: lista(objeto({ nombre: unoDe(todas("mecanismos").length ? todas("mecanismos") : ["-"]), estado: texto() }), "Cosas del set que cambian en este plano (p. ej. puertas abiertas); [] si nada"),
    repite: nulable(objeto({ frase: { type: "integer" }, set: unoDe(guion.sets) })),
  };
  return objeto({
    planos: lista(
      objeto({
        frase: { type: "integer", description: "0 es el hook; luego 1, 2…" },
        ...camposPlano,
        actores: lista(actor),
        segundoPlano: nulable(
          objeto({
            desdePalabra: { type: "integer", description: "Palabra de la frase (contando desde 0) en la que corta" },
            ...camposPlano,
            actores: nulable(lista(actor, "null: siguen los mismos actores")),
          }),
        ),
      }),
    ),
  });
};

/** Instrucciones de sistema de la dirección. */
export const promptDireccion = (bib, valores, efectos) => `Diriges vídeos verticales (9:16) de humor animados en 3D: un narrador en off cuenta una guía o una historia absurda con la seriedad de un documental y tú decides qué se ve en cada frase. Nadie va a revisarlo: se renderiza tal cual.

Para cada frase (la 0 es el hook) das un plano:
- plano: general (el set entero), medio (de cintura para arriba), primer-plano (la cara), detalle (el objeto en la mano), contrapicado (desde abajo: poder, ridículo épico), picado (desde arriba: pequeño, derrotado), cenital (desde el techo), subjetivo (desde los ojos del sujeto), seguimiento (va con el actor que se mueve) o camara-set (una de las cámaras fijas del set, por su nombre en camara).
- movimiento: fija, acercarse, alejarse, paneo-izq, paneo-der, orbita o temblor.
- efecto: ninguno, golpe-zoom (zoom brusco con impacto, para golpes secos como «Error.»), congelar (imagen congelada con viñeta), camara-lenta, flash o camara-seguridad (blanco y negro con REC y hora: para cámaras de vigilancia).
- sujeto: a quién encuadra; tiene que estar en actores. En los planos general y camara-set puede ser null.
- actores: quién sale y qué hace. marca es dónde está (una marca del set de esa frase); con una animación que avanza (andar, correr) pon destino y llega solo. miraA: otro actor, una marca, camara (mira a cámara: complicidad) o arriba/abajo. objeto: lo que lleva en la mano (solo con animaciones de manos libres). Los actores mantienen el sitio entre frases si no dices otra cosa: si alguien se fue en una frase, en la siguiente ponlo en su destino.
- sonido: un efecto del catálogo o null. Ya suenan solos: impacto en el hook y en cada golpe-zoom, barrido al cambiar de set, el ding del ascensor al abrir puertas, la caída al caerse y el sonido de un objeto la primera vez que sale. Pide pocos: uno cada 3-4 frases como mucho, cuando el chiste lo pida.
- rotulo: «PASO 1», «ERROR», «TIPO 3»… solo cuando estructure la guía o remate un golpe; null casi siempre.
- pantalla: en sets con pantallas, lo que ve una cámara de otro set (p. ej. el monitor de seguridad mostrando el ascensor).
- mecanismos: lo que cambia en el set (puertas que se abren); se queda así hasta que otro plano lo cambie.
- repite: { frase, set } para volver a ver lo que pasó en un set desde que empezó esa frase (una grabación de la cámara de seguridad, una repetición). Dos planos seguidos con la misma repetición siguen sin volver a empezar.
- segundoPlano: en frases de más de ${PARTIR_DESDE_S} s, otro plano desde la palabra desdePalabra (contando desde 0), con los mismos campos; actores null para seguir con los mismos.

Reglas: la primera frase en general o con movimiento; nunca dos planos iguales seguidos (mismo plano y sujeto); contraplano cuando hablan de otro personaje; el remate en primer plano o con un giro de cámara; golpe-zoom en las frases de una o dos palabras; usa las animaciones sentado solo en marcas con silla. Varía: planos, ángulos y movimiento cada 2-3 segundos.

# Animaciones
${bib.animaciones.map((a) => `- ${a.id}: ${a.descripcion}${a.avanza ? " (avanza: con destino)" : ""}${a.necesita ? ` (necesita ${a.necesita})` : ""}${a.manos !== "libres" ? " (manos ocupadas)" : ""}`).join("\n")}

# Objetos
${bib.objetos.map((o) => `- ${o.id}: ${o.descripcion}`).join("\n")}

# Efectos de sonido
${efectos.map((e) => `- ${e.id}: ${e.description}`).join("\n")}

Valores de plano: ${valores.planos.join(", ")}.`;

/** La petición: el guion con la duración real de cada frase y los sets. */
export const usuarioDireccion = (guion, tiempos, bib) => {
  const frases = lineasDeGuion(guion).map((l) => {
    const t = tiempos.lines.find((x) => x.frase === l.frase);
    const f = l.frase === 0 ? { set: guion.frases[0].set, luz: guion.frases[0].luz, queSeVe: guion.frases[0].queSeVe } : guion.frases[l.frase - 1];
    return { frase: l.frase, texto: l.text, palabras: contarPalabrasTexto(l.text), segundos: t ? Math.round((t.end - t.start) * 10) / 10 : null, set: f.set, luz: f.luz, queSeVe: l.frase === 0 ? `(hook) ${f.queSeVe}` : f.queSeVe };
  });
  return `Vídeo: «${guion.titulo}». ${guion.premisa}

Reparto (el primero es el protagonista):
${JSON.stringify(guion.reparto.map((r) => ({ id: r.id, nombre: r.nombre, actor: r.actor, vestuario: r.vestuario, accesorios: r.accesorios })), null, 1)}

Sets:
${JSON.stringify(setsDelGuion(guion, bib), null, 1)}

Frases (el hook es la 0; en el hook se ve lo de la primera frase):
${JSON.stringify(frases, null, 1)}

Da un plano para cada frase, de la 0 a la ${guion.frases.length}.`;
};

/** De la respuesta (schema) al formato de direccion.json: mecanismos como objeto, segundoPlano limpio. */
export const normalizarDireccion = (planos) =>
  planos.map((p) => {
    const mecanismos = (lista) => (lista?.length ? Object.fromEntries(lista.map((m) => [m.nombre, m.estado])) : null);
    const segundo = p.segundoPlano ? { ...p.segundoPlano, mecanismos: mecanismos(p.segundoPlano.mecanismos) } : null;
    if (segundo && !segundo.actores) delete segundo.actores;
    return { ...p, mecanismos: mecanismos(p.mecanismos), segundoPlano: segundo };
  });

/** Valida una dirección ya normalizada. Devuelve la lista de problemas. */
export const comprobarDireccion = async (direccion, guion) => {
  const ctx = { bib: await cargarBiblioteca(), valores: await cargarValoresDireccion(), efectos: await cargarEfectos() };
  const err = validarDireccion(direccion, guion, ctx);
  const ordenados = [...direccion].sort((a, b) => a.frase - b.frase);
  for (let i = 1; i < ordenados.length; i++) {
    const a = ordenados[i - 1];
    const b = ordenados[i];
    const ultimo = a.segundoPlano ? { ...a, ...a.segundoPlano } : a;
    if (b.frase === a.frase + 1 && ultimo.plano === b.plano && ultimo.sujeto === b.sujeto && (ultimo.camara ?? null) === (b.camara ?? null) && b.plano !== "camara-set") {
      err.push(`frase ${b.frase}: repite el plano de la anterior (${b.plano} de ${b.sujeto})`);
    }
  }
  const faltan = guion.frases.length + 1 - new Set(direccion.map((p) => p.frase)).size;
  if (faltan > 0) err.push(`faltan ${faltan} frases por dirigir`);
  return err;
};

/** El encargo de dirección: { system, usuario, schema }. */
export const encargoDireccion = async (guion, tiempos) => {
  const bib = await cargarBiblioteca();
  const valores = await cargarValoresDireccion();
  const efectos = await cargarEfectos();
  return { system: promptDireccion(bib, valores, efectos), usuario: usuarioDireccion(guion, tiempos, bib), schema: esquemaDireccion(guion, bib, valores, efectos) };
};

/**
 * Dirige con la API (respaldo de Actions). Si tras los reintentos sigue sin valer, devuelve []
 * y el vídeo sale con el montaje automático.
 */
export const dirigir = async (guion, tiempos) => {
  const { system, usuario, schema } = await encargoDireccion(guion, tiempos);
  const messages = [{ role: "user", content: usuario }];
  for (let intento = 0; ; intento++) {
    try {
      const { mensaje, datos } = await pedir({ system, messages, schema, effort: "medium", etiqueta: `dirección ${intento + 1}` });
      const direccion = normalizarDireccion(datos.planos);
      const errores = await comprobarDireccion(direccion, guion);
      if (!errores.length) return direccion;
      console.warn(`  la dirección no pasa la validación (${errores.length} problemas):\n    - ${errores.slice(0, 12).join("\n    - ")}`);
      if (intento >= REINTENTOS) break;
      messages.push(
        { role: "assistant", content: mensaje.content },
        { role: "user", content: `La dirección tiene estos problemas:\n- ${errores.join("\n- ")}\n\nCorrígelos y devuélvela completa otra vez.` },
      );
    } catch (e) {
      console.warn(`  la dirección falló: ${e.message}`);
      if (intento >= REINTENTOS) break;
    }
  }
  console.warn("  sin dirección válida: el vídeo sale con el montaje automático");
  return [];
};
