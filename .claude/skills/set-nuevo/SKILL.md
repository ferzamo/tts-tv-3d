---
name: set-nuevo
description: Crear un set 3D nuevo para tts-tv-3d (un JSON de composición con piezas del catálogo, marcas y cámaras), revisar sus fotogramas y guardarlo para que los guiones puedan usarlo. Úsalo cuando pidan un set, escenario, decorado o localización nueva, o cuando un guion necesite un sitio que no existe.
---

# Set nuevo

Un set no es un modelo: es `assets/3d/sets/<id>.json`, piezas del catálogo colocadas, marcas con
nombre (donde se ponen los actores), cámaras y lámparas. Se quedan en el catálogo para reutilizarlos.
`./hacer-video.sh` lanza esta misma skill con `claude -p` cuando un guion pide un set nuevo
(`setsNuevos`), con los sitios que necesita y lo que pasa en él. El formato está en el README, sección 9.4;
mira `assets/3d/sets/ascensor.json` y `cuarto-seguridad.json` como ejemplos. Pasos:

1. `node scripts/biblioteca.mjs set nuevo <id> --descripcion "<qué es y qué tiene>" [--luces a,b]`
   deja un borrador (una habitación vacía con tres marcas y la cámara `general`). Mientras no se
   guarde, los guiones no lo ven. Luces: `assets/3d/hdri/luces.json`.
2. Edita el JSON:
   - `piezas`: solo las de `assets/3d/piezas/piezas.json` (lee sus descripciones, `tamano` [ancho,
     alto, fondo] en metros y `params`). `pos` es la base de la pieza, `rot` en grados. Dale un `id`
     a las piezas que vayan a usar `mecanismos` o `pantallas`.
   - `marcas`: 4-8, con nombres que se entiendan al dirigir (`detras-mostrador`, `puerta`, `centro`).
     `mira` es hacia dónde mira quien está ahí. Para sentarse: `postura: "sentado"` y `necesita` con
     la pieza. Deja sitio entre marcas (más de 0,6 m) y al menos dos de pie libres.
   - `camaras`: 3-5, siempre una `general` que lo enseñe todo; el vídeo es vertical (9:16), así que
     el encuadre es estrecho: aléjala o súbele el `fov` antes que dejar a gente fuera.
   - `lamparas` si es interior; `paseantes` null de momento.
   - Si hace falta una pieza que no existe (un mostrador, una nevera, un sofá…), hazla por código en
     `src/piezas.ts`: una fábrica con las primitivas `caja` y `cilindro` y las texturas de
     `src/texturas.ts`, registrada en la tabla del final, con su entrada en `piezas.json` (licencia
     `propio`, `descripcion`, `tamano` y `params`). Pocas formas grandes que se reconozcan mejor que
     muchos detalles. `npm run tipos` tiene que pasar. Importar un kit CC0 (`biblioteca.mjs importar`)
     ya es trabajo de biblioteca: avisa al usuario antes de meterte.
3. `node scripts/biblioteca.mjs set revisar <id>`: comprueba el set (piezas y luces que existen,
   marcas dentro, cada cámara encuadra alguna marca o pieza con id) y renderiza su pase de revisión
   en `salida/revision/set-<id>/`: la cámara general, cada cámara del set, una cenital y una general
   por cada luz extra, con gente de pie en las primeras marcas libres. Tarda unos minutos.
4. **Mira cada JPG** con el Read. Comprueba: nadie dentro de una pared o de un mueble, nadie flotando
   ni hundido, cada cámara encuadra lo que dice su nombre, el set se entiende de un vistazo (qué
   sitio es), nada importante cortado por el borde vertical, la luz no quema ni deja negro. Corrige
   el JSON y repite el paso 3 hasta que se vea bien.
5. `node scripts/biblioteca.mjs set guardar <id>`: exige haberlo revisado tal cual está y lo añade a
   `assets/3d/sets/sets.json`. `npm test` comprueba todos los sets.
6. Commit de `assets/3d/sets/` (y de las piezas nuevas: `src/piezas.ts`, `piezas.json`),
   `git pull --rebase` y push a main (autorizado en este repo). Desde `./hacer-video.sh` no: lo
   commitea el script.
