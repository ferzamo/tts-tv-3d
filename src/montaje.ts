// Montaje: de la dirección (un plano por frase, o dos) y los tiempos del audio a la lista de
// planos con su fotograma de entrada y de salida, y al estado de cada actor en cada instante.
// Si a una frase le falta la dirección, se monta sola (sección 8.4 del README).
import type { ActorEnPlano, DatosVideo, DireccionFrase, Plano, SetDatos } from "./tipos";

export type PlanoMontado = Plano & {
  indice: number;
  frase: number;
  set: string;
  luz: string;
  t0: number;
  t1: number;
  desde: number;
  hasta: number;
  actores: ActorEnPlano[];
  auto: boolean;
  /** Segundos que se restan al tiempo de las animaciones de `setRepite` en este plano. */
  desplazamiento: number;
  setRepite: string | null;
};

/** El corte cae un poco antes de que empiece a sonar la frase. */
export const ADELANTO_CORTE = 0.08;

const PLANOS_GIRATORIOS = ["medio", "primer-plano", "contrapicado", "medio", "picado"];

const contar = (texto: string) => texto.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Coloca a los del reparto en las marcas del set, por orden, si no hay nada mejor. */
const repartoEnMarcas = (datos: DatosVideo, set: SetDatos): ActorEnPlano[] => {
  // Primero las de pie libres; nunca las que son solo para mirar.
  const entradas = Object.entries(set.marcas).filter(([, m]) => !m.soloMirar);
  const marcas = [...entradas.filter(([, m]) => !m.necesita), ...entradas.filter(([, m]) => m.necesita)].map(([id]) => id);
  return Object.keys(datos.reparto)
    .slice(0, marcas.length)
    .map((id, i) => ({ id, marca: marcas[i], animacion: "quieto", destino: null, miraA: null, objeto: null }));
};

/** Plano automático para una frase sin dirección. */
const planoAutomatico = (datos: DatosVideo, frase: number, previo: PlanoMontado | null, set: SetDatos): DireccionFrase => {
  const texto = frase === 0 ? datos.hook : datos.frases[frase - 1]?.texto ?? "";
  const protagonista = Object.keys(datos.reparto)[0] ?? null;
  const actores = previo && previo.set === set.id ? previo.actores.map((a) => ({ ...a, animacion: datos.animaciones[a.animacion]?.avanza ? "quieto" : a.animacion, marca: a.destino ?? a.marca, destino: null })) : repartoEnMarcas(datos, set);
  const ultima = frase === datos.frases.length;
  let plano = frase <= 1 ? "general" : PLANOS_GIRATORIOS[frase % PLANOS_GIRATORIOS.length];
  let efecto = "ninguno";
  if (ultima) plano = "primer-plano";
  if (contar(texto) <= 2 && frase > 0) {
    plano = "primer-plano";
    efecto = "golpe-zoom";
  }
  const otros = actores.filter((a) => a.id !== protagonista);
  const sujeto = plano !== "general" && previo?.sujeto === protagonista && otros.length && frase % 2 ? otros[0].id : protagonista;
  return {
    frase,
    plano,
    sujeto,
    camara: null,
    movimiento: plano === "general" ? "acercarse" : "fija",
    actores,
    pantalla: null,
    efecto,
    sonido: null,
    rotulo: null,
    segundoPlano: null,
    mecanismos: null,
  };
};

const mismoPlano = (a: Plano, b: Plano) => a.plano === b.plano && a.sujeto === b.sujeto && (a.camara ?? null) === (b.camara ?? null);

/** Todos los planos del vídeo, en orden. */
export const montar = (datos: DatosVideo): PlanoMontado[] => {
  const { tiempos } = datos;
  const fps = tiempos.fps;
  const fin = tiempos.durationInFrames / fps;
  const planos: PlanoMontado[] = [];
  const lineas = tiempos.lines;
  lineas.forEach((l, i) => {
    const frase = l.frase;
    const fraseGuion = datos.frases[Math.max(0, frase - 1)];
    const set = datos.sets[fraseGuion.set];
    const t0 = i === 0 ? 0 : Math.max(0, l.start - ADELANTO_CORTE);
    const t1 = i + 1 < lineas.length ? Math.max(t0 + 0.2, lineas[i + 1].start - ADELANTO_CORTE) : fin;
    const previo = planos[planos.length - 1] ?? null;
    const d = datos.direccion.find((x) => x.frase === frase) ?? planoAutomatico(datos, frase, previo, set);
    const auto = !datos.direccion.some((x) => x.frase === frase);
    const base = { frase, set: set.id, luz: fraseGuion.luz, auto };
    const primero: PlanoMontado = {
      ...d,
      ...base,
      indice: planos.length,
      t0,
      t1,
      desde: Math.round(t0 * fps),
      hasta: Math.round(t1 * fps),
      actores: d.actores,
      desplazamiento: 0,
      setRepite: null,
    };
    const segundo = d.segundoPlano;
    const corte = segundo ? l.words[segundo.desdePalabra]?.start : undefined;
    if (segundo && corte !== undefined && corte - 0.05 > t0 + 0.6 && corte - 0.05 < t1 - 0.6) {
      const tc = corte - 0.05;
      primero.t1 = tc;
      primero.hasta = Math.round(tc * fps);
      planos.push(primero);
      const { desdePalabra: _, actores: actores2, ...resto } = segundo;
      planos.push({
        ...primero,
        ...resto,
        efecto: resto.efecto ?? "ninguno",
        sonido: resto.sonido ?? null,
        rotulo: resto.rotulo ?? null,
        pantalla: resto.pantalla ?? null,
        mecanismos: resto.mecanismos ?? null,
        indice: planos.length,
        t0: tc,
        t1,
        desde: Math.round(tc * fps),
        hasta: Math.round(t1 * fps),
        actores: actores2 ?? primero.actores,
      });
    } else planos.push(primero);
  });
  // Repeticiones: desde qué segundo se vuelve a ver la acción.
  planos.forEach((p, i) => {
    if (!p.repite) return;
    const previo = planos[i - 1];
    const inicio = lineas.find((l) => l.frase === p.repite!.frase);
    if (!inicio) return;
    p.setRepite = p.repite.set ?? p.set;
    p.desplazamiento =
      previo?.repite?.frase === p.repite.frase && previo.setRepite === p.setRepite
        ? previo.desplazamiento
        : p.t0 - Math.max(0, inicio.start - ADELANTO_CORTE);
  });
  // Nunca dos planos iguales seguidos: el segundo cambia de tamaño.
  for (let i = 1; i < planos.length; i++) {
    if (mismoPlano(planos[i], planos[i - 1]) && !planos[i].pantalla) {
      planos[i].plano = planos[i].plano === "primer-plano" ? "medio" : "primer-plano";
    }
  }
  return planos;
};

export const planoEn = (planos: PlanoMontado[], frame: number) => {
  let res = planos[0];
  for (const p of planos) if (p.desde <= frame) res = p;
  return res;
};

/**
 * Tiempo de las animaciones de un set: igual al del vídeo salvo en los planos congelados (se
 * paran), a cámara lenta (van al 40 %) y en las repeticiones (vuelven atrás).
 */
export const tiempoAnimacion = (planos: PlanoMontado[], t: number, fps: number, set?: string) => {
  const p = planoEn(planos, Math.round(t * fps));
  if (p.setRepite && (set === undefined || set === p.setRepite)) return t - p.desplazamiento;
  if (p.efecto === "congelar") return p.t0 + Math.min(t - p.t0, 0.3);
  if (p.efecto === "camara-lenta") return p.t0 + (t - p.t0) * 0.4;
  return t;
};

export type Tramo = { t0: number; t1: number; entrada: ActorEnPlano; plano: PlanoMontado };

/** Los tramos de cada actor en cada set: dónde está y qué hace en los planos de ese set. */
export const pistas = (planos: PlanoMontado[]) => {
  const res: Record<string, Record<string, Tramo[]>> = {};
  for (const p of planos) {
    for (const a of p.actores) {
      const porSet = (res[p.set] ??= {});
      const lista = (porSet[a.id] ??= []);
      const ultimo = lista[lista.length - 1];
      // El mismo estado en planos seguidos es un solo tramo (la animación no se reinicia).
      if (
        ultimo &&
        ultimo.plano.indice === p.indice - 1 &&
        ultimo.entrada.marca === a.marca &&
        ultimo.entrada.animacion === a.animacion &&
        ultimo.entrada.destino === a.destino &&
        ultimo.entrada.miraA === a.miraA &&
        ultimo.entrada.objeto === a.objeto
      ) {
        ultimo.t1 = p.t1;
        ultimo.plano = p;
        continue;
      }
      lista.push({ t0: p.t0, t1: p.t1, entrada: a, plano: p });
    }
  }
  return res;
};

/**
 * En qué set está cada actor a lo largo del vídeo: en el del último plano en el que ha salido (y,
 * antes de salir por primera vez, en el de su primer plano). Así quien va de un set a otro no se
 * queda también en el anterior, ni aparece en un set antes de llegar a él.
 */
export const presencias = (planos: PlanoMontado[]) => {
  const res: Record<string, { t0: number; set: string }[]> = {};
  for (const p of planos) {
    for (const a of p.actores) {
      const lista = (res[a.id] ??= []);
      if (lista[lista.length - 1]?.set !== p.set) lista.push({ t0: p.t0, set: p.set });
    }
  }
  return res;
};

/** El set en el que está un actor en el instante t (null si no sale en ningún plano). */
export const setDelActor = (lista: { t0: number; set: string }[] | undefined, t: number) => {
  if (!lista?.length) return null;
  let set = lista[0].set;
  for (const x of lista) if (x.t0 <= t) set = x.set;
  return set;
};

/** El tramo vigente de un actor en un instante, y el anterior (para fundir las animaciones). */
export const tramoEn = (lista: Tramo[], t: number): { actual: Tramo; previo: Tramo | null } => {
  let i = 0;
  for (let k = 0; k < lista.length; k++) if (lista[k].t0 <= t) i = k;
  return { actual: lista[i], previo: i > 0 ? lista[i - 1] : null };
};

/** Estado de los mecanismos de un set (puertas…): el último pedido antes de t y desde cuándo. */
export const estadoMecanismo = (planos: PlanoMontado[], set: SetDatos, nombre: string, t: number) => {
  const inicial = set.mecanismos?.[nombre]?.inicial ?? "cerradas";
  let estado = inicial;
  let previo = inicial;
  let desde = -10;
  for (const p of planos) {
    if (p.t0 > t) break;
    const pedido = p.set === set.id ? p.mecanismos?.[nombre] : undefined;
    if (pedido && pedido !== estado) {
      previo = estado;
      estado = pedido;
      desde = p.t0;
    }
  }
  return { estado, previo, desde };
};
