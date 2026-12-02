// Vídeos preparados en local que esperan su franja: cada uno son dos assets de la release
// borrador "pendientes" de GitHub, el mp4 y un JSON con lo que hace falta para publicarlo.
// Al ser un borrador, solo los ven quienes pueden escribir en el repo (no son públicos aunque
// el repo lo sea) y no engordan el historial de git.
//
// Nombre de los assets: <orden>.<id del vídeo>.mp4 / .json, p. ej.
// 0007.2026-12-02-pedo-en-el-ascensor.mp4. Se publican por orden, del menor al mayor.
// El JSON se sube después del mp4: un mp4 sin su JSON es una subida a medias y no cuenta.

export const TAG_PENDIENTES = "pendientes";

const NOMBRE = /^(\d+)\.(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\.(mp4|json)$/;

export const nombreAsset = ({ orden, video }, ext) => `${String(orden).padStart(4, "0")}.${video}.${ext}`;

/** { orden, video, ext } de un nombre de asset, o null si no es de un vídeo preparado. */
export const leerNombreAsset = (nombre) => {
  const m = NOMBRE.exec(nombre);
  return m ? { orden: Number(m[1]), video: m[2], ext: m[3] } : null;
};

/**
 * Los vídeos de una lista de assets, en el orden en que se publicarán: { orden, video, mp4, json }.
 * `incompletos` son los assets sueltos (un mp4 sin JSON o al revés).
 */
export const agruparAssets = (assets) => {
  const grupos = new Map();
  for (const a of assets) {
    const n = leerNombreAsset(a.name);
    if (!n) continue;
    const clave = `${n.orden}.${n.video}`;
    const g = grupos.get(clave) ?? { orden: n.orden, video: n.video };
    g[n.ext] = a;
    grupos.set(clave, g);
  }
  const todos = [...grupos.values()].sort((a, b) => a.orden - b.orden);
  return {
    videos: todos.filter((g) => g.mp4 && g.json),
    incompletos: todos.filter((g) => !(g.mp4 && g.json)).flatMap((g) => [g.mp4, g.json].filter(Boolean)),
  };
};

/** Siguiente número de orden libre: detrás de todo lo que ya hay (también de las subidas a medias). */
export const siguienteOrden = (assets) => 1 + Math.max(0, ...assets.map((a) => leerNombreAsset(a.name)?.orden ?? 0));

/** La release borrador de los vídeos pendientes, o null si no existe (con `crear`, la crea). */
export const releasePendientes = async (gh, { crear = false } = {}) => {
  for (let pagina = 1; ; pagina++) {
    const releases = await gh.json(`/repos/${gh.repo}/releases?per_page=100&page=${pagina}`);
    const r = releases.find((x) => x.tag_name === TAG_PENDIENTES);
    if (r) return r;
    if (releases.length < 100) break;
  }
  if (!crear) return null;
  return gh.json(`/repos/${gh.repo}/releases`, {
    method: "POST",
    body: {
      tag_name: TAG_PENDIENTES,
      name: "Vídeos preparados (no publicar esta release)",
      body:
        "Vídeos renderizados en local que esperan su franja. Los sube `npm run preparar` y el workflow " +
        "del vídeo diario publica el más antiguo en cada franja y lo borra de aquí. Es un borrador a propósito: " +
        "así no es pública y no se crea la etiqueta.",
      draft: true,
    },
  });
};

/** Todos los assets de la release (pueden ser más de una página). */
export const assetsDe = async (gh, release) => {
  if (!release) return [];
  const todos = [];
  for (let pagina = 1; ; pagina++) {
    const assets = await gh.json(`/repos/${gh.repo}/releases/${release.id}/assets?per_page=100&page=${pagina}`);
    todos.push(...assets);
    if (assets.length < 100) return todos;
  }
};
