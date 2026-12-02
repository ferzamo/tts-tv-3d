// Un actor del reparto dentro de un set: cuerpo con esqueleto, pelo, vestuario por zonas,
// accesorios y objetos en la mano. Se coloca y se anima desde el tiempo (nunca con relojes):
// `estado(t)` dice dónde está y qué hace, `posar(...)` lo aplica a los huesos.
import React, { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { crearAccesorio, crearObjeto } from "./accesorios";
import { huesosPorNombre, primeraMallaConPiel, useGlb } from "./biblioteca";
import { useRegistro } from "./contexto3d";
import { GESTOS, encorvar, frenteLocal, mirarA, suave, type Huesos } from "./gestos";
import { tramoEn, type Tramo } from "./montaje";
import { crearUniforms, materialConVestuario, materialPelo, ponerReposo } from "./vestuario";
import type { Animacion, Reparto, SetDatos, Vec3 } from "./tipos";

/** Fundido entre dos animaciones seguidas. */
export const FUNDIDO = 0.3;
/** Altura de los ojos sobre los pies, en proporción a la altura del cuerpo. */
const OJOS = 0.93;

export type EstadoActor = {
  pos: THREE.Vector3;
  rumbo: number;
  capas: { animacion: string; tiempo: number; peso: number }[];
  gesto: { id: string; t: number; peso: number } | null;
  miraA: string | null;
  miraPrevia: string | null;
  pesoMirada: number;
  objeto: string | null;
  sentado: boolean;
};

export type ActorVivo = {
  id: string;
  set: string;
  raiz: THREE.Group;
  alturaOjos: number;
  estado: (t: number) => EstadoActor;
  posar: (e: EstadoActor, t: number, objetivo: (mira: string | null, desde: THREE.Vector3) => THREE.Vector3 | null) => void;
  cabeza: () => THREE.Vector3;
  mano: () => THREE.Vector3;
};

const v3 = (p: Vec3) => new THREE.Vector3(p[0], p[1], p[2]);

const rumboHacia = (dx: number, dz: number) => Math.atan2(dx, dz);

/** Ángulo más corto entre dos rumbos, para girar sin dar la vuelta entera. */
const mezclarRumbo = (a: number, b: number, k: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

const DESPLAZAMIENTO_QUIETO = "quieto";

/**
 * Lo que hace un actor en un instante según su pista en el set. Función pura del tiempo:
 * la usan la cámara (para encuadrar) y el propio actor (para posar).
 */
export const estadoEn = (
  pista: Tramo[],
  t: number,
  set: SetDatos,
  origen: THREE.Vector3,
  animaciones: Record<string, Animacion>,
): EstadoActor => {
  const { actual, previo } = tramoEn(pista, t);
  const tt = Math.max(t, actual.t0);
  const e = actual.entrada;
  const marca = set.marcas[e.marca] ?? Object.values(set.marcas)[0];
  const anim = animaciones[e.animacion] ?? animaciones[DESPLAZAMIENTO_QUIETO];
  const base = (m: typeof marca) => v3(m.pos).add(origen);
  const rumboMarca = (m: typeof marca) => (m.mira ? rumboHacia(m.mira[0], m.mira[2]) : 0);

  let pos = base(marca);
  let rumbo = rumboMarca(marca);
  const capas: EstadoActor["capas"] = [];
  const clipDe = (a: Animacion) => (a.gesto ? a.clip : a.clip);

  const destino = e.destino ? set.marcas[e.destino] : null;
  if (destino && anim.avanza) {
    const a = base(marca);
    const b = base(destino);
    const dist = a.distanceTo(b);
    const v0 = anim.velocidad ?? 1;
    const disponible = Math.max(0.3, actual.t1 - actual.t0);
    const v = Math.min(v0 * 1.3, Math.max(v0, dist / disponible));
    const llegada = actual.t0 + dist / v;
    const rumboCamino = rumboHacia(b.x - a.x, b.z - a.z);
    if (tt < llegada) {
      pos = a.lerp(b, (tt - actual.t0) / (llegada - actual.t0));
      rumbo = rumboCamino;
      capas.push({ animacion: clipDe(anim), tiempo: (tt - actual.t0) * (v / v0), peso: 1 });
    } else {
      pos = b;
      const k = suave((tt - llegada) / 0.5);
      rumbo = mezclarRumbo(rumboCamino, rumboMarca(destino), k);
      const kp = suave((tt - llegada) / FUNDIDO);
      capas.push({ animacion: DESPLAZAMIENTO_QUIETO, tiempo: tt - llegada, peso: kp });
      if (kp < 1) capas.push({ animacion: clipDe(anim), tiempo: (llegada - actual.t0) * (v / v0) + (tt - llegada), peso: 1 - kp });
    }
  } else {
    capas.push({ animacion: clipDe(anim), tiempo: tt - actual.t0, peso: 1 });
  }

  // Fundido con lo que hacía en el tramo anterior (si viene justo antes y era otra cosa). Si el
  // clip es el mismo (un gesto sobre «quieto» o «sentado», que solo cambia los brazos), no hay
  // fundido: el clip sigue sin saltar y el gesto entra con su propio peso. Las dos capas serían
  // la misma acción del mixer y la última dejaría su peso (1 − k): el resto, la pose de reposo.
  if (previo && previo.t1 >= actual.t0 - 0.05 && previo.entrada.animacion !== e.animacion && !destino) {
    const pa = animaciones[previo.entrada.animacion];
    const llegoQuieto = Boolean(previo.entrada.destino && pa?.avanza);
    const clipPrevio = llegoQuieto ? DESPLAZAMIENTO_QUIETO : clipDe(pa ?? anim);
    const k = suave((tt - actual.t0) / FUNDIDO);
    if (clipPrevio === capas[0].animacion) {
      if (!llegoQuieto) capas[0].tiempo = tt - previo.t0;
    } else if (k < 1) {
      capas[0].peso *= k;
      capas.push({ animacion: clipPrevio, tiempo: tt - previo.t0, peso: 1 - k });
    }
  }

  const gesto = anim.gesto
    ? { id: anim.gesto, t: tt - actual.t0, peso: suave((tt - actual.t0) / 0.35) }
    : null;
  const pesoMirada = suave((tt - actual.t0) / 0.35);
  return {
    pos,
    rumbo,
    capas,
    gesto,
    miraA: e.miraA,
    miraPrevia: previo && previo.t1 >= actual.t0 - 0.05 ? previo.entrada.miraA : null,
    pesoMirada,
    objeto: e.objeto,
    sentado: anim.necesita === "silla" || marca.postura === "sentado",
  };
};

type PropsActor = {
  reparto: Reparto;
  set: SetDatos;
  origen: THREE.Vector3;
  pista: Tramo[];
  animaciones: Record<string, Animacion>;
  clips: THREE.AnimationClip[];
  semilla: number;
};

export const Actor: React.FC<PropsActor> = ({ reparto, set, origen, pista, animaciones, clips, semilla }) => {
  const cuerpo = useGlb(reparto.cuerpo.archivo);
  const pelo = useGlb(reparto.pelo ?? reparto.cuerpo.archivo);
  const barba = useGlb(reparto.barba ?? reparto.cuerpo.archivo);
  const registro = useRegistro();

  const vivo = useMemo<ActorVivo>(() => {
    const raiz = new THREE.Group();
    raiz.name = `actor:${set.id}:${reparto.id}`;
    const modelo = SkeletonUtils.clone(cuerpo.scene) as THREE.Group;
    raiz.add(modelo);
    raiz.scale.setScalar(reparto.actor.escala);
    const h: Huesos = huesosPorNombre(modelo);
    modelo.updateMatrixWorld(true);
    // Orientación de cada hueso en reposo respecto al actor (aún sin girar), para los gestos.
    const reposoActor = new Map<string, THREE.Quaternion>();
    for (const [nombre, hueso] of Object.entries(h)) reposoActor.set(nombre, hueso.getWorldQuaternion(new THREE.Quaternion()));
    const ejeMundo = (nombre: string, ejeActor: THREE.Vector3) => {
      const q = h[nombre].getWorldQuaternion(new THREE.Quaternion());
      return ejeActor.clone().applyQuaternion(reposoActor.get(nombre)!.clone().invert()).applyQuaternion(q).normalize();
    };
    // Los dedos en reposo (pose en T: la mano abierta), para abrir la mano en los gestos.
    const dedos = { l: [] as [THREE.Bone, THREE.Quaternion][], r: [] as [THREE.Bone, THREE.Quaternion][] };
    for (const [nombre, hueso] of Object.entries(h)) {
      const m = /^(index|middle|ring|pinky|thumb)_0\d_([lr])$/.exec(nombre);
      if (m) dedos[m[2] as "l" | "r"].push([hueso, hueso.quaternion.clone()]);
    }
    /**
     * Pone los dedos de una mano: `curva` 0 = abierta (la pose en T), 1 = agarrando algo del
     * grosor de un móvil. Cada falange se dobla hacia la palma (eje Z del actor en reposo).
     */
    const ponerMano = (lado: "l" | "r", curva: number, peso: number) => {
      if (peso <= 0) return;
      const eje = new THREE.Vector3(0, 0, lado === "r" ? 1 : -1);
      for (const [hueso, reposo] of dedos[lado]) {
        const pulgar = hueso.name.startsWith("thumb");
        const ejeLocal = eje.clone().applyQuaternion(reposoActor.get(hueso.name)!.clone().invert());
        const objetivo = reposo.clone().multiply(new THREE.Quaternion().setFromAxisAngle(ejeLocal, curva * (pulgar ? 0.35 : 0.62)));
        hueso.quaternion.slerp(objetivo, Math.min(1, peso));
      }
    };
    const abrirMano = (lado: "l" | "r", peso: number) => ponerMano(lado, 0, peso);
    const frenteCabeza = frenteLocal(h.Head);

    const malla = primeraMallaConPiel(modelo, "cuerpo")!;
    const uniforms = crearUniforms(reparto.vestuario, reparto.colores, reparto.actor.forma);
    ponerReposo(uniforms, modelo, malla);
    malla.material = materialConVestuario(malla.material as THREE.MeshStandardMaterial, uniforms, reparto.actor.piel);
    modelo.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      if (o.name === "cejas") m.material = materialPelo(m.material as THREE.MeshStandardMaterial, reparto.actor.colorPelo);
    });

    // Pelo y barba: mallas con su propio esqueleto (idéntico) que se enganchan a los huesos del actor.
    const enganchar = (glb: typeof pelo) => {
      const fuente = primeraMallaConPiel(glb.scene, "pelo");
      if (!fuente) return;
      const copia = fuente.clone() as THREE.SkinnedMesh;
      const esqueleto = new THREE.Skeleton(
        fuente.skeleton.bones.map((b) => h[b.name]),
        fuente.skeleton.boneInverses,
      );
      copia.bind(esqueleto, fuente.bindMatrix);
      copia.material = materialPelo(fuente.material as THREE.MeshStandardMaterial, reparto.actor.colorPelo);
      copia.castShadow = true;
      copia.frustumCulled = false;
      malla.parent!.add(copia);
    };
    if (reparto.pelo) enganchar(pelo);
    if (reparto.barba) enganchar(barba);

    // Soportes en la cabeza y en las manos, orientados como el actor en reposo (Y arriba, Z al frente).
    const soporte = (hueso: THREE.Bone) => {
      const s = new THREE.Group();
      const q = hueso.getWorldQuaternion(new THREE.Quaternion());
      const p = hueso.getWorldPosition(new THREE.Vector3());
      s.quaternion.copy(q).invert();
      s.position.set(0, 0, 0);
      hueso.add(s);
      s.userData.origen = p;
      return s;
    };
    const enCabeza = soporte(h.Head);
    const enMano = soporte(h.hand_r);
    for (const id of reparto.accesorios) {
      const a = crearAccesorio(id, reparto.actor.genero);
      if (a) enCabeza.add(a);
    }
    const objetos: Record<string, THREE.Object3D> = {};
    const mostrarObjeto = (id: string | null) => {
      for (const [k, o] of Object.entries(objetos)) o.visible = k === id;
      if (id && !objetos[id]) {
        const o = crearObjeto(id);
        if (o) {
          objetos[id] = o;
          enMano.add(o);
        }
      }
    };

    const mixer = new THREE.AnimationMixer(modelo);
    const acciones = new Map<string, THREE.AnimationAction>();
    const porNombre = new Map(clips.map((c) => [c.name, c]));
    const accion = (clip: string) => {
      let a = acciones.get(clip);
      if (!a) {
        const c = porNombre.get(clip) ?? porNombre.get(DESPLAZAMIENTO_QUIETO)!;
        a = mixer.clipAction(c);
        a.setLoop(THREE.LoopRepeat, Infinity);
        a.play();
        acciones.set(clip, a);
      }
      return a;
    };

    const alturaOjos = reparto.cuerpo.altura * reparto.actor.escala * OJOS;

    const posar: ActorVivo["posar"] = (e, t, objetivo) => {
      raiz.position.copy(e.pos);
      raiz.rotation.set(0, e.rumbo, 0);
      raiz.updateMatrixWorld(true);
      for (const a of acciones.values()) a.enabled = false;
      // Dos capas del mismo clip son una sola acción: suman peso y manda el tiempo de la que pesa más.
      const pesos = new Map<string, number>();
      for (const c of e.capas) pesos.set(c.animacion, (pesos.get(c.animacion) ?? 0) + c.peso);
      for (const c of [...e.capas].sort((x, y) => x.peso - y.peso)) {
        const peso = pesos.get(c.animacion)!;
        if (peso <= 0.001) continue;
        const a = accion(c.animacion);
        const dur = a.getClip().duration;
        const bucle = animaciones[c.animacion]?.bucle ?? true;
        a.enabled = true;
        a.setEffectiveWeight(Math.min(1, peso));
        a.time = bucle ? ((c.tiempo % dur) + dur) % dur : Math.min(Math.max(0, c.tiempo), dur - 1e-3);
      }
      mixer.update(0);
      modelo.updateMatrixWorld(true);
      encorvar(h, raiz, reparto.actor.encorvado);
      const cab = h.Head.getWorldPosition(new THREE.Vector3());
      const destino = objetivo(e.miraA, cab);
      const previo = e.pesoMirada < 1 ? objetivo(e.miraPrevia, cab) : null;
      if (previo && e.pesoMirada < 1) mirarA(h, raiz, previo, 1 - e.pesoMirada);
      if (destino) mirarA(h, raiz, destino, e.pesoMirada);
      if (e.gesto && GESTOS[e.gesto.id]) {
        GESTOS[e.gesto.id]({ h, raiz, t: e.gesto.t, peso: e.gesto.peso, frenteCabeza, semilla, objetivo: destino, abrirMano, ponerMano, ejeMundo });
      }
      mostrarObjeto(e.objeto);
      modelo.updateMatrixWorld(true);
    };

    return {
      id: reparto.id,
      set: set.id,
      raiz,
      alturaOjos,
      estado: (t) => estadoEn(pista, t, set, origen, animaciones),
      posar,
      cabeza: () => h.Head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.09 * reparto.actor.escala, 0)),
      mano: () => h.hand_r.getWorldPosition(new THREE.Vector3()),
    };
  }, [cuerpo, pelo, barba, reparto, set, origen, pista, animaciones, clips, semilla]);

  useLayoutEffect(() => registro.registrar(vivo), [registro, vivo]);
  return <primitive object={vivo.raiz} />;
};
