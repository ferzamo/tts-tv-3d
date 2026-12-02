// Piezas «propias» de los sets, hechas con primitivas y texturas procedurales (licencia: propio).
// Cada una es una fábrica que devuelve su grupo de mallas y, si tiene, su mecanismo (puertas que
// se abren) o su pantalla (una superficie que muestra lo que ve otra cámara). Las mallas con
// `userData.ocultable` se esconden cuando tapan a la cámara (paredes de un decorado pequeño).
import * as THREE from "three";
import { aceroCepillado, baldosas, granito, madera, moqueta, pintura, ruidoMonitor, techoPlacas, textoTextura } from "./texturas";

export type PiezaHecha = {
  objeto: THREE.Object3D;
  mecanismo?: (estado: string, previo: string, progreso: number) => void;
  pantalla?: THREE.Mesh;
};

type Params = Record<string, unknown> & { color?: string };

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });

const caja = (
  padre: THREE.Object3D,
  [ax, ay, az]: [number, number, number],
  [x, y, z]: [number, number, number],
  material: THREE.Material,
  o: { ocultable?: boolean; sombra?: boolean; nombre?: string } = {},
) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(ax, ay, az), material);
  m.position.set(x, y, z);
  m.castShadow = o.sombra ?? true;
  m.receiveShadow = true;
  if (o.ocultable) m.userData.ocultable = true;
  if (o.nombre) m.name = o.nombre;
  padre.add(m);
  return m;
};

const cilindro = (padre: THREE.Object3D, r: number, largo: number, pos: [number, number, number], rot: [number, number, number], material: THREE.Material) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, largo, 12), material);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.castShadow = true;
  padre.add(m);
  return m;
};

const emisivo = (color: string, intensidad = 2.5) =>
  new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color), emissiveIntensity: intensidad, roughness: 0.4 });

// ───────────── Ascensor ─────────────

/** Cabina de ascensor: 2 m de ancho, 1,6 de fondo y 2,4 de alto; el suelo en y=0, la puerta mirando a +Z. */
const cabinaAscensor = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const acero = std({ map: aceroCepillado([1, 1]), metalness: 0.75, roughness: 0.32, color: "#ffffff" });
  const maderaM = std({ map: madera(p.color ?? "#7a4a2a", [1, 1]), roughness: 0.55 });
  const suelo = std({ map: granito("#2f3136", [2, 2]), roughness: 0.35 });
  const techo = std({ color: "#d8d8d4", roughness: 0.6 });
  const W = 2,
    D = 1.6,
    H = 2.4;
  caja(g, [W + 0.1, 0.05, D + 0.1], [0, -0.025, 0], suelo, { sombra: false });
  // Fondo: madera abajo, acero arriba.
  caja(g, [W, 1.0, 0.05], [0, 0.5, -D / 2 - 0.025], maderaM, { ocultable: true });
  caja(g, [W, H - 1.0, 0.05], [0, 1.0 + (H - 1.0) / 2, -D / 2 - 0.025], acero, { ocultable: true });
  for (const lado of [1, -1]) {
    caja(g, [0.05, 1.0, D], [lado * (W / 2 + 0.025), 0.5, 0], maderaM, { ocultable: true });
    caja(g, [0.05, H - 1.0, D], [lado * (W / 2 + 0.025), 1.0 + (H - 1.0) / 2, 0], acero, { ocultable: true });
    // Pasamanos.
    cilindro(g, 0.02, D - 0.2, [lado * (W / 2 - 0.07), 0.95, 0], [Math.PI / 2, 0, 0], std({ color: "#d9d9d9", metalness: 1, roughness: 0.2 }));
  }
  cilindro(g, 0.02, W - 0.2, [0, 0.95, -D / 2 + 0.07], [0, 0, Math.PI / 2], std({ color: "#d9d9d9", metalness: 1, roughness: 0.2 }));
  // Frente con el hueco de la puerta (1,1 m × 2,1 m).
  const hueco = 1.1;
  const lateral = (W - hueco) / 2;
  for (const lado of [1, -1]) caja(g, [lateral, H, 0.06], [lado * (hueco / 2 + lateral / 2), H / 2, D / 2 + 0.03], acero, { ocultable: true });
  caja(g, [hueco, H - 2.1, 0.06], [0, 2.1 + (H - 2.1) / 2, D / 2 + 0.03], acero, { ocultable: true });
  // Techo con su panel de luz.
  caja(g, [W, 0.05, D], [0, H + 0.025, 0], techo, { ocultable: true, sombra: false });
  const panel = caja(g, [1.3, 0.02, 0.9], [0, H - 0.01, 0], emisivo("#f4f7ff", 1.1), { ocultable: true, sombra: false });
  panel.castShadow = false;
  // Botonera (en la pared del frente, por dentro, a la izquierda de la puerta según se entra).
  const botonera = new THREE.Group();
  caja(botonera, [0.22, 0.62, 0.015], [0, 0, 0], std({ color: "#9aa0a6", metalness: 0.9, roughness: 0.25 }), { sombra: false });
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 16), emisivo(i === 2 ? "#ffb347" : "#fff3d6", i === 2 ? 3 : 0.6));
    b.rotation.x = Math.PI / 2;
    b.position.set(i % 2 ? 0.045 : -0.045, 0.22 - Math.floor(i / 2) * 0.1, -0.012);
    botonera.add(b);
  }
  botonera.position.set(hueco / 2 + 0.25, 1.15, D / 2 - 0.01);
  botonera.traverse((o) => (o.userData.ocultable = true));
  g.add(botonera);
  // Indicador de planta encima de la puerta, por dentro.
  const pantallaPlanta = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.14), new THREE.MeshBasicMaterial({ map: textoTextura("3"), toneMapped: false }));
  pantallaPlanta.position.set(0, 2.24, D / 2 - 0.005);
  pantallaPlanta.rotation.y = Math.PI;
  g.add(pantallaPlanta);
  // Cámara de seguridad en la esquina del techo.
  const cam = new THREE.Group();
  const domo = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: "#1b1d22", roughness: 0.15, metalness: 0.4 }));
  domo.rotation.x = Math.PI;
  cam.add(domo);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), emisivo("#ff2020", 4));
  led.position.set(0, -0.03, 0.05);
  cam.add(led);
  cam.position.set(-W / 2 + 0.12, H - 0.02, -D / 2 + 0.12);
  g.add(cam);
  return { objeto: g };
};

/** Las dos hojas de la puerta del ascensor; mecanismo con estados «abiertas» y «cerradas». */
const puertasAscensor = (): PiezaHecha => {
  const g = new THREE.Group();
  const acero = std({ map: aceroCepillado([1, 2]), metalness: 0.8, roughness: 0.28, color: "#f4f4f4" });
  const ancho = 0.57;
  const hojas = [1, -1].map((lado) => {
    const h = caja(g, [ancho, 2.1, 0.035], [lado * (ancho / 2), 1.05, 0], acero, { ocultable: true });
    h.userData.lado = lado;
    return h;
  });
  const colocar = (abierto: number) => {
    for (const h of hojas) h.position.x = h.userData.lado * (ancho / 2 + abierto * (ancho - 0.04));
  };
  colocar(0);
  return {
    objeto: g,
    mecanismo: (estado, previo, progreso) => {
      const a = estado === "abiertas" ? 1 : 0;
      const b = previo === "abiertas" ? 1 : 0;
      const k = progreso * progreso * (3 - 2 * progreso);
      colocar(b + (a - b) * k);
    },
  };
};

/** Rellano delante del ascensor: suelo, pared con el hueco de la puerta, pared de enfrente y una planta. */
const rellano = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const pared = std({ map: pintura((p.color as string) ?? "#e6dfd2", [3, 2]), roughness: 0.9 });
  const marco = std({ map: aceroCepillado([1, 1]), metalness: 0.8, roughness: 0.3, color: "#ffffff" });
  caja(g, [7, 0.05, 5], [0, -0.03, 3.4], std({ map: baldosas("#d8d2c4", "#a29a8a", 10, [3, 2]), roughness: 0.4 }), { sombra: false });
  // Pared del ascensor (por fuera), con el hueco de la puerta.
  caja(g, [2.95, 3, 0.15], [-2.075, 1.5, 0.95], pared, { ocultable: true });
  caja(g, [2.95, 3, 0.15], [2.075, 1.5, 0.95], pared, { ocultable: true });
  caja(g, [1.2, 0.9, 0.15], [0, 2.55, 0.95], pared, { ocultable: true });
  caja(g, [0.08, 2.15, 0.18], [0.6, 1.075, 0.96], marco, { ocultable: true });
  caja(g, [0.08, 2.15, 0.18], [-0.6, 1.075, 0.96], marco, { ocultable: true });
  caja(g, [1.28, 0.08, 0.18], [0, 2.14, 0.96], marco, { ocultable: true });
  // Pared de enfrente y techo.
  caja(g, [7, 3, 0.1], [0, 1.5, 5.9], pared, { ocultable: true });
  caja(g, [7, 0.05, 5], [0, 3.02, 3.4], std({ map: techoPlacas([7, 5]) }), { ocultable: true, sombra: false });
  const fluo = caja(g, [1.2, 0.04, 0.25], [0, 2.98, 3.2], emisivo("#fdfdf6", 1.1), { ocultable: true, sombra: false });
  fluo.castShadow = false;
  // Planta en una maceta, junto a la puerta.
  const maceta = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 16), std({ color: "#b5651d", roughness: 0.8 }));
  maceta.position.set(1.6, 0.2, 1.4);
  maceta.castShadow = true;
  g.add(maceta);
  for (let i = 0; i < 7; i++) {
    const hoja = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), std({ color: i % 2 ? "#2e7d32" : "#388e3c", roughness: 0.8 }));
    hoja.scale.set(0.6, 1.4, 0.6);
    hoja.position.set(1.6 + Math.sin(i * 0.9) * 0.15, 0.65 + (i % 3) * 0.18, 1.4 + Math.cos(i * 0.9) * 0.15);
    hoja.rotation.z = Math.sin(i) * 0.4;
    hoja.castShadow = true;
    g.add(hoja);
  }
  // Botón de llamada.
  caja(g, [0.1, 0.2, 0.02], [0.85, 1.15, 1.04], marco);
  const boton = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.015, 16), emisivo("#ffe2a8", 1.2));
  boton.rotation.x = Math.PI / 2;
  boton.position.set(0.85, 1.15, 1.055);
  g.add(boton);
  return { objeto: g };
};

// ───────────── Cuarto de seguridad ─────────────

/** Habitación cerrada: suelo, cuatro paredes y techo, todas ocultables. Params: ancho, fondo, alto. */
const habitacion = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 4;
  const D = (p.fondo as number) ?? 3.5;
  const H = (p.alto as number) ?? 2.7;
  const pared = std({ map: pintura((p.color as string) ?? "#c9d2d8", [2, 2]), roughness: 0.92 });
  const zocalo = std({ color: "#5c6670", roughness: 0.6 });
  caja(g, [W, 0.05, D], [0, -0.025, 0], std({ map: (p.suelo === "moqueta" ? moqueta("#4a5263", [3, 3]) : baldosas("#bfc3c4", "#8d9294", 8, [3, 3])), roughness: 0.6 }), { sombra: false });
  caja(g, [W, H, 0.08], [0, H / 2, -D / 2 - 0.04], pared, { ocultable: true });
  caja(g, [W, H, 0.08], [0, H / 2, D / 2 + 0.04], pared, { ocultable: true });
  caja(g, [0.08, H, D], [-W / 2 - 0.04, H / 2, 0], pared, { ocultable: true });
  caja(g, [0.08, H, D], [W / 2 + 0.04, H / 2, 0], pared, { ocultable: true });
  caja(g, [W, 0.1, 0.02], [0, 0.05, -D / 2 + 0.01], zocalo, { ocultable: true });
  caja(g, [W, 0.05, D], [0, H + 0.025, 0], std({ map: techoPlacas([W, D]) }), { ocultable: true, sombra: false });
  for (const z of [-D / 4, D / 4]) {
    const f = caja(g, [1.2, 0.04, 0.25], [0, H - 0.03, z], emisivo("#f6fbff", 1.1), { ocultable: true, sombra: false });
    f.castShadow = false;
  }
  return { objeto: g };
};

/** Mesa de oficina: 1,8 × 0,75 de tablero a 0,75 m. */
const mesa = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 1.8;
  const tablero = std({ map: madera((p.color as string) ?? "#a87a52", [1, 1]), roughness: 0.5 });
  const patas = std({ color: "#2d2f33", metalness: 0.6, roughness: 0.4 });
  caja(g, [W, 0.04, 0.75], [0, 0.73, 0], tablero);
  for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) caja(g, [0.05, 0.71, 0.65], [x, 0.355, 0], patas);
  caja(g, [W - 0.1, 0.4, 0.02], [0, 0.45, -0.33], patas);
  return { objeto: g };
};

/** Silla de oficina giratoria (asiento a 0,47 m). */
const sillaOficina = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const tela = std({ color: (p.color as string) ?? "#22262e", roughness: 0.9 });
  const metal = std({ color: "#2b2b2b", metalness: 0.7, roughness: 0.35 });
  caja(g, [0.5, 0.08, 0.48], [0, 0.45, 0], tela);
  caja(g, [0.48, 0.6, 0.07], [0, 0.82, -0.24], tela);
  cilindro(g, 0.03, 0.38, [0, 0.22, 0], [0, 0, 0], metal);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    caja(g, [0.04, 0.03, 0.32], [Math.sin(a) * 0.16, 0.04, Math.cos(a) * 0.16], metal).rotation.y = a;
  }
  return { objeto: g };
};

/** Monitor sobre la mesa. Si params.pantalla tiene nombre, su superficie es una pantalla viva. */
const monitor = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const carcasa = std({ color: "#17181c", roughness: 0.4 });
  const W = (p.ancho as number) ?? 0.6;
  const H = W * 0.6;
  caja(g, [W + 0.04, H + 0.04, 0.05], [0, H / 2 + 0.12, 0], carcasa);
  caja(g, [0.06, 0.12, 0.06], [0, 0.06, -0.02], carcasa);
  caja(g, [0.25, 0.015, 0.18], [0, 0.0075, -0.02], carcasa);
  const superficie = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshBasicMaterial({ map: ruidoMonitor(), color: new THREE.Color(1.6, 1.7, 1.6), toneMapped: false }),
  );
  superficie.position.set(0, H / 2 + 0.12, 0.026);
  superficie.name = "pantalla";
  g.add(superficie);
  if (p.ocultable) g.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.userData.ocultable = true) : null));
  return { objeto: g, pantalla: p.pantalla ? superficie : undefined };
};

/** Pared de monitores pequeños (todos con ruido o la misma señal). */
const paredMonitores = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const carcasa = std({ color: "#121316", roughness: 0.5 });
  const cols = (p.columnas as number) ?? 3;
  const filas = (p.filas as number) ?? 2;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < filas; j++) {
      const x = (i - (cols - 1) / 2) * 0.5;
      const y = j * 0.33;
      caja(g, [0.48, 0.31, 0.06], [x, y, 0], carcasa, { ocultable: !!p.ocultable });
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.26), new THREE.MeshBasicMaterial({ map: ruidoMonitor(), color: new THREE.Color(0.9, 1.1, 0.95), toneMapped: false }));
      s.position.set(x, y, 0.031);
      if (p.ocultable) s.userData.ocultable = true;
      g.add(s);
    }
  return { objeto: g };
};

/** Taza de café. */
const taza = (): PiezaHecha => {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 16), std({ color: "#f3f3f3", roughness: 0.3 }));
  m.position.y = 0.05;
  m.castShadow = true;
  g.add(m);
  const asa = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 8, 16), std({ color: "#f3f3f3" }));
  asa.position.set(0.05, 0.05, 0);
  g.add(asa);
  return { objeto: g };
};

/** Puerta cerrada con marco (para decorar una pared). */
const puerta = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  caja(g, [0.9, 2.05, 0.05], [0, 1.025, 0], std({ map: madera((p.color as string) ?? "#6e4a2f", [1, 1]), roughness: 0.6 }), { ocultable: !!p.ocultable });
  const pomo = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), std({ color: "#c9a44c", metalness: 0.9, roughness: 0.25 }));
  pomo.position.set(0.35, 1.0, 0.04);
  g.add(pomo);
  return { objeto: g };
};

/** Archivador metálico. */
const archivador = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const m = std({ color: (p.color as string) ?? "#7d8790", metalness: 0.5, roughness: 0.45 });
  caja(g, [0.45, 1.3, 0.6], [0, 0.65, 0], m, { ocultable: !!p.ocultable });
  for (let i = 0; i < 4; i++) caja(g, [0.12, 0.02, 0.02], [0, 0.25 + i * 0.3, 0.31], std({ color: "#cfd3d6", metalness: 0.9, roughness: 0.2 }));
  return { objeto: g };
};

/** Cartel o cuadro en la pared (un color liso con marco). */
const cartel = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 0.6;
  const H = (p.alto as number) ?? 0.8;
  caja(g, [W + 0.04, H + 0.04, 0.02], [0, 0, 0], std({ color: "#222" }), { ocultable: !!p.ocultable });
  const lienzo = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    // El lienzo con las proporciones del cartel, para que el texto no salga estirado.
    std({ map: p.texto ? textoTextura(String(p.texto), "#1d1d1d", (p.color as string) ?? "#f2c94c", Math.round(Math.min(1024, Math.max(128, (256 * W) / H))), 256) : undefined, color: p.texto ? "#ffffff" : ((p.color as string) ?? "#f2c94c") }),
  );
  lienzo.position.z = 0.011;
  if (p.ocultable) lienzo.userData.ocultable = true;
  g.add(lienzo);
  return { objeto: g };
};

export const PIEZAS_PROPIAS: Record<string, (p: Params) => PiezaHecha> = {
  "propias/cabina-ascensor": cabinaAscensor,
  "propias/puertas-ascensor": puertasAscensor,
  "propias/rellano": rellano,
  "propias/habitacion": habitacion,
  "propias/mesa": mesa,
  "propias/silla-oficina": sillaOficina,
  "propias/monitor": monitor,
  "propias/pared-monitores": paredMonitores,
  "propias/taza": taza,
  "propias/puerta": puerta,
  "propias/archivador": archivador,
  "propias/cartel": cartel,
};
