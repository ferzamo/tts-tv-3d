import React from "react";
import { CalculateMetadataFunction, Composition, staticFile } from "remotion";
import type { DatosVideo } from "./tipos";
import { Video3D, type PropsVideo3D } from "./Video3D";

// En `remotion studio` no llegan props: se leen de salida/props.json (lo deja el último vídeo
// preparado) o de salida/galeria.json (scripts/galeria.mjs). En el render real,
// scripts/render.mjs pasa los datos como inputProps y no se lee ningún fichero.
const leer = async (archivo: string): Promise<DatosVideo | null> => {
  try {
    const r = await fetch(staticFile(archivo));
    return r.ok ? ((await r.json()) as DatosVideo) : null;
  } catch {
    return null;
  }
};

const metadatos =
  (archivo: string): CalculateMetadataFunction<PropsVideo3D> =>
  async ({ props }) => {
    const datos = props.datos ?? (await leer(archivo));
    return { durationInFrames: datos?.tiempos.durationInFrames ?? 60, fps: datos?.tiempos.fps ?? 30, props: { datos } };
  };

export const Root: React.FC = () => (
  <>
    <Composition
      id="Video3D"
      component={Video3D}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={60}
      defaultProps={{ datos: null } as PropsVideo3D}
      calculateMetadata={metadatos("props.json")}
    />
    {/* Revisión de la biblioteca: el mismo motor con un guion de pase de modelos (scripts/galeria.mjs). */}
    <Composition
      id="Galeria"
      component={Video3D}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={60}
      defaultProps={{ datos: null } as PropsVideo3D}
      calculateMetadata={metadatos("galeria.json")}
    />
  </>
);
