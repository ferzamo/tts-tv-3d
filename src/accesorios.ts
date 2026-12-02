// Accesorios (en la cabeza) y objetos (en la mano derecha), hechos con primitivas: son
// «propios» y no pesan nada. Se colocan respecto al hueso en el espacio del actor en reposo:
// Y arriba, Z al frente, X a la izquierda del actor. La cabeza tiene su origen en la base del
// cráneo (los ojos quedan unos 11 cm por encima y 10 cm por delante); la mano, en la muñeca,
// con los dedos hacia -X (el brazo derecho en cruz) y la palma hacia abajo.
import * as THREE from "three";

const mat = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o });

const malla = (g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0]) => {
  const x = new THREE.Mesh(g, m);
  x.position.set(...p);
  x.rotation.set(...r);
  x.castShadow = true;
  return x;
};

const grupo = (...hijos: THREE.Object3D[]) => {
  const g = new THREE.Group();
  for (const h of hijos) g.add(h);
  return g;
};

export const crearAccesorio = (id: string, genero: "hombre" | "mujer"): THREE.Object3D | null => {
  const k = genero === "mujer" ? 0.97 : 1;
  let o: THREE.Object3D | null = null;
  switch (id) {
    case "gafas":
    case "gafas-sol": {
      const montura = mat(id === "gafas" ? "#1b1b1f" : "#0c0c0c", { roughness: 0.3 });
      const cristal = mat(id === "gafas" ? "#cfe3f0" : "#111418", { roughness: 0.05, metalness: 0.3, transparent: true, opacity: id === "gafas" ? 0.25 : 0.92 });
      const aro = new THREE.TorusGeometry(0.021, 0.0035, 8, 24);
      const lente = new THREE.CircleGeometry(0.021, 24);
      o = grupo(
        malla(aro, montura, [0.033, 0.112, 0.118]),
        malla(aro, montura, [-0.033, 0.112, 0.118]),
        malla(lente, cristal, [0.033, 0.112, 0.118]),
        malla(lente, cristal, [-0.033, 0.112, 0.118]),
        malla(new THREE.BoxGeometry(0.02, 0.004, 0.004), montura, [0, 0.115, 0.12]),
        malla(new THREE.BoxGeometry(0.004, 0.004, 0.1), montura, [0.072, 0.115, 0.07]),
        malla(new THREE.BoxGeometry(0.004, 0.004, 0.1), montura, [-0.072, 0.115, 0.07]),
      );
      break;
    }
    case "auriculares": {
      const negro = mat("#1d1f24", { roughness: 0.4 });
      const acento = mat("#e83f6f", { roughness: 0.4 });
      const diadema = new THREE.TorusGeometry(0.098, 0.009, 8, 32, Math.PI);
      const cascos = new THREE.CylinderGeometry(0.042, 0.042, 0.032, 24);
      o = grupo(
        malla(diadema, negro, [0, 0.1, 0.0]),
        malla(cascos, acento, [0.093, 0.09, 0.01], [0, 0, Math.PI / 2]),
        malla(cascos, acento, [-0.093, 0.09, 0.01], [0, 0, Math.PI / 2]),
      );
      break;
    }
    case "gorra": {
      const tela = mat("#c0392b", { roughness: 0.8 });
      o = grupo(
        malla(new THREE.SphereGeometry(0.105, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), tela, [0, 0.14, 0.0]),
        malla(new THREE.CylinderGeometry(0.09, 0.09, 0.008, 24, 1, false, -Math.PI / 2, Math.PI), tela, [0, 0.145, 0.085], [0.12, 0, 0]),
      );
      break;
    }
    case "corona": {
      const oro = mat("#e2b43b", { roughness: 0.25, metalness: 0.9 });
      const g = new THREE.Group();
      g.add(malla(new THREE.CylinderGeometry(0.085, 0.09, 0.035, 24, 1, true), oro, [0, 0.19, 0]));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.add(malla(new THREE.ConeGeometry(0.014, 0.045, 6), oro, [Math.sin(a) * 0.085, 0.225, Math.cos(a) * 0.085]));
      }
      o = g;
      break;
    }
    case "casco-medieval": {
      const hierro = mat("#8d9196", { roughness: 0.35, metalness: 0.85 });
      o = grupo(
        malla(new THREE.SphereGeometry(0.118, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), hierro, [0, 0.11, 0]),
        malla(new THREE.BoxGeometry(0.012, 0.09, 0.02), hierro, [0, 0.1, 0.12]),
      );
      break;
    }
    case "peto": {
      const hierro = mat("#9aa0a6", { roughness: 0.3, metalness: 0.85 });
      o = malla(new THREE.CylinderGeometry(0.17, 0.15, 0.34, 20, 1, false, -Math.PI * 0.55, Math.PI * 1.1), hierro, [0, -0.05, 0.02]);
      break;
    }
  }
  if (o) o.scale.setScalar(k);
  return o;
};

/** Punto de agarre de la mano derecha (en la palma, un poco por debajo de los dedos). */
const AGARRE: [number, number, number] = [-0.085, -0.035, 0.012];

export const crearObjeto = (id: string): THREE.Object3D | null => {
  let o: THREE.Object3D | null = null;
  switch (id) {
    case "movil": {
      const carcasa = mat("#1c1d22", { roughness: 0.35 });
      const pantalla = mat("#6fb6ff", { roughness: 0.15, emissive: new THREE.Color("#5aa8ff"), emissiveIntensity: 0.9 });
      o = grupo(
        malla(new THREE.BoxGeometry(0.075, 0.01, 0.155), carcasa),
        malla(new THREE.PlaneGeometry(0.066, 0.142), pantalla, [0, -0.0055, 0], [Math.PI / 2, 0, 0]),
      );
      break;
    }
    case "bocadillo": {
      const pan = mat("#d39a4c", { roughness: 0.85 });
      const relleno = mat("#c23b3b", { roughness: 0.7 });
      const lechuga = mat("#6db33f", { roughness: 0.7 });
      o = grupo(
        malla(new THREE.CapsuleGeometry(0.038, 0.22, 6, 12), pan, [0, 0, 0], [Math.PI / 2, 0, 0]),
        malla(new THREE.BoxGeometry(0.07, 0.012, 0.24), relleno, [0, 0.005, 0]),
        malla(new THREE.BoxGeometry(0.075, 0.008, 0.22), lechuga, [0, 0.014, 0]),
      );
      break;
    }
    case "cafe": {
      const vaso = mat("#f2efe8", { roughness: 0.6 });
      o = grupo(
        malla(new THREE.CylinderGeometry(0.04, 0.032, 0.11, 20), vaso, [0, -0.02, 0]),
        malla(new THREE.CylinderGeometry(0.041, 0.041, 0.035, 20), mat("#7a4b2a"), [0, -0.02, 0]),
      );
      break;
    }
    case "pizza": {
      const g = new THREE.CylinderGeometry(0.16, 0.16, 0.012, 3, 1, false, 0, Math.PI / 4);
      o = grupo(malla(g, mat("#f0b64a"), [0, -0.01, -0.03]), malla(new THREE.CylinderGeometry(0.16, 0.16, 0.016, 3, 1, false, 0, Math.PI / 4), mat("#d9452b"), [0, -0.004, -0.03]));
      break;
    }
    case "balon": {
      o = malla(new THREE.IcosahedronGeometry(0.11, 2), mat("#f4f4f4", { roughness: 0.5, flatShading: true }), [0, -0.1, 0]);
      break;
    }
    case "espada": {
      const acero = mat("#cfd4da", { roughness: 0.2, metalness: 0.9 });
      const cuero = mat("#4b2e1c");
      o = grupo(
        malla(new THREE.BoxGeometry(0.03, 0.006, 0.8), acero, [0, 0, 0.5]),
        malla(new THREE.BoxGeometry(0.18, 0.02, 0.025), mat("#b08a3c", { metalness: 0.8, roughness: 0.3 }), [0, 0, 0.09]),
        malla(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 10), cuero, [0, 0, 0.01], [Math.PI / 2, 0, 0]),
      );
      break;
    }
    case "escudo": {
      o = grupo(malla(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 32), mat("#6b3d1f", { roughness: 0.7 }), [0, -0.05, 0], [0, 0, Math.PI / 2]));
      break;
    }
    case "pollo-asado": {
      o = grupo(
        malla(new THREE.SphereGeometry(0.09, 16, 12), mat("#b8692e", { roughness: 0.5 }), [0, -0.06, 0.02]),
        malla(new THREE.CylinderGeometry(0.018, 0.03, 0.12, 8), mat("#c47a3c"), [0.07, -0.02, 0.1], [0.9, 0, 0]),
      );
      break;
    }
    case "jarra": {
      o = grupo(
        malla(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 20), mat("#9a6a3a", { roughness: 0.6 }), [0, -0.02, 0.02]),
        malla(new THREE.CylinderGeometry(0.048, 0.048, 0.02, 20), mat("#fff8e0"), [0, 0.055, 0.02]),
      );
      break;
    }
    case "pergamino": {
      o = malla(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 16), mat("#e8d7a8", { roughness: 0.9 }), [0, -0.02, 0], [0, 0, Math.PI / 2]);
      break;
    }
    case "maletin": {
      o = grupo(malla(new THREE.BoxGeometry(0.42, 0.3, 0.1), mat("#3a2414", { roughness: 0.5 }), [0, -0.2, 0]), malla(new THREE.TorusGeometry(0.04, 0.008, 6, 16, Math.PI), mat("#222"), [0, -0.04, 0]));
      break;
    }
    case "paraguas": {
      o = grupo(
        malla(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 8), mat("#222"), [0, 0.42, 0]),
        malla(new THREE.ConeGeometry(0.55, 0.25, 12, 1, true), mat("#24527a", { side: THREE.DoubleSide }), [0, 0.86, 0]),
      );
      break;
    }
    case "ramo": {
      const g = new THREE.Group();
      g.add(malla(new THREE.ConeGeometry(0.06, 0.22, 10), mat("#2f7d32"), [0, -0.05, 0], [Math.PI, 0, 0]));
      ["#e63946", "#ffb3c6", "#ffd166", "#e63946", "#f4a261"].forEach((c, i) =>
        g.add(malla(new THREE.SphereGeometry(0.035, 10, 8), mat(c), [Math.sin(i * 1.3) * 0.05, 0.09, Math.cos(i * 1.3) * 0.05])),
      );
      o = g;
      break;
    }
    case "cojin": {
      o = malla(new THREE.BoxGeometry(0.4, 0.12, 0.4), mat("#d98a5f", { roughness: 0.95 }), [0, -0.08, 0.1]);
      break;
    }
    case "ambientador": {
      o = grupo(malla(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 16), mat("#8bd3dd"), [0, 0.05, 0]), malla(new THREE.CylinderGeometry(0.018, 0.02, 0.03, 12), mat("#ffffff"), [0, 0.155, 0]));
      break;
    }
    case "papel-higienico": {
      o = malla(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 20), mat("#fbfbf8", { roughness: 0.95 }), [0, -0.04, 0]);
      break;
    }
    case "periodico": {
      o = malla(new THREE.BoxGeometry(0.3, 0.01, 0.4), mat("#e9e6dc", { roughness: 0.95 }), [0, -0.02, 0.15]);
      break;
    }
    case "mando-tele": {
      o = malla(new THREE.BoxGeometry(0.05, 0.02, 0.18), mat("#202124"), [0, -0.01, 0.02]);
      break;
    }
    case "pesa": {
      const hierro = mat("#2b2b2b", { roughness: 0.4, metalness: 0.6 });
      o = grupo(
        malla(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 10), hierro, [0, -0.02, 0], [0, 0, Math.PI / 2]),
        malla(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 16), hierro, [0.12, -0.02, 0], [0, 0, Math.PI / 2]),
        malla(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 16), hierro, [-0.12, -0.02, 0], [0, 0, Math.PI / 2]),
      );
      break;
    }
    case "toalla": {
      o = malla(new THREE.BoxGeometry(0.08, 0.5, 0.25), mat("#f1f1f1", { roughness: 1 }), [0, -0.25, 0]);
      break;
    }
    case "escoba": {
      o = grupo(malla(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 8), mat("#a0703a"), [0, -0.1, 0]), malla(new THREE.BoxGeometry(0.3, 0.12, 0.05), mat("#d9c27a"), [0, -0.72, 0]));
      break;
    }
    case "antorcha": {
      o = grupo(
        malla(new THREE.CylinderGeometry(0.02, 0.015, 0.5, 8), mat("#5b3a1e"), [0, 0.15, 0]),
        malla(new THREE.ConeGeometry(0.05, 0.14, 10), mat("#ff9a1f", { emissive: new THREE.Color("#ff7b00"), emissiveIntensity: 3 }), [0, 0.47, 0]),
      );
      break;
    }
    case "libro": {
      o = malla(new THREE.BoxGeometry(0.17, 0.035, 0.24), mat("#7b1e2b"), [0, -0.02, 0.06]);
      break;
    }
    case "bolsa-compra": {
      o = malla(new THREE.BoxGeometry(0.3, 0.38, 0.16), mat("#e5d3b3", { roughness: 0.95 }), [0, -0.28, 0]);
      break;
    }
    case "trofeo": {
      const oro = mat("#e2b43b", { roughness: 0.25, metalness: 0.9 });
      o = grupo(malla(new THREE.CylinderGeometry(0.08, 0.03, 0.14, 16), oro, [0, 0.12, 0]), malla(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 8), oro, [0, 0.02, 0]), malla(new THREE.BoxGeometry(0.08, 0.04, 0.08), mat("#3a2a1a"), [0, -0.03, 0]));
      break;
    }
  }
  if (!o) return null;
  const g = new THREE.Group();
  g.position.set(...AGARRE);
  g.add(o);
  return g;
};
