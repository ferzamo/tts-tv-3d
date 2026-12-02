import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame } from "remotion";
import { MONTSERRAT } from "./fuentes";
import type { PlanoMontado } from "./montaje";
import { SUB_ANCHO, SUB_IZQ } from "./Subtitulos";
import type { DatosVideo } from "./tipos";

const LIMITAR = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** El hook en grande los primeros segundos, palabra a palabra según suena. */
export const Hook: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const frame = useCurrentFrame();
  const { tiempos } = datos;
  const fps = tiempos.fps;
  const fin = tiempos.hookEndFrame;
  if (frame >= fin + 8) return null;
  const t = frame / fps;
  const hook = tiempos.lines.find((l) => l.kind === "hook");
  const palabras = hook?.words.length ? hook.words : datos.hook.split(/\s+/).map((text) => ({ text, start: 0, end: 0 }));
  const entrada = spring({ frame, fps, config: { damping: 12, stiffness: 170 } });
  const salida = interpolate(frame, [fin, fin + 8], [1, 0], LIMITAR);
  return (
    <AbsoluteFill style={{ opacity: salida, pointerEvents: "none" }}>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.25) 38%, rgba(0,0,0,0) 55%)" }} />
      <div
        style={{
          position: "absolute",
          left: SUB_IZQ,
          width: SUB_ANCHO,
          top: 250,
          textAlign: "center",
          fontFamily: MONTSERRAT,
          fontWeight: 900,
          fontSize: 92,
          lineHeight: 1.1,
          color: "#fff",
          textShadow: "0 6px 24px rgba(0,0,0,0.8), 0 2px 4px rgba(0,0,0,0.9)",
          transform: `scale(${0.75 + 0.25 * entrada})`,
        }}
      >
        {palabras.map((w, i) => {
          const dicha = w.end === 0 || t >= w.start - 0.05;
          return (
            <span key={i} style={{ display: "inline-block", margin: "0 12px", opacity: dicha ? 1 : 0.28, color: dicha ? "#FFE14D" : "#fff" }}>
              {w.text}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** Rótulo del plano («PASO 1», «ERROR»): entra de golpe arriba y se queda mientras dura el plano. */
export const RotuloPlano: React.FC<{ planos: PlanoMontado[]; fps: number }> = ({ planos, fps }) => {
  const frame = useCurrentFrame();
  const plano = planos.find((p) => p.desde <= frame && frame < p.hasta && p.rotulo);
  if (!plano?.rotulo) return null;
  const f = frame - plano.desde;
  const entrada = spring({ frame: f, fps, config: { damping: 11, stiffness: 240 } });
  const salida = interpolate(frame, [plano.hasta - 5, plano.hasta], [1, 0], LIMITAR);
  const error = /^(error|mal|no)\b/i.test(plano.rotulo);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: SUB_IZQ,
          width: SUB_ANCHO,
          top: 230,
          display: "flex",
          justifyContent: "center",
          opacity: salida,
        }}
      >
        <div
          style={{
            fontFamily: MONTSERRAT,
            fontWeight: 900,
            fontSize: 84,
            letterSpacing: 4,
            color: error ? "#fff" : "#151515",
            background: error ? "#E53935" : "#FFE14D",
            padding: "14px 44px 18px",
            borderRadius: 18,
            boxShadow: "0 10px 0 rgba(0,0,0,0.35), 0 20px 40px rgba(0,0,0,0.35)",
            transform: `scale(${0.4 + 0.6 * entrada}) rotate(${(1 - entrada) * -8 - 2}deg)`,
          }}
        >
          {plano.rotulo}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Destello blanco al empezar un plano con efecto «flash». */
export const Flash: React.FC<{ planos: PlanoMontado[] }> = ({ planos }) => {
  const frame = useCurrentFrame();
  const plano = planos.find((p) => p.desde <= frame && frame < p.hasta);
  if (!plano || plano.efecto !== "flash") return null;
  const o = interpolate(frame - plano.desde, [0, 8], [0.95, 0], LIMITAR);
  return <AbsoluteFill style={{ background: "#fff", opacity: o, pointerEvents: "none" }} />;
};

/** Rótulo de cámara de seguridad: «REC», cámara y hora que avanza. */
export const Vigilancia: React.FC<{ planos: PlanoMontado[]; fps: number }> = ({ planos, fps }) => {
  const frame = useCurrentFrame();
  const plano = planos.find((p) => p.desde <= frame && frame < p.hasta);
  if (!plano || plano.efecto !== "camara-seguridad") return null;
  const segundos = 9 * 3600 + 41 * 60 + 7 + Math.floor(frame / fps);
  const hh = String(Math.floor(segundos / 3600)).padStart(2, "0");
  const mm = String(Math.floor((segundos % 3600) / 60)).padStart(2, "0");
  const ss = String(segundos % 60).padStart(2, "0");
  const parpadeo = Math.floor(frame / (fps / 2)) % 2 === 0;
  const texto: React.CSSProperties = { fontFamily: "monospace", fontWeight: 700, fontSize: 46, color: "#f2f2f2", textShadow: "0 0 6px rgba(0,0,0,0.9)" };
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: 70, top: 150, display: "flex", alignItems: "center", gap: 16, ...texto }}>
        <div style={{ width: 30, height: 30, borderRadius: 15, background: parpadeo ? "#ff2b2b" : "transparent" }} />
        REC
      </div>
      <div style={{ position: "absolute", right: 170, top: 150, ...texto }}>CAM 02</div>
      <div style={{ position: "absolute", left: 70, top: 215, ...texto, fontSize: 38 }}>
        {hh}:{mm}:{ss}
      </div>
    </AbsoluteFill>
  );
};
