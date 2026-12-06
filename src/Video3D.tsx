import { ThreeCanvas } from "@remotion/three";
import React, { useMemo } from "react";
import { AbsoluteFill, Html5Audio, Sequence, interpolate, staticFile, useVideoConfig } from "remotion";
import { Escena3D } from "./Escena3D";
import { MONTSERRAT } from "./fuentes";
import { montar } from "./montaje";
import { Flash, Hook, RotuloPlano, Vigilancia } from "./Rotulos";
import { Pitidos, Sonidos, volumenVoz } from "./Sonidos";
import { Subtitulos } from "./Subtitulos";
import type { DatosVideo } from "./tipos";

export type PropsVideo3D = { datos: DatosVideo | null };

export const SinDatos: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: "#111", color: "#fff", fontFamily: MONTSERRAT, fontSize: 48, padding: 80, justifyContent: "center", textAlign: "center" }}>
    No hay datos que previsualizar: prepara antes salida/props.json (scripts/voz.mjs o hacer-video.mjs).
  </AbsoluteFill>
);

const LIMITAR = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** Cuánto sube la música al final, cuando el narrador ya ha terminado. */
const SUBIDA_FINAL = 1.8;
const CRUCE_S = 3;

/**
 * Música de fondo desde el primer fotograma: entra con un fundido, se queda bajita bajo la voz,
 * sube al acabar la última frase y se apaga al final. Las pistas con final propio vienen
 * colocadas (desde/relevo) para que ese final caiga en el cierre.
 */
const Musica: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const { musica, tiempos } = datos;
  if (!musica) return null;
  const { fps, durationInFrames: fin } = tiempos;
  const base = musica.volumen;
  const finVoz = Math.round((tiempos.lines[tiempos.lines.length - 1]?.end ?? 0) * fps);
  const marcas = [0, Math.round(0.6 * fps), finVoz, finVoz + Math.round(0.4 * fps), fin - Math.round(0.6 * fps), fin];
  for (let i = 1; i < marcas.length; i++) marcas[i] = Math.max(marcas[i], marcas[i - 1] + 1);
  const niveles = [0, base, base, base * SUBIDA_FINAL, base * SUBIDA_FINAL, 0];
  const curva = (frame: number) => interpolate(frame, marcas, niveles, LIMITAR);
  const src = staticFile(musica.archivo);
  if (!musica.relevo) {
    return (
      <Html5Audio
        src={src}
        name={`Música: ${musica.id}`}
        trimBefore={Math.round((musica.desde ?? 0) * fps)}
        loop={musica.repetir ?? true}
        loopVolumeCurveBehavior="extend"
        volume={curva}
      />
    );
  }
  const en = Math.round(musica.relevo.en * fps);
  const cruce = Math.round(CRUCE_S * fps);
  const mezcla = (frame: number) => interpolate(frame, [en, en + cruce], [0, 1], LIMITAR) * (Math.PI / 2);
  return (
    <>
      <Sequence durationInFrames={en + cruce} name={`Música: ${musica.id}`}>
        <Html5Audio src={src} volume={(f) => curva(f) * Math.cos(mezcla(f))} />
      </Sequence>
      <Sequence from={en} name={`Música: ${musica.id} (relevo)`}>
        <Html5Audio src={src} trimBefore={Math.round(musica.relevo.desde * fps)} volume={(f) => curva(f + en) * Math.sin(mezcla(f + en))} />
      </Sequence>
    </>
  );
};

export const Video3D: React.FC<PropsVideo3D> = ({ datos }) => {
  const { width, height } = useVideoConfig();
  const planos = useMemo(() => (datos ? montar(datos) : []), [datos]);
  if (!datos) return <SinDatos />;
  const { tiempos } = datos;
  const fps = tiempos.fps;
  // Perfil rápido (Actions, por software): el 3D a 2/3 de resolución, escalado; el texto, nítido.
  const dpr = datos.calidad === "rapida" ? 2 / 3 : 1;
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <ThreeCanvas width={width} height={height} dpr={dpr} gl={{ antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: true }} camera={{ fov: 38, near: 0.03, far: 120, position: [0, 1.6, 3] }}>
        <Escena3D datos={datos} planos={planos} ancho={width} alto={height} />
      </ThreeCanvas>
      {tiempos.lines.map((l, i) =>
        l.file ? (
          <Sequence key={`a${i}`} from={Math.round(l.start * fps)} name={`Narrador: ${l.text.slice(0, 30)}`}>
            <Html5Audio src={staticFile(`audio/${l.file}`)} volume={volumenVoz(l, fps)} />
          </Sequence>
        ) : null,
      )}
      <Musica datos={datos} />
      <Sonidos datos={datos} planos={planos} />
      <Pitidos datos={datos} />
      <Flash planos={planos} />
      <Vigilancia planos={planos} fps={fps} />
      <RotuloPlano planos={planos} fps={fps} />
      <Subtitulos datos={datos} />
      <Hook datos={datos} />
    </AbsoluteFill>
  );
};
