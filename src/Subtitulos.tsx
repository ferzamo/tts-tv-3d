import React, { useMemo } from "react";
import { AbsoluteFill, spring, useCurrentFrame } from "remotion";
import { MONTSERRAT } from "./fuentes";
import type { DatosVideo, LineaTiempo, Palabra } from "./tipos";

// Subtítulos de 2-3 palabras (como el vídeo de referencia), blancos, gruesos y con sombra suave,
// en la franja media-baja: por encima del 20 % inferior (y < 1536, la zona de la descripción de
// TikTok) y lejos del borde derecho (los botones).
export const SUB_IZQ = 90;
export const SUB_ANCHO = 830;
/** Línea base de los subtítulos (px desde arriba). */
export const SUB_BASE = 1390;

type Pagina = { palabras: Palabra[]; start: number; end: number };

export const MAX_PALABRAS = 3;
export const MAX_CARACTERES = 18;

export const paginar = (linea: LineaTiempo): Pagina[] => {
  const paginas: Pagina[] = [];
  let actual: Palabra[] = [];
  let chars = 0;
  const cerrar = () => {
    if (actual.length) paginas.push({ palabras: actual, start: actual[0].start, end: actual[actual.length - 1].end });
    actual = [];
    chars = 0;
  };
  for (const w of linea.words) {
    const largo = w.text.length;
    if (actual.length && (actual.length >= MAX_PALABRAS || chars + largo > MAX_CARACTERES)) cerrar();
    actual.push(w);
    chars += largo + 1;
    if (/[.!?…,;:]["»”]?$/.test(w.text) && (actual.length >= 2 || /[.!?…]/.test(w.text))) cerrar();
  }
  cerrar();
  // Una palabra suelta al final se une a la anterior si cabe.
  const ultima = paginas[paginas.length - 1];
  const penultima = paginas[paginas.length - 2];
  if (ultima && penultima && ultima.palabras.length === 1 && penultima.palabras.length < MAX_PALABRAS) {
    const total = [...penultima.palabras, ...ultima.palabras].reduce((n, w) => n + w.text.length + 1, -1);
    if (total <= MAX_CARACTERES && !/[.!?…]$/.test(penultima.palabras[penultima.palabras.length - 1].text)) {
      paginas.splice(paginas.length - 2, 2, { palabras: [...penultima.palabras, ...ultima.palabras], start: penultima.start, end: ultima.end });
    }
  }
  return paginas;
};

export const Subtitulos: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const frame = useCurrentFrame();
  const { tiempos } = datos;
  const fps = tiempos.fps;
  const t = frame / fps;
  const lineas = useMemo(() => tiempos.lines.filter((l) => l.kind !== "hook").map((l) => ({ linea: l, paginas: paginar(l) })), [tiempos]);
  if (frame < tiempos.hookEndFrame) return null;
  const activa = lineas.find(({ linea }) => t >= linea.start - 0.05 && t <= linea.end + 0.25);
  if (!activa) return null;
  const { linea, paginas } = activa;
  let indice = paginas.findIndex((_, i) => t < (paginas[i + 1]?.start ?? Infinity) - 0.02);
  if (indice < 0) indice = paginas.length - 1;
  const pagina = paginas[indice];
  if (!pagina) return null;
  const inicio = Math.round((indice === 0 ? linea.start - 0.05 : pagina.start) * fps);
  const entrada = spring({ frame: frame - inicio, fps, config: { damping: 13, stiffness: 260 }, durationInFrames: 7 });

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: SUB_IZQ,
          width: SUB_ANCHO,
          top: SUB_BASE - 120,
          height: 240,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            fontFamily: MONTSERRAT,
            fontWeight: 800,
            fontSize: 96,
            lineHeight: 1.08,
            color: "#fff",
            textAlign: "center",
            textShadow: "0 6px 22px rgba(0,0,0,0.75), 0 2px 4px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)",
            transform: `scale(${0.82 + 0.18 * entrada}) translateY(${(1 - entrada) * 14}px)`,
          }}
        >
          {pagina.palabras.map((w, i) => (
            <span key={i} style={{ display: "inline-block", margin: "0 14px" }}>
              {w.text}
            </span>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
