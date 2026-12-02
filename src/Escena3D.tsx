// La escena 3D de todo el vídeo, dentro de un solo <ThreeCanvas>: todos los sets (cada uno en
// su origen), sus actores y el director, que en cada fotograma y en este orden: mueve los
// mecanismos, calcula dónde está cada actor, coloca la cámara del plano, posa a los actores,
// esconde las paredes que tapan, pinta las pantallas (otra cámara a una textura), ajusta la luz
// y renderiza con el posproceso. Todo sale del número de fotograma: nada de relojes.
import { useFrame, useThree } from "@react-three/fiber";
import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  NoiseEffect,
  RenderPass,
  ScanlineEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from "postprocessing";
import React, { useLayoutEffect, useMemo, useRef } from "react";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Actor, type ActorVivo, type EstadoActor } from "./Actor";
import { useGlb } from "./biblioteca";
import { tomaDe, type InfoActor } from "./camara";
import { ProveedorRegistro, useNuevoRegistro, type Registro } from "./contexto3d";
import { estadoMecanismo, pistas, planoEn, presencias, setDelActor, tiempoAnimacion, type PlanoMontado } from "./montaje";
import { SetEscena } from "./Set";
import type { DatosVideo, Luz, SetDatos } from "./tipos";

/** Separación entre los orígenes de los sets: lejos para que no se vean ni se iluminen entre sí. */
const SEPARACION_SETS = 60;

export const origenesSets = (datos: DatosVideo) =>
  Object.fromEntries(Object.keys(datos.sets).map((id, i) => [id, new THREE.Vector3(i * SEPARACION_SETS, 0, 0)]));

const LUZ_POR_DEFECTO: Luz = {
  id: "neutra",
  descripcion: "",
  fondo: "#1d2026",
  ambiente: 0.6,
  exposicion: 1,
  hemisferio: { cielo: "#ffffff", suelo: "#444444", intensidad: 0.4 },
  sol: null,
  lamparas: { color: "#ffffff", intensidad: 30 },
  niebla: null,
  bloom: { intensidad: 0.5, umbral: 0.85 },
  calidez: 0,
};

/**
 * Las luces de un set: un foco hacia abajo por lámpara de techo (el primero hace sombras), un
 * relleno suave junto a cada una y el sol de los exteriores. Su color e intensidad los pone la
 * luz del plano (aplicarLuz).
 */
const Lamparas: React.FC<{ set: SetDatos; origen: THREE.Vector3; alta: boolean; grupo: (g: THREE.Group | null) => void }> = ({ set, origen, alta, grupo }) => {
  const luces = useMemo(() => {
    const g = new THREE.Group();
    g.position.copy(origen);
    (set.lamparas ?? []).forEach((l, i) => {
      const foco = new THREE.SpotLight("#ffffff", 5, 0, THREE.MathUtils.degToRad(80), 0.85, 2);
      foco.position.set(...l.pos);
      foco.target.position.set(l.pos[0], 0, l.pos[2] + 0.01);
      foco.castShadow = i === 0;
      foco.shadow.mapSize.set(alta ? 2048 : 1024, alta ? 2048 : 1024);
      foco.shadow.bias = -0.0004;
      foco.shadow.normalBias = 0.02;
      foco.shadow.radius = alta ? 4 : 1;
      foco.userData.lampara = true;
      g.add(foco, foco.target);
      const relleno = new THREE.PointLight("#ffffff", 1, 0, 2);
      relleno.position.set(l.pos[0], l.pos[1] - 0.25, l.pos[2] + 0.6);
      relleno.userData.relleno = true;
      g.add(relleno);
    });
    if (!set.interior) {
      const sol = new THREE.DirectionalLight("#ffffff", 0);
      sol.castShadow = true;
      sol.shadow.mapSize.set(alta ? 2048 : 1024, alta ? 2048 : 1024);
      const c = sol.shadow.camera;
      c.left = c.bottom = -12;
      c.right = c.top = 12;
      c.near = 0.5;
      c.far = 60;
      sol.shadow.bias = -0.0005;
      sol.shadow.normalBias = 0.03;
      sol.userData.sol = true;
      g.add(sol, sol.target);
    }
    return g;
  }, [set, origen, alta]);
  useLayoutEffect(() => {
    grupo(luces);
    return () => grupo(null);
  }, [luces, grupo]);
  return <primitive object={luces} />;
};

type PropsEscena = { datos: DatosVideo; planos: PlanoMontado[]; ancho: number; alto: number };

export const Escena3D: React.FC<PropsEscena> = (props) => {
  const registro = useNuevoRegistro();
  return (
    <ProveedorRegistro registro={registro}>
      <Contenido {...props} registro={registro} />
    </ProveedorRegistro>
  );
};

const Contenido: React.FC<PropsEscena & { registro: Registro }> = ({ datos, planos, registro }) => {
  const frame = useCurrentFrame();
  const fps = datos.tiempos.fps;
  const alta = datos.calidad === "alta";
  const { gl, scene, camera, size } = useThree();
  const animaciones = useGlb("animaciones/animaciones.glb");
  const origenes = useMemo(() => origenesSets(datos), [datos]);
  const porSet = useMemo(() => pistas(planos), [planos]);
  const presencia = useMemo(() => presencias(planos), [planos]);
  /** Si el actor está en ese set en el instante t (solo en el de su último plano). */
  const estaEn = (setId: string, actorId: string, t: number) => setDelActor(presencia[actorId], t) === setId;
  const gruposLuz = useRef(new Map<string, THREE.Group>());
  const frameRef = useRef(frame);
  frameRef.current = frame;

  // Renderer, entorno y posproceso: una vez.
  const { composer, efectos, feed, camaraFeed } = useMemo(() => {
    gl.toneMapping = THREE.NoToneMapping;
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    const pmrem = new THREE.PMREMGenerator(gl);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const composer = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: alta ? 4 : 0 });
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new BloomEffect({ intensity: 0.5, luminanceThreshold: 0.85, luminanceSmoothing: 0.2, mipmapBlur: true, radius: 0.7 });
    const color = new HueSaturationEffect({ saturation: 0.05, hue: 0 });
    const vineta = new VignetteEffect({ offset: 0.3, darkness: 0.45 });
    const grano = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
    // Grano solo en la cámara de seguridad: en el resto de planos se come el bitrate (cada
    // fotograma es ruido nuevo) y TikTok lo borra al recomprimir.
    grano.blendMode.opacity.value = 0;
    const lineas = new ScanlineEffect({ density: 1.4 });
    lineas.blendMode.opacity.value = 0;
    const tono = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    composer.addPass(new EffectPass(camera, bloom, color, lineas, vineta, grano, tono));
    const feed = new THREE.WebGLRenderTarget(alta ? 640 : 384, alta ? 384 : 230, { colorSpace: THREE.SRGBColorSpace });
    const camaraFeed = new THREE.PerspectiveCamera(60, 640 / 384, 0.05, 80);
    return { composer, efectos: { bloom, color, vineta, grano, lineas }, feed, camaraFeed };
  }, [gl, scene, camera, alta]);

  useLayoutEffect(() => {
    composer.setSize(size.width, size.height);
  }, [composer, size]);

  const clips = animaciones.animations;
  const apuntarLuces = useMemo(
    () => Object.fromEntries(Object.keys(datos.sets).map((id) => [id, (g: THREE.Group | null) => (g ? gruposLuz.current.set(id, g) : gruposLuz.current.delete(id))])),
    [datos.sets],
  );

  /** Luz del último plano de cada set (para pintar un set en una pantalla con su luz). */
  const luzDeSet = (setId: string, t: number) => {
    let id = datos.sets[setId].luces[0];
    for (const p of planos) if (p.set === setId && p.t0 <= t) id = p.luz;
    return datos.luces[id] ?? LUZ_POR_DEFECTO;
  };

  const hemisferio = useRef<THREE.HemisphereLight>(null);

  /** La exposición escala todas las luces (el posproceso no la aplica). */
  const aplicarLuz = (luz: Luz, setId: string) => {
    const k = luz.exposicion;
    scene.background = new THREE.Color(luz.fondo);
    scene.environmentIntensity = luz.ambiente * k;
    scene.fog = luz.niebla ? new THREE.Fog(luz.niebla.color, luz.niebla.cerca, luz.niebla.lejos) : null;
    if (hemisferio.current) {
      hemisferio.current.color.set(luz.hemisferio.cielo);
      hemisferio.current.groundColor.set(luz.hemisferio.suelo);
      hemisferio.current.intensity = luz.hemisferio.intensidad * k;
    }
    const g = gruposLuz.current.get(setId);
    g?.traverse((o) => {
      const l = o as THREE.Light;
      if (!l.isLight) return;
      if (o.userData.lampara) {
        l.color.set(luz.lamparas.color);
        l.intensity = luz.lamparas.intensidad * k;
      } else if (o.userData.relleno) {
        l.color.set(luz.lamparas.color);
        l.intensity = luz.lamparas.intensidad * 0.25 * k;
      } else if (o.userData.sol) {
        const sol = o as THREE.DirectionalLight;
        sol.color.set(luz.sol?.color ?? "#ffffff");
        sol.intensity = (luz.sol?.intensidad ?? 0) * k;
        const d = luz.sol?.direccion ?? [0, -1, 0];
        sol.target.position.set(0, 0, 0);
        sol.position.set(-d[0], -d[1], -d[2]).normalize().multiplyScalar(25);
      }
    });
    efectos.bloom.intensity = luz.bloom.intensidad;
    efectos.bloom.luminanceMaterial.threshold = luz.bloom.umbral;
  };

  const mostrarSolo = (setId: string, t: number) => {
    for (const o of scene.children) {
      const n = o.name;
      if (n.startsWith("set:")) o.visible = n === `set:${setId}`;
      if (n.startsWith("actor:")) o.visible = n.startsWith(`actor:${setId}:`) && estaEn(setId, n.slice(`actor:${setId}:`.length), t);
    }
    for (const [id, g] of gruposLuz.current) g.visible = id === setId;
  };

  /** Esconde las mallas ocultables que se interponen entre la cámara y lo que mira. */
  const caja = new THREE.Box3();
  const rayo = new THREE.Ray();
  const ocultar = (setId: string, desde: THREE.Vector3, hacia: THREE.Vector3[]) => {
    const grupo = scene.getObjectByName(`set:${setId}`);
    if (!grupo) return;
    grupo.updateMatrixWorld(true);
    grupo.traverse((o) => {
      if (!o.userData.ocultable) return;
      const m = o as THREE.Mesh;
      m.visible = true;
      caja.setFromObject(m).expandByScalar(0.02);
      if (caja.containsPoint(desde)) {
        m.visible = false;
        return;
      }
      for (const p of hacia) {
        const d = p.clone().sub(desde);
        const largo = d.length();
        rayo.set(desde, d.normalize());
        const choque = rayo.intersectBox(caja, new THREE.Vector3());
        if (choque && choque.distanceTo(desde) < largo - 0.05) {
          m.visible = false;
          return;
        }
      }
    });
  };

  const actoresDe = (setId: string, t: number): ActorVivo[] => [...registro.actores.values()].filter((a) => a.set === setId && estaEn(setId, a.id, t));

  useFrame(() => {
    const f = frameRef.current;
    const t = f / fps;
    const plano = planoEn(planos, f);
    const tSet = (id: string) => tiempoAnimacion(planos, t, fps, id);
    const set = datos.sets[plano.set];
    const origen = origenes[plano.set];

    // 1. Mecanismos.
    for (const m of registro.mecanismos.values()) {
      const tm = tSet(m.set);
      const e = estadoMecanismo(planos, datos.sets[m.set], m.nombre, tm);
      m.aplicar(e.estado, e.previo, Math.min(1, Math.max(0, (tm - e.desde) / 1.1)));
    }

    // 2. Dónde está cada actor.
    const estados = new Map<ActorVivo, EstadoActor>();
    for (const a of registro.actores.values()) estados.set(a, a.estado(tSet(a.set)));
    const info = (setId: string, tt: number | null): Record<string, InfoActor> =>
      Object.fromEntries(actoresDe(setId, tt ?? t).map((a) => [a.id, { estado: tt === null ? estados.get(a)! : a.estado(tt), alturaOjos: a.alturaOjos }]));

    // 3. Cámara del plano.
    const toma = tomaDe(plano, t, set, origen, info(plano.set, null), info(plano.set, plano.t0 + 0.01), datos.semilla);
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.copy(toma.pos);
    cam.up.copy(toma.arriba);
    cam.fov = toma.fov;
    cam.aspect = size.width / size.height;
    cam.near = 0.03;
    cam.far = 120;
    cam.lookAt(toma.mira);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);

    // 4. Posar a los actores (miran a otros actores, a la cámara o a una marca).
    for (const a of registro.actores.values()) {
      const setA = datos.sets[a.set];
      const objetivo = (mira: string | null, desde: THREE.Vector3): THREE.Vector3 | null => {
        if (!mira) return null;
        if (mira === "camara") return a.set === plano.set ? cam.position.clone() : null;
        if (mira === "arriba") return desde.clone().add(new THREE.Vector3(0, 3, 0)).add(a.raiz.getWorldDirection(new THREE.Vector3()).multiplyScalar(0.6));
        if (mira === "abajo") return desde.clone().add(new THREE.Vector3(0, -2, 0)).add(a.raiz.getWorldDirection(new THREE.Vector3()).multiplyScalar(1));
        const otro = registro.actores.get(`${a.set}/${mira}`);
        if (otro && otro !== a) {
          const e = estados.get(otro)!;
          return e.pos.clone().add(new THREE.Vector3(0, otro.alturaOjos * (e.sentado ? 0.7 : 1), 0));
        }
        const marca = setA.marcas[mira];
        if (marca) return new THREE.Vector3(...marca.pos).add(origenes[a.set]).add(new THREE.Vector3(0, 1.3, 0));
        return null;
      };
      a.posar(estados.get(a)!, tSet(a.set), objetivo);
    }

    // 5. Pantalla: otra cámara (de este set o de otro) pintada en una superficie.
    for (const p of registro.pantallas.values()) {
      const malla = p.malla;
      const material = malla.material as THREE.MeshBasicMaterial;
      if (!malla.userData.mapaOriginal) malla.userData.mapaOriginal = material.map;
      const activa = plano.pantalla && plano.pantalla.donde === p.nombre && p.set === plano.set ? plano.pantalla : null;
      if (!activa) {
        material.map = malla.userData.mapaOriginal;
        continue;
      }
      const setFeed = datos.sets[activa.set ?? plano.set] ?? set;
      const c = setFeed.camaras[activa.muestra] ?? Object.values(setFeed.camaras)[0];
      const o = origenes[setFeed.id];
      camaraFeed.position.set(...c.pos).add(o);
      camaraFeed.fov = c.fov;
      camaraFeed.up.set(0, 1, 0);
      const destino = new THREE.Vector3(...c.mira).add(o);
      if (Math.abs(destino.x - camaraFeed.position.x) + Math.abs(destino.z - camaraFeed.position.z) < 0.01) camaraFeed.up.set(0, 0, -1);
      camaraFeed.lookAt(destino);
      camaraFeed.updateProjectionMatrix();
      camaraFeed.updateMatrixWorld(true);
      mostrarSolo(setFeed.id, t);
      aplicarLuz(luzDeSet(setFeed.id, t), setFeed.id);
      ocultar(setFeed.id, camaraFeed.position, [destino]);
      malla.visible = false;
      gl.setRenderTarget(feed);
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.render(scene, camaraFeed);
      gl.toneMapping = THREE.NoToneMapping;
      gl.setRenderTarget(null);
      malla.visible = true;
      material.map = feed.texture;
    }

    // 6. Lo que se ve: solo el set del plano, sin las paredes que tapan.
    mostrarSolo(plano.set, t);
    aplicarLuz(datos.luces[plano.luz] ?? LUZ_POR_DEFECTO, plano.set);
    const sujeto = plano.sujeto ? registro.actores.get(`${plano.set}/${plano.sujeto}`) : undefined;
    const puntos = [toma.mira, toma.mira.clone().add(new THREE.Vector3(0, -0.7, 0))];
    if (sujeto) puntos.push(estados.get(sujeto)!.pos.clone().add(new THREE.Vector3(0, sujeto.alturaOjos * 0.6, 0)));
    // En los planos abiertos, nada tapa a nadie: corte de casa de muñecas.
    if (["general", "camara-set", "cenital"].includes(plano.plano)) {
      for (const a of actoresDe(plano.set, t)) puntos.push(estados.get(a)!.pos.clone().add(new THREE.Vector3(0, a.alturaOjos * 0.75, 0)));
    }
    ocultar(plano.set, cam.position, puntos);

    // 7. Posproceso según el efecto del plano.
    const seguridad = plano.efecto === "camara-seguridad";
    const congelado = plano.efecto === "congelar";
    efectos.color.saturation = seguridad ? -1 : congelado ? -0.55 : 0.08;
    efectos.lineas.blendMode.opacity.value = seguridad ? 0.22 : 0;
    efectos.vineta.darkness = congelado ? 0.85 : seguridad ? 0.7 : 0.45;
    efectos.grano.blendMode.opacity.value = seguridad ? 0.35 : 0;

    composer.render();
  }, 1);

  return (
    <>
      <hemisphereLight ref={hemisferio} args={["#e9f0ff", "#4a4640", 0.35]} />
      {Object.values(datos.sets).map((s) => (
        <React.Fragment key={s.id}>
          <SetEscena set={s} origen={origenes[s.id]} />
          <Lamparas set={s} origen={origenes[s.id]} alta={alta} grupo={apuntarLuces[s.id]} />
          {Object.entries(porSet[s.id] ?? {}).map(([id, pista]) =>
            datos.reparto[id] ? (
              <Actor
                key={`${s.id}/${id}`}
                reparto={datos.reparto[id]}
                set={s}
                origen={origenes[s.id]}
                pista={pista}
                animaciones={datos.animaciones}
                clips={clips}
                semilla={datos.semilla + id.length}
              />
            ) : null,
          )}
        </React.Fragment>
      ))}
    </>
  );
};
