// Historias hechas en local para la cola, sin pagar la API: las escribe y las dibuja Claude Code
// (o quien sea) con el mismo prompt, el mismo schema y las mismas validaciones que la API. El vídeo
// diario empieza la primera de la cola cuando le toca una historia nueva (scripts/lib/cola.mjs).
//
//   node --env-file=.env scripts/cola.mjs                         historias en curso y en la cola
//   node --env-file=.env scripts/cola.mjs encargo [--tema <id>]   1. sortea tema, voces y fondos y deja el prompt en salida/encargo/
//   node --env-file=.env scripts/cola.mjs historia                2. valida salida/encargo/historia.json y prepara los dibujos
//   node --env-file=.env scripts/cola.mjs revisar [id…]           3. valida los SVG y renderiza sus fotogramas de revisión
//   node --env-file=.env scripts/cola.mjs guardar [--sin-gestos id,id]   4. la deja en la cola (historias/<id>/ y assets/fondos/)
//
// Después de guardar, commit y push de historias/ y assets/ para que la vea el workflow.
import fs from "node:fs/promises";
import path from "node:path";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { historiasEnCola } from "./lib/cola.mjs";
import { PALABRAS_POR_SEGUNDO, contarPalabras } from "./lib/guion.mjs";
import { conCola, historiasEnCurso, leerRegistro, siguienteParte } from "./lib/registro.mjs";
import { DIR_ENCARGO, RAIZ, dirHistoria } from "./lib/rutas.mjs";
import { tieneBrazos, validarSvgFondo, validarSvgPersonaje } from "./lib/svg.mjs";
import { idTema, leerTemas } from "./lib/temas.mjs";
import {
  CONTRATO_FONDO,
  CONTRATO_PERSONAJE,
  fotogramaFondo,
  fotogramasPersonaje,
  guardarAssets,
  pedidoFondo,
  pedidoPersonaje,
  revisionFondo,
  revisionPersonaje,
} from "./assets.mjs";
import { comprobarHistoria, prepararEncargo } from "./historia.mjs";
import { empaquetar } from "./render.mjs";

const ENCARGO = path.join(DIR_ENCARGO, "encargo.json");
const RESPUESTA = path.join(DIR_ENCARGO, "historia.json");
const COMPLETA = path.join(DIR_ENCARGO, "completa.json");
const DIR_PERSONAJES = path.join(DIR_ENCARGO, "personajes");
const DIR_FONDOS_NUEVOS = path.join(DIR_ENCARGO, "fondos");
const DIR_REVISAR = path.join(DIR_ENCARGO, "revision");

const rel = (ruta) => path.relative(RAIZ, ruta);
const argumento = (nombre) => {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const fallar = (mensaje) => {
  console.error(mensaje);
  process.exit(1);
};
const leerSiHay = async (ruta) => ((await existe(ruta)) ? fs.readFile(ruta, "utf8") : null);

/** El registro con la cola detrás: lo que hay que mirar para no repetir. */
const contexto = async () => {
  const registro = await leerRegistro();
  return conCola(registro, await historiasEnCola(registro));
};

const ordenLista = async () => {
  const registro = await leerRegistro();
  const cola = await historiasEnCola(registro);
  const enCurso = historiasEnCurso(registro);
  console.log(`En curso (${enCurso.length}):`);
  for (const s of enCurso) console.log(`  - «${s.title}» (${idTema(s)}): va por la parte ${siguienteParte(s) ?? "-"} de ${s.parts}`);
  console.log(`\nEn la cola (${cola.length}), en el orden en que empezarán:`);
  for (const h of cola) console.log(`  - «${h.title}» (${idTema(h)}, ${h.parts.length} partes), encolada el ${h.queued.slice(0, 10)}`);
  if (!cola.length) console.log("  (vacía: la próxima historia nueva la inventará la API)");
};

const ordenEncargo = async () => {
  const idTemaPedido = argumento("--tema");
  const temas = await leerTemas();
  const tema = idTemaPedido ? temas.find((t) => t.id === idTemaPedido) : undefined;
  if (idTemaPedido && !tema) fallar(`No hay ningún tema "${idTemaPedido}" (hay: ${temas.map((t) => t.id).join(", ")})`);

  console.log("Encargo de una historia para la cola:");
  const { system, usuario, schema, encargo } = await prepararEncargo({ registro: await contexto(), tema });
  await fs.rm(DIR_ENCARGO, { recursive: true, force: true });
  await escribirJSON(ENCARGO, { preparado: new Date().toISOString(), ...encargo });
  await escribirJSON(path.join(DIR_ENCARGO, "schema.json"), schema);
  await fs.writeFile(
    path.join(DIR_ENCARGO, "prompt.md"),
    `# Encargo de historia (${encargo.tema})

Escribe la historia como si fueras Claude por la API: sigue las instrucciones y la petición de abajo
y deja la respuesta en \`${rel(RESPUESTA)}\`, un JSON que cumpla \`${rel(path.join(DIR_ENCARGO, "schema.json"))}\`.
Después: \`node --env-file=.env scripts/cola.mjs historia\`.

## Instrucciones (system)

${system}

## Petición (user)

${usuario}
`,
  );
  console.log(`\nListo: ${rel(path.join(DIR_ENCARGO, "prompt.md"))}. La respuesta va en ${rel(RESPUESTA)}.`);
};

const dibujosMd = (h) => `# Dibujos de «${h.title}»

Dibuja cada SVG siguiendo su contrato y déjalo en su ruta; luego
\`node --env-file=.env scripts/cola.mjs revisar\` y mira los PNG de \`${rel(DIR_REVISAR)}/\`
comprobando la lista de cada uno. Si algo falla, corrígelo y vuelve a revisar.

# Personajes

Eres ilustradora de una serie de historias animadas para TikTok. Dibujas personajes en SVG escrito a mano que luego anima un programa.

${CONTRATO_PERSONAJE}

## Ejemplos de la serie (respeta el contrato igual que ellos)
\`assets/referencia/valeria.svg\` y \`assets/referencia/sebastian.svg\`.

${h.characters
  .map((c) => {
    const r = revisionPersonaje(c);
    return `## ${c.id} → \`${rel(path.join(DIR_PERSONAJES, `${c.id}.svg`))}\`

${pedidoPersonaje(c, h)}

Revisión (\`${c.id}.png\`): ${r.contexto}
${r.criterios.map((x, i) => `${i + 1}. ${x}`).join("\n")}

Revisión de los brazos (\`${c.id}-brazos.png\`):
${r.criteriosBrazos.map((x, i) => `${i + 1}. ${x}`).join("\n")}`;
  })
  .join("\n\n")}

# Fondos nuevos

Eres ilustradora de escenarios de una serie de historias animadas para TikTok. Dibujas fondos en SVG escrito a mano.

${CONTRATO_FONDO}

## Ejemplo de la serie
\`assets/fondos/salon-mansion.svg\`.

${h.newBackgrounds
  .map((f) => {
    const r = revisionFondo(f);
    return `## ${f.id} → \`${rel(path.join(DIR_FONDOS_NUEVOS, `${f.id}.svg`))}\`

${pedidoFondo(f, h)}

Revisión (\`fondo-${f.id}.png\`): ${r.contexto}
${r.criterios.map((x, i) => `${i + 1}. ${x}`).join("\n")}

Si no sale, se puede dejar sin dibujo: sus escenas usarán \`${f.closestExisting}\`.`;
  })
  .join("\n\n")}
`;

/** Valida la respuesta al encargo. Devuelve la historia completa (con su id) o termina con los errores. */
const validarRespuesta = async () => {
  if (!(await existe(ENCARGO))) fallar("No hay encargo: empieza con `node --env-file=.env scripts/cola.mjs encargo`.");
  if (!(await existe(RESPUESTA))) fallar(`Falta la respuesta: ${rel(RESPUESTA)}.`);
  const { historia, errores } = await comprobarHistoria(await leerJSON(RESPUESTA), await leerJSON(ENCARGO), await contexto());
  if (errores) fallar(`La historia no pasa la validación (${errores.length} problemas):\n  - ${errores.join("\n  - ")}`);
  return historia;
};

const ordenHistoria = async () => {
  const h = await validarRespuesta();
  console.log(`«${h.title}» vale: ${h.characters.length} personajes, ${h.newBackgrounds.length} fondos nuevos, ${h.parts.length} partes.`);
  for (const p of h.parts) {
    const palabras = contarPalabras(p);
    console.log(`  parte ${p.part}: ${p.scenes.length} escenas, ${palabras} palabras (~${Math.round(palabras / PALABRAS_POR_SEGUNDO)} s)`);
  }
  await escribirJSON(COMPLETA, h);
  await fs.mkdir(DIR_PERSONAJES, { recursive: true });
  await fs.mkdir(DIR_FONDOS_NUEVOS, { recursive: true });
  await fs.writeFile(path.join(DIR_ENCARGO, "dibujos.md"), dibujosMd(h));
  console.log(`\nAhora los dibujos: ${rel(path.join(DIR_ENCARGO, "dibujos.md"))}.`);
};

const ordenRevisar = async () => {
  if (!(await existe(COMPLETA))) fallar("Antes: `node --env-file=.env scripts/cola.mjs historia`.");
  const h = await leerJSON(COMPLETA);
  const ids = process.argv.slice(3);
  const toca = (id) => !ids.length || ids.includes(id);
  const serveUrl = await empaquetar();
  let mal = 0;
  const informar = (que, problemas, pngs = []) => {
    if (problemas.length) mal++;
    console.log(problemas.length ? `✗ ${que}:\n    - ${problemas.join("\n    - ")}` : `✓ ${que}: ${pngs.filter(Boolean).map(rel).join(", ")}`);
  };
  for (const [indice, c] of h.characters.entries()) {
    if (!toca(c.id)) continue;
    const svg = await leerSiHay(path.join(DIR_PERSONAJES, `${c.id}.svg`));
    if (!svg) {
      informar(`personaje ${c.id}`, ["falta el SVG"]);
      continue;
    }
    const problemas = validarSvgPersonaje(svg);
    if (problemas.length) {
      informar(`personaje ${c.id}`, problemas);
      continue;
    }
    const { png, pngBrazos } = await fotogramasPersonaje({ c, indice, svg, serveUrl, base: path.join(DIR_REVISAR, c.id) });
    informar(`personaje ${c.id}${pngBrazos ? "" : " (sin brazos aparte: no podrá gesticular)"}`, [], [png, pngBrazos]);
  }
  for (const f of h.newBackgrounds) {
    if (!toca(f.id)) continue;
    const svg = await leerSiHay(path.join(DIR_FONDOS_NUEVOS, `${f.id}.svg`));
    if (!svg) {
      informar(`fondo ${f.id}`, [`falta el SVG (sin él, sus escenas usarán ${f.closestExisting})`]);
      continue;
    }
    const problemas = validarSvgFondo(svg);
    if (problemas.length) {
      informar(`fondo ${f.id}`, problemas);
      continue;
    }
    informar(`fondo ${f.id}`, [], [await fotogramaFondo({ svg, serveUrl, salida: path.join(DIR_REVISAR, `fondo-${f.id}.png`) })]);
  }
  if (mal) process.exitCode = 1;
};

const ordenGuardar = async () => {
  // Se valida otra vez contra el registro y la cola de ahora, por si algo cambió desde el encargo.
  const h = await validarRespuesta();
  const sinGestos = (argumento("--sin-gestos") ?? "").split(",").filter(Boolean);

  const personajes = {};
  for (const c of h.characters) {
    const svg = await leerSiHay(path.join(DIR_PERSONAJES, `${c.id}.svg`));
    if (!svg) fallar(`Falta el dibujo de ${c.id}`);
    const problemas = validarSvgPersonaje(svg);
    if (problemas.length) fallar(`El dibujo de ${c.id} no cumple el contrato:\n  - ${problemas.join("\n  - ")}`);
    personajes[c.id] = { svg, brazos: tieneBrazos(svg) && !sinGestos.includes(c.id) };
  }
  const fondos = {};
  for (const f of h.newBackgrounds) {
    const svg = await leerSiHay(path.join(DIR_FONDOS_NUEVOS, `${f.id}.svg`));
    const problemas = svg ? validarSvgFondo(svg) : [];
    if (problemas.length) fallar(`El fondo ${f.id} no cumple el contrato:\n  - ${problemas.join("\n  - ")}`);
    fondos[f.id] = svg;
  }

  await guardarAssets(h, { personajes, fondos });
  h.queued = new Date().toISOString();
  await escribirJSON(path.join(dirHistoria(h.id), "historia.json"), h);
  await fs.rm(DIR_ENCARGO, { recursive: true, force: true });
  const gestos = h.characters.filter((c) => c.arms).length;
  console.log(`«${h.title}» está en la cola: historias/${h.id}/ (${gestos} de ${h.characters.length} personajes con gestos).`);
  console.log("Falta subirla: commit de historias/ y assets/, `git pull --rebase` y push.");
};

const ordenes = { lista: ordenLista, encargo: ordenEncargo, historia: ordenHistoria, revisar: ordenRevisar, guardar: ordenGuardar };
const orden = process.argv[2] ?? "lista";
if (!ordenes[orden]) fallar(`Orden desconocida "${orden}". Valen: ${Object.keys(ordenes).join(", ")}`);
await ordenes[orden]();
