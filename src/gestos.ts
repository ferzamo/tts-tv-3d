// Poses por código encima de los clips de animación: mirar a algo (cabeza y torso), llevar la
// mano a un punto (IK de dos huesos en el brazo) y los gestos que no traen los clips
// (olfatear, abanicar, «usted primero»…). Todo se calcula desde el tiempo, sin estado entre
// fotogramas: el mismo fotograma sale siempre igual.
import * as THREE from "three";

export type Huesos = Record<string, THREE.Bone>;

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const ARRIBA = new THREE.Vector3(0, 1, 0);

export const suave = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** Gira un hueso con una rotación dada en coordenadas del mundo (y la mezcla por `peso`). */
export const rotarEnMundo = (hueso: THREE.Bone, rotMundo: THREE.Quaternion, peso = 1) => {
  if (peso <= 0) return;
  hueso.updateWorldMatrix(true, false);
  const padre = hueso.parent!;
  padre.getWorldQuaternion(_qp);
  hueso.getWorldQuaternion(_q);
  // nuevaLocal = padre⁻¹ · rot · mundoActual
  const nueva = _q2.copy(_qp).invert().multiply(rotMundo).multiply(_q);
  if (peso < 1) hueso.quaternion.slerp(nueva, peso);
  else hueso.quaternion.copy(nueva);
  hueso.updateMatrixWorld(true);
};

/** Rotación local alrededor de un eje dado en el espacio del actor (Y arriba, Z al frente). */
export const girarEje = (hueso: THREE.Bone, raiz: THREE.Object3D, ejeActor: THREE.Vector3, angulo: number) => {
  if (!angulo) return;
  raiz.getWorldQuaternion(_q);
  const eje = _v3.copy(ejeActor).applyQuaternion(_q).normalize();
  rotarEnMundo(hueso, new THREE.Quaternion().setFromAxisAngle(eje, angulo));
};

/**
 * Hacia dónde mira la cabeza en reposo, en su espacio local: se calcula una vez con el actor en
 * su pose de reposo (mirando a +Z).
 */
export const frenteLocal = (hueso: THREE.Bone) => {
  hueso.updateWorldMatrix(true, false);
  const q = hueso.getWorldQuaternion(new THREE.Quaternion()).invert();
  return new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
};

/**
 * Gira tronco, cuello y cabeza hacia un punto del mundo. `peso` 0-1. El giro se calcula desde
 * el frente del cuerpo (no desde donde mira la cabeza en el clip) y se reparte entre los tres
 * huesos, así se suma a lo que hace el clip: quien niega con la cabeza mirando a alguien sigue
 * negando. Se limita a `maxGrados` para que nadie se rompa el cuello.
 */
export const mirarA = (h: Huesos, raiz: THREE.Object3D, objetivo: THREE.Vector3, peso: number, maxGrados = 75) => {
  if (peso <= 0) return;
  const cabeza = h.Head;
  cabeza.updateWorldMatrix(true, false);
  const pos = cabeza.getWorldPosition(_v);
  const frente = _v2.set(0, 0, 1).applyQuaternion(raiz.getWorldQuaternion(_q)).normalize();
  const deseada = _v3.copy(objetivo).sub(pos).normalize();
  const angulo = frente.angleTo(deseada);
  if (angulo < 1e-4) return;
  const max = THREE.MathUtils.degToRad(maxGrados);
  const total = new THREE.Quaternion().setFromUnitVectors(frente, deseada);
  const limite = angulo > max ? max / angulo : 1;
  for (const [nombre, fraccion] of [
    ["spine_03", 0.2],
    ["neck_01", 0.3],
    ["Head", 0.5],
  ] as const) {
    rotarEnMundo(h[nombre], new THREE.Quaternion().slerp(total, limite * fraccion * peso));
  }
};

/**
 * IK de dos huesos (brazo, antebrazo, mano): lleva la muñeca a `objetivo` (mundo) manteniendo
 * el plano del codo. Basado en «Simple two joint IK» de Daniel Holden.
 */
export const alcanzar = (a: THREE.Bone, b: THREE.Bone, c: THREE.Bone, objetivo: THREE.Vector3, peso: number, polo?: THREE.Vector3) => {
  if (peso <= 0) return;
  a.updateWorldMatrix(true, true);
  const pa = a.getWorldPosition(new THREE.Vector3());
  const pb = b.getWorldPosition(new THREE.Vector3());
  const pc = c.getWorldPosition(new THREE.Vector3());
  const lab = pb.distanceTo(pa);
  const lcb = pc.distanceTo(pb);
  const lat = THREE.MathUtils.clamp(objetivo.distanceTo(pa), 0.01, lab + lcb - 0.002);
  const ang = (x: number) => Math.acos(THREE.MathUtils.clamp(x, -1, 1));
  const n = (v: THREE.Vector3) => v.clone().normalize();
  const ac = pc.clone().sub(pa);
  const ab = pb.clone().sub(pa);
  const ba = pa.clone().sub(pb);
  const bc = pc.clone().sub(pb);
  const at = objetivo.clone().sub(pa);
  const acab0 = ang(n(ac).dot(n(ab)));
  const babc0 = ang(n(ba).dot(n(bc)));
  const acat0 = ang(n(ac).dot(n(at)));
  const acab1 = ang((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat));
  const babc1 = ang((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb));
  let eje0 = ac.clone().cross(polo ? polo.clone().sub(pa) : ab);
  if (eje0.lengthSq() < 1e-8) eje0 = ac.clone().cross(new THREE.Vector3(0, -1, 0));
  eje0.normalize();
  let eje1 = ac.clone().cross(at);
  if (eje1.lengthSq() < 1e-10) eje1 = eje0.clone();
  eje1.normalize();
  const r0 = new THREE.Quaternion().setFromAxisAngle(eje0, acab1 - acab0);
  const r1 = new THREE.Quaternion().setFromAxisAngle(eje0, babc1 - babc0);
  const r2 = new THREE.Quaternion().setFromAxisAngle(eje1, acat0);
  const ob = b.quaternion.clone();
  rotarEnMundo(a, r2.multiply(r0), peso);
  // El codo se dobla en su propio espacio: se aplica sobre la rotación original del antebrazo.
  b.quaternion.copy(ob);
  b.updateMatrixWorld(true);
  rotarEnMundo(b, r1, peso);
};

/** Ruido suave y determinista para movimientos pequeños (temblores, nervios). */
export const ondas = (t: number, semilla: number) =>
  Math.sin(t * 1.7 + semilla) * 0.5 + Math.sin(t * 3.1 + semilla * 2.3) * 0.3 + Math.sin(t * 5.3 + semilla * 0.7) * 0.2;

export type ContextoGesto = {
  h: Huesos;
  raiz: THREE.Object3D;
  /** Segundos desde que empezó el gesto. */
  t: number;
  /** Peso del gesto (entrada y salida suaves). */
  peso: number;
  frenteCabeza: THREE.Vector3;
  semilla: number;
  /** Punto al que mira o señala (mundo), si lo hay. */
  objetivo: THREE.Vector3 | null;
  /** Estira los dedos de una mano hacia su pose de reposo (los clips la llevan cerrada). */
  abrirMano: (lado: "l" | "r", peso: number) => void;
  /** Dedos de una mano: `curva` 0 abierta, 1 agarrando algo fino (un móvil). */
  ponerMano: (lado: "l" | "r", curva: number, peso: number) => void;
  /** Hacia dónde apunta ahora (mundo) un eje de un hueso dado en el espacio del actor en reposo. */
  ejeMundo: (hueso: string, ejeActor: THREE.Vector3) => THREE.Vector3;
};

/** Gira la mano derecha para que su palma (con lo que lleve) mire a un punto del mundo. */
const palmaHacia = (c: ContextoGesto, punto: THREE.Vector3, peso: number) => {
  const mano = c.h.hand_r.getWorldPosition(new THREE.Vector3());
  const deseado = punto.clone().sub(mano).normalize();
  const actual = c.ejeMundo("hand_r", new THREE.Vector3(0, -1, 0));
  rotarEnMundo(c.h.hand_r, new THREE.Quaternion().setFromUnitVectors(actual, deseado), peso);
};

/** Punto del espacio del actor (Y arriba, Z al frente, X a su izquierda) en el mundo. */
export const puntoActor = (raiz: THREE.Object3D, x: number, y: number, z: number) =>
  raiz.localToWorld(new THREE.Vector3(x, y, z));

const cabezaMundo = (c: ContextoGesto) => {
  c.h.Head.updateWorldMatrix(true, false);
  return c.h.Head.getWorldPosition(new THREE.Vector3());
};

/** La cabeza en el espacio del actor (para colocar las manos respecto a la cara). */
const cabezaLocal = (c: ContextoGesto) => c.raiz.worldToLocal(cabezaMundo(c));

const manoDerA = (c: ContextoGesto, objetivo: THREE.Vector3, peso: number) =>
  alcanzar(c.h.upperarm_r, c.h.lowerarm_r, c.h.hand_r, objetivo, peso, puntoActor(c.raiz, -0.3, 0.6, -0.6));
const manoIzqA = (c: ContextoGesto, objetivo: THREE.Vector3, peso: number) =>
  alcanzar(c.h.upperarm_l, c.h.lowerarm_l, c.h.hand_l, objetivo, peso, puntoActor(c.raiz, 0.3, 0.6, -0.6));

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

/** Móvil en la mano derecha, `bajo` metros por debajo de la cabeza, con la pantalla a los ojos. */
const movilEnMano = (c: ContextoGesto, bajo: number, agachar: number) => {
  const cab = cabezaLocal(c);
  manoDerA(c, puntoActor(c.raiz, -0.06, cab.y - bajo, cab.z + 0.3), c.peso);
  manoIzqA(c, puntoActor(c.raiz, 0.05, cab.y - bajo - 0.04, cab.z + 0.26), c.peso * 0.8);
  girarEje(c.h.Head, c.raiz, X, agachar * c.peso);
  girarEje(c.h.neck_01, c.raiz, X, agachar * 0.35 * c.peso);
  palmaHacia(c, cabezaMundo(c).add(new THREE.Vector3(0, 0.05, 0)), c.peso);
  c.ponerMano("r", 1, c.peso);
  c.ponerMano("l", 0.5, c.peso * 0.8);
};

/** Los gestos por código. Cada uno se aplica después del clip base y de mirarA. */
export const GESTOS: Record<string, (c: ContextoGesto) => void> = {
  // Olfatea el aire: barbilla arriba y tres aspiraciones cortas, cada 1,6 s.
  olfatear: (c) => {
    const ciclo = c.t % 1.6;
    const sniff = ciclo < 0.75 ? Math.abs(Math.sin((ciclo / 0.75) * Math.PI * 3)) : 0;
    girarEje(c.h.Head, c.raiz, X, (-0.32 - 0.07 * sniff) * c.peso);
    girarEje(c.h.neck_01, c.raiz, X, -0.12 * c.peso);
    girarEje(c.h.spine_03, c.raiz, X, 0.05 * sniff * c.peso);
  },
  // Mira al techo, muy quieto.
  "mirar-techo": (c) => {
    girarEje(c.h.Head, c.raiz, X, -0.55 * c.peso);
    girarEje(c.h.neck_01, c.raiz, X, -0.25 * c.peso);
  },
  // Rígido: brazos pegados, sin balanceo (se nota más con la cabeza al frente).
  rigido: (c) => {
    girarEje(c.h.upperarm_l, c.raiz, new THREE.Vector3(0, 0, 1), 0.12 * c.peso);
    girarEje(c.h.upperarm_r, c.raiz, new THREE.Vector3(0, 0, 1), -0.12 * c.peso);
  },
  // Nervioso: la cabeza va de un lado a otro a saltos.
  nervioso: (c) => {
    const lado = Math.sin(c.t * 2.2 + c.semilla) > 0.2 ? 1 : Math.sin(c.t * 2.2 + c.semilla) < -0.2 ? -1 : 0;
    girarEje(c.h.Head, c.raiz, Y, 0.45 * lado * c.peso);
    girarEje(c.h.spine_02, c.raiz, Y, 0.08 * ondas(c.t * 1.5, c.semilla) * c.peso);
  },
  // Abanica el aire delante de la cara con la mano derecha, con cara de «qué barbaridad».
  abanicar: (c) => {
    const cab = cabezaLocal(c);
    const vaiven = Math.sin(c.t * Math.PI * 2 * 2.6);
    const p = puntoActor(c.raiz, -0.16 + vaiven * 0.09, cab.y - 0.12, cab.z + 0.2);
    manoDerA(c, p, c.peso);
    c.abrirMano("r", c.peso);
    girarEje(c.h.Head, c.raiz, Y, 0.25 * c.peso);
    girarEje(c.h.Head, c.raiz, X, -0.1 * c.peso);
  },
  // Se tapa la nariz con la mano derecha.
  "taparse-nariz": (c) => {
    const cab = cabezaLocal(c);
    manoDerA(c, puntoActor(c.raiz, -0.02, cab.y + 0.04, cab.z + 0.17), c.peso);
    c.abrirMano("r", c.peso * 0.6);
    girarEje(c.h.Head, c.raiz, X, 0.12 * c.peso);
  },
  // «Usted primero»: brazo derecho hacia la puerta, palma arriba, y una leve reverencia.
  "usted-primero": (c) => {
    const subir = suave(c.t / 0.5);
    manoDerA(c, puntoActor(c.raiz, -0.45, 1.0, 0.42), c.peso * subir);
    girarEje(c.h.spine_02, c.raiz, X, 0.16 * c.peso * subir);
    girarEje(c.h.Head, c.raiz, X, 0.12 * c.peso * subir);
    girarEje(c.h.hand_r, c.raiz, new THREE.Vector3(1, 0, 0), -0.9 * c.peso * subir);
    c.abrirMano("r", c.peso * subir);
  },
  // Señala con el brazo derecho estirado hacia lo que mira.
  señalar: (c) => {
    const subir = suave(c.t / 0.35);
    const hombro = c.h.upperarm_r.getWorldPosition(new THREE.Vector3());
    const destino = c.objetivo ? c.objetivo.clone() : puntoActor(c.raiz, 0, 1.4, 3);
    const dir = destino.sub(hombro).normalize();
    manoDerA(c, hombro.clone().add(dir.multiplyScalar(0.62)), c.peso * subir);
  },
  // Mira el móvil que lleva en la mano derecha, a la altura del pecho.
  "mirar-movil": (c) => movilEnMano(c, 0.38, 0.42),
  // Se ríe con el móvil: más alto (a la altura de la barbilla), la cabeza menos agachada y
  // sacudidas de risa en los hombros.
  "reirse-movil": (c) => {
    movilEnMano(c, 0.2, 0.18);
    const risa = Math.abs(Math.sin(c.t * 9));
    girarEje(c.h.Head, c.raiz, new THREE.Vector3(0, 0, 1), 0.1 * Math.sin(c.t * 4.5) * c.peso);
    girarEje(c.h.Head, c.raiz, X, -0.12 * risa * c.peso);
    girarEje(c.h.spine_03, c.raiz, X, 0.07 * risa * c.peso);
  },
  // Se encoge de hombros.
  "encogerse-hombros": (c) => {
    const s = Math.sin(Math.min(1, c.t / 1.2) * Math.PI);
    girarEje(c.h.clavicle_l, c.raiz, new THREE.Vector3(0, 0, 1), 0.25 * s * c.peso);
    girarEje(c.h.clavicle_r, c.raiz, new THREE.Vector3(0, 0, 1), -0.25 * s * c.peso);
    girarEje(c.h.Head, c.raiz, new THREE.Vector3(0, 0, 1), 0.15 * s * c.peso);
  },
  // Se lleva la mano a la frente.
  facepalm: (c) => {
    const cab = cabezaLocal(c);
    manoDerA(c, puntoActor(c.raiz, -0.02, cab.y + 0.13, cab.z + 0.12), c.peso * suave(c.t / 0.4));
    c.abrirMano("r", c.peso * suave(c.t / 0.4));
    girarEje(c.h.Head, c.raiz, X, 0.35 * c.peso * suave(c.t / 0.4));
  },
};

/** Encorvado de los mayores: espalda y cuello hacia delante. */
export const encorvar = (h: Huesos, raiz: THREE.Object3D, cuanto: number) => {
  if (!cuanto) return;
  girarEje(h.spine_02, raiz, X, 0.18 * cuanto);
  girarEje(h.spine_03, raiz, X, 0.12 * cuanto);
  girarEje(h.neck_01, raiz, X, -0.15 * cuanto);
};

export { ARRIBA };
