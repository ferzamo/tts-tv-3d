// Narrador de los vídeos (voces.json). En este canal habla solo el narrador: una voz fija que
// se reconoce de un vídeo a otro. Si algún día hay más de una, se elige por el id del vídeo
// (siempre la misma para el mismo vídeo) salvo que el guion fije la suya en `narrador`.
import { leerJSON } from "./archivos.mjs";
import { VOCES } from "./rutas.mjs";

export const cargarVoces = async () => {
  const v = await leerJSON(VOCES);
  const narradores = (v.narrators ?? []).filter((x) => typeof x.voice_id === "string" && x.voice_id.trim());
  if (!narradores.length) throw new Error("voces.json no tiene ningún narrador");
  return { narradores };
};

export const narradorDe = async (guion) => {
  if (guion.narrador) return guion.narrador;
  const { narradores } = await cargarVoces();
  let h = 0;
  for (const c of guion.id) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return narradores[h % narradores.length].voice_id;
};
