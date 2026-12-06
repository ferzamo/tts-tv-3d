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

// ───────────── Sótano ─────────────

/** Azar fijo (siempre sale igual) para repartir manchas. */
const azar = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Mancha translúcida pegada a una superficie (plano que mira a +Z antes de girarlo). */
const mancha = (
  padre: THREE.Object3D,
  [w, h]: [number, number],
  pos: [number, number, number],
  rot: [number, number, number],
  color: string,
  opacidad: number,
  ocultable = true,
  redonda = false,
) => {
  const forma = redonda ? new THREE.CircleGeometry(0.5, 24).scale(w, h, 1) : new THREE.PlaneGeometry(w, h);
  const m = new THREE.Mesh(forma, new THREE.MeshStandardMaterial({ color, transparent: true, opacity: opacidad, depthWrite: false, roughness: 0.9 }));
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.receiveShadow = true;
  if (ocultable) m.userData.ocultable = true;
  padre.add(m);
  return m;
};

/**
 * Sótano cerrado: suelo de cemento con sumidero, paredes de azulejo blanco manchadas (humedad,
 * churretes y mugre abajo), techo de cemento y fluorescentes desnudos colgados.
 * Params: ancho, fondo, alto, tubos ([[x, z], …] de los fluorescentes).
 */
const sotano = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 5;
  const D = (p.fondo as number) ?? 5;
  const H = (p.alto as number) ?? 2.6;
  const azulejo = (largo: number) => std({ map: baldosas((p.color as string) ?? "#e4e2d8", "#9b9586", 8, [largo / 1.2, H / 1.2]), roughness: 0.35 });
  caja(g, [W, 0.05, D], [0, -0.025, 0], std({ map: granito("#6d6b64", [3, 3]), roughness: 0.85 }), { sombra: false });
  caja(g, [W, H, 0.08], [0, H / 2, -D / 2 - 0.04], azulejo(W), { ocultable: true });
  caja(g, [W, H, 0.08], [0, H / 2, D / 2 + 0.04], azulejo(W), { ocultable: true });
  caja(g, [0.08, H, D], [-W / 2 - 0.04, H / 2, 0], azulejo(D), { ocultable: true });
  caja(g, [0.08, H, D], [W / 2 + 0.04, H / 2, 0], azulejo(D), { ocultable: true });
  caja(g, [W, 0.05, D], [0, H + 0.025, 0], std({ map: pintura("#77756f", [2, 2]), roughness: 0.95 }), { ocultable: true, sombra: false });
  // Sumidero en el suelo y manchas de humedad.
  const sumidero = cilindro(g, 0.12, 0.01, [0.6, 0.004, 0.9], [0, 0, 0], std({ color: "#2a2a28", metalness: 0.6, roughness: 0.5 }));
  sumidero.castShadow = false;
  for (let i = 0; i < 6; i++) {
    const r = 0.4 + azar(i + 300) * 0.9;
    mancha(g, [r, r * (0.6 + azar(i + 310) * 0.5)], [(azar(i + 320) - 0.5) * (W - 1), 0.003, (azar(i + 330) - 0.5) * (D - 1)], [-Math.PI / 2, 0, azar(i + 340) * 3], "#3a3326", 0.2, false, true);
  }
  // Paredes: mugre abajo, manchas de humedad y churretes que bajan.
  const paredes: { largo: number; pos: (u: number, y: number) => [number, number, number]; rot: [number, number, number] }[] = [
    { largo: W, pos: (u, y) => [u, y, -D / 2 + 0.006], rot: [0, 0, 0] },
    { largo: W, pos: (u, y) => [u, y, D / 2 - 0.006], rot: [0, Math.PI, 0] },
    { largo: D, pos: (u, y) => [-W / 2 + 0.006, y, u], rot: [0, Math.PI / 2, 0] },
    { largo: D, pos: (u, y) => [W / 2 - 0.006, y, u], rot: [0, -Math.PI / 2, 0] },
  ];
  paredes.forEach((pared, k) => {
    mancha(g, [pared.largo, 0.35], pared.pos(0, 0.175), pared.rot, "#4a3f2c", 0.35);
    mancha(g, [pared.largo, 0.12], pared.pos(0, 0.06), pared.rot, "#2e281d", 0.4);
    for (let i = 0; i < 5; i++) {
      const s = k * 50 + i * 7;
      const u = (azar(s) - 0.5) * (pared.largo - 0.6);
      const w = 0.35 + azar(s + 1) * 0.7;
      const h = 0.3 + azar(s + 2) * 0.6;
      const y = H - 0.1 - h / 2 - azar(s + 3) * 0.5;
      mancha(g, [w, h], pared.pos(u, y), pared.rot, "#6b5a36", 0.22 + azar(s + 4) * 0.15, true, true);
      // Churretes de óxido que bajan de la mancha.
      for (let j = 0; j < 3; j++) {
        const largo = 0.4 + azar(s + 10 + j) * 1.1;
        mancha(g, [0.03 + azar(s + 20 + j) * 0.03, largo], pared.pos(u + (azar(s + 30 + j) - 0.5) * w * 0.8, y - h / 2 - largo / 2 + 0.1), pared.rot, "#7a4f2a", 0.25);
      }
    }
  });
  // Fluorescentes desnudos colgando del techo.
  const tubos = (p.tubos as [number, number][]) ?? [[0, 0]];
  const chapa = std({ color: "#9aa0a2", metalness: 0.6, roughness: 0.4 });
  for (const [x, z] of tubos) {
    caja(g, [1.25, 0.04, 0.12], [x, H - 0.3, z], chapa, { ocultable: true, sombra: false });
    for (const dx of [-0.5, 0.5]) cilindro(g, 0.005, 0.28, [x + dx, H - 0.14, z], [0, 0, 0], chapa).userData.ocultable = true;
    const tubo = cilindro(g, 0.022, 1.2, [x, H - 0.345, z], [0, 0, Math.PI / 2], emisivo("#f2fbff", 2.2));
    tubo.castShadow = false;
    tubo.userData.ocultable = true;
  }
  return { objeto: g };
};

/**
 * Tuberías oxidadas a lo largo de una pared (la base de la pieza pegada a la pared, salen hacia +Z):
 * dos tubos horizontales arriba y una bajante hasta el suelo con su llave de paso.
 * Params: largo, bajante (x de la bajante; null sin ella).
 */
const tuberias = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const L = (p.largo as number) ?? 5;
  const bajante = p.bajante === null ? null : ((p.bajante as number) ?? -L / 2 + 0.4);
  const oxido = std({ color: (p.color as string) ?? "#6f4a30", metalness: 0.55, roughness: 0.65 });
  const oxidoClaro = std({ color: "#8a5a35", metalness: 0.5, roughness: 0.7 });
  const gris = std({ color: "#5f6366", metalness: 0.6, roughness: 0.5 });
  cilindro(g, 0.055, L, [0, 2.3, 0.12], [0, 0, Math.PI / 2], oxido);
  cilindro(g, 0.035, L, [0, 2.1, 0.09], [0, 0, Math.PI / 2], gris);
  for (let x = -L / 2 + 0.5; x < L / 2; x += 1) {
    cilindro(g, 0.068, 0.08, [x, 2.3, 0.12], [0, 0, Math.PI / 2], oxidoClaro);
    caja(g, [0.04, 0.3, 0.14], [x + 0.1, 2.2, 0.07], gris);
  }
  if (bajante !== null) {
    cilindro(g, 0.045, 2.3, [bajante, 1.15, 0.12], [0, 0, 0], oxido);
    cilindro(g, 0.058, 0.08, [bajante, 2.3, 0.12], [0, 0, 0], oxidoClaro);
    cilindro(g, 0.058, 0.08, [bajante, 0.04, 0.12], [0, 0, 0], oxidoClaro);
    cilindro(g, 0.058, 0.12, [bajante, 1.0, 0.12], [0, 0, 0], oxidoClaro);
    // Llave de paso: vástago y volante rojo.
    cilindro(g, 0.012, 0.12, [bajante, 1.0, 0.2], [Math.PI / 2, 0, 0], gris);
    const volante = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 20), std({ color: "#9b1c1c", roughness: 0.5 }));
    volante.position.set(bajante, 1.0, 0.26);
    volante.castShadow = true;
    g.add(volante);
    for (const y of [0.5, 1.6]) caja(g, [0.14, 0.03, 0.14], [bajante, y, 0.07], gris);
  }
  return { objeto: g };
};

/** Puerta metálica de salida con marco, barra antipánico y el letrero verde de SALIDA encima. */
const puertaMetalica = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const hoja = std({ map: aceroCepillado([1, 2]), color: (p.color as string) ?? "#7f8c86", metalness: 0.55, roughness: 0.5 });
  const marco = std({ color: "#3b3f40", metalness: 0.6, roughness: 0.45 });
  const W = 1.0;
  const H = 2.1;
  caja(g, [W, H, 0.05], [0, H / 2, 0.025], hoja);
  caja(g, [0.08, H + 0.08, 0.08], [-W / 2 - 0.04, (H + 0.08) / 2, 0.04], marco);
  caja(g, [0.08, H + 0.08, 0.08], [W / 2 + 0.04, (H + 0.08) / 2, 0.04], marco);
  caja(g, [W + 0.16, 0.08, 0.08], [0, H + 0.04, 0.04], marco);
  // Refuerzos, mirilla enrejada y barra antipánico.
  for (const y of [0.35, 1.75]) caja(g, [W - 0.1, 0.06, 0.02], [0, y, 0.06], marco);
  caja(g, [0.3, 0.3, 0.01], [0, 1.6, 0.052], std({ color: "#1c2022", roughness: 0.3 }));
  for (const dx of [-0.075, 0, 0.075]) caja(g, [0.015, 0.3, 0.02], [dx, 1.6, 0.06], marco);
  caja(g, [W - 0.2, 0.05, 0.05], [0, 1.0, 0.11], std({ color: "#b8bcbf", metalness: 0.85, roughness: 0.25 }));
  for (const x of [-(W - 0.25) / 2, (W - 0.25) / 2]) caja(g, [0.04, 0.08, 0.08], [x, 1.0, 0.08], marco);
  // Letrero de SALIDA encendido.
  caja(g, [0.42, 0.16, 0.06], [0, H + 0.22, 0.04], std({ color: "#e8e8e2" }));
  const letrero = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.12), new THREE.MeshBasicMaterial({ map: textoTextura("SALIDA", "#ffffff", "#169c46", 384, 128), toneMapped: false }));
  letrero.position.set(0, H + 0.22, 0.072);
  g.add(letrero);
  if (p.ocultable) g.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.userData.ocultable = true) : null));
  return { objeto: g };
};

/**
 * Tele vieja de tubo sobre un carrito metálico con ruedas (vídeo en la balda de abajo y antena de
 * cuernos). Con params.pantalla su cristal puede mostrar otra cámara. Mira a +Z.
 */
const teleCarrito = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const metal = std({ color: "#4b5054", metalness: 0.6, roughness: 0.45 });
  const plastico = std({ color: (p.color as string) ?? "#57534b", roughness: 0.55 });
  const negro = std({ color: "#161616", roughness: 0.4 });
  // Carrito: dos baldas, cuatro patas y ruedas.
  const CW = 0.75,
    CD = 0.5,
    CH = 0.78;
  for (const y of [0.16, CH - 0.02]) caja(g, [CW, 0.03, CD], [0, y, 0], metal);
  for (const x of [-CW / 2 + 0.02, CW / 2 - 0.02])
    for (const z of [-CD / 2 + 0.02, CD / 2 - 0.02]) {
      caja(g, [0.03, CH - 0.06, 0.03], [x, 0.06 + (CH - 0.06) / 2, z], metal);
      cilindro(g, 0.035, 0.025, [x, 0.035, z], [0, 0, Math.PI / 2], negro);
    }
  caja(g, [0.42, 0.09, 0.32], [0, 0.22, 0.02], negro);
  caja(g, [0.2, 0.012, 0.004], [-0.05, 0.23, 0.182], std({ color: "#3a3a3a" }));
  // La tele: caja gruesa con culo de tubo, marco y cristal.
  const TW = 0.62,
    TH = 0.5;
  const base = CH;
  caja(g, [TW, TH, 0.36], [0, base + TH / 2, 0.06], plastico);
  caja(g, [TW * 0.7, TH * 0.75, 0.22], [0, base + TH * 0.42, -0.2], plastico);
  caja(g, [TW - 0.12, TH - 0.1, 0.01], [-0.04, base + TH / 2 + 0.01, 0.245], negro);
  for (let i = 0; i < 3; i++) cilindro(g, 0.012, 0.01, [TW / 2 - 0.045, base + 0.12 + i * 0.07, 0.245], [Math.PI / 2, 0, 0], negro);
  const SW = TW - 0.16;
  const SH = TH - 0.15;
  const superficie = new THREE.Mesh(
    new THREE.PlaneGeometry(SW, SH),
    new THREE.MeshBasicMaterial({ map: ruidoMonitor(), color: new THREE.Color(1.5, 1.6, 1.5), toneMapped: false }),
  );
  superficie.position.set(-0.04, base + TH / 2 + 0.01, 0.252);
  superficie.name = "pantalla";
  g.add(superficie);
  // Antena de cuernos.
  caja(g, [0.12, 0.03, 0.08], [0.05, base + TH + 0.015, -0.02], negro);
  for (const s of [1, -1]) cilindro(g, 0.004, 0.45, [0.05 + s * 0.11, base + TH + 0.2, -0.02], [0, 0, -s * 0.55], std({ color: "#c9c9c9", metalness: 0.9, roughness: 0.2 }));
  return { objeto: g, pantalla: p.pantalla ? superficie : undefined };
};

/** Mesa metálica de taller: tablero de acero a 0,85 m, patas en ángulo y balda abajo. Params: ancho. */
const mesaMetalica = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 1.3;
  const D = 0.65;
  const H = 0.85;
  const acero = std({ map: aceroCepillado([2, 1]), color: (p.color as string) ?? "#c3c7c9", metalness: 0.75, roughness: 0.35 });
  const patas = std({ color: "#3e4346", metalness: 0.6, roughness: 0.45 });
  caja(g, [W, 0.04, D], [0, H - 0.02, 0], acero);
  caja(g, [W, 0.08, 0.02], [0, H - 0.06, D / 2 - 0.01], acero);
  for (const x of [-W / 2 + 0.04, W / 2 - 0.04]) for (const z of [-D / 2 + 0.04, D / 2 - 0.04]) caja(g, [0.04, H - 0.04, 0.04], [x, (H - 0.04) / 2, z], patas);
  caja(g, [W - 0.06, 0.02, D - 0.06], [0, 0.18, 0], patas);
  // Mancha de óxido sobre el tablero.
  mancha(g, [0.35, 0.22], [W / 4, H + 0.002, -0.1], [-Math.PI / 2, 0, 0.4], "#7a4f2a", 0.35, false);
  return { objeto: g };
};

/** Caja de pizza familiar abierta, con la pizza dentro y la tapa levantada hacia -Z. */
const cajaPizza = (): PiezaHecha => {
  const g = new THREE.Group();
  const carton = std({ color: "#c9a26b", roughness: 0.9 });
  const L = 0.46;
  caja(g, [L, 0.01, L], [0, 0.005, 0], carton);
  for (const [w, d, x, z] of [
    [L, 0.01, 0, L / 2],
    [L, 0.01, 0, -L / 2],
    [0.01, L, L / 2, 0],
    [0.01, L, -L / 2, 0],
  ])
    caja(g, [w, 0.045, d], [x, 0.0225, z], carton);
  const tapa = caja(g, [L, L, 0.01], [0, L / 2 + 0.03, -L / 2 - 0.02], carton);
  tapa.rotation.x = -0.25;
  tapa.position.z = -L / 2 - 0.05;
  cilindro(g, 0.2, 0.02, [0, 0.02, 0], [0, 0, 0], std({ color: "#d9a24c", roughness: 0.8 }));
  cilindro(g, 0.175, 0.006, [0, 0.032, 0], [0, 0, 0], std({ color: "#b8331f", roughness: 0.6 }));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const r = i === 0 ? 0 : 0.11;
    cilindro(g, 0.025, 0.006, [Math.cos(a) * r, 0.037, Math.sin(a) * r], [0, 0, 0], std({ color: "#7a1a14", roughness: 0.6 }));
  }
  return { objeto: g };
};

/** Espejo de cuerpo entero colgado en la pared (base en el suelo, cristal mirando a +Z). */
const espejo = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = 0.6;
  const H = 1.6;
  const y0 = 0.25;
  const marco = std({ map: madera((p.color as string) ?? "#3d2a1c", [1, 2]), roughness: 0.5 });
  caja(g, [W + 0.1, H + 0.1, 0.04], [0, y0 + H / 2, 0.02], marco);
  const cristal = std({ color: "#c9d6de", metalness: 0.85, roughness: 0.06, emissive: new THREE.Color("#5f7380"), emissiveIntensity: 0.55 });
  caja(g, [W, H, 0.01], [0, y0 + H / 2, 0.045], cristal, { sombra: false });
  // Brillos en diagonal y una mancha de óxido en una esquina, para que se lea como espejo viejo.
  for (const [dx, dy, ancho, a] of [
    [-0.1, 0.35, 0.12, 0.45],
    [0.08, 0.2, 0.05, 0.35],
    [0.05, -0.45, 0.08, 0.25],
  ] as const)
    mancha(g, [ancho, 0.7], [dx, y0 + H / 2 + dy, 0.052], [0, 0, -0.55], "#ffffff", a, false);
  mancha(g, [0.22, 0.18], [W / 2 - 0.12, y0 + 0.1, 0.052], [0, 0, 0], "#5b4630", 0.45, false);
  return { objeto: g };
};

/**
 * Portería pintada con tiza en la pared: postes, larguero y la red a rayas, en trazos algo torcidos.
 * La base en el suelo, dibujada sobre el plano de la pared mirando a +Z. Params: ancho, alto.
 */
const porteriaTiza = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 2.2;
  const H = (p.alto as number) ?? 1.5;
  const tiza = (o: number) => new THREE.MeshStandardMaterial({ color: "#fbfbf6", transparent: true, opacity: o, depthWrite: false, roughness: 1 });
  const trazo = (largo: number, grosor: number, x: number, y: number, giro: number, o: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(grosor, largo), tiza(o));
    m.position.set(x, y, 0.016 + o * 0.004);
    m.rotation.z = giro;
    g.add(m);
  };
  // Parche de cemento oscuro donde se han caído los azulejos: la tiza se lee sobre él.
  const parche = std({ map: granito((p.color as string) ?? "#3e3d3a", [2, 1]), roughness: 0.95 });
  caja(g, [W + 0.5, H + 0.35, 0.012], [0.05, (H + 0.35) / 2, 0.003], parche, { sombra: false });
  // Postes y larguero (dos pasadas cada uno, un poco movidas, como a mano).
  for (const k of [0, 1]) {
    const d = k * 0.012;
    trazo(H + 0.05, 0.05, -W / 2 + d, H / 2, 0.01 - k * 0.015, 0.9);
    trazo(H + 0.05, 0.05, W / 2 - d, H / 2, -0.012 + k * 0.01, 0.9);
    trazo(W + 0.06, 0.05, 0, H - d, Math.PI / 2 + 0.006 - k * 0.01, 0.9);
  }
  // Red: rayas finas verticales y horizontales.
  const n = 9;
  for (let i = 1; i < n; i++) trazo(H - 0.06, 0.014, -W / 2 + (W * i) / n, (H - 0.06) / 2, (azar(i) - 0.5) * 0.02, 0.5);
  for (let j = 1; j < 6; j++) trazo(W - 0.06, 0.014, 0, (H * j) / 6, Math.PI / 2 + (azar(j + 40) - 0.5) * 0.01, 0.5);
  // Borrones de tiza.
  mancha(g, [W * 0.9, H * 0.8], [0.1, H * 0.45, 0.013], [0, 0, 0.05], "#ffffff", 0.08, false, true);
  return { objeto: g };
};

/** Silla vieja de madera con respaldo de travesaños (asiento a 0,46 m), mirando a +Z. */
const sillaMadera = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const m = std({ map: madera((p.color as string) ?? "#6a4a30", [1, 1]), roughness: 0.75 });
  const S = 0.44;
  caja(g, [S, 0.04, S], [0, 0.44, 0], m);
  for (const x of [-S / 2 + 0.025, S / 2 - 0.025]) {
    caja(g, [0.04, 0.44, 0.04], [x, 0.22, S / 2 - 0.025], m);
    caja(g, [0.04, 0.95, 0.04], [x, 0.475, -S / 2 + 0.025], m);
  }
  for (const y of [0.62, 0.76, 0.9]) caja(g, [S - 0.04, 0.06, 0.025], [0, y, -S / 2 + 0.025], m);
  caja(g, [S - 0.04, 0.025, 0.025], [0, 0.15, S / 2 - 0.025], m);
  caja(g, [0.025, 0.025, S - 0.04], [-S / 2 + 0.025, 0.15, 0], m);
  caja(g, [0.025, 0.025, S - 0.04], [S / 2 - 0.025, 0.15, 0], m);
  return { objeto: g };
};

// ───────────── Restaurante ─────────────

const ocultarTodo = (g: THREE.Object3D) => g.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.userData.ocultable = true) : null));

/**
 * Comedor de restaurante: suelo de tarima, paredes cálidas con zócalo alto de madera, techo liso y
 * lámparas colgantes de pantalla (params: ancho, fondo, alto, colgantes [[x, z], …]). Las paredes
 * son ocultables.
 */
const salaRestaurante = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 6;
  const D = (p.fondo as number) ?? 6;
  const H = (p.alto as number) ?? 2.9;
  const Z = 1.05;
  const pared = std({ map: pintura((p.color as string) ?? "#e7d3b3", [2, 2]), roughness: 0.92 });
  const zocalo = std({ map: madera("#5e3b24", [1, 3]), roughness: 0.6 });
  const moldura = std({ color: "#3f2717", roughness: 0.5 });
  caja(g, [W, 0.05, D], [0, -0.025, 0], std({ map: madera("#9a6a42", [Math.max(1, Math.round(W / 3)), D]), roughness: 0.55 }), { sombra: false });
  // Cuatro paredes: pintura arriba, zócalo de madera abajo y una moldura entre los dos.
  for (const s of [1, -1]) {
    // Fondo (s = -1) y frente (s = 1).
    caja(g, [W, H, 0.08], [0, H / 2, s * (D / 2 + 0.04)], pared, { ocultable: true });
    caja(g, [W, Z, 0.03], [0, Z / 2, s * (D / 2 - 0.015)], zocalo, { ocultable: true });
    caja(g, [W, 0.05, 0.05], [0, Z, s * (D / 2 - 0.025)], moldura, { ocultable: true });
    // Izquierda (s = -1) y derecha (s = 1).
    caja(g, [0.08, H, D], [s * (W / 2 + 0.04), H / 2, 0], pared, { ocultable: true });
    caja(g, [0.03, Z, D], [s * (W / 2 - 0.015), Z / 2, 0], zocalo, { ocultable: true });
    caja(g, [0.05, 0.05, D], [s * (W / 2 - 0.025), Z, 0], moldura, { ocultable: true });
  }
  caja(g, [W, 0.05, D], [0, H + 0.025, 0], std({ color: "#efe3cf", roughness: 0.9 }), { ocultable: true, sombra: false });
  // Lámparas colgantes: cable, pantalla verde oscura y bombilla encendida.
  const pantalla = std({ color: "#1f3a2c", metalness: 0.3, roughness: 0.45, side: THREE.DoubleSide });
  const colgantes = (p.colgantes as [number, number][]) ?? [[0, 0]];
  for (const [x, z] of colgantes) {
    const l = new THREE.Group();
    cilindro(l, 0.006, 0.6, [x, H - 0.3, z], [0, 0, 0], std({ color: "#111" })).castShadow = false;
    const cono = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.2, 0.18, 20, 1, true), pantalla);
    cono.position.set(x, H - 0.68, z);
    l.add(cono);
    const bombilla = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), emisivo("#ffd9a0", 3));
    bombilla.position.set(x, H - 0.74, z);
    l.add(bombilla);
    // No son ocultables: esconder la pantalla y dejar la bombilla suelta se ve peor que verlas.
    g.add(l);
  }
  return { objeto: g };
};

/**
 * Mesa cuadrada de restaurante con mantel blanco hasta media pata, pie central y, en los lados que
 * diga params.platos ("+z", "-z", "+x", "-x"), plato, copa y cubiertos. Florero en el centro.
 */
const mesaMantel = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const L = (p.lado as number) ?? 0.8;
  const H = 0.76;
  const mantel = std({ color: (p.color as string) ?? "#f6f3ec", roughness: 0.85 });
  const pie = std({ color: "#2b1c12", roughness: 0.5 });
  caja(g, [L + 0.04, 0.02, L + 0.04], [0, H - 0.01, 0], mantel);
  const caida = 0.26;
  for (const s of [1, -1]) {
    caja(g, [L + 0.06, caida, 0.012], [0, H - caida / 2, s * (L / 2 + 0.026)], mantel);
    caja(g, [0.012, caida, L + 0.06], [s * (L / 2 + 0.026), H - caida / 2, 0], mantel);
  }
  cilindro(g, 0.045, H - 0.04, [0, (H - 0.04) / 2, 0], [0, 0, 0], pie);
  caja(g, [0.55, 0.04, 0.07], [0, 0.02, 0], pie);
  caja(g, [0.07, 0.04, 0.55], [0, 0.02, 0], pie);
  // Servicio de cada comensal.
  const loza = std({ color: "#ffffff", roughness: 0.25 });
  const metal = std({ color: "#cfd2d4", metalness: 0.9, roughness: 0.25 });
  const vidrio = std({ color: "#dfeef2", roughness: 0.05, transparent: true, opacity: 0.45 });
  const lados = (p.platos as string[]) ?? ["+z", "-z"];
  for (const lado of lados) {
    const s = lado.startsWith("-") ? -1 : 1;
    const enX = lado.endsWith("x");
    const d = L / 2 - 0.17;
    // a: distancia al centro hacia el comensal; b: de lado; y: altura.
    const en = (a: number, b: number, y: number): [number, number, number] => (enX ? [s * a, y, b] : [b, y, s * a]);
    cilindro(g, 0.12, 0.015, en(d, 0, H + 0.008), [0, 0, 0], loza);
    for (const lat of [-0.16, 0.16]) caja(g, enX ? [0.17, 0.006, 0.018] : [0.018, 0.006, 0.17], en(d, lat, H + 0.004), metal, { sombra: false });
    cilindro(g, 0.03, 0.12, en(d - 0.12, 0.17, H + 0.06), [0, 0, 0], vidrio);
  }
  // Florero con una flor roja.
  cilindro(g, 0.03, 0.12, [0, H + 0.06, 0], [0, 0, 0], std({ color: "#3f6f8f", roughness: 0.2 }));
  cilindro(g, 0.004, 0.12, [0, H + 0.17, 0], [0, 0, 0], std({ color: "#2e6b2e" }));
  const flor = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), std({ color: "#c0262d", roughness: 0.6 }));
  flor.position.set(0, H + 0.24, 0);
  g.add(flor);
  return { objeto: g };
};

/**
 * Barra de bar de madera (el origen en el centro del mostrador, que mira a +Z) con su mueble de
 * atrás contra la pared: aparador, dos estantes con botellas y pasillo entre los dos para el
 * camarero (params: ancho, hueco = ancho del pasillo).
 */
const barraBar = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 2.4;
  const hueco = (p.hueco as number) ?? 0.55;
  const oscura = std({ map: madera((p.color as string) ?? "#5a3520", [Math.max(1, Math.round(W)), 1]), roughness: 0.55 });
  const clara = std({ map: madera("#9b6a3e", [Math.max(1, Math.round(W)), 1]), roughness: 0.35 });
  const laton = std({ color: "#c9a44c", metalness: 0.9, roughness: 0.25 });
  // Mostrador: cuerpo con paneles, encimera que vuela y reposapiés de latón.
  caja(g, [W, 1.02, 0.5], [0, 0.51, 0], oscura);
  for (let i = 0; i < Math.round(W / 0.6); i++) {
    const n = Math.round(W / 0.6);
    caja(g, [W / n - 0.1, 0.62, 0.02], [-W / 2 + (W / n) * (i + 0.5), 0.52, 0.26], clara, { sombra: false });
  }
  caja(g, [W + 0.08, 0.05, 0.62], [0, 1.045, 0.03], clara);
  cilindro(g, 0.022, W - 0.1, [0, 0.18, 0.36], [0, 0, Math.PI / 2], laton);
  for (const x of [-W / 2 + 0.2, 0, W / 2 - 0.2]) caja(g, [0.03, 0.03, 0.12], [x, 0.18, 0.3], laton);
  // Grifo de cerveza sobre la barra.
  cilindro(g, 0.03, 0.3, [W / 2 - 0.45, 1.22, 0.05], [0, 0, 0], laton);
  cilindro(g, 0.012, 0.12, [W / 2 - 0.45, 1.34, 0.1], [Math.PI / 2, 0, 0], laton);
  // Mueble de atrás.
  const z0 = -0.25 - hueco;
  caja(g, [W, 0.9, 0.4], [0, 0.45, z0 - 0.2], oscura);
  caja(g, [W + 0.04, 0.04, 0.44], [0, 0.92, z0 - 0.2], clara);
  caja(g, [W, 1.2, 0.03], [0, 1.54, z0 - 0.415], oscura);
  const estantes = [1.32, 1.72];
  for (const y of estantes) caja(g, [W, 0.04, 0.24], [0, y, z0 - 0.3], clara);
  caja(g, [W + 0.06, 0.08, 0.3], [0, 2.16, z0 - 0.27], oscura);
  // Botellas en los estantes y sobre el aparador.
  const colores = ["#2f5d34", "#6b3a1c", "#c9a25a", "#2b4a6b", "#7a1f2b", "#d8d2b8"];
  const baldas = [0.94, ...estantes.map((y) => y + 0.02)];
  for (const [b, y] of baldas.entries()) {
    const n = Math.floor((W - 0.2) / 0.16);
    for (let i = 0; i < n; i++) {
      if (azar(b * 40 + i) < 0.22) continue;
      const alto = 0.2 + azar(b * 40 + i + 7) * 0.1;
      const x = -W / 2 + 0.15 + i * 0.16;
      const vidrio = std({ color: colores[Math.floor(azar(b * 40 + i + 3) * colores.length)], roughness: 0.15, metalness: 0.1 });
      cilindro(g, 0.035, alto, [x, y + alto / 2, z0 - 0.3], [0, 0, 0], vidrio);
      cilindro(g, 0.012, 0.08, [x, y + alto + 0.04, z0 - 0.3], [0, 0, 0], vidrio);
    }
  }
  if (p.ocultable) ocultarTodo(g);
  return { objeto: g };
};

/** Puerta batiente de la cocina: hoja con ojo de buey iluminado y chapa abajo, marco y letrero. Mira a +Z. */
const puertaBatiente = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = 0.9;
  const H = 2.05;
  const hoja = std({ map: madera((p.color as string) ?? "#7a5233", [1, 2]), roughness: 0.55 });
  const marco = std({ color: "#3a2416", roughness: 0.5 });
  const chapa = std({ map: aceroCepillado([1, 1]), color: "#ffffff", metalness: 0.8, roughness: 0.3 });
  caja(g, [W, H, 0.05], [0, H / 2, 0.03], hoja);
  caja(g, [0.07, H + 0.07, 0.08], [-W / 2 - 0.035, (H + 0.07) / 2, 0.04], marco);
  caja(g, [0.07, H + 0.07, 0.08], [W / 2 + 0.035, (H + 0.07) / 2, 0.04], marco);
  caja(g, [W + 0.14, 0.07, 0.08], [0, H + 0.035, 0.04], marco);
  caja(g, [W - 0.06, 0.3, 0.01], [0, 0.2, 0.06], chapa, { sombra: false });
  caja(g, [0.3, 0.04, 0.01], [0, 1.1, 0.06], chapa, { sombra: false });
  // Ojo de buey: aro de acero y cristal con la luz de la cocina detrás.
  const aro = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 10, 28), chapa);
  aro.position.set(0, 1.5, 0.065);
  g.add(aro);
  const cristal = new THREE.Mesh(new THREE.CircleGeometry(0.15, 28), emisivo("#fff1cf", 0.9));
  cristal.position.set(0, 1.5, 0.058);
  g.add(cristal);
  const letrero = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.13), std({ map: textoTextura("COCINA", "#f3e6c8", "#2b1c12", 384, 100) }));
  letrero.position.set(0, H + 0.17, 0.02);
  g.add(letrero);
  caja(g, [0.54, 0.17, 0.02], [0, H + 0.17, 0.005], marco);
  if (p.ocultable) ocultarTodo(g);
  return { objeto: g };
};

/**
 * Puerta de entrada acristalada: marco de madera oscura, cristal grande con la calle de noche
 * detrás, tirador de latón y cartel de ABIERTO colgado. Mira a +Z (se pega a una pared por dentro).
 */
const puertaCristal = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = 1.0;
  const H = 2.2;
  const marco = std({ map: madera((p.color as string) ?? "#3d2616", [1, 2]), roughness: 0.5 });
  const laton = std({ color: "#c9a44c", metalness: 0.9, roughness: 0.25 });
  // La calle detrás del cristal: azul de noche con el resplandor de una farola y una acera.
  const calle = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: "#1d2838" }));
  calle.position.set(0, H / 2, 0.006);
  g.add(calle);
  const farola = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), new THREE.MeshBasicMaterial({ color: "#ffd48a" }));
  farola.position.set(0.22, 1.75, 0.008);
  g.add(farola);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ color: "#ffcf80", transparent: true, opacity: 0.18 }));
  halo.position.set(0.22, 1.75, 0.007);
  g.add(halo);
  const acera = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.35), new THREE.MeshBasicMaterial({ color: "#3a3d42" }));
  acera.position.set(0, 0.32, 0.008);
  g.add(acera);
  const cristal = std({ color: "#bcd3df", roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22 });
  caja(g, [W - 0.2, H - 0.45, 0.01], [0, 0.35 + (H - 0.45) / 2, 0.035], cristal, { sombra: false });
  // Marco y travesaños de la hoja.
  caja(g, [0.12, H, 0.07], [-W / 2 + 0.06, H / 2, 0.035], marco);
  caja(g, [0.12, H, 0.07], [W / 2 - 0.06, H / 2, 0.035], marco);
  caja(g, [W, 0.12, 0.07], [0, H - 0.06, 0.035], marco);
  caja(g, [W, 0.35, 0.07], [0, 0.175, 0.035], marco);
  caja(g, [0.08, H + 0.08, 0.09], [-W / 2 - 0.04, (H + 0.08) / 2, 0.045], marco);
  caja(g, [0.08, H + 0.08, 0.09], [W / 2 + 0.04, (H + 0.08) / 2, 0.045], marco);
  caja(g, [W + 0.16, 0.08, 0.09], [0, H + 0.04, 0.045], marco);
  cilindro(g, 0.015, 0.6, [-W / 2 + 0.2, 1.05, 0.11], [0, 0, 0], laton);
  for (const y of [0.8, 1.3]) caja(g, [0.02, 0.02, 0.05], [-W / 2 + 0.2, y, 0.085], laton);
  // Cartel de ABIERTO colgado de un cordel.
  const cartelito = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.14), new THREE.MeshBasicMaterial({ map: textoTextura("ABIERTO", "#ffffff", "#b8322a", 320, 130) }));
  cartelito.position.set(0, 1.55, 0.045);
  g.add(cartelito);
  for (const s of [1, -1]) cilindro(g, 0.003, 0.16, [s * 0.09, 1.68, 0.045], [0, 0, s * 0.9], std({ color: "#222" }));
  if (p.ocultable) ocultarTodo(g);
  return { objeto: g };
};

/** Perchero de pie con un abrigo y un sombrero colgados. */
const perchero = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const m = std({ color: "#3a2416", roughness: 0.45 });
  cilindro(g, 0.2, 0.03, [0, 0.015, 0], [0, 0, 0], m);
  cilindro(g, 0.025, 1.75, [0, 0.875, 0], [0, 0, 0], m);
  const pomo = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), m);
  pomo.position.set(0, 1.77, 0);
  g.add(pomo);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    cilindro(g, 0.012, 0.18, [Math.sin(a) * 0.07, 1.66, Math.cos(a) * 0.07], [Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7], m);
  }
  // Abrigo largo colgado hacia +Z y sombrero en otro gancho.
  const abrigo = std({ color: (p.color as string) ?? "#5b4636", roughness: 0.9 });
  caja(g, [0.34, 0.12, 0.12], [0, 1.57, 0.1], abrigo);
  caja(g, [0.3, 0.6, 0.11], [0, 1.22, 0.1], abrigo);
  caja(g, [0.36, 0.38, 0.12], [0, 0.74, 0.1], abrigo);
  for (const s of [1, -1]) caja(g, [0.07, 0.6, 0.09], [s * 0.2, 1.24, 0.1], abrigo);
  caja(g, [0.12, 0.08, 0.13], [0, 1.65, 0.09], std({ color: "#7a2e2e", roughness: 0.9 }));
  const sombrero = std({ color: "#2b2b30", roughness: 0.7 });
  cilindro(g, 0.15, 0.015, [-0.13, 1.72, -0.1], [0, 0, 0.3], sombrero);
  cilindro(g, 0.09, 0.11, [-0.14, 1.77, -0.1], [0, 0, 0.3], sombrero);
  return { objeto: g };
};

// ───────────── Dormitorio ─────────────

const suave = (k: number) => k * k * (3 - 2 * k);

/**
 * Cuarto de un piso: suelo de tarima, paredes pintadas con rodapié blanco, techo liso con plafones
 * redondos encendidos y, si se pide, una alfombra (params: ancho, fondo, alto, plafones [[x, z], …],
 * alfombra [x, z, ancho, fondo], colorAlfombra). Paredes y techo ocultables.
 */
const cuartoCasa = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 4.6;
  const D = (p.fondo as number) ?? 4.4;
  const H = (p.alto as number) ?? 2.6;
  const pared = std({ map: pintura((p.color as string) ?? "#dfe5d8", [2, 2]), roughness: 0.92 });
  const rodapie = std({ color: "#f3f0e9", roughness: 0.5 });
  const tarima = std({ map: madera("#b98c5e", [Math.max(1, Math.round(W / 2)), Math.max(1, Math.round(D * 1.5))]), roughness: 0.5 });
  caja(g, [W, 0.05, D], [0, -0.025, 0], tarima, { sombra: false });
  for (const s of [1, -1]) {
    caja(g, [W, H, 0.08], [0, H / 2, s * (D / 2 + 0.04)], pared, { ocultable: true });
    caja(g, [W, 0.09, 0.015], [0, 0.045, s * (D / 2 - 0.0075)], rodapie, { ocultable: true, sombra: false });
    caja(g, [0.08, H, D], [s * (W / 2 + 0.04), H / 2, 0], pared, { ocultable: true });
    caja(g, [0.015, 0.09, D], [s * (W / 2 - 0.0075), 0.045, 0], rodapie, { ocultable: true, sombra: false });
  }
  const techo = caja(g, [W, 0.05, D], [0, H + 0.025, 0], std({ color: "#f4f2ec", roughness: 0.9 }), { ocultable: true, sombra: false });
  // Plafones redondos de cristal blanco, encendidos (la luz la ponen las lamparas del set). Cuelgan
  // del techo para esconderse con él cuando la cámara mira desde arriba.
  for (const [x, z] of (p.plafones as [number, number][]) ?? [[0, 0]]) {
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.07, 28), emisivo("#fff3da", 1.3));
    pl.position.set(x, -0.06, z);
    techo.add(pl);
  }
  const alfombra = p.alfombra as [number, number, number, number] | undefined;
  if (alfombra) {
    const [x, z, a, f] = alfombra;
    caja(g, [a, 0.01, f], [x, 0.005, z], std({ color: "#ece4d4", roughness: 1 }), { sombra: false });
    caja(g, [a - 0.12, 0.012, f - 0.12], [x, 0.006, z], std({ map: moqueta((p.colorAlfombra as string) ?? "#a0524a", [2, 2]), roughness: 1 }), { sombra: false });
  }
  return { objeto: g };
};

/**
 * Cama de matrimonio: cabecero de madera en -Z (contra la pared), los pies hacia +Z, colchón con
 * sábana blanca, edredón de color (params.color) que cae por los lados y los pies, y una almohada
 * larga, grande y blanca a lo ancho. El borde para sentarse queda a 0,48 m. Params: ancho, largo.
 */
const camaMatrimonio = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 1.6;
  const L = (p.largo as number) ?? 2.0;
  const T = L + 0.06;
  const zc = -T / 2 + 0.06 + L / 2; // centro del colchón
  const maderaM = std({ map: madera((p.madera as string) ?? "#7a5234", [1, 1]), roughness: 0.55 });
  const sabana = std({ color: "#e9e3d6", roughness: 0.85 });
  const edredon = std({ color: (p.color as string) ?? "#3f6c9e", roughness: 0.95 });
  // Somier de madera sobre cuatro patas y colchón.
  caja(g, [W + 0.04, 0.2, L], [0, 0.2, zc], maderaM);
  for (const x of [-1, 1]) for (const z of [-1, 1]) caja(g, [0.07, 0.1, 0.07], [x * (W / 2 - 0.03), 0.05, zc + z * (L / 2 - 0.05)], maderaM);
  caja(g, [W, 0.14, L - 0.02], [0, 0.37, zc], sabana);
  // Edredón: de la almohada a los pies, con caídas por los lados y los pies y el embozo blanco.
  const z0 = -T / 2 + 0.06 + 0.55;
  const z1 = T / 2 + 0.01;
  caja(g, [W + 0.06, 0.05, z1 - z0], [0, 0.465, (z0 + z1) / 2], edredon);
  for (const s of [1, -1]) caja(g, [0.025, 0.3, z1 - z0], [s * (W / 2 + 0.04), 0.34, (z0 + z1) / 2], edredon);
  caja(g, [W + 0.105, 0.3, 0.025], [0, 0.34, z1 + 0.012], edredon);
  cilindro(g, 0.035, W + 0.05, [0, 0.49, z0 + 0.02], [0, 0, Math.PI / 2], sabana);
  // Almohada grande y blanca, mullida (un cilindro aplastado) a lo ancho del cabecero.
  const almohada = cilindro(g, 0.21, W - 0.12, [0, 0.53, -T / 2 + 0.06 + 0.27], [0, 0, Math.PI / 2], std({ color: "#ffffff", roughness: 0.8 }));
  almohada.scale.set(0.52, 1, 1);
  // Los extremos redondeados, para que se lea como almohada y no como un tablón.
  for (const s of [1, -1]) {
    const punta = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 10), almohada.material);
    punta.scale.set(0.35, 0.52, 1);
    punta.position.set(s * ((W - 0.12) / 2), 0.53, -T / 2 + 0.06 + 0.27);
    punta.castShadow = true;
    g.add(punta);
  }
  almohada.receiveShadow = true;
  // Cabecero con dos paneles más claros.
  caja(g, [W + 0.16, 1.05, 0.06], [0, 0.525, -T / 2 + 0.03], maderaM);
  caja(g, [W + 0.22, 0.05, 0.1], [0, 1.075, -T / 2 + 0.04], maderaM);
  const panel = std({ map: madera("#9a6c45", [1, 1]), roughness: 0.5 });
  for (const s of [1, -1]) caja(g, [W / 2 - 0.12, 0.3, 0.015], [s * (W / 4 + 0.02), 0.86, -T / 2 + 0.065], panel, { sombra: false });
  if (p.ocultable) ocultarTodo(g);
  return { objeto: g };
};

/**
 * Mesilla de noche de madera con dos cajones (encimera a 0,55 m, mira a +Z) y, encima, una lámpara
 * de pantalla encendida a la izquierda y una cajita de madera a la derecha cuya tapa se abre
 * (mecanismo: «cerrada» o «abierta»).
 */
const mesillaNoche = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const maderaM = std({ map: madera((p.color as string) ?? "#7a5234", [1, 1]), roughness: 0.55 });
  const clara = std({ map: madera("#a27650", [1, 1]), roughness: 0.5 });
  const laton = std({ color: "#c9a44c", metalness: 0.9, roughness: 0.25 });
  const W = 0.48;
  const H = 0.55;
  const F = 0.4;
  caja(g, [W, H - 0.1, F], [0, 0.08 + (H - 0.1) / 2, 0], maderaM);
  for (const x of [-1, 1]) for (const z of [-1, 1]) caja(g, [0.04, 0.08, 0.04], [x * (W / 2 - 0.03), 0.04, z * (F / 2 - 0.03)], maderaM);
  caja(g, [W + 0.03, 0.03, F + 0.02], [0, H - 0.015, 0.005], clara);
  for (const [y, alto] of [
    [H - 0.12, 0.15],
    [0.24, 0.24],
  ] as const) {
    caja(g, [W - 0.05, alto, 0.02], [0, y, F / 2 + 0.01], clara, { sombra: false });
    const pomo = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), laton);
    pomo.position.set(0, y, F / 2 + 0.03);
    g.add(pomo);
  }
  // Lámpara: pie de cerámica y pantalla de tela encendida.
  const lx = -0.1;
  const lz = -0.05;
  const ceramica = std({ color: "#d9cdb4", roughness: 0.35 });
  cilindro(g, 0.07, 0.025, [lx, H + 0.012, lz], [0, 0, 0], ceramica);
  cilindro(g, 0.055, 0.2, [lx, H + 0.125, lz], [0, 0, 0], ceramica);
  const pantalla = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.14, 0.19, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: "#f6e7c8", emissive: new THREE.Color("#ffd99a"), emissiveIntensity: 0.9, roughness: 0.9, side: THREE.DoubleSide }),
  );
  pantalla.position.set(lx, H + 0.32, lz);
  g.add(pantalla);
  const bombilla = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), emisivo("#ffe3b0", 3));
  bombilla.position.set(lx, H + 0.28, lz);
  g.add(bombilla);
  // Cajita de madera con la tapa en bisagra por detrás.
  const cajita = new THREE.Group();
  cajita.position.set(0.12, H, 0.06);
  const caoba = std({ map: madera("#8a4528", [1, 1]), roughness: 0.4 });
  caja(cajita, [0.2, 0.07, 0.13], [0, 0.035, 0], caoba);
  caja(cajita, [0.18, 0.004, 0.11], [0, 0.071, 0], std({ color: "#7a1626", roughness: 1 }), { sombra: false });
  const tapa = new THREE.Group();
  tapa.position.set(0, 0.07, -0.065);
  caja(tapa, [0.205, 0.028, 0.135], [0, 0.014, 0.0675], caoba);
  caja(tapa, [0.03, 0.02, 0.008], [0, -0.006, 0.137], laton, { sombra: false });
  cajita.add(tapa);
  g.add(cajita);
  const abrir = (k: number) => (tapa.rotation.x = -1.9 * k);
  if (p.ocultable) ocultarTodo(g);
  return {
    objeto: g,
    mecanismo: (estado, previo, progreso) => {
      const a = estado === "abierta" ? 1 : 0;
      const b = previo === "abierta" ? 1 : 0;
      abrir(b + (a - b) * suave(progreso));
    },
  };
};

/** Armario ropero de dos puertas con cuarterones, zócalo, cornisa y tiradores largos; mira a +Z. Params: ancho, alto. */
const armarioRopero = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 1.1;
  const H = (p.alto as number) ?? 2.1;
  const F = 0.6;
  const cuerpo = std({ map: madera((p.color as string) ?? "#7a5234", [1, 2]), roughness: 0.55 });
  const hoja = std({ map: madera("#a27650", [1, 2]), roughness: 0.5 });
  const oscura = std({ color: "#3b2617", roughness: 0.6 });
  const metal = std({ color: "#c9c4b8", metalness: 0.9, roughness: 0.25 });
  caja(g, [W - 0.04, 0.08, F - 0.04], [0, 0.04, -0.01], oscura);
  caja(g, [W, H - 0.08, F], [0, 0.08 + (H - 0.08) / 2, 0], cuerpo);
  caja(g, [W + 0.05, 0.05, F + 0.04], [0, H + 0.025, 0.01], cuerpo);
  const ancho = W / 2 - 0.03;
  const alto = H - 0.16;
  for (const s of [1, -1]) {
    const x = s * (W / 4);
    caja(g, [ancho, alto, 0.02], [x, 0.12 + alto / 2, F / 2 + 0.01], hoja);
    // Cuarterones: uno alto arriba y uno más bajo abajo.
    caja(g, [ancho - 0.12, alto * 0.55, 0.012], [x, 0.12 + alto * 0.68, F / 2 + 0.026], cuerpo, { sombra: false });
    caja(g, [ancho - 0.12, alto * 0.28, 0.012], [x, 0.12 + alto * 0.2, F / 2 + 0.026], cuerpo, { sombra: false });
    cilindro(g, 0.009, 0.3, [s * 0.05, 1.1, F / 2 + 0.05], [0, 0, 0], metal);
    for (const y of [0.97, 1.23]) caja(g, [0.015, 0.015, 0.035], [s * 0.05, y, F / 2 + 0.035], metal, { sombra: false });
  }
  if (p.ocultable) ocultarTodo(g);
  return { objeto: g };
};

/**
 * Puerta de madera de una habitación, con su marco, pegada por dentro a la pared (mira a +Z), y el
 * pasillo en penumbra detrás. La hoja gira sobre las bisagras de la izquierda (según se mira) hacia
 * dentro del cuarto: mecanismo «cerrada», «entreabierta» o «abierta».
 */
const puertaCasa = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = 0.82;
  const H = 2.03;
  const marco = std({ color: (p.marco as string) ?? "#efebe2", roughness: 0.5 });
  const maderaM = std({ map: madera((p.color as string) ?? "#8a5d3b", [1, 2]), roughness: 0.55 });
  const laton = std({ color: "#c9a44c", metalness: 0.9, roughness: 0.25 });
  // El pasillo: oscuro, con la pared de enfrente algo iluminada.
  const pasillo = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: "#2a2622" }));
  pasillo.position.set(0, H / 2, 0.004);
  g.add(pasillo);
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.45, H * 0.85), new THREE.MeshBasicMaterial({ color: "#6b6052" }));
  fondo.position.set(W * 0.18, H * 0.45, 0.006);
  g.add(fondo);
  // Marco con tapajuntas.
  for (const s of [1, -1]) caja(g, [0.08, H + 0.08, 0.05], [s * (W / 2 + 0.04), (H + 0.08) / 2, 0.025], marco);
  caja(g, [W + 0.16, 0.08, 0.05], [0, H + 0.04, 0.025], marco);
  // Hoja con dos cuarterones y manilla a los dos lados, girando sobre la bisagra (a la izquierda
  // según se mira o, con params.bisagra = "derecha", a la derecha).
  const lado = p.bisagra === "derecha" ? -1 : 1;
  const bisagra = new THREE.Group();
  bisagra.position.set((-lado * W) / 2, 0, 0.03);
  const hojaM = caja(bisagra, [W - 0.01, H - 0.01, 0.04], [(lado * W) / 2, H / 2, 0], maderaM);
  hojaM.name = "hoja";
  const panel = std({ map: madera("#6e472b", [1, 1]), roughness: 0.6 });
  for (const y of [1.45, 0.55]) for (const z of [0.024, -0.024]) caja(bisagra, [W - 0.22, 0.7, 0.01], [(lado * W) / 2, y, z], panel, { sombra: false });
  for (const s of [1, -1]) {
    cilindro(bisagra, 0.03, 0.01, [lado * (W - 0.09), 1.0, s * 0.026], [Math.PI / 2, 0, 0], laton);
    caja(bisagra, [0.12, 0.022, 0.022], [lado * (W - 0.13), 1.0, s * 0.045], laton, { sombra: false });
  }
  g.add(bisagra);
  const angulo = (e: string) => (e === "abierta" ? 1.45 : e === "entreabierta" ? 0.42 : 0);
  bisagra.rotation.y = -lado * angulo((p.estado as string) ?? "cerrada");
  if (p.ocultable) ocultarTodo(g);
  return {
    objeto: g,
    mecanismo: (estado, previo, progreso) => {
      const a = angulo(estado);
      const b = angulo(previo);
      bisagra.rotation.y = -lado * (b + (a - b) * suave(progreso));
    },
  };
};

/**
 * Ventana de dos hojas con marco blanco y alféizar, cortinas largas recogidas a los lados de una
 * barra y, detrás del cristal, cielo claro con los tejados de enfrente. La base en el suelo bajo la
 * ventana, pegada por dentro a la pared, mirando a +Z (params: ancho, alto, desde = altura del
 * alféizar, color = el de las cortinas).
 */
const ventanaCortina = (p: Params): PiezaHecha => {
  const g = new THREE.Group();
  const W = (p.ancho as number) ?? 1.0;
  const H = (p.alto as number) ?? 1.2;
  const y0 = (p.desde as number) ?? 0.95;
  const blanco = std({ color: "#f3f1ea", roughness: 0.45 });
  const cielo = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: "#b9d6ec" }));
  cielo.position.set(0, y0 + H / 2, 0.004);
  g.add(cielo);
  // Tejados y fachadas de enfrente, en la mitad de abajo del cristal.
  const edificios: [number, number, number, string][] = [
    [-0.3, 0.32, 0.45, "#c7b49c"],
    [0.05, 0.42, 0.3, "#a99a8a"],
    [0.32, 0.26, 0.4, "#d2c2ae"],
  ];
  for (const [x, alto, ancho, color] of edificios) {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(ancho * W, alto * H), new THREE.MeshBasicMaterial({ color }));
    e.position.set(x * W, y0 + (alto * H) / 2, 0.006);
    g.add(e);
  }
  const vidrio = std({ color: "#d7e6ef", roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.18 });
  caja(g, [W - 0.08, H - 0.08, 0.006], [0, y0 + H / 2, 0.03], vidrio, { sombra: false });
  for (const s of [1, -1]) caja(g, [0.06, H + 0.06, 0.07], [s * (W / 2 + 0.0), y0 + H / 2, 0.035], blanco);
  for (const y of [y0, y0 + H]) caja(g, [W + 0.06, 0.06, 0.07], [0, y, 0.035], blanco);
  caja(g, [0.05, H, 0.06], [0, y0 + H / 2, 0.035], blanco);
  caja(g, [W + 0.2, 0.04, 0.17], [0, y0 - 0.04, 0.085], blanco);
  // Barra y cortinas largas recogidas a los lados, en pliegues.
  const yb = y0 + H + 0.2;
  const barra = std({ color: "#3a2a1e", roughness: 0.4, metalness: 0.3 });
  cilindro(g, 0.015, W + 0.75, [0, yb, 0.13], [0, 0, Math.PI / 2], barra);
  for (const s of [1, -1]) {
    const pomo = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), barra);
    pomo.position.set(s * (W / 2 + 0.38), yb, 0.13);
    g.add(pomo);
  }
  const tela = std({ color: (p.color as string) ?? "#c98a4b", roughness: 0.95 });
  const tela2 = std({ color: new THREE.Color((p.color as string) ?? "#c98a4b").multiplyScalar(0.82).getStyle(), roughness: 0.95 });
  // Hasta el suelo o, con params.cortas, un palmo por debajo del alféizar.
  const abajo = p.cortas ? y0 - 0.15 : 0.04;
  const largo = yb - 0.04 - abajo;
  for (const s of [1, -1])
    for (let i = 0; i < 5; i++) {
      const x = s * (W / 2 - 0.08 + i * 0.065);
      cilindro(g, 0.042, largo, [x, abajo + largo / 2, 0.13 - (i % 2) * 0.025], [0, 0, 0], i % 2 ? tela2 : tela);
    }
  if (p.ocultable) ocultarTodo(g);
  return { objeto: g };
};

export const PIEZAS_PROPIAS: Record<string, (p: Params) => PiezaHecha> = {
  "propias/cuarto-casa": cuartoCasa,
  "propias/cama-matrimonio": camaMatrimonio,
  "propias/mesilla-noche": mesillaNoche,
  "propias/armario-ropero": armarioRopero,
  "propias/puerta-casa": puertaCasa,
  "propias/ventana-cortina": ventanaCortina,
  "propias/sala-restaurante": salaRestaurante,
  "propias/mesa-mantel": mesaMantel,
  "propias/barra-bar": barraBar,
  "propias/puerta-batiente": puertaBatiente,
  "propias/puerta-cristal": puertaCristal,
  "propias/perchero": perchero,
  "propias/sotano": sotano,
  "propias/tuberias": tuberias,
  "propias/puerta-metalica": puertaMetalica,
  "propias/tele-carrito": teleCarrito,
  "propias/mesa-metalica": mesaMetalica,
  "propias/caja-pizza": cajaPizza,
  "propias/espejo": espejo,
  "propias/porteria-tiza": porteriaTiza,
  "propias/silla-madera": sillaMadera,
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
