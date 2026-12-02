// Validaciones del guion (README, sección 19.3) y de la dirección (sección 20). Devuelven la lista
// de problemas en español, para enseñárselos a Claude y que lo arregle (o para un test).
import { ETIQUETA_VALIDA, etiquetasDe } from "./etiquetas.mjs";
import { FRASES_MAX, FRASES_MIN, PALABRAS_MAX, PALABRAS_MIN, contarPalabras, contarPalabrasTexto } from "./guion.mjs";
import { conNuevos } from "./nuevos.mjs";

export const HOOK_MAX_PALABRAS = 12;
export const FRASE_MAX_PALABRAS = 16;
export const ETIQUETAS_POR_FRASE = 1;
export const ETIQUETAS_POR_VIDEO = 4;
export const REPARTO_MAX = 5;
export const SETS_MAX = 3;

const LLAMADAS_A_INTERACTUAR = /\b(coment[ae]n?|comentarios?|s[ií]gueme|s[ií]ganme|dale like|suscr[ií]bete|link en)\b/i;

export const normalizar = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();

export const slug = (s) => normalizar(s).replace(/ /g, "-").slice(0, 60);

const palabrasClave = (s) => new Set(normalizar(s).split(" ").filter((w) => w.length > 3));

/** Más del 60 % de las palabras de la premisa más corta están en la otra. */
export const premisasParecidas = (a, b) => {
  const pa = palabrasClave(a);
  const pb = palabrasClave(b);
  const [menor, mayor] = pa.size <= pb.size ? [pa, pb] : [pb, pa];
  if (!menor.size) return false;
  let comunes = 0;
  for (const w of menor) if (mayor.has(w)) comunes++;
  return comunes / menor.size > 0.6;
};

/**
 * Valida un guion. `ctx`: { bib (cargarBiblioteca), musica (catálogo), temas? ([{ id, opciones }]),
 * comprobarPalabras? (por defecto sí), permiteFamoso? (false: el encargo no lo permitía),
 * recientes? ([{ id, titulo, premisa }]: lo publicado, preparado y en cola) }.
 */
export const validarGuion = (g, ctx) => {
  const err = [];
  const { bib } = ctx;
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(g.id ?? "")) err.push(`id "${g.id}" no tiene la forma AAAA-MM-DD-palabras`);
  for (const campo of ["titulo", "premisa", "hook", "caption"]) {
    if (typeof g[campo] !== "string" || !g[campo].trim()) err.push(`falta ${campo}`);
  }
  if (err.length) return err;

  // Longitud.
  const palabras = contarPalabras(g);
  if (ctx.comprobarPalabras !== false && (palabras < PALABRAS_MIN || palabras > PALABRAS_MAX)) {
    err.push(`tiene ${palabras} palabras y deben ser entre ${PALABRAS_MIN} y ${PALABRAS_MAX} (contando el hook)`);
  }
  if (contarPalabrasTexto(g.hook) > HOOK_MAX_PALABRAS) err.push(`el hook tiene más de ${HOOK_MAX_PALABRAS} palabras`);
  const frases = g.frases ?? [];
  if (frases.length < FRASES_MIN || frases.length > FRASES_MAX) err.push(`tiene ${frases.length} frases y deben ser entre ${FRASES_MIN} y ${FRASES_MAX}`);

  // Etiquetas de voz y llamadas al espectador.
  let etiquetas = 0;
  const textos = [["hook", g.hook], ...frases.map((f, i) => [`frase ${i + 1}`, f.texto ?? ""])];
  for (const [donde, texto] of textos) {
    const e = etiquetasDe(texto);
    etiquetas += e.length;
    for (const x of e) if (!ETIQUETA_VALIDA.test(x)) err.push(`${donde}: etiqueta mal escrita ${x} (en inglés y en minúsculas, p. ej. [sighs])`);
    if (e.length > ETIQUETAS_POR_FRASE) err.push(`${donde}: como mucho ${ETIQUETAS_POR_FRASE} etiqueta por frase`);
    if (LLAMADAS_A_INTERACTUAR.test(texto)) err.push(`${donde}: pide interactuar al espectador; está prohibido`);
  }
  if (etiquetas > ETIQUETAS_POR_VIDEO) err.push(`lleva ${etiquetas} etiquetas de voz y el máximo es ${ETIQUETAS_POR_VIDEO}`);
  for (const campo of ["titulo", "caption"]) {
    if (etiquetasDe(g[campo]).length) err.push(`el ${campo} no puede llevar etiquetas de voz`);
  }
  if (LLAMADAS_A_INTERACTUAR.test(g.caption)) err.push("el caption pide interactuar al espectador; está prohibido");

  // Sets y actores nuevos: se validan y el resto del guion los ve como si ya estuvieran en el catálogo.
  const nuevos = conNuevos(g, bib);
  err.push(...nuevos.errores);

  // Tema, música, sets.
  if (ctx.temas && !ctx.temas.some((t) => t.id === g.tema)) err.push(`el tema "${g.tema}" no existe`);
  if (ctx.musica && g.musica && !ctx.musica.some((m) => m.id === g.musica)) err.push(`la música "${g.musica}" no está en el catálogo`);
  const sets = g.sets ?? [];
  if (!sets.length || sets.length > SETS_MAX) err.push(`usa ${sets.length} sets y deben ser entre 1 y ${SETS_MAX}`);
  for (const s of sets) if (!nuevos.sets[s]) err.push(`el set "${s}" no existe (si hace falta uno nuevo, va en setsNuevos)`);
  frases.forEach((f, i) => {
    const donde = `frase ${i + 1}`;
    const n = contarPalabrasTexto(f.texto ?? "");
    if (n < 1 || n > FRASE_MAX_PALABRAS) err.push(`${donde}: tiene ${n} palabras (de 1 a ${FRASE_MAX_PALABRAS})`);
    if (!sets.includes(f.set)) err.push(`${donde}: el set "${f.set}" no está en sets del guion`);
    else if (nuevos.sets[f.set] && !nuevos.sets[f.set].luces?.includes(f.luz)) err.push(`${donde}: el set ${f.set} no tiene la luz "${f.luz}" (tiene ${(nuevos.sets[f.set].luces ?? []).join(", ")})`);
    if (!f.queSeVe?.trim()) err.push(`${donde}: falta queSeVe`);
  });

  // Reparto.
  const reparto = g.reparto ?? [];
  if (!reparto.length || reparto.length > REPARTO_MAX) err.push(`el reparto tiene ${reparto.length} personajes y deben ser entre 1 y ${REPARTO_MAX}`);
  const ids = new Set();
  for (const r of reparto) {
    const donde = `reparto "${r.id}"`;
    if (!/^[a-z][a-z0-9-]*$/.test(r.id ?? "")) err.push(`${donde}: id no válido`);
    if (ids.has(r.id)) err.push(`${donde}: id repetido`);
    ids.add(r.id);
    const actor = nuevos.actores.find((a) => a.id === r.actor);
    if (!actor) {
      err.push(`${donde}: el actor "${r.actor}" no existe (si hace falta uno nuevo, va en actoresNuevos)`);
      continue;
    }
    if (r.vestuario && !bib.actores.vestuarios[r.vestuario]) err.push(`${donde}: el vestuario "${r.vestuario}" no existe`);
    for (const a of r.accesorios ?? []) {
      const acc = bib.actores.accesorios[a];
      if (!acc) err.push(`${donde}: el accesorio "${a}" no existe`);
      else if (acc.noConPelo?.includes(actor.pelo)) err.push(`${donde}: «${a}» no le cabe con su pelo (${actor.pelo})`);
    }
  }

  // Famosos y datos.
  const famosos = g.famosos ?? [];
  if (famosos.length > 1) err.push("como mucho un famoso por vídeo");
  if (famosos.length && ctx.permiteFamoso === false) err.push("este vídeo no podía llevar famoso");
  const tema = ctx.temas?.find((t) => t.id === g.tema);
  if (tema?.opciones?.datos) {
    if (!g.datos?.length) err.push("este tema necesita datos con su fuente");
    for (const d of g.datos ?? []) if (!d.afirmacion?.trim() || !d.fuente?.trim()) err.push("cada dato necesita afirmacion y fuente");
  }

  // Que no repita a los recientes.
  for (const r of ctx.recientes ?? []) {
    if (r.id === g.id) continue;
    if (normalizar(r.titulo) === normalizar(g.titulo)) err.push(`el título repite el de ${r.id}`);
    else if (premisasParecidas(r.premisa ?? "", g.premisa)) err.push(`la premisa se parece demasiado a la de ${r.id}`);
  }
  return err;
};

/**
 * Valida la dirección de un guion. `ctx`: { bib, valores (src/catalogos.json), efectos (catálogo) }.
 */
export const validarDireccion = (direccion, g, ctx) => {
  const err = [];
  const { bib, valores } = ctx;
  const animaciones = Object.fromEntries(bib.animaciones.map((a) => [a.id, a]));
  const objetos = new Set(bib.objetos.map((o) => o.id));
  const efectos = new Set((ctx.efectos ?? []).map((e) => e.id));
  const reparto = new Set((g.reparto ?? []).map((r) => r.id));
  const vistas = new Set();
  const n = g.frases.length;

  const validarPlano = (p, donde, set) => {
    if (p.plano !== undefined && !valores.planos.includes(p.plano)) err.push(`${donde}: plano "${p.plano}" no existe`);
    if (p.movimiento !== undefined && !valores.movimientos.includes(p.movimiento)) err.push(`${donde}: movimiento "${p.movimiento}" no existe`);
    if (p.efecto !== undefined && !valores.efectos.includes(p.efecto)) err.push(`${donde}: efecto "${p.efecto}" no existe`);
    if (p.plano === "camara-set" && !set.camaras[p.camara]) err.push(`${donde}: el set ${set.id} no tiene la cámara "${p.camara}"`);
    if (p.sonido && !efectos.has(p.sonido)) err.push(`${donde}: el efecto de sonido "${p.sonido}" no existe`);
    if (p.rotulo && (p.rotulo.length > 16 || p.rotulo !== p.rotulo.toUpperCase())) err.push(`${donde}: el rótulo va en mayúsculas y con 16 caracteres como mucho`);
    if (p.pantalla) {
      const otro = bib.sets[p.pantalla.set ?? set.id];
      if (!set.pantallas?.[p.pantalla.donde]) err.push(`${donde}: el set ${set.id} no tiene la pantalla "${p.pantalla.donde}"`);
      if (!otro) err.push(`${donde}: la pantalla muestra el set "${p.pantalla.set}", que no existe`);
      else if (!otro.camaras[p.pantalla.muestra]) err.push(`${donde}: el set ${otro.id} no tiene la cámara "${p.pantalla.muestra}"`);
    }
    for (const [nombre, estado] of Object.entries(p.mecanismos ?? {})) {
      const m = set.mecanismos?.[nombre];
      if (!m) err.push(`${donde}: el set ${set.id} no tiene el mecanismo "${nombre}"`);
      else if (!m.estados.includes(estado)) err.push(`${donde}: "${nombre}" no puede estar "${estado}" (${m.estados.join(" o ")})`);
    }
    if (p.repite && !(p.repite.frase >= 0 && p.repite.frase < (p.frase ?? Infinity))) err.push(`${donde}: solo se puede repetir una frase anterior`);
    if (p.repite?.set && !g.sets.includes(p.repite.set)) err.push(`${donde}: repite el set "${p.repite.set}", que no está en el guion`);
  };

  const validarActores = (actores, donde, set, sujeto) => {
    const ids = new Set();
    for (const a of actores ?? []) {
      const d = `${donde}, ${a.id}`;
      if (!reparto.has(a.id)) err.push(`${d}: no está en el reparto`);
      if (ids.has(a.id)) err.push(`${d}: sale dos veces`);
      ids.add(a.id);
      const marca = set.marcas[a.marca];
      if (!marca) err.push(`${d}: el set ${set.id} no tiene la marca "${a.marca}"`);
      else if (marca.soloMirar) err.push(`${d}: la marca "${a.marca}" es solo para mirar (miraA): nadie se pone ahí`);
      const anim = animaciones[a.animacion];
      if (!anim) {
        err.push(`${d}: la animación "${a.animacion}" no existe`);
        continue;
      }
      if (a.destino) {
        if (!set.marcas[a.destino]) err.push(`${d}: el set ${set.id} no tiene la marca "${a.destino}"`);
        else if (set.marcas[a.destino].soloMirar) err.push(`${d}: la marca "${a.destino}" es solo para mirar (miraA): nadie va ahí`);
        if (!anim.avanza) err.push(`${d}: con destino hace falta una animación que avance (andar, correr…), no "${a.animacion}"`);
      }
      if (a.objeto && !objetos.has(a.objeto)) err.push(`${d}: el objeto "${a.objeto}" no existe`);
      if (a.objeto && anim.manos !== "libres") err.push(`${d}: "${a.animacion}" tiene las manos ocupadas y no puede llevar ${a.objeto}`);
      if (anim.necesita === "silla" && marca && marca.postura !== "sentado") err.push(`${d}: "${a.animacion}" necesita una marca con silla`);
      if (anim.necesita === "volante" && marca && marca.necesita !== "volante") err.push(`${d}: "${a.animacion}" necesita una marca con volante`);
      const mira = a.miraA;
      if (mira && !valores.miradas.includes(mira) && !reparto.has(mira) && !set.marcas[mira]) err.push(`${d}: miraA "${mira}" no es un actor, una marca ni ${valores.miradas.join("/")}`);
      if (mira === a.id) err.push(`${d}: no puede mirarse a sí mismo`);
    }
    if (sujeto && !ids.has(sujeto)) err.push(`${donde}: el sujeto "${sujeto}" no sale en el plano`);
  };

  for (const p of direccion) {
    const donde = `frase ${p.frase}`;
    if (!Number.isInteger(p.frase) || p.frase < 0 || p.frase > n) {
      err.push(`${donde}: no existe (hay del 0, el hook, al ${n})`);
      continue;
    }
    if (vistas.has(p.frase)) err.push(`${donde}: dirigida dos veces`);
    vistas.add(p.frase);
    const set = bib.sets[g.frases[Math.max(0, p.frase - 1)].set];
    validarPlano(p, donde, set);
    validarActores(p.actores, donde, set, p.repite ? null : p.sujeto);
    if (p.segundoPlano) {
      const texto = p.frase === 0 ? g.hook : g.frases[p.frase - 1].texto;
      const palabras = contarPalabrasTexto(texto);
      const k = p.segundoPlano.desdePalabra;
      if (!Number.isInteger(k) || k < 1 || k >= palabras) err.push(`${donde}: segundoPlano.desdePalabra tiene que estar entre 1 y ${palabras - 1}`);
      validarPlano({ ...p.segundoPlano, frase: p.frase }, `${donde} (segundo plano)`, set);
      if (p.segundoPlano.actores) validarActores(p.segundoPlano.actores, `${donde} (segundo plano)`, set, p.segundoPlano.sujeto);
      else if (p.segundoPlano.sujeto && !p.actores.some((a) => a.id === p.segundoPlano.sujeto)) err.push(`${donde} (segundo plano): el sujeto "${p.segundoPlano.sujeto}" no sale en el plano`);
    }
  }
  return err;
};
