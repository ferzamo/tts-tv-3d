// Monta un set desde su JSON: piezas propias (src/piezas.ts) o GLB de la biblioteca, en su sitio,
// con sus mecanismos y pantallas apuntados en el registro. Cada set vive en su propio origen
// (lejos de los demás) dentro de la misma escena: un solo canvas para todo el vídeo.
import React, { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { useGlbs } from "./biblioteca";
import { useRegistro } from "./contexto3d";
import { PIEZAS_PROPIAS } from "./piezas";
import type { PiezaSet, SetDatos } from "./tipos";

const GRADOS = Math.PI / 180;

const colocar = (o: THREE.Object3D, p: PiezaSet) => {
  o.position.set(...p.pos);
  if (p.rot) o.rotation.set(p.rot[0] * GRADOS, p.rot[1] * GRADOS, p.rot[2] * GRADOS);
  if (p.escala !== undefined) {
    if (typeof p.escala === "number") o.scale.setScalar(p.escala);
    else o.scale.set(...p.escala);
  }
};

export const archivoPieza = (pieza: string) => `piezas/${pieza}.glb`;

export const SetEscena: React.FC<{ set: SetDatos; origen: THREE.Vector3 }> = ({ set, origen }) => {
  const registro = useRegistro();
  const externas = useMemo(() => [...new Set(set.piezas.filter((p) => !PIEZAS_PROPIAS[p.pieza]).map((p) => p.pieza))], [set]);
  const glbs = useGlbs(externas.map(archivoPieza));

  const { grupo, mecanismos, pantallas } = useMemo(() => {
    const grupo = new THREE.Group();
    grupo.name = `set:${set.id}`;
    grupo.position.copy(origen);
    const mecanismos: { nombre: string; aplicar: NonNullable<ReturnType<(typeof PIEZAS_PROPIAS)[string]>["mecanismo"]> }[] = [];
    const pantallas: { nombre: string; malla: THREE.Mesh }[] = [];
    set.piezas.forEach((p, i) => {
      const fabrica = PIEZAS_PROPIAS[p.pieza];
      let objeto: THREE.Object3D;
      if (fabrica) {
        const hecha = fabrica({ ...(p.params ?? {}), ...(p.color ? { color: p.color } : {}) });
        objeto = hecha.objeto;
        const id = p.id ?? `${p.pieza}#${i}`;
        if (hecha.mecanismo) {
          const nombre = Object.entries(set.mecanismos ?? {}).find(([, m]) => m.pieza === id)?.[0];
          if (nombre) mecanismos.push({ nombre, aplicar: hecha.mecanismo });
        }
        if (hecha.pantalla) {
          const nombre = Object.entries(set.pantallas ?? {}).find(([, s]) => s.pieza === id)?.[0];
          if (nombre) pantallas.push({ nombre, malla: hecha.pantalla });
        }
      } else {
        const glb = glbs[externas.indexOf(p.pieza)];
        objeto = glb.scene.clone(true);
        objeto.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = true;
          m.receiveShadow = true;
          if (p.ocultable) m.userData.ocultable = true;
          if (p.color && m.material) {
            m.material = (m.material as THREE.MeshStandardMaterial).clone();
            (m.material as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(p.color));
          }
        });
      }
      colocar(objeto, p);
      objeto.name = p.id ?? p.pieza;
      grupo.add(objeto);
    });
    return { grupo, mecanismos, pantallas };
  }, [set, origen, glbs, externas]);

  useLayoutEffect(() => {
    const quitar = [
      ...mecanismos.map((m) => registro.registrarMecanismo({ set: set.id, nombre: m.nombre, aplicar: m.aplicar })),
      ...pantallas.map((p) => registro.registrarPantalla({ set: set.id, nombre: p.nombre, malla: p.malla })),
    ];
    return () => quitar.forEach((q) => q());
  }, [registro, mecanismos, pantallas, set.id]);

  return <primitive object={grupo} />;
};
