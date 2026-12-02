// Vestuario y complexión por zonas del cuerpo, en el shader del propio cuerpo.
//
// Cada vértice del cuerpo trae su zona (`_zona`: 1 tronco, 2 brazo, 3 mano, 4 pierna, 5 pie,
// 6 cabeza) y su posición dentro de ella (`_t`, de 0 a 1), calculadas al importar el cuerpo
// (scripts/lib/gltf.mjs). Con eso un vestuario es solo unos números: hasta dónde llega la manga,
// el pantalón o las medias, y los colores del guion. La ropa se pinta encima de la piel, sin
// relieve de músculos, un poco separada del cuerpo; los bordes salen rectos y nítidos porque se
// deciden por fragmento con distancias interpoladas (ver ROPA). La complexión (brazos más finos, barriga) mueve los vértices por su normal.
import * as THREE from "three";
import type { Colores, Forma, Vestuario } from "./tipos";

export type UniformsVestuario = Record<string, THREE.IUniform>;

const color = (c: string | undefined, porDefecto: string) => new THREE.Color(c ?? porDefecto);

const DECLARAR = /* glsl */ `
uniform float uManga;
uniform float uCuello;
uniform float uCintura;
uniform float uPierna;
uniform float uMedias;
uniform float uTunica;
uniform vec3 uCuelloCentro;
`;

// Cuánto le falta a cada prenda para acabarse en un vértice (positivo: el vértice está tapado):
// (arriba, abajo, zapatos, medias). Se interpola por el triángulo y en cada fragmento gana la
// prenda con más margen; donde no gana ninguna se ve la piel. Así los bordes cruzan los
// triángulos en línea recta, también entre zonas distintas (tobillo, cintura).
//
// El escote no: alrededor del cuello (30 cm desde su base) decide la geometría y no la zona, en
// cada fragmento y con su posición en la pose de reposo, en metros (uReposo: los GLB van
// cuantizados y `position` no está en metros). La prenda de arriba tapa lo que queda fuera de
// una esfera alrededor de la base del cuello (1,25 × (1 − cuello) metros de radio) y por debajo
// de un plano 2 cm por encima de neck_01; con un radio pequeño, el plano hace de cuello alto. Por
// zonas salía en dientes de sierra: ahí se juntan tronco, clavículas (zona brazo) y cabeza con
// triángulos grandes.
const ROPA = /* glsl */ `
float escote(vec3 p) {
  return distance(p, uCuelloCentro) - 1.25 * (1.0 - uCuello);
}
// Cerca del cuello: 1 tapado por la prenda de arriba, 0 piel. Lejos: -1 (decide la zona).
float tapaCuello(vec3 p) {
  if (uCuello <= 0.0 || distance(p, uCuelloCentro) > 0.3) return -1.0;
  return escote(p) >= 0.0 && p.y < uCuelloCentro.y + 0.05 ? 1.0 : 0.0;
}
vec4 ropaVertice(float zona, float t, vec3 p) {
  float no = -0.06;
  if (zona < 1.5) {
    float arriba = uCuello > 0.0 ? escote(p) : no;
    float abajo = no;
    if (uTunica <= 0.0) {
      abajo = min(uCintura - t, arriba);
      arriba = min(arriba, t - uCintura);
    }
    return vec4(arriba, abajo, no, no);
  }
  if (zona < 2.5) return vec4(uManga - t, no, no, no);
  if (zona < 3.5) return vec4(no);
  if (zona < 4.5) {
    float arriba = uTunica > 0.0 ? uTunica - t : no;
    float abajo = uPierna - t;
    if (uTunica > 0.0) abajo = min(abajo, t - uTunica);
    float medias = uMedias < 1.5 ? t - uMedias : no;
    return vec4(arriba, abajo, (t - 0.965) * 2.0, medias);
  }
  if (zona < 5.5) return vec4(no, no, 0.06, no);
  return vec4(no);
}
// 0 piel, 1 arriba, 2 abajo, 3 zapatos, 4 medias
float prenda(vec4 r) {
  float m = max(max(r.x, r.y), max(r.z, r.w));
  if (m <= 0.0) return 0.0;
  return r.x >= m ? 1.0 : r.y >= m ? 2.0 : r.z >= m ? 3.0 : 4.0;
}
// La prenda de un punto, con el cuello corregido. zona: la del vértice o la interpolada (> 2.5
// si el triángulo toca la cabeza, que por zona nunca lleva ropa).
float prendaEn(vec4 r, vec3 p, float zona) {
  float c = prenda(r);
  float g = tapaCuello(p);
  if (g > 0.5 && c < 0.5 && zona > 2.5) return 1.0;
  if (g > -0.5 && g < 0.5 && c > 0.5 && c < 1.5) return 0.0;
  return c;
}
`;

export const crearUniforms = (vestuario: Vestuario, colores: Colores, forma: Forma): UniformsVestuario => ({
  uManga: { value: vestuario.manga },
  uCuello: { value: vestuario.cuello },
  uCintura: { value: vestuario.cintura },
  uPierna: { value: Math.max(vestuario.pierna, vestuario.tunica) },
  uMedias: { value: vestuario.medias ?? 2 },
  uTunica: { value: vestuario.tunica },
  uArriba: { value: color(colores.arriba, "#eeeeee") },
  uAbajo: { value: color(colores.abajo, "#334466") },
  uZapatos: { value: color(colores.zapatos, "#222222") },
  uMediasColor: { value: color(colores.medias ?? colores.arriba, "#ffffff") },
  uBrazos: { value: forma.brazos },
  uPiernas: { value: forma.piernas },
  uTorso: { value: forma.torso },
  uBarriga: { value: forma.barriga },
  uCuelloCentro: { value: new THREE.Vector3(0, 1.5, 0) },
  uReposo: { value: new THREE.Matrix4() },
});

/**
 * Pone en los uniforms el paso de la malla en reposo (cuantizada) a metros del modelo y el centro
 * del escote: 3 cm por debajo de neck_01, igual que en calcularZonas (scripts/lib/gltf.mjs).
 * Se llama al crear el actor, con el esqueleto aún en la pose de reposo.
 */
export const ponerReposo = (uniforms: UniformsVestuario, modelo: THREE.Object3D, malla: THREE.SkinnedMesh) => {
  const i = malla.skeleton.bones.findIndex((b) => b.name === "neck_01");
  if (i < 0) return;
  modelo.updateMatrixWorld(true);
  const hueso = malla.skeleton.bones[i];
  const aModelo = modelo.matrixWorld.clone().invert();
  uniforms.uReposo.value = aModelo.clone().multiply(hueso.matrixWorld).multiply(malla.skeleton.boneInverses[i]).multiply(malla.bindMatrix);
  uniforms.uCuelloCentro.value = new THREE.Vector3().setFromMatrixPosition(aModelo.multiply(hueso.matrixWorld)).add(new THREE.Vector3(0, -0.03, 0));
};

/**
 * Parchea el material del cuerpo (MeshStandardMaterial con piel). Devuelve un material nuevo:
 * cada actor lleva el suyo con sus uniforms.
 */
export const materialConVestuario = (base: THREE.MeshStandardMaterial, uniforms: UniformsVestuario, piel: string) => {
  const m = base.clone();
  m.color = new THREE.Color(piel);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float _zona;
attribute float _t;
varying vec4 vRopa;
varying vec3 vReposo;
varying float vZona;
uniform mat4 uReposo;
uniform float uBrazos;
uniform float uPiernas;
uniform float uTorso;
uniform float uBarriga;
${DECLARAR}
${ROPA}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vReposo = (uReposo * vec4(position, 1.0)).xyz;
vRopa = ropaVertice(_zona, _t, vReposo);
vZona = _zona;
{
  float desp = 0.0;
  if (_zona > 1.5 && _zona < 2.5) desp += uBrazos * smoothstep(0.0, 0.2, _t);
  if (_zona > 3.5 && _zona < 4.5) desp += uPiernas * smoothstep(0.0, 0.25, _t);
  if (_zona < 1.5) desp += uTorso * smoothstep(0.5, 0.85, _t);
  // La barriga: hacia delante (+z) y un poco a los lados, alrededor del ombligo.
  if (_zona < 1.5 || (_zona > 3.5 && _zona < 4.5 && _t < 0.12)) {
    float alto = _zona < 1.5 ? _t : -_t;
    float g = exp(-pow((alto - 0.365) / 0.226, 2.0));
    desp += uBarriga * g * (0.35 + 0.65 * max(0.0, normal.z));
  }
  float c = prendaEn(vRopa, vReposo, _zona);
  if (c > 0.5) desp += c > 2.5 && c < 3.5 ? 0.006 : (c > 1.5 && c < 2.5 ? 0.009 : 0.007);
  transformed += normal * desp;
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec4 vRopa;
varying vec3 vReposo;
varying float vZona;
uniform vec3 uArriba;
uniform vec3 uAbajo;
uniform vec3 uZapatos;
uniform vec3 uMediasColor;
${DECLARAR}
${ROPA}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
float ropa = prendaEn(vRopa, vReposo, vZona);
if (ropa > 0.5) {
  vec3 tela = ropa < 1.5 ? uArriba : ropa < 2.5 ? uAbajo : ropa < 3.5 ? uZapatos : uMediasColor;
  diffuseColor.rgb = tela;
}`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
if (ropa > 0.5) roughnessFactor = ropa > 2.5 && ropa < 3.5 ? 0.5 : 0.88;`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
if (ropa > 0.5) normal = nonPerturbedNormal;`,
      );
  };
  m.customProgramCacheKey = () => "vestuario-v5";
  return m;
};

/**
 * Pelo, barba y cejas: la textura original pasa a luminancia y se tiñe con el color del pelo
 * (así sirve el mismo peinado para pelo negro, castaño o canoso).
 */
export const materialPelo = (base: THREE.MeshStandardMaterial, colorPelo: string) => {
  const m = base.clone();
  m.color = new THREE.Color(colorPelo);
  m.alphaTest = 0.4;
  m.transparent = false;
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `#ifdef USE_MAP
  vec4 texelPelo = texture2D(map, vMapUv);
  float lumPelo = dot(texelPelo.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb *= clamp(0.35 + 1.6 * lumPelo, 0.0, 1.6);
  diffuseColor.a *= texelPelo.a;
#endif`,
    );
  };
  m.customProgramCacheKey = () => "pelo-v1";
  return m;
};
