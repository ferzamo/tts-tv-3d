import path from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Cada guion en videos/<id>/guion.json; lo publicado, en videos/registro.json. */
export const DIR_VIDEOS = path.join(RAIZ, "videos");
export const REGISTRO = path.join(DIR_VIDEOS, "registro.json");
export const dirVideo = (id) => path.join(DIR_VIDEOS, id);
export const rutaGuion = (id) => path.join(dirVideo(id), "guion.json");

/** Biblioteca 3D (CC0 o propia) y su catálogo de licencias. */
export const DIR_3D = path.join(RAIZ, "assets", "3d");
export const CATALOGO_3D = path.join(DIR_3D, "catalogo.json");
export const ACTORES = path.join(DIR_3D, "actores", "actores.json");
export const ANIMACIONES = path.join(DIR_3D, "animaciones", "animaciones.json");
export const PIEZAS = path.join(DIR_3D, "piezas", "piezas.json");
export const DIR_SETS = path.join(DIR_3D, "sets");
export const OBJETOS = path.join(DIR_3D, "objetos", "objetos.json");
export const LUCES = path.join(DIR_3D, "hdri", "luces.json");
/** Valores de la dirección (planos, movimientos, efectos…) que se convierten en enums. */
export const CATALOGOS = path.join(RAIZ, "src", "catalogos.json");

/** Música de fondo (CC0) ya preparada con scripts/musica.mjs, y su catálogo. */
export const DIR_MUSICA = path.join(RAIZ, "assets", "musica");
export const CATALOGO_MUSICA = path.join(DIR_MUSICA, "catalogo.json");

/** Efectos de sonido (scripts/efectos.mjs o scripts/efectos-propios.mjs) y su catálogo. */
export const DIR_EFECTOS = path.join(RAIZ, "assets", "efectos");
export const CATALOGO_EFECTOS = path.join(DIR_EFECTOS, "catalogo.json");

/** El narrador. */
export const VOCES = path.join(RAIZ, "voces.json");
/** Reglas para los famosos (se le pasan enteras a Claude). */
export const FAMOSOS = path.join(RAIZ, "famosos.md");

export const DIR_SALIDA = path.join(RAIZ, "salida");
export const DIR_AUDIO = path.join(DIR_SALIDA, "audio");
/** Aquí se copia la pista de música del vídeo que se va a renderizar. */
export const DIR_MUSICA_SALIDA = path.join(DIR_SALIDA, "musica");
/** Aquí se copian los efectos de sonido para el render. */
export const DIR_EFECTOS_SALIDA = path.join(DIR_SALIDA, "efectos");
/** Aquí se copia la biblioteca 3D para el render (la carpeta pública de Remotion es salida/). */
export const DIR_3D_SALIDA = path.join(DIR_SALIDA, "3d");
export const TIEMPOS = path.join(DIR_SALIDA, "tiempos.json");
/** Datos completos del último vídeo preparado (los lee `npm run studio`). */
export const PROPS = path.join(DIR_SALIDA, "props.json");
/** Qué vídeo corresponde a salida/tiempos.json. */
export const ULTIMO = path.join(DIR_SALIDA, "ultimo.json");
/** Lo que publicar.mjs deja para marcar-publicada.mjs. */
export const ESTADO = path.join(DIR_SALIDA, "estado.json");
export const VIDEO = path.join(DIR_SALIDA, "video.mp4");
export const DESCRIPCION = path.join(DIR_SALIDA, "descripcion.txt");
export const DIR_REVISION = path.join(DIR_SALIDA, "revision");
/** Las propuestas de guion de ./hacer-video.sh y los cambios que se piden. */
export const DIR_ENCARGO = path.join(DIR_SALIDA, "encargo");
/** Encargos del vídeo que se está haciendo (alargar y dirigir) y su JSON antes de subirlo. */
export const DIR_PREPARAR = path.join(DIR_SALIDA, "preparar");
/**
 * Copia de los vídeos preparados en local, para verlos antes de que se publiquen. Fuera de
 * salida/ para que Remotion no los meta en cada paquete (salida/ es su carpeta pública).
 */
export const DIR_PREPARADOS = path.join(RAIZ, "preparados");
/** Lo que publicar.mjs sacar deja para publicar.mjs borrar (los assets del vídeo publicado). */
export const PUBLICAR = path.join(DIR_SALIDA, "publicar.json");
/** Si telegram.mjs enviar mandó el vídeo de esta ejecución; marcar-publicada.mjs lo apunta en el registro. */
export const ENVIO_TELEGRAM = path.join(DIR_SALIDA, "telegram.json");
/** Resumen de los vídeos en la raíz del repo: lo reescribe el workflow al publicar (scripts/resumen.mjs). */
export const RESUMEN = path.join(RAIZ, "ESTADO.md");

/** Caché local de audios de ElevenLabs para no pagar dos veces la misma línea al probar. */
export const DIR_CACHE_AUDIO = path.join(RAIZ, ".cache", "elevenlabs");

export const ENTRADA_REMOTION = path.join(RAIZ, "src", "index.ts");

/** true si el módulo se está ejecutando directamente con `node <fichero>`. */
export const esPrincipal = (meta) =>
  !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(meta.url);

/** Temas de los vídeos, editables a mano (ver scripts/lib/temas.mjs). */
export const TEMAS = path.join(RAIZ, "temas.md");
