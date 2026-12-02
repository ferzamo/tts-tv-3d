// Utilidades para preparar la biblioteca 3D en local (solo desarrollo): leer glTF/GLB, reducir
// texturas con `sips` (macOS), comprimir con meshopt y calcular las zonas del cuerpo.
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, prune, quantize, reorder, resample } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { Matrix4, Vector3 } from "three";

export const io = async () => {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
};

/**
 * Lee un .gltf aunque le falten imágenes con el nombre que dice (los packs de Quaternius
 * apuntan a «T_X_png.png» cuando el archivo es «T_X.png»): copia la carpeta a una temporal
 * y crea los alias que falten.
 */
export const leerGltf = async (archivo) => {
  const lector = await io();
  if (!archivo.endsWith(".gltf")) return lector.read(archivo);
  const json = JSON.parse(await fs.readFile(archivo, "utf8"));
  const dir = path.dirname(archivo);
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "gltf-"));
  const copiar = async (uri) => {
    const destino = path.join(tmp, decodeURIComponent(uri));
    let origen = path.join(dir, decodeURIComponent(uri));
    try {
      await fs.access(origen);
    } catch {
      origen = origen.replace(/_png\.png$/, ".png").replace(/_png\.png$/, ".png");
    }
    await fs.copyFile(origen, destino);
  };
  for (const b of json.buffers ?? []) if (b.uri) await copiar(b.uri);
  for (const i of json.images ?? []) if (i.uri) await copiar(i.uri);
  await fs.copyFile(archivo, path.join(tmp, path.basename(archivo)));
  const doc = await lector.read(path.join(tmp, path.basename(archivo)));
  await fs.rm(tmp, { recursive: true, force: true });
  return doc;
};

/**
 * Reduce las texturas a `lado` px como máximo. Las que no necesitan transparencia pasan a JPEG.
 * `sips` viene con macOS: preparar la biblioteca es solo para el Mac.
 */
export const reducirTexturas = async (doc, { lado = 1024, calidad = 82 } = {}) => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "tex-"));
  const conAlfa = new Set();
  for (const m of doc.getRoot().listMaterials()) {
    if (m.getAlphaMode() !== "OPAQUE" && m.getBaseColorTexture()) conAlfa.add(m.getBaseColorTexture());
  }
  let n = 0;
  for (const t of doc.getRoot().listTextures()) {
    const img = t.getImage();
    if (!img) continue;
    const ext = t.getMimeType() === "image/jpeg" ? "jpg" : "png";
    const entrada = path.join(tmp, `t${n}.${ext}`);
    const jpeg = !conAlfa.has(t);
    const salida = path.join(tmp, `t${n}-r.${jpeg ? "jpg" : "png"}`);
    n++;
    await fs.writeFile(entrada, img);
    const args = ["-Z", String(lado)];
    if (jpeg) args.push("-s", "format", "jpeg", "-s", "formatOptions", String(calidad));
    execFileSync("sips", [...args, entrada, "--out", salida], { stdio: "ignore" });
    t.setImage(new Uint8Array(await fs.readFile(salida)));
    t.setMimeType(jpeg ? "image/jpeg" : "image/png");
    t.setURI(`${t.getName() || `t${n}`}.${jpeg ? "jpg" : "png"}`);
  }
  await fs.rm(tmp, { recursive: true, force: true });
};

/**
 * Comprime con meshopt. Los atributos propios (`_ZONA`, `_T`) no se cuantizan: la plantilla
 * los lee tal cual.
 */
export const comprimir = async (doc, { animaciones = false } = {}) => {
  await doc.transform(
    dedup(),
    ...(animaciones ? [resample({ tolerance: 5e-4 })] : []),
    prune({ keepAttributes: true }),
    reorder({ encoder: MeshoptEncoder }),
    quantize({ pattern: /^(POSITION|NORMAL|TEXCOORD_\d|JOINTS_\d|WEIGHTS_\d)$/ }),
  );
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
};

export const escribirGlb = async (doc, archivo) => {
  await fs.mkdir(path.dirname(archivo), { recursive: true });
  await (await io()).write(archivo, doc);
  return (await fs.stat(archivo)).size;
};

/** Posición de cada hueso en la pose de reposo (de las matrices inversas de enlace). */
export const posicionesHuesos = (skin) => {
  const ibm = skin.getInverseBindMatrices().getArray();
  const res = {};
  skin.listJoints().forEach((j, i) => {
    const m = new Matrix4().fromArray(ibm, i * 16).invert();
    res[j.getName()] = new Vector3().setFromMatrixPosition(m);
  });
  return res;
};

/**
 * Zonas del cuerpo para el vestuario (src/vestuario.ts). Cada vértice lleva:
 * - `_ZONA`: 1 tronco, 2 brazo, 3 mano, 4 pierna, 5 pie, 6 cuello y cabeza.
 * - `_T`: dónde está dentro de su zona, de 0 a 1. Tronco: de la entrepierna (0) a la base del
 *   cuello (1). Brazo: del hombro (0) a la muñeca (1). Pierna: de la cadera (0) al tobillo (1).
 * Así un vestuario dice «manga hasta 0,4» o «pantalón hasta 0,95» y el borde sale nítido.
 */
export const ZONAS = { tronco: 1, brazo: 2, mano: 3, pierna: 4, pie: 5, cabeza: 6 };

const zonaDeHueso = (nombre) => {
  if (/^(Head|neck_01)$/.test(nombre)) return ZONAS.cabeza;
  if (/^(pelvis|spine_0\d|clavicle_[lr]|root)$/.test(nombre)) return ZONAS.tronco;
  if (/^(upperarm|lowerarm)_[lr]$/.test(nombre)) return ZONAS.brazo;
  if (/^(hand|index|middle|ring|pinky|thumb)/.test(nombre)) return ZONAS.mano;
  if (/^(thigh|calf)_[lr]$/.test(nombre)) return ZONAS.pierna;
  if (/^(foot|ball)/.test(nombre)) return ZONAS.pie;
  return ZONAS.tronco;
};

export const calcularZonas = (doc, primitiva, skin) => {
  const huesos = skin.listJoints().map((j) => j.getName());
  const p = posicionesHuesos(skin);
  const pos = primitiva.getAttribute("POSITION");
  const joints = primitiva.getAttribute("JOINTS_0");
  const pesos = primitiva.getAttribute("WEIGHTS_0");
  const n = pos.getCount();
  const zona = new Float32Array(n);
  const t = new Float32Array(n);
  const yCadera = p.thigh_l.y;
  const yEntrepierna = yCadera - 0.12;
  const yCuello = p.neck_01.y - 0.02;
  const yPecho = p.spine_03.y;
  const cuello = p.neck_01;
  const yTobillo = p.foot_l.y;
  const xHombro = p.upperarm_l.x - 0.04;
  const xMuneca = p.hand_l.x;
  const v = [0, 0, 0];
  const j = [0, 0, 0, 0];
  const w = [0, 0, 0, 0];
  const lim = (x) => Math.min(1, Math.max(0, x));
  for (let i = 0; i < n; i++) {
    pos.getElement(i, v);
    joints.getElement(i, j);
    pesos.getElement(i, w);
    let k = 0;
    for (let q = 1; q < 4; q++) if (w[q] > w[k]) k = q;
    let z = zonaDeHueso(huesos[j[k]]);
    // La base del cuello y los trapecios (que mueve neck_01) son tronco: ahí llega el cuello de
    // la camisa.
    if (z === ZONAS.cabeza && huesos[j[k]] === "neck_01" && v[1] < cuello.y + 0.02) z = ZONAS.tronco;
    // Lo que cuelga del tronco por debajo de la cadera (nalgas, entrepierna) es pierna arriba del todo.
    if (z === ZONAS.tronco && v[1] < yEntrepierna) z = ZONAS.pierna;
    zona[i] = z;
    if (z === ZONAS.tronco) {
      // Hasta el pecho, por altura (0 en la entrepierna, 0,8 en el pecho). Más arriba, por
      // distancia a la base del cuello (0,8 a 25 cm o más, 1 en el cuello): así el escote es
      // un óvalo alrededor del cuello y los hombros quedan tapados.
      const alto = 0.8 * lim((v[1] - yEntrepierna) / (yPecho - yEntrepierna));
      const d = Math.hypot(v[0] - cuello.x, v[1] - (cuello.y - 0.03), v[2] - cuello.z);
      t[i] = v[1] < yPecho ? alto : Math.max(0.8, 1 - 0.2 * lim(d / 0.25));
    }
    else if (z === ZONAS.brazo) t[i] = lim((Math.abs(v[0]) - xHombro) / (xMuneca - xHombro));
    else if (z === ZONAS.pierna) t[i] = lim((yCadera - v[1]) / (yCadera - yTobillo));
    else if (z === ZONAS.cabeza) t[i] = lim((v[1] - yCuello) / 0.3);
    else t[i] = 0;
  }
  const acc = (arr) => doc.createAccessor().setType("SCALAR").setArray(arr).setBuffer(doc.getRoot().listBuffers()[0]);
  primitiva.setAttribute("_ZONA", acc(zona));
  primitiva.setAttribute("_T", acc(t));
  return { yCadera, yCuello, yTobillo, altura: p.Head.y + 0.21 };
};
