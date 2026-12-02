// Biblioteca 3D (assets/3d): se prepara en local, en desarrollo. Los vídeos nunca crean assets.
//
//   node scripts/biblioteca.mjs cuerpo <archivo.gltf> <id> [--textura <png>] --fuente <txt> --url <url>
//        cuerpo base con esqueleto (Universal Base Characters de Quaternius): actores/cuerpos/<id>.glb
//   node scripts/biblioteca.mjs pelo <archivo.gltf> <id> --fuente <txt> --url <url>
//        pelo, barba o cejas enganchados a la cabeza: actores/pelo/<id>.glb
//   node scripts/biblioteca.mjs animaciones
//        animaciones/animaciones.glb con los clips de animaciones/origen.json (un clip por id)
//   node scripts/biblioteca.mjs importar <archivo.glb|gltf> <piezas|objetos>/<id> --fuente <txt> --url <url> [--autor <a>]
//        una pieza o un objeto de un kit CC0, comprimido
//   node scripts/biblioteca.mjs comprobar
//        lo mismo que el test: cada archivo con su entrada CC0/propio y tamaños máximos
//
// Las descargas originales viven fuera del repo, en ~/tts-tv-3d-fuentes/ (ver README).
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { escribirJSON, leerJSON } from "./lib/archivos.mjs";
import { prune } from "@gltf-transform/functions";
import { calcularZonas, comprimir, escribirGlb, leerGltf, reducirTexturas } from "./lib/gltf.mjs";
import { CATALOGO_3D, DIR_3D, esPrincipal } from "./lib/rutas.mjs";
import { comprobarCatalogo } from "./lib/catalogo3d.mjs";

const FUENTES = path.join(os.homedir(), "tts-tv-3d-fuentes");

const opcion = (nombre, porDefecto) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : porDefecto;
};

/** Añade o sustituye la entrada de un archivo en assets/3d/catalogo.json. */
export const apuntar = async (entrada) => {
  const cat = await leerJSON(CATALOGO_3D, []);
  const resto = cat.filter((e) => e.archivo !== entrada.archivo);
  resto.push(entrada);
  resto.sort((a, b) => a.archivo.localeCompare(b.archivo));
  await escribirJSON(CATALOGO_3D, resto);
};

const procedencia = () => ({
  fuente: opcion("fuente", "Universal Base Characters [Standard] (Quaternius)"),
  url: opcion("url", "https://quaternius.itch.io/universal-base-characters"),
  autor: opcion("autor", "Quaternius"),
  licencia: opcion("licencia", "CC0-1.0"),
});

/** Atributos que la plantilla no usa: fuera, para que pese menos. */
const limpiarPrimitiva = (p) => {
  for (const s of p.listSemantics()) if (/^(COLOR_\d|TEXCOORD_[1-9])$/.test(s)) p.setAttribute(s, null);
};

/** Animation.dispose() deja vivos sus samplers (y sus datos acaban en el GLB): fuera todo. */
const borrarAnimacion = (a) => {
  for (const c of a.listChannels()) c.dispose();
  for (const s of a.listSamplers()) s.dispose();
  a.dispose();
};

const kb = (b) => `${(b / 1024).toFixed(0)} KB`;

const cuerpo = async (archivo, id) => {
  const doc = await leerGltf(archivo);
  const root = doc.getRoot();
  const skin = root.listSkins()[0];
  let medidas = null;
  for (const nodo of root.listNodes()) {
    const mesh = nodo.getMesh();
    if (!mesh) continue;
    const nombre = /eyebrow/i.test(nodo.getName()) ? "cejas" : /eye/i.test(nodo.getName()) ? "ojos" : "cuerpo";
    nodo.setName(nombre);
    mesh.setName(nombre);
    for (const p of mesh.listPrimitives()) {
      limpiarPrimitiva(p);
      if (nombre === "cuerpo") {
        medidas = calcularZonas(doc, p, skin);
        p.getMaterial()?.setName("piel");
      } else p.getMaterial()?.setName(nombre);
    }
  }
  const textura = opcion("textura");
  if (textura) {
    const piel = root.listMaterials().find((m) => m.getName() === "piel");
    piel.getBaseColorTexture().setImage(new Uint8Array(await fs.readFile(textura))).setMimeType("image/png");
  }
  // Las cejas llevan transparencia en la textura del pelo.
  for (const m of root.listMaterials()) if (m.getName() === "cejas") m.setAlphaMode("MASK").setAlphaCutoff(0.4);
  for (const a of root.listAnimations()) borrarAnimacion(a);
  await reducirTexturas(doc);
  await comprimir(doc);
  const rel = `actores/cuerpos/${id}.glb`;
  const tam = await escribirGlb(doc, path.join(DIR_3D, rel));
  await apuntar({ archivo: rel, ...procedencia(), modificado: "texturas a 1024 px, zonas de vestuario (_ZONA, _T), comprimido con meshopt" });
  console.log(`${rel}: ${kb(tam)}; cadera ${medidas.yCadera.toFixed(2)} m, cuello ${medidas.yCuello.toFixed(2)} m`);
};

const pelo = async (archivo, id) => {
  const doc = await leerGltf(archivo);
  const root = doc.getRoot();
  for (const nodo of root.listNodes()) {
    const mesh = nodo.getMesh();
    if (!mesh) continue;
    nodo.setName("pelo");
    mesh.setName("pelo");
    for (const p of mesh.listPrimitives()) {
      limpiarPrimitiva(p);
      p.getMaterial()?.setName("pelo").setAlphaMode("MASK").setAlphaCutoff(0.4).setDoubleSided(true);
    }
  }
  for (const a of root.listAnimations()) borrarAnimacion(a);
  await reducirTexturas(doc, { lado: 512 });
  await comprimir(doc);
  const rel = `actores/pelo/${id}.glb`;
  const tam = await escribirGlb(doc, path.join(DIR_3D, rel));
  await apuntar({ archivo: rel, ...procedencia(), modificado: "texturas a 512 px, comprimido con meshopt" });
  console.log(`${rel}: ${kb(tam)}`);
};

/** Origen de las animaciones: los dos GLB sin root motion de la Universal Animation Library. */
export const LIBRERIAS_ANIMACION = {
  UAL1: {
    archivo: path.join(FUENTES, "universal-animation-library/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb"),
    fuente: "Universal Animation Library [Standard] (Quaternius)",
    url: "https://quaternius.itch.io/universal-animation-library",
  },
  UAL2: {
    archivo: path.join(FUENTES, "universal-animation-library-2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb"),
    fuente: "Universal Animation Library 2 [Standard] (Quaternius)",
    url: "https://quaternius.itch.io/universal-animation-library-2",
  },
};

const animaciones = async () => {
  const origen = await leerJSON(path.join(DIR_3D, "animaciones", "origen.json"));
  const docs = {};
  for (const [lib, info] of Object.entries(LIBRERIAS_ANIMACION)) docs[lib] = await leerGltf(info.archivo);
  // El documento final es el de UAL1; los canales de UAL2 se apuntan a sus huesos por nombre.
  const doc = docs.UAL1;
  const root = doc.getRoot();
  const nodos = new Map(root.listNodes().map((n) => [n.getName(), n]));
  const buffer = root.listBuffers()[0];
  const copiarAccesor = (a) =>
    doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(buffer);

  const quedan = new Set();
  for (const [id, ref] of Object.entries(origen)) {
    const [lib, clip] = ref.split(":");
    const fuente = docs[lib].getRoot().listAnimations().find((a) => a.getName() === clip);
    if (!fuente) throw new Error(`${id}: no existe el clip ${ref}`);
    const anim = doc.createAnimation(id);
    for (const canal of fuente.listChannels()) {
      const ruta = canal.getTargetPath();
      // Sin escala (la plantilla no la anima) ni traslación salvo la de la pelvis (el balanceo al andar).
      if (ruta === "scale") continue;
      const nombre = canal.getTargetNode()?.getName();
      if (ruta === "translation" && nombre !== "pelvis") continue;
      const destino = nodos.get(nombre);
      if (!destino) continue;
      const s = canal.getSampler();
      const sampler = doc
        .createAnimationSampler()
        .setInput(copiarAccesor(s.getInput()))
        .setOutput(copiarAccesor(s.getOutput()))
        .setInterpolation(s.getInterpolation());
      anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(destino).setTargetPath(ruta).setSampler(sampler));
    }
    quedan.add(anim);
  }
  for (const a of root.listAnimations()) if (!quedan.has(a)) borrarAnimacion(a);
  // Sin el maniquí: solo el esqueleto y los clips.
  for (const n of root.listNodes()) {
    if (n.getMesh()) n.setMesh(null);
    if (n.getSkin()) n.setSkin(null);
  }
  for (const m of root.listMeshes()) m.dispose();
  for (const s of root.listSkins()) s.dispose();
  await comprimir(doc, { animaciones: true });
  // Las rotaciones caben en enteros de 16 bits normalizados (glTF lo permite y three.js lo lee).
  for (const a of root.listAnimations()) {
    for (const c of a.listChannels()) {
      if (c.getTargetPath() !== "rotation") continue;
      const salida = c.getSampler().getOutput();
      if (salida.getNormalized()) continue;
      const v = salida.getArray();
      salida.setArray(Int16Array.from(v, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767))).setNormalized(true);
    }
  }
  await doc.transform(prune());
  const rel = "animaciones/animaciones.glb";
  const tam = await escribirGlb(doc, path.join(DIR_3D, rel));
  await apuntar({
    archivo: rel,
    fuente: `${LIBRERIAS_ANIMACION.UAL1.fuente} y ${LIBRERIAS_ANIMACION.UAL2.fuente}`,
    url: LIBRERIAS_ANIMACION.UAL1.url,
    autor: "Quaternius",
    licencia: "CC0-1.0",
    modificado: "clips elegidos y renombrados (origen.json), sin escala, comprimido con meshopt",
  });
  console.log(`${rel}: ${quedan.size} clips, ${kb(tam)}`);
};

const importar = async (archivo, destino) => {
  const doc = await leerGltf(archivo);
  for (const a of doc.getRoot().listAnimations()) a.dispose();
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) limpiarPrimitiva(p);
  await reducirTexturas(doc);
  await comprimir(doc);
  const rel = `${destino}.glb`;
  const tam = await escribirGlb(doc, path.join(DIR_3D, rel));
  await apuntar({ archivo: rel, ...procedencia(), modificado: "comprimido con meshopt, texturas a 1024 px" });
  console.log(`${rel}: ${kb(tam)}`);
};

if (esPrincipal(import.meta)) {
  const [orden, a, b] = process.argv.slice(2);
  if (orden === "cuerpo") await cuerpo(path.resolve(a), b);
  else if (orden === "pelo") await pelo(path.resolve(a), b);
  else if (orden === "animaciones") await animaciones();
  else if (orden === "importar") await importar(path.resolve(a), b);
  else if (orden === "comprobar") {
    const problemas = await comprobarCatalogo();
    console.log(problemas.length ? problemas.join("\n") : "Biblioteca en orden.");
    if (problemas.length) process.exitCode = 1;
  } else {
    console.error("Uso: node scripts/biblioteca.mjs cuerpo|pelo|animaciones|importar|comprobar …");
    process.exitCode = 1;
  }
}
