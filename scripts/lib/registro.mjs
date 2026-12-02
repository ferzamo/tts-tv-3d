// videos/registro.json: los vídeos publicados, con su franja, y los avisos ya mandados. Lo escribe
// solo el workflow (marcar-publicada.mjs), así nunca choca con un push hecho en local.
//
// También las reglas de variedad (README, sección 14), que se aplican al escribir cada guion
// mirando «lo reciente»: lo publicado y, detrás, lo que espera (preparado o en la cola).
import { escribirJSON, leerJSON } from "./archivos.mjs";
import { REGISTRO } from "./rutas.mjs";

export const leerRegistro = async () => {
  const r = await leerJSON(REGISTRO, { videos: [], avisos: {} });
  return { videos: r.videos ?? [], avisos: r.avisos ?? {} };
};
export const guardarRegistro = (registro) => escribirJSON(REGISTRO, registro);

/** El protagonista de un guion: el actor del primero del reparto. */
export const protagonistaDe = (guion) => guion.reparto?.[0]?.actor ?? null;

/** La entrada del registro de un guion (sin publicar todavía). */
export const entradaRegistro = (guion) => ({
  id: guion.id,
  tema: guion.tema,
  titulo: guion.titulo,
  premisa: guion.premisa,
  famosos: (guion.famosos ?? []).map((f) => f.nombre),
  sets: guion.sets ?? [],
  protagonista: protagonistaDe(guion),
  created: guion.created ?? guion.id.slice(0, 10),
  published: null,
});

/** Instante (ms) de una publicación: `at` si lo tiene; si no, el día y la hora de su franja. */
export const momentoPublicacion = (p) => (p.at ? Date.parse(p.at) : Date.parse(`${p.date}T00:00:00Z`) + (p.hora ?? 0) * 3600_000);

/** Los vídeos publicados, del más antiguo al más nuevo. */
export const publicados = (registro) =>
  registro.videos.filter((v) => v.published).sort((a, b) => momentoPublicacion(a.published) - momentoPublicacion(b.published));

export const estaPublicado = (registro, id) => registro.videos.some((v) => v.id === id && v.published);

/**
 * Lo más reciente, de lo más antiguo a lo más nuevo: lo publicado y detrás lo que espera turno
 * (los guiones de la cola, preparados o no, en el orden en que saldrán).
 */
export const recientes = (registro, cola) => [...publicados(registro), ...cola.filter((g) => !estaPublicado(registro, g.id)).map(entradaRegistro)];

/** Un set usado descansa durante los 4 vídeos siguientes. */
export const DESCANSO_SETS = 4;
/** Famosos: como mucho 3 en los 12 últimos y nunca en dos vídeos seguidos. */
export const VENTANA_FAMOSOS = 12;
export const MAX_FAMOSOS = 3;
/** Título y premisa no se pueden parecer a los de los 200 últimos. */
export const VENTANA_REPETIDOS = 200;

const conFamoso = (v) => (v.famosos?.length ?? 0) > 0;

/**
 * Reglas para el siguiente guion, sobre `lista` (recientes) y los sets del catálogo:
 *   temaAnterior        el tema del último (el siguiente no puede repetirlo)
 *   setsPermitidos      los que no descansan; si descansan todos, los que llevan más sin usarse
 *   setsEnDescanso      los demás
 *   protagonistaVetado  el actor que ha sido protagonista de los dos últimos (no puede ser el tercero)
 *   famosoPermitido     si las reglas de famosos lo dejan (además, el tema tiene que admitirlos)
 */
export const reglasVariedad = (lista, setsCatalogo) => {
  const ultimo = lista.at(-1);
  const descansan = new Set(lista.slice(-DESCANSO_SETS).flatMap((v) => v.sets ?? []));
  let permitidos = setsCatalogo.filter((s) => !descansan.has(s));
  if (!permitidos.length && setsCatalogo.length) {
    const ultimoUso = (s) => lista.findLastIndex((v) => v.sets?.includes(s));
    const masAntiguo = Math.min(...setsCatalogo.map(ultimoUso));
    permitidos = setsCatalogo.filter((s) => ultimoUso(s) === masAntiguo);
  }
  const [a, b] = lista.slice(-2);
  return {
    temaAnterior: ultimo?.tema ?? null,
    setsPermitidos: permitidos,
    setsEnDescanso: setsCatalogo.filter((s) => !permitidos.includes(s)),
    protagonistaVetado: a && b && a.protagonista && a.protagonista === b.protagonista ? a.protagonista : null,
    famosoPermitido: !(ultimo && conFamoso(ultimo)) && lista.slice(-VENTANA_FAMOSOS).filter(conFamoso).length < MAX_FAMOSOS,
  };
};

/**
 * Apunta en `registro` la publicación del guion. `franja`: { dia, hora } o null (lanzado a mano
 * fuera de franja). Devuelve { entrada, yaEstaba }.
 */
export const marcarPublicado = ({ registro, guion, ahora, fecha, franja, run = null, telegram }) => {
  let entrada = registro.videos.find((v) => v.id === guion.id);
  if (entrada?.published) return { entrada, yaEstaba: true };
  if (!entrada) {
    entrada = entradaRegistro(guion);
    registro.videos.push(entrada);
  }
  entrada.published = {
    date: franja?.dia ?? fecha,
    hora: franja?.hora ?? null,
    at: ahora.toISOString(),
    run,
    ...(telegram === undefined ? {} : { telegram }),
  };
  return { entrada, yaEstaba: false };
};
