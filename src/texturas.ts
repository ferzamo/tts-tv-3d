// Texturas procedurales para las piezas propias (acero cepillado, baldosas, madera…), pintadas
// en un canvas con azar con semilla: siempre salen iguales y no hay que guardar imágenes.
import { random } from "remotion";
import * as THREE from "three";

const cache = new Map<string, THREE.Texture>();

const crear = (clave: string, lado: number, pintar: (c: CanvasRenderingContext2D, r: (i: number) => number) => void, repetir: [number, number] = [1, 1]) => {
  const k = `${clave}:${repetir.join("x")}`;
  const hecha = cache.get(k);
  if (hecha) return hecha;
  const canvas = document.createElement("canvas");
  canvas.width = lado;
  canvas.height = lado;
  const c = canvas.getContext("2d")!;
  pintar(c, (i) => random(`${clave}-${i}`));
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repetir);
  t.anisotropy = 4;
  cache.set(k, t);
  return t;
};

export const aceroCepillado = (repetir: [number, number] = [1, 1]) =>
  crear("acero", 512, (c, r) => {
    c.fillStyle = "#b9bec4";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1400; i++) {
      const y = r(i) * 512;
      const l = 80 + r(i + 5000) * 380;
      const x = r(i + 9000) * 512;
      const g = 150 + Math.floor(r(i + 13000) * 80);
      c.strokeStyle = `rgba(${g},${g + 4},${g + 8},0.35)`;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + l, y + (r(i + 17000) - 0.5) * 2);
      c.stroke();
    }
  }, repetir);

export const baldosas = (base = "#d9d4c7", junta = "#9c968a", n = 8, repetir: [number, number] = [1, 1]) =>
  crear(`baldosas-${base}-${junta}-${n}`, 512, (c, r) => {
    const t = 512 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = (r(i * 31 + j) - 0.5) * 14;
        const col = new THREE.Color(base).offsetHSL(0, 0, v / 255);
        c.fillStyle = `#${col.getHexString()}`;
        c.fillRect(i * t, j * t, t, t);
      }
    c.strokeStyle = junta;
    c.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      c.beginPath();
      c.moveTo(i * t, 0);
      c.lineTo(i * t, 512);
      c.stroke();
      c.beginPath();
      c.moveTo(0, i * t);
      c.lineTo(512, i * t);
      c.stroke();
    }
  }, repetir);

export const granito = (base = "#3b3d42", repetir: [number, number] = [1, 1]) =>
  crear(`granito-${base}`, 512, (c, r) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const g = Math.floor(r(i) * 255);
      c.fillStyle = `rgba(${g},${g},${g},${0.08 + r(i + 1) * 0.12})`;
      c.fillRect(r(i + 2) * 512, r(i + 3) * 512, 1 + r(i + 4) * 2.5, 1 + r(i + 5) * 2.5);
    }
  }, repetir);

export const madera = (base = "#8a5a36", repetir: [number, number] = [1, 1]) =>
  crear(`madera-${base}`, 512, (c, r) => {
    const tablas = 6;
    const alto = 512 / tablas;
    for (let i = 0; i < tablas; i++) {
      const col = new THREE.Color(base).offsetHSL(0, 0, (r(i) - 0.5) * 0.08);
      c.fillStyle = `#${col.getHexString()}`;
      c.fillRect(0, i * alto, 512, alto);
      for (let k = 0; k < 40; k++) {
        c.strokeStyle = `rgba(40,20,5,${0.05 + r(i * 100 + k) * 0.08})`;
        c.lineWidth = 1 + r(i * 100 + k + 50) * 2;
        const y = i * alto + r(i * 100 + k + 70) * alto;
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(170, y + (r(k) - 0.5) * 8, 340, y + (r(k + 1) - 0.5) * 8, 512, y);
        c.stroke();
      }
      c.fillStyle = "rgba(30,15,5,0.5)";
      c.fillRect(0, i * alto, 512, 2);
    }
  }, repetir);

export const pintura = (base = "#e8e4da", repetir: [number, number] = [1, 1]) =>
  crear(`pintura-${base}`, 256, (c, r) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2500; i++) {
      const g = r(i) > 0.5 ? 255 : 0;
      c.fillStyle = `rgba(${g},${g},${g},0.025)`;
      c.fillRect(r(i + 1) * 256, r(i + 2) * 256, 3, 3);
    }
  }, repetir);

export const moqueta = (base = "#4a5568", repetir: [number, number] = [1, 1]) =>
  crear(`moqueta-${base}`, 256, (c, r) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 12000; i++) {
      const g = r(i) > 0.5 ? 255 : 0;
      c.fillStyle = `rgba(${g},${g},${g},0.05)`;
      c.fillRect(r(i + 1) * 256, r(i + 2) * 256, 1, 1);
    }
  }, repetir);

export const techoPlacas = (repetir: [number, number] = [1, 1]) =>
  crear("techo-placas", 256, (c, r) => {
    c.fillStyle = "#e9e7e1";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) {
      c.fillStyle = `rgba(0,0,0,${r(i) * 0.05})`;
      c.fillRect(r(i + 1) * 256, r(i + 2) * 256, 2, 2);
    }
    c.strokeStyle = "#b8b5ad";
    c.lineWidth = 4;
    c.strokeRect(0, 0, 256, 256);
  }, repetir);

/** Texto en una textura (el número de planta, una etiqueta). */
export const textoTextura = (texto: string, color = "#ff3b2f", fondo = "#120606", ancho = 256, alto = 128) => {
  const k = `texto-${texto}-${color}-${fondo}-${ancho}x${alto}`;
  const hecha = cache.get(k);
  if (hecha) return hecha;
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const c = canvas.getContext("2d")!;
  c.fillStyle = fondo;
  c.fillRect(0, 0, ancho, alto);
  c.fillStyle = color;
  // Del alto del lienzo, salvo que el texto no quepa a lo ancho: entonces, más pequeño.
  let tam = Math.floor(alto * 0.7);
  c.font = `bold ${tam}px monospace`;
  const mide = c.measureText(texto).width;
  if (mide > ancho * 0.88) {
    tam = Math.floor((tam * ancho * 0.88) / mide);
    c.font = `bold ${tam}px monospace`;
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(texto, ancho / 2, alto / 2 + 4);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(k, t);
  return t;
};

/** Ruido de monitor sin señal. */
export const ruidoMonitor = () =>
  crear("ruido-monitor", 256, (c, r) => {
    for (let y = 0; y < 256; y += 2)
      for (let x = 0; x < 256; x += 2) {
        const g = Math.floor(30 + r(y * 256 + x) * 90);
        c.fillStyle = `rgb(${g * 0.8},${g},${g * 0.9})`;
        c.fillRect(x, y, 2, 2);
      }
  });
