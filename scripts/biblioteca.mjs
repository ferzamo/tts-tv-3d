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
//   node scripts/biblioteca.mjs set nuevo <id> --descripcion <texto> [--luces a,b]
//        esqueleto de un set en borrador: assets/3d/sets/<id>.json (sin entrada en sets.json)
//   node scripts/biblioteca.mjs set revisar <id>
//        lo comprueba y renderiza su pase de revisión (cada cámara, cenital y cada luz) en
//        salida/revision/set-<id>/, para mirarlo antes de guardarlo
//   node scripts/biblioteca.mjs set guardar <id>
//        lo añade a sets.json (los guiones ya pueden usarlo); exige haberlo revisado tal cual
//
// Las descargas originales viven fuera del repo, en ~/tts-tv-3d-fuentes/ (ver README).
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { escribirJSON, leerJSON } from "./lib/archivos.mjs";
import { prune } from "@gltf-transform/functions";
import { calcularZonas, comprimir, escribirGlb, leerGltf, reducirTexturas } from "./lib/gltf.mjs";
import { CATALOGO_3D, DIR_3D, DIR_REVISION, RAIZ, esPrincipal } from "./lib/rutas.mjs";
import { cargarBiblioteca, comprobarCatalogo } from "./lib/catalogo3d.mjs";
import { construirProps } from "./lib/props.mjs";
import { INDICE_SETS, comprobarSet, huellaSet, leerCodigoPiezas, paseDeRevision, rutaSet } from "./lib/sets.mjs";
import { tiemposSimulados } from "./lib/tiempos.mjs";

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

// --- Sets -------------------------------------------------------------------------------------

const fallar = (mensaje) => {
  console.error(mensaje);
  process.exit(1);
};
const dirRevisionSet = (id) => path.join(DIR_REVISION, `set-${id}`);
const leerIndiceSets = () => leerJSON(INDICE_SETS, []);

const leerSetBorrador = async (id) => {
  if (!id) fallar("Falta el id del set.");
  let texto;
  try {
    texto = await fs.readFile(rutaSet(id), "utf8");
  } catch {
    fallar(`No existe ${path.relative(RAIZ, rutaSet(id))}: empieza con \`node scripts/biblioteca.mjs set nuevo ${id} --descripcion "…"\`.`);
  }
  try {
    return { texto, set: JSON.parse(texto) };
  } catch (e) {
    fallar(`${path.relative(RAIZ, rutaSet(id))} no es un JSON válido: ${e.message}`);
  }
};

const problemasDe = async (set, bib) => {
  const problemas = await comprobarSet(set, bib, await leerCodigoPiezas());
  if (problemas.length) console.log(`El set tiene ${problemas.length} problemas:\n  - ${problemas.join("\n  - ")}`);
  return problemas;
};

const setNuevo = async (id) => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id ?? "")) fallar("Uso: node scripts/biblioteca.mjs set nuevo <id> --descripcion <texto> [--luces a,b] (id: minúsculas, números y guiones)");
  if ((await leerIndiceSets()).some((s) => s.id === id)) fallar(`El set ${id} ya está en sets.json.`);
  try {
    await fs.access(rutaSet(id));
    fallar(`Ya hay un borrador: ${path.relative(RAIZ, rutaSet(id))}.`);
  } catch {}
  const descripcion = opcion("descripcion");
  if (!descripcion?.trim()) fallar("Falta --descripcion: qué es el set y qué tiene (la lee Claude al escribir guiones).");
  const luces = (opcion("luces") ?? "interior-calido").split(",").map((l) => l.trim()).filter(Boolean);
  const set = {
    id,
    descripcion: descripcion.trim(),
    luces,
    interior: true,
    piezas: [{ pieza: "propias/habitacion", pos: [0, 0, 0], color: "#d8d2c4", params: { ancho: 5, fondo: 4, alto: 2.7, suelo: "baldosas" } }],
    marcas: {
      centro: { pos: [0, 0, 0], mira: [0, 0, 1] },
      izquierda: { pos: [-1.2, 0, -0.6], mira: [1, 0, 0.6] },
      derecha: { pos: [1.2, 0, -0.6], mira: [-1, 0, 0.6] },
    },
    camaras: { general: { pos: [0, 1.6, 3.4], mira: [0, 1.1, 0], fov: 50 } },
    lamparas: [{ pos: [0, 2.62, 0] }],
    paseantes: null,
  };
  await escribirJSON(rutaSet(id), set);
  console.log(`Borrador: ${path.relative(RAIZ, rutaSet(id))}. Coloca piezas (assets/3d/piezas/piezas.json), marcas y cámaras y revísalo con \`node scripts/biblioteca.mjs set revisar ${id}\`.`);
};

const setRevisar = async (id) => {
  const { texto, set } = await leerSetBorrador(id);
  const bib = await cargarBiblioteca();
  if ((await problemasDe(set, bib)).length) {
    process.exitCode = 1;
    return;
  }
  bib.sets[id] = set;
  const { guion, direccion, tomas, reparto } = paseDeRevision(set, bib);
  const tiempos = tiemposSimulados(guion);
  const datos = await construirProps({ guion, direccion, tiempos, bib });
  // Mitad de cada toma (el plano ya asentado).
  const frames = tiempos.lines.map((l) => Math.round(((l.start + l.end) / 2) * tiempos.fps));
  const dir = dirRevisionSet(id);
  await fs.rm(dir, { recursive: true, force: true });
  console.log(`Renderizando ${frames.length} tomas de ${id}…`);
  // Import tardío: Remotion solo hace falta aquí.
  const { renderizarFotogramas } = await import("./render.mjs");
  const salidas = await renderizarFotogramas({ inputProps: { datos }, frames, dir, escala: 0.5 });
  const nombres = [];
  for (const [i, f] of salidas.entries()) {
    const nombre = `${String(i + 1).padStart(2, "0")}-${tomas[i].nombre}.jpg`;
    await fs.rename(f, path.join(dir, nombre));
    nombres.push(nombre);
  }
  await escribirJSON(path.join(dir, "revisado.json"), { huella: huellaSet(texto), tomas: nombres, gente: reparto.map((r) => `${r.id} en ${r.marca} (${r.animacion})`) });
  console.log(`Sin problemas en las comprobaciones. Mira las tomas (${path.relative(RAIZ, dir)}/):`);
  for (const n of nombres) console.log(`  - ${n}`);
  console.log(`Gente en: ${reparto.map((r) => `${r.marca}${r.animacion === "sentado" ? " (sentado)" : ""}`).join(", ")}.`);
  console.log(`Si se ve bien: node scripts/biblioteca.mjs set guardar ${id}. Si no, corrige el JSON y repite.`);
};

const setGuardar = async (id) => {
  const { texto, set } = await leerSetBorrador(id);
  const bib = await cargarBiblioteca();
  if ((await problemasDe(set, bib)).length) fallar("Corrígelos y vuelve a revisarlo.");
  const revisado = await leerJSON(path.join(dirRevisionSet(id), "revisado.json"), null);
  if (revisado?.huella !== huellaSet(texto)) fallar(`El set ha cambiado desde la última revisión (o no se ha revisado): \`node scripts/biblioteca.mjs set revisar ${id}\` y mira las tomas.`);
  const indice = await leerIndiceSets();
  const entrada = { id, descripcion: set.descripcion, luces: set.luces };
  const i = indice.findIndex((s) => s.id === id);
  if (i >= 0) indice[i] = entrada;
  else indice.push(entrada);
  await fs.writeFile(INDICE_SETS, `[\n${indice.map((s) => `  ${JSON.stringify(s).replace(/,"/g, ', "').replace(/":/g, '": ').replace(/^\{/, "{ ").replace(/\}$/, " }")}`).join(",\n")}\n]\n`);
  console.log(`${id} está en sets.json: los guiones ya pueden usarlo. Falta subirlo: commit de assets/ y push.`);
};

const ordenSet = async (sub, id) => {
  const subordenes = { nuevo: setNuevo, revisar: setRevisar, guardar: setGuardar };
  if (!subordenes[sub]) fallar("Uso: node scripts/biblioteca.mjs set nuevo|revisar|guardar <id>");
  await subordenes[sub](id);
};

if (esPrincipal(import.meta)) {
  const [orden, a, b] = process.argv.slice(2);
  if (orden === "cuerpo") await cuerpo(path.resolve(a), b);
  else if (orden === "pelo") await pelo(path.resolve(a), b);
  else if (orden === "animaciones") await animaciones();
  else if (orden === "importar") await importar(path.resolve(a), b);
  else if (orden === "set") await ordenSet(a, b);
  else if (orden === "comprobar") {
    const problemas = await comprobarCatalogo();
    console.log(problemas.length ? problemas.join("\n") : "Biblioteca en orden.");
    if (problemas.length) process.exitCode = 1;
  } else {
    console.error("Uso: node scripts/biblioteca.mjs cuerpo|pelo|animaciones|importar|set|comprobar …");
    process.exitCode = 1;
  }
}
