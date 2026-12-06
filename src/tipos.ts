// Datos que recibe la plantilla (los construye scripts/lib/props.mjs). La plantilla es código
// fijo: todo lo que cambia de un vídeo a otro llega aquí como datos.

export type Vec3 = [number, number, number];

/** `censurada`: tapada en el texto; ahí se silencia la voz y suena el pitido (scripts/lib/censura.mjs). */
export type Palabra = { text: string; start: number; end: number; censurada?: boolean };

/** Lo que se oye, en orden: el hook (frase 0) y las frases del guion (1…N). */
export type LineaTiempo = {
  kind: "hook" | "frase";
  frase: number;
  text: string;
  file: string | null;
  start: number;
  end: number;
  words: Palabra[];
};

export type Tiempos = {
  fps: number;
  durationInFrames: number;
  duration: number;
  hookEndFrame: number;
  finalStartFrame: number;
  simulado: boolean;
  lines: LineaTiempo[];
};

// ───────────── Biblioteca ─────────────

export type Forma = { brazos: number; piernas: number; torso: number; barriga: number };

export type ActorCatalogo = {
  id: string;
  descripcion: string;
  genero: "hombre" | "mujer";
  edad: number;
  cuerpo: string;
  piel: string;
  pelo: string | null;
  barba: string | null;
  colorPelo: string;
  forma: Forma;
  escala: number;
  encorvado: number;
  vestuarioPorDefecto: string;
  colores: Colores;
};

export type Vestuario = {
  descripcion: string;
  /** Hasta dónde llega cada prenda, de 0 a 1 dentro de su zona (ver scripts/lib/gltf.mjs). */
  manga: number;
  cuello: number;
  cintura: number;
  pierna: number;
  medias: number | null;
  /** Cuánto baja la prenda de arriba por la pierna (túnicas, chaquetas largas). */
  tunica: number;
};

export type Colores = { arriba: string; abajo: string; zapatos?: string; medias?: string };

export type Reparto = {
  id: string;
  nombre: string | null;
  actor: ActorCatalogo;
  cuerpo: { archivo: string; altura: number };
  pelo: string | null;
  barba: string | null;
  vestuarioId: string;
  vestuario: Vestuario;
  colores: Colores;
  accesorios: string[];
};

export type Animacion = {
  id: string;
  clip: string;
  descripcion: string;
  bucle: boolean;
  avanza: boolean;
  velocidad?: number;
  necesita?: string;
  manos: "libres" | "ocupadas";
  /** Gesto hecho por código encima del clip base (src/gestos.ts). */
  gesto?: string;
};

export type Objeto = { id: string; descripcion: string; agarre: "una" | "dos"; sonido?: string | null };

export type Luz = {
  id: string;
  descripcion: string;
  fondo: string;
  ambiente: number;
  exposicion: number;
  hemisferio: { cielo: string; suelo: string; intensidad: number };
  sol: { color: string; intensidad: number; direccion: Vec3 } | null;
  lamparas: { color: string; intensidad: number };
  niebla: { color: string; cerca: number; lejos: number } | null;
  bloom: { intensidad: number; umbral: number };
  calidez: number;
};

/** soloMirar: un punto al que se mira (miraA), no un sitio donde ponerse. */
export type Marca = { pos: Vec3; mira?: Vec3; postura?: string; necesita?: string; soloMirar?: boolean };
export type CamaraSet = { pos: Vec3; mira: Vec3; fov: number };
export type PiezaSet = {
  id?: string;
  pieza: string;
  pos: Vec3;
  rot?: Vec3;
  escala?: number | Vec3;
  color?: string;
  /** Se esconde si tapa la cámara (paredes de un decorado pequeño). */
  ocultable?: boolean;
  params?: Record<string, unknown>;
};

export type SetDatos = {
  id: string;
  descripcion: string;
  luces: string[];
  interior: boolean;
  piezas: PiezaSet[];
  marcas: Record<string, Marca>;
  camaras: Record<string, CamaraSet>;
  /** Superficies que muestran lo que ve otra cámara (el retrovisor, un monitor). */
  pantallas?: Record<string, { pieza: string; descripcion: string }>;
  /** Partes que cambian de estado (puertas que se abren). */
  mecanismos?: Record<string, { pieza: string; estados: string[]; inicial: string }>;
  lamparas?: { pos: Vec3; tipo?: "techo" | "punto" }[];
  paseantes?: { zona: [[number, number], [number, number]]; max: number } | null;
};

// ───────────── Dirección ─────────────

export type ActorEnPlano = {
  id: string;
  marca: string;
  animacion: string;
  destino: string | null;
  miraA: string | null;
  objeto: string | null;
};

export type Plano = {
  plano: string;
  sujeto: string | null;
  camara?: string | null;
  movimiento: string;
  efecto: string;
  sonido: string | null;
  rotulo: string | null;
  pantalla: { donde: string; muestra: string; set?: string } | null;
  mecanismos?: Record<string, string> | null;
  /**
   * Repetición: en este plano los actores (y puertas) de `set` (por defecto, el del plano)
   * vuelven a hacer lo que hacían desde que empezó la frase `frase`. Dos planos seguidos que
   * repiten la misma frase siguen la misma repetición, sin volver a empezar.
   */
  repite?: { frase: number; set?: string } | null;
};

export type DireccionFrase = Plano & {
  frase: number;
  actores: ActorEnPlano[];
  segundoPlano: (Partial<Plano> & { desdePalabra: number; actores?: ActorEnPlano[] }) | null;
};

export type FraseGuion = { texto: string; set: string; luz: string; queSeVe: string };

export type DatosVideo = {
  id: string;
  titulo: string;
  hook: string;
  semilla: number;
  calidad: "alta" | "rapida";
  frases: FraseGuion[];
  reparto: Record<string, Reparto>;
  sets: Record<string, SetDatos>;
  luces: Record<string, Luz>;
  animaciones: Record<string, Animacion>;
  objetos: Record<string, Objeto>;
  direccion: DireccionFrase[];
  tiempos: Tiempos;
  musica: { id: string; archivo: string; volumen: number; desde?: number; repetir?: boolean; relevo?: { en: number; desde: number } | null } | null;
  efectos: Record<string, { archivo: string; volumen: number }>;
};
