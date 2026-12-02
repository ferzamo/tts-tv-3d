// Catálogos que no son 3D: música, efectos, temas y los valores de la dirección.
import { leerJSON } from "./archivos.mjs";
import { CATALOGOS, CATALOGO_EFECTOS, CATALOGO_MUSICA } from "./rutas.mjs";

export const cargarMusica = () => leerJSON(CATALOGO_MUSICA, []);
export const cargarEfectos = () => leerJSON(CATALOGO_EFECTOS, []);
/** Tipos de plano, movimientos, efectos y miradas especiales (src/catalogos.json). */
export const cargarValoresDireccion = () => leerJSON(CATALOGOS);
