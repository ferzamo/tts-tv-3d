// Cámara de cada plano (sección 10 del README): dónde se pone y a qué mira según el tipo de
// plano, el sujeto y el movimiento. Se calcula con la posición de los actores (no con sus
// huesos), así que no depende del orden en que se posan.
import { random } from "remotion";
import * as THREE from "three";
import type { EstadoActor } from "./Actor";
import type { PlanoMontado } from "./montaje";
import type { SetDatos } from "./tipos";

export type Toma = { pos: THREE.Vector3; mira: THREE.Vector3; fov: number; arriba: THREE.Vector3; enfoque: number };

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const frente = (rumbo: number) => v(Math.sin(rumbo), 0, Math.cos(rumbo));
const girar = (d: THREE.Vector3, grados: number) => d.clone().applyAxisAngle(v(0, 1, 0), THREE.MathUtils.degToRad(grados));
const suave = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

export type InfoActor = { estado: EstadoActor; alturaOjos: number };

/**
 * La toma de un plano en el instante t (segundos del vídeo).
 * `actores`: los del set del plano, con su estado en ese instante y en el inicio del plano.
 */
export const tomaDe = (
  plano: PlanoMontado,
  t: number,
  set: SetDatos,
  origen: THREE.Vector3,
  actores: Record<string, InfoActor>,
  inicio: Record<string, InfoActor>,
  semilla: number,
): Toma => {
  const progreso = Math.min(1, Math.max(0, (t - plano.t0) / Math.max(0.3, plano.t1 - plano.t0)));
  const lado = plano.indice % 2 ? 1 : -1;
  const presentes = Object.values(actores);
  const sujeto = (plano.sujeto && actores[plano.sujeto]) || presentes[0];
  // Los planos fijos encuadran donde estaba el sujeto al empezar; el seguimiento, donde está ahora.
  const ref = plano.movimiento === "fija" && plano.plano !== "seguimiento" ? (plano.sujeto && inicio[plano.sujeto]) || sujeto : sujeto;
  const P = ref ? ref.estado.pos.clone() : origen.clone();
  const F = ref ? frente(ref.estado.rumbo) : v(0, 0, 1);
  const ojos = ref ? (ref.estado.sentado ? ref.alturaOjos * 0.7 : ref.alturaOjos) : 1.6;

  let pos: THREE.Vector3;
  let mira: THREE.Vector3;
  let fov = 38;
  let arriba = v(0, 1, 0);

  const deSet = (nombre: string | null | undefined) => (nombre ? set.camaras[nombre] : undefined);
  const camaraSet = plano.plano === "camara-set" ? deSet(plano.camara) ?? Object.values(set.camaras)[0] : null;

  switch (plano.plano) {
    case "camara-set":
    case "general": {
      const c = camaraSet ?? deSet("general") ?? Object.values(set.camaras)[0];
      if (c) {
        pos = v(...c.pos).add(origen);
        mira = v(...c.mira).add(origen);
        fov = c.fov;
      } else {
        const centro = presentes.reduce((a, x) => a.add(x.estado.pos), v(0, 0, 0)).multiplyScalar(1 / Math.max(1, presentes.length));
        pos = centro.clone().add(girar(F, 25 * lado).multiplyScalar(4)).add(v(0, 1.8, 0));
        mira = centro.add(v(0, 1.1, 0));
        fov = 45;
      }
      break;
    }
    case "medio": {
      const d = girar(F, 22 * lado);
      pos = P.clone().add(d.multiplyScalar(1.7)).add(v(0, ojos - 0.12, 0));
      mira = P.clone().add(v(0, ojos - 0.3, 0));
      fov = 36;
      break;
    }
    case "primer-plano": {
      const d = girar(F, 14 * lado);
      pos = P.clone().add(d.multiplyScalar(0.78)).add(v(0, ojos - 0.02, 0));
      mira = P.clone().add(v(0, ojos - 0.06, 0));
      fov = 32;
      break;
    }
    case "detalle": {
      const centro = P.clone().add(F.clone().multiplyScalar(0.28)).add(v(0, ojos * 0.65, 0));
      pos = centro.clone().add(girar(F, 35 * lado).multiplyScalar(0.55)).add(v(0, 0.2, 0));
      mira = centro;
      fov = 30;
      break;
    }
    case "contrapicado": {
      pos = P.clone().add(girar(F, 12 * lado).multiplyScalar(1.15)).add(v(0, 0.35, 0));
      mira = P.clone().add(v(0, ojos - 0.1, 0));
      fov = 44;
      break;
    }
    case "picado": {
      pos = P.clone().add(girar(F, 18 * lado).multiplyScalar(1.3)).add(v(0, ojos + 1.0, 0));
      mira = P.clone().add(v(0, ojos * 0.55, 0));
      fov = 42;
      break;
    }
    case "cenital": {
      const centro = presentes.length > 1 ? presentes.reduce((a, x) => a.add(x.estado.pos), v(0, 0, 0)).multiplyScalar(1 / presentes.length) : P.clone();
      pos = centro.clone().add(v(0, 4.2, 0.001));
      mira = centro.clone();
      arriba = F.clone();
      fov = 52;
      break;
    }
    case "subjetivo": {
      pos = P.clone().add(v(0, ojos, 0)).add(F.clone().multiplyScalar(0.12));
      mira = pos.clone().add(F.clone().multiplyScalar(2)).add(v(0, -0.15, 0));
      fov = 62;
      break;
    }
    case "seguimiento": {
      pos = P.clone().add(girar(F, 150 * lado).multiplyScalar(2.2)).add(v(0, ojos + 0.1, 0));
      mira = P.clone().add(F.clone().multiplyScalar(0.8)).add(v(0, ojos - 0.35, 0));
      fov = 40;
      break;
    }
    default: {
      pos = P.clone().add(F.clone().multiplyScalar(2)).add(v(0, ojos, 0));
      mira = P.clone().add(v(0, ojos - 0.2, 0));
    }
  }

  // Movimiento dentro del plano.
  const k = suave(progreso);
  const eje = pos.clone().sub(mira);
  switch (plano.movimiento) {
    case "acercarse":
      pos = mira.clone().add(eje.multiplyScalar(1.12 - 0.3 * k));
      break;
    case "alejarse":
      pos = mira.clone().add(eje.multiplyScalar(0.85 + 0.3 * k));
      break;
    case "paneo-izq":
    case "paneo-der": {
      const s = plano.movimiento === "paneo-izq" ? 1 : -1;
      pos = mira.clone().add(eje.applyAxisAngle(v(0, 1, 0), THREE.MathUtils.degToRad(s * (-8 + 16 * k))));
      break;
    }
    case "orbita":
      pos = mira.clone().add(eje.applyAxisAngle(v(0, 1, 0), THREE.MathUtils.degToRad(lado * (-20 + 40 * k))));
      break;
  }

  // Efectos de cámara.
  if (plano.efecto === "golpe-zoom") {
    const z = 1 - suave((t - plano.t0) / 0.18);
    fov = fov * (1 + 0.9 * z);
  }
  if (plano.movimiento === "temblor" || plano.efecto === "golpe-zoom") {
    const fuerza = plano.movimiento === "temblor" ? 0.02 : 0.03 * Math.max(0, 1 - (t - plano.t0) / 0.35);
    const f = Math.round(t * 30);
    pos.add(v((random(`${semilla}-tx-${f}`) - 0.5) * fuerza, (random(`${semilla}-ty-${f}`) - 0.5) * fuerza, 0));
  }
  // Un poco de vida en las tomas fijas: respiración de cámara en mano, muy suave.
  if (plano.movimiento === "fija" && plano.plano !== "cenital") {
    pos.add(v(Math.sin(t * 0.9 + plano.indice) * 0.006, Math.sin(t * 1.3 + plano.indice * 2) * 0.004, 0));
  }
  return { pos, mira, fov, arriba, enfoque: pos.distanceTo(mira) };
};
