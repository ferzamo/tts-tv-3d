import { escribirJSON, leerJSON } from "./archivos.mjs";
import { REGISTRO } from "./rutas.mjs";
import { idTema } from "./temas.mjs";

export const leerRegistro = () => leerJSON(REGISTRO, { stories: [] });
export const guardarRegistro = (registro) => escribirJSON(REGISTRO, registro);

/** La entrada del registro de una historia (historia.json), con el estado que se le dé. */
export const entradaRegistro = (historia, status = "in-progress") => ({
  id: historia.id,
  theme: idTema(historia),
  title: historia.title,
  synopsis: historia.synopsis,
  tropes: historia.tropes,
  characters: historia.characters.map((c) => c.name),
  setting: historia.setting,
  narrator: historia.narrator?.voiceId ?? null,
  // Para la rotación: estos fondos descansan durante las próximas historias.
  backgrounds: historia.backgrounds,
  parts: historia.parts.length,
  created: historia.created,
  status,
  published: [],
});

/**
 * El registro con las historias de la cola (scripts/lib/cola.mjs) detrás, con status "queued",
 * en el orden en que se publicarán. Es lo que hay que mirar al preparar otra historia para no
 * repetir títulos, nombres, temas, narradores ni fondos de las que ya esperan su turno.
 */
export const conCola = (registro, cola) => ({
  ...registro,
  stories: [...registro.stories, ...cola.map((h) => entradaRegistro(h, "queued"))],
});

/** Como mucho, estas historias a la vez: los vídeos se van turnando entre ellas. */
export const HISTORIAS_SIMULTANEAS = 3;

/**
 * Historias que cuentan para no repetirse: todas menos las canceladas (status "cancelled",
 * p. ej. las de un tema que se retiró), que se olvidan para siempre.
 */
export const historiasVigentes = (registro) => registro.stories.filter((s) => s.status !== "cancelled");

/** Historias en curso (status "in-progress"), en el orden en que se crearon. */
export const historiasEnCurso = (registro) => registro.stories.filter((s) => s.status === "in-progress");

/** Primera parte que aún no se ha publicado. */
export const siguienteParte = (entrada) => {
  const hechas = new Set(entrada.published.map((p) => p.part));
  for (let n = 1; n <= entrada.parts; n++) if (!hechas.has(n)) return n;
  return null;
};

/**
 * Instante (ms) de una publicación, para ordenarlas: `at` si lo tiene; si no (publicaciones
 * antiguas), el día y la hora de su franja.
 */
export const momentoPublicacion = (p) =>
  p.at ? Date.parse(p.at) : Date.parse(`${p.date}T00:00:00Z`) + (p.hora ?? 0) * 3600_000;

/** Cuándo se publicó por última vez una parte de la historia (-Infinity si nunca). */
export const ultimaPublicacion = (entrada) => Math.max(-Infinity, ...entrada.published.map(momentoPublicacion));

/** La historia del último vídeo publicado, de entre todas. */
export const ultimaPublicada = (registro) => {
  let res = null;
  for (const s of registro.stories) if (s.published.length && (!res || ultimaPublicacion(s) > ultimaPublicacion(res))) res = s;
  return res;
};

/**
 * Qué toca en el próximo vídeo. Los vídeos se turnan entre las historias en curso (como mucho
 * `max` a la vez) y dos seguidos nunca son de la misma historia:
 *   1. una historia creada que aún no ha publicado nada (p. ej. falló el render): se reintenta;
 *   2. si hay menos de `max` en curso, se empieza una nueva;
 *   3. si no, la que lleva más tiempo sin publicar, sin repetir la del último vídeo.
 * Devuelve { entrada } para seguir una historia o { nueva: true } para empezar otra.
 */
export const planificar = (registro, max = HISTORIAS_SIMULTANEAS) => {
  const activas = historiasEnCurso(registro).filter((s) => siguienteParte(s));
  const sinEmpezar = activas.find((s) => !s.published.length);
  if (sinEmpezar) return { entrada: sinEmpezar, motivo: "creada y aún sin publicar" };
  if (activas.length < max) return { nueva: true, motivo: `${activas.length} de ${max} historias en curso` };
  const ultima = ultimaPublicada(registro)?.id;
  const candidatas = activas.filter((s) => s.id !== ultima);
  const lista = (candidatas.length ? candidatas : activas).sort((a, b) => ultimaPublicacion(a) - ultimaPublicacion(b));
  return { entrada: lista[0], motivo: "le toca el turno" };
};

/** Marca como terminadas las historias en curso a las que no les quedan partes. Devuelve si cambió algo. */
export const cerrarTerminadas = (registro) => {
  let cambio = false;
  for (const s of historiasEnCurso(registro)) {
    if (!siguienteParte(s)) {
      s.status = "finished";
      cambio = true;
    }
  }
  return cambio;
};

/** Instante desde el que se simulan publicaciones futuras: después de ahora y de todo lo publicado. */
const despuesDeTodo = (registro, ahora) =>
  Math.max(ahora, ...registro.stories.map(ultimaPublicacion).filter(Number.isFinite));

/** Apunta en `entrada` una publicación simulada (no es de verdad: no tiene franja). */
const simularPublicacion = (entrada, parte, instante) =>
  entrada.published.push({ part: parte, date: null, hora: null, at: new Date(instante).toISOString(), simulada: true });

/**
 * El registro como quedará cuando se publiquen los vídeos ya preparados (`pendientes`, en el orden
 * en que se publicarán: [{ historia, parte }]): cada uno cuenta como publicado, después de todo lo
 * publicado de verdad. Las historias que empezaron con un vídeo preparado aún no están en el
 * registro (entran al publicar su primera parte): `historias` (Map id → historia.json) da sus datos.
 * No toca `registro`.
 */
export const conPendientes = (registro, pendientes, historias, ahora = Date.now()) => {
  const r = structuredClone(registro);
  let t = despuesDeTodo(r, ahora);
  for (const p of pendientes) {
    let e = r.stories.find((s) => s.id === p.historia);
    if (!e) {
      const h = historias.get(p.historia);
      if (!h) throw new Error(`Hay un vídeo preparado de "${p.historia}" y no encuentro su historia.json`);
      e = entradaRegistro(h);
      r.stories.push(e);
    }
    if (!e.published.some((x) => x.part === p.parte)) simularPublicacion(e, p.parte, (t += 60_000));
  }
  cerrarTerminadas(r);
  return r;
};

/**
 * Los próximos `n` vídeos, con las mismas reglas que el vídeo diario (planificar): sobre
 * `registro` (ya con los pendientes, conPendientes) va simulando cada publicación. Las historias
 * nuevas salen de `cola` (historias completas, en el orden de la cola); si hace falta una y la
 * cola está vacía, para ahí: en local no se inventan con la API.
 * Devuelve { videos: [{ historia, titulo, parte, total, nueva, motivo }], agotada }.
 */
export const planificarVarios = (registro, cola, n, ahora = Date.now()) => {
  const r = structuredClone(registro);
  const quedan = cola.filter((h) => !r.stories.some((s) => s.id === h.id));
  let t = despuesDeTodo(r, ahora);
  const videos = [];
  while (videos.length < n) {
    cerrarTerminadas(r);
    const plan = planificar(r);
    let entrada = plan.entrada;
    if (!entrada) {
      const h = quedan.shift();
      if (!h) return { videos, agotada: true };
      entrada = entradaRegistro(h);
      r.stories.push(entrada);
    }
    const parte = siguienteParte(entrada);
    simularPublicacion(entrada, parte, (t += 60_000));
    videos.push({ historia: entrada.id, titulo: entrada.title, parte, total: entrada.parts, nueva: !plan.entrada, motivo: plan.motivo });
  }
  return { videos, agotada: false };
};
