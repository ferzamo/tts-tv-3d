// Efectos de sonido. Automáticos: `impacto` en el hook y en los golpes de zoom, `barrido` al
// cambiar de set, el sonido del objeto que se saca, `caida` al caerse, el `ding` al abrirse las
// puertas del ascensor. El resto los pide la dirección (`sonido` de cada plano). Reglas para no
// saturar: 0,6 s entre efectos y 3 s entre golpes fuertes; gana el más importante.
// Aparte, el `pitido` de censura tapa las palabras censuradas (scripts/lib/censura.mjs), con la voz
// silenciada debajo.
import React, { useMemo } from "react";
import { Html5Audio, Sequence, staticFile } from "remotion";
import type { PlanoMontado } from "./montaje";
import type { DatosVideo } from "./tipos";

export type Sonido = { id: string; t: number };

const SEPARACION = 0.6;
const GOLPES = new Set(["impacto", "disco-rayado", "bonk"]);
const HUECO_GOLPES = 3;
/** Los que pide la dirección van antes que los automáticos. */
const PRIORIDAD: Record<string, number> = { pedido: 10, impacto: 4, caida: 6, barrido: 1, "ascensor-ding": 3, "puertas-ascensor": 2 };

const CAIDAS = new Set(["caerse", "golpe-cabeza", "salir-despedido"]);

export const sonidosVideo = (datos: DatosVideo, planos: PlanoMontado[], disponibles: Set<string>): Sonido[] => {
  const todos: (Sonido & { prioridad: number })[] = [{ id: "impacto", t: 0.05, prioridad: 5 }];
  const objetosVistos = new Set<string>();
  planos.forEach((p, i) => {
    const previo = planos[i - 1];
    if (previo && previo.set !== p.set) todos.push({ id: "barrido", t: p.t0 - 0.08, prioridad: PRIORIDAD.barrido });
    if (p.efecto === "golpe-zoom") todos.push({ id: "impacto", t: p.t0, prioridad: PRIORIDAD.impacto });
    if (p.sonido) todos.push({ id: p.sonido, t: p.t0 + 0.1, prioridad: PRIORIDAD.pedido });
    for (const m of Object.values(p.mecanismos ?? {})) {
      if (m === "abiertas") todos.push({ id: "ascensor-ding", t: p.t0 + 0.05, prioridad: PRIORIDAD["ascensor-ding"] });
      if (m === "cerradas") todos.push({ id: "puertas-ascensor", t: p.t0 + 0.05, prioridad: PRIORIDAD["puertas-ascensor"] });
    }
    for (const a of p.actores) {
      if (CAIDAS.has(a.animacion)) todos.push({ id: "caida", t: p.t0 + 0.7, prioridad: PRIORIDAD.caida });
      const s = a.objeto ? datos.objetos[a.objeto]?.sonido : null;
      const clave = `${p.set}/${a.id}/${a.objeto}`;
      if (s && !objetosVistos.has(clave)) todos.push({ id: s, t: p.t0 + 0.15, prioridad: 3 });
      if (a.objeto) objetosVistos.add(clave);
    }
  });
  const choca = (a: Sonido, b: Sonido) => Math.abs(b.t - a.t) < SEPARACION || (GOLPES.has(a.id) && GOLPES.has(b.id) && Math.abs(b.t - a.t) < HUECO_GOLPES);
  let res: (Sonido & { prioridad: number })[] = [];
  for (const s of todos.filter((x) => disponibles.has(x.id) && x.t >= 0).sort((a, b) => a.t - b.t)) {
    const choques = res.filter((r) => choca(r, s));
    if (choques.every((r) => s.prioridad > r.prioridad)) res = [...res.filter((r) => !choques.includes(r)), s];
  }
  return res.map(({ id, t }) => ({ id, t }));
};

/** Margen alrededor de cada palabra censurada: la voz se calla y el pitido suena un poco antes y después. */
const CENSURA_ANTES = 0.04;
const CENSURA_DESPUES = 0.06;

/** Los tramos (en segundos del vídeo) de las palabras censuradas de una línea, o de todas. */
export const tramosCensurados = (lineas: DatosVideo["tiempos"]["lines"]) =>
  lineas.flatMap((l) => l.words.filter((w) => w.censurada).map((w) => ({ desde: w.start - CENSURA_ANTES, hasta: w.end + CENSURA_DESPUES })));

/** Volumen de la voz de una línea: 0 en sus palabras censuradas (undefined si no tiene ninguna). */
export const volumenVoz = (linea: DatosVideo["tiempos"]["lines"][number], fps: number) => {
  const tramos = tramosCensurados([linea]);
  if (!tramos.length) return undefined;
  return (f: number) => {
    const t = linea.start + f / fps;
    return tramos.some((c) => t >= c.desde && t < c.hasta) ? 0 : 1;
  };
};

/** El pitido sobre cada palabra censurada (scripts/lib/censura.mjs). */
export const Pitidos: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const pitido = datos.efectos?.pitido;
  const fps = datos.tiempos.fps;
  const tramos = useMemo(() => tramosCensurados(datos.tiempos.lines), [datos.tiempos.lines]);
  if (!pitido) return null;
  return (
    <>
      {tramos.map((c, i) => {
        const desde = Math.max(0, Math.round(c.desde * fps));
        return (
          <Sequence key={i} from={desde} durationInFrames={Math.max(1, Math.round(c.hasta * fps) - desde)} name="Pitido">
            <Html5Audio src={staticFile(pitido.archivo)} volume={pitido.volumen} />
          </Sequence>
        );
      })}
    </>
  );
};

export const Sonidos: React.FC<{ datos: DatosVideo; planos: PlanoMontado[] }> = ({ datos, planos }) => {
  const efectos = datos.efectos ?? {};
  const lista = useMemo(() => sonidosVideo(datos, planos, new Set(Object.keys(efectos))), [datos, planos, efectos]);
  const fps = datos.tiempos.fps;
  return (
    <>
      {lista.map((s, i) => (
        <Sequence key={i} from={Math.round(s.t * fps)} name={`Efecto: ${s.id}`}>
          <Html5Audio src={staticFile(efectos[s.id].archivo)} volume={efectos[s.id].volumen} />
        </Sequence>
      ))}
    </>
  );
};
