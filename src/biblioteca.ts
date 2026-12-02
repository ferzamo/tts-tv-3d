// Carga de la biblioteca 3D: GLB comprimidos con meshopt, servidos desde la carpeta pública
// (salida/3d, adonde props.mjs copia lo que usa el vídeo). useLoader suspende y <ThreeCanvas>
// retiene el fotograma (delayRender) hasta que están cargados: nada se pinta a medias.
import { useLoader } from "@react-three/fiber";
import { staticFile } from "remotion";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export const url3d = (archivo: string) => staticFile(`3d/${archivo}`);

const conMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

export const useGlb = (archivo: string): GLTF => useLoader(GLTFLoader, url3d(archivo), conMeshopt) as GLTF;
export const useGlbs = (archivos: string[]): GLTF[] =>
  useLoader(GLTFLoader, archivos.map(url3d), conMeshopt) as GLTF[];

/** Huesos de un esqueleto por nombre. */
export const huesosPorNombre = (raiz: THREE.Object3D) => {
  const res: Record<string, THREE.Bone> = {};
  raiz.traverse((o) => {
    if ((o as THREE.Bone).isBone) res[o.name] = o as THREE.Bone;
  });
  return res;
};

export const primeraMallaConPiel = (raiz: THREE.Object3D, nombre?: string) => {
  let res: THREE.SkinnedMesh | null = null;
  raiz.traverse((o) => {
    if (!res && (o as THREE.SkinnedMesh).isSkinnedMesh && (!nombre || o.name === nombre)) res = o as THREE.SkinnedMesh;
  });
  return res as THREE.SkinnedMesh | null;
};
