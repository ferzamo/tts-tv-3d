// Registro de lo que hay en la escena (actores, mecanismos, pantallas): cada componente se
// apunta al montarse y el director (Escena3D) lo mueve todo en cada fotograma, en orden.
import React, { createContext, useContext, useMemo } from "react";
import type * as THREE from "three";
import type { ActorVivo } from "./Actor";

export type MecanismoVivo = { set: string; nombre: string; aplicar: (estado: string, previo: string, progreso: number) => void };
export type PantallaViva = { set: string; nombre: string; malla: THREE.Mesh };

export class Registro {
  actores = new Map<string, ActorVivo>();
  mecanismos = new Map<string, MecanismoVivo>();
  pantallas = new Map<string, PantallaViva>();
  registrar(a: ActorVivo) {
    const k = `${a.set}/${a.id}`;
    this.actores.set(k, a);
    return () => {
      if (this.actores.get(k) === a) this.actores.delete(k);
    };
  }
  registrarMecanismo(m: MecanismoVivo) {
    const k = `${m.set}/${m.nombre}`;
    this.mecanismos.set(k, m);
    return () => {
      if (this.mecanismos.get(k) === m) this.mecanismos.delete(k);
    };
  }
  registrarPantalla(p: PantallaViva) {
    const k = `${p.set}/${p.nombre}`;
    this.pantallas.set(k, p);
    return () => {
      if (this.pantallas.get(k) === p) this.pantallas.delete(k);
    };
  }
}

const Ctx = createContext<Registro | null>(null);

export const ProveedorRegistro: React.FC<{ registro: Registro; children: React.ReactNode }> = ({ registro, children }) => (
  <Ctx.Provider value={registro}>{children}</Ctx.Provider>
);

export const useRegistro = () => {
  const r = useContext(Ctx);
  if (!r) throw new Error("Falta <ProveedorRegistro>");
  return r;
};

export const useNuevoRegistro = () => useMemo(() => new Registro(), []);
