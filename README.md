# tts-tv-3d, vídeos 3D de curiosidades y paridas

> Este README es el plan (PLAN-3D.md) y se mantiene al día con lo que se construye.

## Estado (2 de diciembre de 2026)

- **Hecho**: biblioteca mínima (4 cuerpos UBC CC0, animaciones UAL CC0, 2 sets: `ascensor` y
  `cuarto-seguridad`, 25 objetos, 12 piezas propias), plantilla 3D completa (`src/`), guion,
  voz (Martin Osborne), dirección y render local. Primer vídeo: «Cómo tirarte un pedo sin que te
  echen la culpa» (`videos/2026-12-02-pedo-en-el-ascensor`): 79,4 s, render en 4,4 min en el Mac.
- **Cambios respecto al plan**:
  - Sin MPFB2 ni Blender: cuerpos de Universal Base Characters y animaciones de Universal
    Animation Library, importados con `scripts/biblioteca.mjs`.
  - Ropa por zonas en el shader del cuerpo (`src/vestuario.ts`), con el escote decidido por
    geometría en la pose de reposo.
  - Efectos de sonido sintetizados (`scripts/efectos-propios.mjs`, licencia «propio»): la clave
    de ElevenLabs no tiene permiso `sound_generation`.
  - Determinismo: un único `useFrame` (prioridad 1) en `Escena3D` dirige todo a partir del
    fotograma de Remotion.
  - Luz ambiente con RoomEnvironment en vez de HDRI. Extras de dirección: `repite` (repetición
    de una frase anterior, p. ej. en la cámara de seguridad), efecto `camara-seguridad`,
    pantallas con imagen en directo de otra cámara y marcas con `postura: sentado`.
  - Grano solo en la cámara de seguridad y bitrate limitado para que el mp4 quepa en Telegram.
- **Cadena de vídeos sueltos (fases 1, 4, 5, 6 y 7 en código)**: `cola`, `registro` (con las reglas
  de variedad de la sección 14), `pendientes`, `publicar`, `toca-hoy`, `marcar-publicada`,
  `resumen`, `scripts/guion.mjs` (encargo de guion y de alargar), `scripts/direccion.mjs`,
  el workflow, que solo publica, y **`./hacer-video.sh`** (un vídeo cada vez: 3 guiones
  propuestos, eliges uno, se hace y se sube; sección 15). Skill `set-nuevo`. Sets: `biblioteca.mjs set nuevo|revisar|guardar`; `revisar` comprueba el set y
  renderiza en unos 20 s su pase de revisión (cada cámara, cenital y cada luz, con gente de pie
  y sentada). Los carteles ajustan el texto a su tamaño. Marcas
  `soloMirar` para puntos a los que se mira (el monitor) y donde nadie se pone.
- **Pendiente**:
  - Más sets: hay 3 (`ascensor`, `cuarto-seguridad` y `oficina`). Desde el 2-12-2026 los guiones
    piden uno nuevo cuando la historia lo necesita y `./hacer-video.sh` lo construye (con piezas
    propias sencillas si faltan), así que el catálogo crecerá con los vídeos. Exteriores con más
    detalle (calle, medieval) seguirían necesitando kits CC0 (Kenney, Quaternius).
  - Script de la composición `Galeria`.
  - Investigar por qué el último render tardó 13,6 min (antes, 4,4).

## 0. Resumen

Vídeos verticales de **más de un minuto** con **animación 3D** (como el vídeo de referencia del
autobús), contados por **un solo narrador de ElevenLabs** (Martin Osborne) en tono serio y seco,
sobre **curiosidades y paridas**: «Cómo tirarte un pedo sin que te echen la culpa», «Cómo
sobreviviría Busquets en la Edad Media», «El error que todos cometemos con el autobús»…

| | tts-tv-ttt (ahora) | tts-tv-3d |
|---|---|---|
| Contenido | Historias por capítulos (telenovela, horóscopo, paridas) | **Vídeos sueltos**: guías absurdas, curiosidades, «cómo sobreviviría X en Y» |
| Imagen | 2D: SVG dibujados por Claude, animados por código | **3D**: personajes con esqueleto, sets modulares, cámara y luces |
| Motor | Remotion + React + SVG | **Remotion + three.js** (`@remotion/three`, React Three Fiber) |
| Assets | Claude dibuja SVG para cada historia (2,2-2,7 $ con la API) | **Biblioteca 3D fija** (CC0) que crece en local. Claude solo elige del catálogo |
| Voces | Narrador + voces de personaje | **Solo narrador**: Martin Osborne - Mature and Polished |
| Generación | Local (GPU del Mac) → release `pendientes` → Actions publica | **Solo local**. Actions solo publica; sin vídeos preparados, avisa |
| Coste por vídeo | ElevenLabs (+ API al inventar historias) | ElevenLabs. Nada de API de Claude |

La regla de oro sigue siendo la de `tts-tv-ttt`: **Claude solo produce datos (JSON) contra catálogos
fijos; la plantilla del vídeo es código fijo.** Así una ejecución sin nadie mirando no puede romper
el render.

---

## 1. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Duración | **60 s o más** (requisito del programa de recompensas de TikTok). Ideal: 65-80 s |
| Famosos | **Solo cuando la gracia lo pida**, no en todos: como mucho 1 de cada 4 vídeos y nunca dos seguidos (sección 13) |
| Repo | `ferzamo/tts-tv-3d`, **público** (minutos de Actions gratis; la release `pendientes` es un borrador y no se ve) |
| Voz | **Solo narrador**: Martin Osborne - Mature and Polished, `voice_id` `6xftrpatV0jGmFHxDjUv` (comprobarlo, sección 11). Ningún personaje habla |
| Horario | 3 vídeos al día, a las **8, 12 y 16** (Europe/Madrid), con las mismas franjas que ahora |
| Ordenador | El **Mac Intel** de siempre: **Blender 4.5 LTS** (la última versión con Intel), render con ANGLE (GPU) |
| Motor 3D | Remotion + three.js. Blender solo en desarrollo, para preparar la biblioteca |
| Formato | Vídeos sueltos, sin partes ni «Continuará…» |
| Idioma | Español neutro, que se entienda en España y Latinoamérica (el narrador es castellano) |
| Assets | **Solo CC0 o hechos por nosotros**, comprobado por un test (el repo es público) |
| Coste | Todo en local con la suscripción de Claude Code; la API de Claude no se usa nunca |

---

## 2. El vídeo de referencia

Analizado fotograma a fotograma (27,7 s, 720×1280, 30 fps):

- **Personajes**: humanos 3D de proporciones realistas y materiales sencillos (el calvo de camiseta
  blanca y vaqueros es casi el modelo base de MakeHuman). Caras neutras, **sin sincronía de labios**:
  todo lo cuenta un narrador en off.
- **Animación de cuerpo**: correr, trotar, estirarse, conducir, andar. Clips de captura de movimiento
  reutilizados; paseantes de fondo con su propio ciclo.
- **Escenarios**: calle europea con autobús rojo de dos pisos, tiendas, farolas, acera adoquinada,
  árboles. Piezas modulares y primitivas (el autobús son cajas con texturas). Limpio, colores planos y
  saturados, nada fotorrealista.
- **Luz**: día → atardecer → noche según avanza la historia, con **bloom** en farolas y faros, cielo
  en degradado y luz de interior azulada.
- **Cámara y montaje**: un corte cada 1,5-2,5 s. Plano general, medio, primer plano frontal,
  contrapicado, cámara dentro del autobús y un plano **a través del retrovisor** (una segunda cámara
  pintada en una superficie de la escena).
- **Subtítulos**: 2-3 palabras cada vez, blancas, gruesas, con sombra suave, en el centro-abajo.
- **Formato**: guía absurda contada muy en serio («la mayoría corre detrás del autobús… eso es un
  error… da tres pasos… haz como si estuvieras haciendo footing…»). El humor sale del contraste entre
  la seriedad del narrador y lo ridículo que se ve.

Todo esto se puede hacer con three.js: no hay pelo simulado, ropa con física ni caras expresivas.

---

## 3. Por qué Remotion + three.js

| Opción | A favor | En contra |
|---|---|---|
| **Remotion + three.js** (elegida) | Reutiliza la tubería y `render.mjs`; un solo lenguaje; el mismo código renderiza en el Mac (GPU, `gl: "angle"`) y en Actions (por software, `swangle`); determinista si todo se anima desde `useCurrentFrame` | Luz algo por debajo de Blender; el render por software de Actions puede ser lento (lo mide la fase 0) |
| Blender (Eevee) + Remotion para subtítulos | Mejor luz | Segunda tubería en Python; Eevee necesita GPU; Blender 5 ya no funciona en Mac Intel; dos renders por vídeo |
| Unreal / Unity | Calidad alta | Pesadísimo, no se automatiza en Actions |
| Vídeo con IA (Veo, Kling, Runway…) | Sin assets | Caro por segundo, personajes distintos en cada plano, nada determinista |

**Plan B** si la fase 0 sale mal en calidad: render 3D con Blender 4.5 en local (Eevee) y Remotion
solo para subtítulos, audio y rótulos; el respaldo de Actions seguiría en three.js con calidad baja.

---

## 4. Requisitos en el Mac

- macOS 13 Ventura o posterior (lo exige Blender 4.5 en Intel).
- **Node 22**, `git`, **`gh`** (`gh auth login` una vez) y la CLI de **Claude Code** (`claude`,
  iniciada con la suscripción, para `./hacer-video.sh`).
- **Blender 4.5 LTS**. No instalar Blender 5: ya no tiene versión para Mac Intel.
- **MPFB2** (la extensión de MakeHuman para Blender), instalada desde Blender → Preferencias →
  Get Extensions, con sus assets del sistema.
- ffmpeg no hace falta: se usa el que trae Remotion (`scripts/lib/ffmpeg.mjs`).
- Carpeta de fuentes **fuera del repo**: `~/tts-tv-3d-fuentes/`. Ahí van las descargas (zips de
  Quaternius, Kenney, Poly Haven), los `.blend` y los proyectos de MPFB. Al repo solo llegan los GLB
  finales; el catálogo guarda la URL y la versión de cada fuente para poder rehacerlos.
- Cuentas: la misma clave de ElevenLabs (**los dos repos gastan del mismo plan**: unos 1.000
  caracteres por vídeo, unos 90.000 al mes con 3 vídeos al día; comprobar que el plan da para los
  dos), el mismo bot y el mismo chat de Telegram que `tts-tv-ttt` y un cronjob nuevo en
  cron-job.org.

---

## 5. Crear el repo (cuando toque, fase 1)

```bash
cd <carpeta donde está tts-tv-ttt>
gh repo create ferzamo/tts-tv-3d --public --clone
cd tts-tv-3d
# Copiar desde ../tts-tv-ttt lo de la sección 6 (y nada más).
git add -A && git commit -m "Base copiada de tts-tv-ttt@<sha>: tubería de audio, publicación y Telegram"
git push -u origin main
```

Historial limpio, sin fork: no hay nada que sincronizar después con `tts-tv-ttt`, que sigue
funcionando por su cuenta.

---

## 6. Qué se copia de tts-tv-ttt

**Tal cual:**

- `scripts/lib/`: `archivos`, `dia`, `ffmpeg`, `github`, `telegram`, `claude`, `claude-code`,
  `etiquetas`, `elevenlabs`, `temas`.
- `scripts/`: `github-sync`, `telegram`, `limpiar-ejecuciones`, `musica`, `efectos`.
- `assets/musica/` entera (CC0) y sus mp3.
- De `assets/efectos/catalogo.json`: las entradas de `impacto`, `barrido`, `destello` y `movil` (sus mp3
  no están en el repo: se generan con `scripts/efectos.mjs`, sección 18).
- `src/fuentes.ts`, `src/color.ts`, `tsconfig.json`, `remotion.config.ts`, `.gitignore`.
- Tests de lo anterior: `etiquetas`, `telegram`, `horario`, `limpieza`, `musica`, `efectos`, `claude-code`.

**Con retoques** (quitar partes, historias simultáneas y voces de personaje):

| Archivo | Cambio |
|---|---|
| `lib/config` | Fuera `PARTES_MIN`/`PARTES_MAX`; dentro `CALIDAD_RENDER` |
| `lib/rutas` | `historias/` → `videos/`; `assets/fondos` → `assets/3d` |
| `lib/voces`, `voces.json` | Un solo narrador fijo; sin candidatas ni sorteo |
| `voz.mjs`, `lib/tiempos`, `lib/guion` | Cada frase del guion es una línea; pausas nuevas (sección 11) |
| `lib/pendientes` | Assets `<orden>.<id>.mp4/.json`, sin `parte` |
| `lib/registro` | Lista de vídeos publicados, sin partes ni turnos (sección 14) |
| `lib/cola`, `cola.mjs` | Cola de guiones |
| `toca-hoy`, `publicar`, `marcar-publicada`, `resumen` | Un vídeo por entrada en lugar de partes de historias |
| `render.mjs` | Composición `Video3D` y perfil de calidad (sección 8.6) |
| `preparar.mjs`, `preparar-todo.sh`, `diario.mjs` | Sin partes, sin alargar por partes, con guiones |
| `.github/workflows/diario.yml` | Más tiempo para el render y `CALIDAD_RENDER=rapida` (sección 17) |
| `src/Subtitulos`, `Rotulos`, `Sonidos` | Subtítulos de 2-3 palabras, sin «Parte X de N» ni «Continuará…», efectos nuevos |

**Se rehace:** `historia.mjs` → `guion.mjs`, `direccion.mjs`, `lib/catalogos`, `lib/validar`,
`lib/props`, `lib/rotacion` (sets y actores) y toda la plantilla visual de `src/`.

**No se copia:** `assets.mjs`, `lib/svg.mjs`, `src/Personaje`, `Rasgos`, `brazos`, `svg.ts`,
`Objetos`, `Escena`, `actuacion`, `planos`, `Revision`, `Telenovela`, `catalogos.json`,
`assets/fondos/`, `assets/referencia/`, `historias/`, `ESTADO.md`, `temas.md`, `package-lock.json`.
Las ideas de `actuacion.ts` y `planos.ts` (actuación automática, montaje con plano y contraplano)
sí sirven de guía.

---

## 7. Estructura del repo nuevo

```
tts-tv-3d/
├── README.md                  este plan, que se convierte en la especificación
├── temas.md                   temas de los vídeos (sección 12)
├── voces.json                 el narrador
├── famosos.md                 reglas para famosos (sección 13)
├── ESTADO.md                  publicados y preparados (lo escribe resumen.mjs)
├── hacer-video.sh             hace un vídeo: propuestas, elección, voz, dirección, render y subida
├── assets/
│   ├── 3d/
│   │   ├── catalogo.json      todos los archivos 3D con fuente y licencia
│   │   ├── actores/           <id>.glb y actores.json
│   │   ├── animaciones/       animaciones.glb y animaciones.json
│   │   ├── piezas/            piezas de los kits (GLB) y piezas.json
│   │   ├── sets/              <id>.json (composición) y sets.json
│   │   ├── objetos/           <id>.glb y objetos.json
│   │   └── hdri/              cielos de Poly Haven (1k-2k) y luces.json
│   ├── musica/
│   └── efectos/
├── blender/                   scripts de Python para preparar la biblioteca (solo desarrollo)
├── videos/
│   ├── registro.json          lo publicado (sección 14)
│   └── <id>/guion.json        cada guion (en cola, preparado o publicado)
├── scripts/                   como en tts-tv-ttt (sección 6) + biblioteca.mjs
├── src/                       plantilla 3D (sección 8)
└── .claude/skills/            set-nuevo
```

---

## 8. Plantilla 3D (`src/`)

### 8.1 Dependencias nuevas

`three`, `@types/three`, `@react-three/fiber` (v9, la de React 19), `@react-three/drei`,
`@react-three/postprocessing` + `postprocessing` y `@remotion/three` (**misma versión exacta** que
`remotion`). En desarrollo: `@gltf-transform/cli` (comprimir GLB con meshopt). Fijar versiones como
ahora.

### 8.2 Reglas de determinismo

- Todo se anima desde `useCurrentFrame()`, **nunca** con `useFrame()` de R3F ni relojes. Las
  animaciones de esqueleto se colocan con `AnimationMixer.setTime(segundos)` calculado desde el
  fotograma, no con `update(delta)`.
- **Un solo `<ThreeCanvas>`** en todo el vídeo: los cortes de plano cambian la cámara y el set dentro
  del mismo contexto WebGL (un canvas por plano crearía decenas de contextos y se perderían).
- Los GLB se cargan con `staticFile()` y `delayRender()` hasta que están listos. Nada de red.
- Nada de `Math.random()`: `random(semilla)` de Remotion, con una semilla por vídeo.
- El posproceso (`EffectComposer`) se renderiza dentro del `advance()` que hace Remotion en cada
  fotograma: la fase 0 comprueba que no parpadea.

### 8.3 Componentes

- `Video3D.tsx`: la composición (1080×1920, 30 fps, duración desde `tiempos.json`). El
  `<ThreeCanvas>` con el plano actual y, encima, en 2D: subtítulos, hook, rótulos de paso, música y
  efectos.
- `Set.tsx`: monta las piezas de un set desde su JSON, cacheadas (dos planos seguidos en el mismo set
  no recargan nada).
- `Actor.tsx`: clona el GLB del actor con `SkeletonUtils.clone`, enciende su vestuario, tiñe los
  materiales con los colores del guion, engancha accesorios y objetos a sus huesos y coloca el
  esqueleto con `AnimationMixer.setTime()`.
  - Fundido de 0,3 s entre clips.
  - Animaciones que **avanzan** (andar, correr): la plantilla lo mueve de su marca a la de destino a
    la velocidad del clip, para que los pies no patinen.
  - `miraA`: gira cabeza y torso hacia otro actor o hacia la cámara.
  - Parpadeo cada 3-5 s (si el actor tiene shape key de ojos cerrados).
  - Poses por código para lo que no traen los clips: manos al volante, al móvil, a la boca (IK de dos
    huesos en el brazo, como hace hoy `brazos.ts` en 2D).
- `Camara.tsx`: tipos de plano y movimientos (sección 10). Profundidad de campo en primeros planos.
- `Pantalla.tsx`: el truco del retrovisor: una segunda cámara que se pinta (render a textura) en un
  espejo, un móvil, una tele o un monitor de seguridad del set.
- `Luz.tsx` y `Postpro.tsx`: los presets de luz (sección 9.6) y el posproceso (tone mapping ACES,
  bloom, viñeta, algo de grano).
- `Paseantes.tsx`: actores de fondo con ciclos de andar por la zona del set (semilla por vídeo).
- `Subtitulos.tsx`: páginas de **2-3 palabras** (máximo 18 caracteres), Montserrat 800, blanco con
  sombra suave, centradas en la franja media-baja pero por encima del 20 % inferior y lejos del
  borde derecho (zonas de TikTok). Sin nombres de hablante.
- `Rotulos.tsx`: el hook en grande los 2 primeros segundos y, en las guías, el número del paso
  («PASO 1») cuando la dirección lo pide.
- `Sonidos.tsx`: efectos en su momento, con las reglas anti-saturación de ahora (sección 18).
- `Galeria.tsx` (composiciones de revisión, `npm run studio`): cada actor con todos sus vestuarios,
  cada animación sobre el protagonista, cada set desde sus cámaras y vista cenital, cada objeto.
  Sirve para revisar la biblioteca y para que Claude Code mire fotogramas al crear sets.

### 8.4 Línea de tiempo y montaje

- Cada **frase** del guion es una línea de audio y, como mínimo, un **plano**. Los cortes caen al
  empezar cada frase.
- Una frase de más de 3,5 s se parte en dos planos por la palabra más cercana a la mitad (lo decide
  la dirección con `segundoPlano`, o el montaje automático si no).
- Montaje automático (si la dirección no trae plano o falla): la primera frase en general; nunca dos
  planos iguales seguidos; contraplano cuando hay dos actores; primer plano del protagonista en el
  remate; golpe de zoom en las frases cortas y secas («Error.»).

### 8.5 Rendimiento

- Mallas comprimidas (meshopt), texturas de 1k como máximo, un solo HDRI de 1k-2k por luz.
- Sombras de un único sol, con mapa de 2048 en local y 1024 en Actions.
- Concurrencia de Remotion moderada con 3D (2-4 en el Mac Intel; la fase 0 elige el número).

### 8.6 Perfil de calidad (`CALIDAD_RENDER`)

- `alta` (por defecto en local, GPU): 1080×1920, sombras suaves, bloom, profundidad de campo,
  antialiasing.
- `rapida` (Actions, por software): el 3D se pinta a 2/3 de resolución (el `dpr` del canvas) y se
  escala, mientras subtítulos y rótulos siguen nítidos a 1080×1920; sombras duras, sin profundidad
  de campo. Mismos planos y mismo guion.

---

## 9. Biblioteca 3D

Se crea en desarrollo y crece en local, también con los vídeos (decidido el 2-12-2026): un guion
usa los sets y actores del catálogo cuando encajan y, si la historia necesita un sitio o un
personaje que no hay, los declara en `setsNuevos` y `actoresNuevos` (sección 19.1).
`./hacer-video.sh` los crea antes de rodar y se quedan en el catálogo para reutilizarlos:

- **Actor nuevo**: es solo parámetros (cuerpo, piel, pelo y barba del género del cuerpo, color de
  pelo, complexión, altura, encorvado, vestuario y colores), así que se añade a `actores.json` tal
  cual, validado contra los límites de `scripts/lib/nuevos.mjs`. Como mucho 3 por vídeo.
- **Set nuevo**: Claude Code (`claude -p` con herramientas, sin API) lo construye con la skill
  `set-nuevo`: piezas del catálogo y, si faltan, piezas nuevas sencillas por código en
  `src/piezas.ts`; marcas con los ids de los sitios que pide el guion; revisa sus fotogramas y lo
  guarda. Si no lo consigue en 2 intentos, el vídeo se para y se reintenta al volver a ejecutar.
  Como mucho 1 por vídeo.

Música, animaciones, objetos, vestuarios y luces siguen siendo solo los del catálogo.

### 9.1 Actores

Creados con **MPFB2** (sus exportaciones son CC0), **todos con el mismo esqueleto** para que cualquier
animación sirva a cualquiera. Solo adultos. Tonos de piel variados.

| id | Quién es | Para qué |
|---|---|---|
| `protagonista` | Hombre de 30, calvo, complexión media, camiseta blanca y vaqueros por defecto | El «tú» de las guías, como en la referencia |
| `protagonista-mujer` | Mujer de 30, pelo recogido | El «tú» en femenino (alternar) |
| `alto-barba` | Hombre de 33, alto y delgado, barba cuidada | Futbolistas, caballeros, el famoso de turno |
| `abuelo` | Hombre de 70, calvo con canas, barriga | Abuelos, reyes, porteros |
| `abuela` | Mujer de 70, pelo corto canoso | Abuelas, la señora del ascensor |
| `fuerte` | Hombre de 35, corpulento | Guardias, gimnasio, villanos |
| `fuerte-mujer` | Mujer de 35, atlética | Entrenadora, guerrera |
| `joven` | Hombre de 21, pelo rizado | El becario, el estudiante |
| `joven-mujer` | Mujer de 22, pelo largo | Influencer, estudiante |
| `elegante` | Mujer de 45, melena | Jefa, reina, invitada |
| `oficinista` | Hombre de 45, bigote y entradas | Jefe, cliente, contable |
| `bajito` | Hombre de 40, bajito y rechoncho | Bufón, vecino, camarero |

Catálogo `actores.json`: `id`, `archivo`, `descripcion` (para Claude), `genero`, `edad`, `altura`,
`vestuarios` disponibles, `pelo` (para no ponerle casco encima de una melena), nombres de los huesos
de manos y cabeza y si tiene shape key de parpadeo. Tope: 4 MB por actor con todos sus vestuarios.

### 9.2 Vestuario y accesorios

- **Vestuarios**: mallas con el mismo esqueleto dentro del GLB del actor, que la plantilla enciende
  o apaga. Para la v1: `casual` (camiseta y vaqueros), `oficina` (camisa y pantalón), `traje`,
  `deporte` (chándal o mallas), `futbolista` (camiseta lisa, pantalón corto y medias, **sin escudo
  ni patrocinador**), `pijama`, `uniforme` (sirve para conductor, camarero y seguridad, según el
  color), `tunica` (campesino medieval) y `noble` (túnica larga con capa). Los colores
  (`arriba`, `abajo`) los pone el guion.
- Para los vestuarios medievales se usa la ropa del sistema de MPFB (CC0) retocada en Blender
  (alargar, recolorear, capa sencilla pegada a la espalda). La ropa de la comunidad de MakeHuman
  tiene licencias variadas: solo entra la marcada como CC0.
- **Accesorios** rígidos, enganchados a un hueso: `gorra`, `casco-medieval`, `corona`, `gafas`,
  `gafas-sol`, `auriculares`, `barba-postiza`, `mochila`, `peto` (armadura de pecho), `capa`.
  Con `peto` y `casco-medieval` se hace la armadura sin modelar una entera.

### 9.3 Animaciones

- Base: **Universal Animation Library 1 y 2 de Quaternius** (CC0). Unos 120 + 130 clips sobre un
  esqueleto humanoide común; la descarga gratuita trae buena parte y la Pro, de unos 10 $, el
  resto. Si faltan clips importantes, comprar la Pro (sigue siendo CC0).
- Se **retargetean una vez** al esqueleto de los actores y se guardan en `animaciones.glb`, un clip
  por id. La fase 0 decide cómo (sección 21, fase 0).
- Lo que no venga en la librería se hace con **poses por código** (IK sobre un objeto) o se anima a
  mano en Blender con pocos fotogramas clave.
- Catálogo `animaciones.json`: `id`, `clip`, `descripcion` para Claude, `bucle`, `avanza` (y su
  velocidad en m/s), `necesita` (`silla`, `volante`, `objeto` o nada) y `manos` (`libres` u
  `ocupadas`, para saber si puede llevar un objeto).

Lista de la v1 (unas 60; el clip de origen se decide en la fase 2):

| Grupo | ids |
|---|---|
| Reposo | `quieto`, `quieto-nervioso`, `brazos-cruzados`, `mirar-reloj`, `mirar-movil`, `rascarse-cabeza`, `bostezar`, `dormir-de-pie` |
| Andar (avanzan) | `andar`, `andar-rapido`, `andar-sigiloso`, `andar-hacia-atras`, `trotar`, `correr`, `correr-asustado`, `huir` |
| Gestos | `saludar`, `señalar`, `encogerse-hombros`, `negar-cabeza`, `asentir`, `aplaudir`, `facepalm`, `pulgar-arriba`, `abanicar`, `taparse-nariz`, `olfatear`, `usted-primero`, `llamar-a-alguien` |
| Emociones | `reir`, `llorar`, `celebrar`, `pataleta`, `sobresalto`, `pensar`, `victoria` |
| Sentado | `sentarse`, `sentado`, `sentado-hablar`, `conducir`, `comer`, `teclear` |
| Acción | `saltar`, `caerse`, `tropezar`, `levantarse`, `agacharse`, `empujar`, `tirar-de`, `coger-objeto`, `lanzar`, `chutar`, `estirarse`, `arrodillarse`, `reverencia` |
| Deporte | `calentar`, `flexiones`, `sentadillas`, `levantar-pesas` |
| Lucha (medieval) | `espada-ataque`, `espada-defensa`, `recibir-golpe`, `caer-derrotado` |
| Baile | `bailar-1`, `bailar-2`, `bailar-3` |

### 9.4 Sets

Un set es un **JSON de composición**, no un modelo: piezas modulares colocadas, marcas con nombre,
cámaras sugeridas y paseantes. Así Claude Code puede crear sets nuevos en local igual que hoy dibuja
fondos SVG.

```json
{
  "id": "calle-parada-autobus",
  "descripcion": "Calle comercial europea con parada de autobús, tiendas, farolas y acera adoquinada",
  "luces": ["dia", "atardecer", "noche"],
  "piezas": [
    { "pieza": "kenney-city/road-straight", "pos": [0, 0, 0], "rot": [0, 90, 0], "escala": 1 },
    { "pieza": "propias/autobus-dos-pisos", "pos": [3, 0, -2], "rot": [0, 0, 0], "escala": 1, "color": "#c8102e" }
  ],
  "marcas": {
    "parada": { "pos": [2, 0, -1], "mira": [0, 0, 1] },
    "acera-lejos": { "pos": [-6, 0, -1], "mira": [1, 0, 0] },
    "asiento-conductor": { "pos": [3.2, 1.1, -3.5], "mira": [0, 0, 1], "postura": "sentado", "necesita": "volante" }
  },
  "camaras": {
    "general": { "pos": [6, 1.6, 6], "mira": [0, 1, -1], "fov": 40 },
    "contrapicado-parada": { "pos": [2.5, 0.4, 1], "mira": [2, 1.7, -1], "fov": 35 }
  },
  "pantallas": { "retrovisor": { "pieza": "propias/autobus-dos-pisos", "superficie": "espejo" } },
  "paseantes": { "zona": [[-8, -0.5], [8, 1.5]], "max": 6 }
}
```

- **Marcas**: `postura: "sentado"` y `necesita` para las de sentarse; `soloMirar: true` para un punto
  al que se mira (`miraA`, como el monitor del cuarto de seguridad) y donde nadie se pone.
- **Piezas** (`assets/3d/piezas/`) de kits CC0: **Kenney** (ciudad, carreteras, muebles, coches),
  packs de **Quaternius** (incluidos los medievales), modelos y texturas de **Poly Haven**, y piezas
  **propias** hechas con primitivas (el autobús de la referencia son cajas). Catálogo `piezas.json`
  con su tamaño (caja que ocupa) para comprobar colisiones.
- Validación de un set (`scripts/biblioteca.mjs set <id>`): las piezas existen, las marcas están
  sobre suelo y no dentro de una pieza, las cámaras ven a alguien en la marca principal, y 4
  fotogramas de revisión (sus cámaras + vista cenital) que Claude Code mira antes de guardarlo.
- Sets de la v1 (12): `calle-parada-autobus`, `interior-autobus`, `oficina`, `ascensor`,
  `salon-casa`, `cocina`, `gimnasio`, `supermercado`, `bar`, `campo-futbol`, `plaza-medieval` y
  `salon-castillo`. Cada uno con 4-8 marcas y 3-5 cámaras.
- **Rotación**: un set usado descansa los 4 vídeos siguientes salvo que no quede otro que encaje
  (`lib/registro`). Si la historia pide un sitio que no está o el que encaja descansa, el guion
  inventa uno nuevo (nunca uno casi igual a los que descansan).

### 9.5 Objetos

GLB pequeños o primitivas por código, enganchados a la mano (`agarre`: una o dos manos). V1:
`movil`, `cafe`, `bocadillo`, `pizza`, `balon`, `espada`, `escudo`, `pollo-asado`, `jarra`,
`pergamino`, `maletin`, `paraguas`, `ramo`, `cojin`, `ambientador`, `papel-higienico`, `periodico`,
`mando-tele`, `pesa`, `toalla`, `escoba`, `antorcha`, `libro`, `bolsa-compra`, `trofeo`. El catálogo
dice qué sonido suena al sacarlo (como ahora `movil` o `papel`).

### 9.6 Luces

Presets en código (`luces.json` + `Luz.tsx`): `dia`, `atardecer`, `noche`, `interior-calido`,
`interior-frio`, `fluorescente`, `velas` (medieval). Cada uno: HDRI de Poly Haven (CC0) para el
ambiente, sol direccional con sombra, color de cielo y niebla, exposición y bloom. Las piezas con
luz propia (farolas, ventanas, faros, antorchas) se encienden solas de noche o con velas.

### 9.7 Catálogo y licencias

`assets/3d/catalogo.json` tiene una entrada por archivo de `assets/3d/`:

```json
{ "archivo": "piezas/kenney-city/road-straight.glb", "fuente": "Kenney City Kit (Roads) 1.0",
  "url": "https://kenney.nl/assets/city-kit-roads", "autor": "Kenney", "licencia": "CC0-1.0",
  "modificado": "comprimido con meshopt" }
```

`npm test` falla si un archivo no tiene entrada, si la licencia no es `CC0-1.0` o `propio`, o si un
GLB pasa de 4 MB. Mixamo queda fuera (sus condiciones no permiten redistribuir los archivos sueltos y
el repo es público). Si la biblioteca pasa de unos 300 MB, se mueve a una release `biblioteca-3d`
que se descarga con caché.

### 9.8 Cómo se prepara (solo desarrollo)

1. **Actores**: en Blender 4.5 con MPFB2, crear el humano, ponerle el esqueleto elegido en la fase 0,
   los vestuarios, el pelo y las cejas; guardar el `.blend` en `~/tts-tv-3d-fuentes/actores/`.
   `blender -b <archivo>.blend -P blender/exportar-actor.py -- <id>` exporta el GLB (sin
   animaciones, con todos los vestuarios como mallas separadas con nombre `vestuario:<id>`).
2. **Animaciones**: `blender -b -P blender/exportar-animaciones.py` retargetea los clips de la lista
   (un JSON `id → clip de origen`) al esqueleto común y exporta `animaciones.glb`.
3. **Piezas y objetos**: `node scripts/biblioteca.mjs importar <zip|carpeta> <prefijo>` copia los
   GLB elegidos, los comprime (`gltf-transform optimize --compress meshopt --texture-size 1024`) y
   añade su entrada al catálogo con la licencia que se le diga.
4. **Revisión**: `npm run studio` → galería, y `node scripts/biblioteca.mjs revisar` renderiza
   fotogramas de todo a `salida/revision/`. Lo que se vea mal no entra en el catálogo.

---

## 10. Dirección: planos, cámara y efectos

Valores que la dirección puede elegir (salen de `src/catalogos.json` y se convierten en enums del
schema, como ahora):

- `plano`: `general`, `medio`, `primer-plano`, `detalle` (objeto en la mano), `contrapicado`,
  `picado`, `cenital`, `subjetivo` (desde los ojos de un actor), `seguimiento` (va con el actor que
  se mueve), `camara-set` (una de las cámaras del set, por nombre).
- `movimiento`: `fija`, `acercarse`, `alejarse`, `paneo-izq`, `paneo-der`, `orbita`, `temblor`.
- `efecto`: `golpe-zoom` (zoom brusco con impacto), `congelar` (imagen congelada con viñeta),
  `camara-lenta`, `flash`, `ninguno`.
- `pantalla`: `null` o `{ "donde": "<pantalla del set>", "muestra": "<plano>" }` (el retrovisor).
- `rotulo`: `null` o texto corto en mayúsculas («PASO 1», «ERROR»).
- `sonido`: un id del catálogo de efectos, o `null` (además de los automáticos).

---

## 11. Audio: el narrador

- `voces.json`:

  ```json
  { "narrador": { "name": "Martin Osborne - Mature and Polished", "gender": "M",
                  "accent": "castellano", "profile": "maduro, pulido, serio",
                  "voice_id": "6xftrpatV0jGmFHxDjUv" } }
  ```

  **Comprobar el `voice_id` antes de nada**: sale de un directorio de voces de terceros. En
  ElevenLabs → Voice Library, buscar «Martin Osborne - Mature and Polished», añadirla y copiar su
  ID; `GET /v1/voices/{voice_id}` tiene que devolver ese nombre. Ojo: **no** es la «Martin Osborne
  2» (`Vpv1YgvVd6CHIzOTiTt8`) que usa `tts-tv-ttt`.
- Modelo `eleven_v4` (como ahora). Etiquetas de interpretación permitidas pero escasas: el tono es
  seco. Como mucho una por frase y 4 por vídeo (`[sighs]`, `[whispers]`, `[sarcastic]`, `[curious]`…).
- Una llamada a `with-timestamps` por frase, con `previous_text` y `next_text` (sin cambios en
  `lib/elevenlabs`).
- Tiempos (`lib/tiempos`): `INICIO` 0,15 s, pausa entre frases **0,2 s** (los cortes rápidos lo piden;
  0,35 s tras una frase de una o dos palabras para que el golpe respire), hook de al menos 2 s,
  `MARGEN_FINAL` 1,5 s (no hay «Continuará…»).
- **Duración**: `DURACION_MINIMA = 60`. Con ~2,11 palabras/s y estas pausas, N palabras ≈ N/2,11 +
  7,5 s, así que el guion pide **125-160 palabras** (≈ 67-83 s; `PALABRAS_MIN`/`PALABRAS_MAX` en
  `lib/guion`). En la fase 5 se recalibra con tres guiones reales de este narrador.
- Si el audio no llega a 60 s: encargo `alargar` (añadir 1-3 frases sin cambiar el remate) y otra vez
  el audio de las frases nuevas (la caché de ElevenLabs no repite las demás). Máximo 2 intentos;
  nunca se publica un vídeo de menos de 60 s.
- **Censura** (`lib/censura`): las palabras de `PALABRAS_CENSURADAS` («pito», «pitos»…) se tapan
  solas en el montaje, como en la tele. El narrador las dice, pero ahí la voz se silencia y suena el
  efecto `pitido` (1 kHz, sintetizado, `soloMontaje`: la dirección no lo puede pedir); en pantalla
  (subtítulos, hook y rótulos) salen con asteriscos. El guion las guarda tal cual; el título, el
  caption y los hashtags no deberían llevarlas.

---

## 12. Temas (`temas.md` nuevo)

Mismo mecanismo que ahora: cada `## Nombre` es un tema con texto libre para Claude y una línea
opcional `Opciones:`. El tema se sortea sin repetir el del vídeo anterior. Borrador:

```markdown
## Sin que te pillen
Opciones: famosos no

Guías paso a paso, contadas con la seriedad de un documental, para salir airoso de situaciones
bochornosas: tirarte un pedo en un ascensor sin que te echen la culpa, irte de una reunión antes de
tiempo, comerte el último trozo de pizza, fingir que has leído el correo, dormirte en una
videollamada. Estructura: el problema en una frase, «lo que hace la mayoría» (y por qué es un error),
3-5 pasos cada vez más absurdos y un remate que lo tuerce todo. El protagonista es «tú»
(`protagonista` o `protagonista-mujer`). Hashtags: #humor #consejos #paridas y alguno del tema.

## El error que todos cometemos
Opciones: famosos no

El formato del vídeo del autobús: algo cotidiano que todo el mundo hace «mal» (correr detrás del
autobús, hacer cola en el súper, saludar a alguien que no te saluda a ti) y la manera «correcta»,
explicada como si fuera ciencia, cada vez más ridícula. Hashtags: #humor #errores #paridas.

## Cómo sobreviviría X en Y
Opciones: famosos sí

Alguien fuera de su sitio: un famoso o un personaje tipo en una época o lugar imposible
(Busquets en la Edad Media, un abuelo en una discoteca de Ibiza, un oficinista en una isla desierta,
un influencer en la prehistoria del trabajo: una oficina de 1985). Su forma de ser o su oficio choca
con el mundo nuevo y acaba triunfando o fracasando de forma épica. Hashtags: #humor #quepasariasi
#paridas y los del protagonista.

## Tipos de personas en…
Opciones: famosos no

Una galería de 4-6 tipos reconocibles en un sitio (el gimnasio, una boda, el ascensor, la playa, la
cola del súper), cada uno con su gesto y una frase del narrador que lo clava, y el último tipo es
«tú». Hashtags: #humor #tiposdepersonas #paridas.

## Curiosidades de verdad
Opciones: famosos sí, datos

Datos reales y comprobables, poco conocidos, contados con escenas absurdas (por qué los aviones
suelen ser blancos, cuánto dormían en la Edad Media, qué comían los legionarios romanos). Cada dato
lleva su fuente en `datos` y una segunda revisión lo confirma; ante la duda, fuera. Hashtags:
#curiosidades #sabiasque #aprendeentiktok.

## Qué pasaría si…
Opciones: famosos no

Escenarios imposibles a escala humana: si los lunes no existieran, si tu jefe pudiera leerte la
mente, si los perros pudieran votar en la comunidad de vecinos (los animales solo en la narración:
en escena solo hay personas). Lógica disparatada pero consecuente. Hashtags: #quepasariasi #humor.
```

Opciones nuevas que entiende `lib/temas`: `famosos sí|no` (si el tema admite famosos) y `datos` (el
guion tiene que traer `datos` con fuentes; sección 19.3).

---

## 13. Famosos

Decisión: **solo cuando la gracia lo pida, no en todos los vídeos.**

- Solo en los temas con `famosos sí`. El encargo de cada guion dice si **este** vídeo puede llevar
  famoso: no si el vídeo anterior lo llevaba, ni si ya hay 3 en los 12 últimos (publicados, preparados
  y en cola). Si puede, Claude **decide** si lo usa: solo si la gracia sale de quién es (su oficio, su
  fama, su estilo conocido), no por meter un nombre.
- Como mucho **un famoso por vídeo**. El guion lo apunta en `famosos` (nombre y por qué es gracioso).
- `famosos.md` (que Claude recibe entero) recoge las reglas:
  - Parodia blanca de lo público (su oficio, su fama, su estilo de juego); nada de su vida privada,
    familia, salud, política, religión, sexo, dinero o polémicas.
  - Nada que pueda tomarse como un hecho falso dañino ni como que el famoso dice o apoya algo.
  - Personas vivas o muertas reconocibles por el público general de España o Latinoamérica; nada de
    menores ni de personas no famosas.
  - El personaje 3D es un **actor genérico con algún rasgo de caricatura** (alto y con barba, un
    peinado, un color de ropa), nunca un intento de parecido facial. Ropa sin escudos ni marcas.
  - Su nombre puede salir en la narración y en el caption, no en un rótulo como si fuera una marca.
  - Al final del archivo, una lista libre de famosos vetados (vacía al principio).
- Validación: `famosos` tiene 0 o 1 entradas; si el encargo no lo permitía, el guion se rechaza.

---

## 14. Registro, cola y rotación

- `videos/<id>/guion.json`: cada guion. En la cola lleva `queued` (instante en que se encoló) y no
  está en el registro; al publicarse se añade al registro.
- `videos/registro.json`:

  ```json
  {
    "videos": [
      {
        "id": "2027-01-10-pedo-en-el-ascensor",
        "tema": "sin-que-te-pillen",
        "titulo": "Cómo tirarte un pedo sin que te echen la culpa",
        "premisa": "Guía paso a paso para sobrevivir a un pedo en un ascensor lleno",
        "famosos": [],
        "sets": ["ascensor"],
        "protagonista": "protagonista",
        "created": "2027-01-09",
        "published": { "date": "2027-01-10", "hora": 8, "at": "…", "run": "…", "telegram": true }
      }
    ],
    "avisos": {}
  }
  ```

  `status: "cancelled"` en un guion lo saca de la cola sin borrarlo.
- **Orden**: la cola es FIFO (`queued` más antiguo primero). Las reglas de variedad se aplican al
  **escribir** cada guion (el encargo cuenta registro + preparados + cola como «lo más reciente»):
  - el tema no repite el del último guion;
  - un set usado descansa 4 vídeos (si no queda otro que encaje, el que más tiempo lleve sin usarse);
  - el actor protagonista no repite tres veces seguidas;
  - famosos según la sección 13;
  - ni el título ni la premisa se parecen a los de los 200 últimos (título normalizado igual, o más
    de 60 % de palabras de la premisa en común).
- `pendientes`: release borrador como ahora, con assets `<orden>.<id>.mp4` y `.json`.
- `ESTADO.md` (`resumen.mjs`): una tabla con los publicados (y si llegaron a Telegram), los preparados
  en la release y los que esperan en la cola.

---

## 15. Flujo de producción

1. **Hacer un vídeo (local, sin API)**: `./hacer-video.sh`, en una terminal (decidido el
   2-12-2026: un vídeo cada vez, elegido por ti, en vez de tandas de 3 al día).
   1. Claude Code (`claude -p`, con la suscripción) escribe **3 guiones** de temas distintos (y
      distintos del último vídeo), en paralelo, con el prompt, el schema y las validaciones de
      `scripts/guion.mjs` y las reglas de variedad. De cada uno se enseña un resumen de 4 líneas:
      título, tema, duración estimada y sets; de qué va, remate incluido (campo `resumen` del
      guion); cómo empieza; y quién sale.
   2. Eliges con su número. Puedes añadir cambios en la misma línea («2, que el jefe sea una
      mujer»): Claude Code lo reescribe, ves el resumen nuevo y lo aceptas con Enter o pides más
      cambios. «otros» pide 3 nuevos (de temas que aún no salieron); «salir» lo deja.
   3. El elegido se guarda en `videos/<id>/guion.json` (commit y push). Después, sin preguntar más:
      si pide actores nuevos, se añaden a `actores.json`; si pide un set nuevo, Claude Code lo
      construye (unos minutos más; sus fotogramas quedan en `salida/revision/set-<id>/`) y se
      commitea con sus piezas; voz con ElevenLabs; si se queda corto, Claude Code lo alarga; Claude Code lo dirige
      (`direccion.json`); render con la GPU; subida a `pendientes` y copia en `preparados/`; commit
      y push.
   4. Si algo falla a medias, al volver a ejecutarlo ofrece terminar ese vídeo (o descartarlo).
2. **Sets nuevos (solo local)**. Los crea `./hacer-video.sh` cuando un guion los pide, o tú a mano
   con la skill `set-nuevo` en una sesión de Claude Code: `biblioteca.mjs set nuevo <id>` deja un
   esqueleto; Claude Code coloca piezas (y hace las que falten), marcas y cámaras;
   `biblioteca.mjs set revisar <id>` valida y renderiza los fotogramas, que Claude Code mira con el
   Read; repetir hasta que se vea bien; `set guardar`.
3. **Cola**: un guion elegido espera en `videos/<id>/` (`queued`) hasta que se publica. Los vídeos
   de `pendientes` salen por orden, uno por franja.
4. **Publicar (Actions)**. Igual que ahora: en cada franja, el más antiguo de `pendientes` → artefacto
   → Telegram → registro → `ESTADO.md` → commit → se borra de la release. Aviso por Telegram cuando
   quede menos de un día preparado.
5. **Sin vídeos preparados**: Actions no genera nada (ni guion, ni voz, ni render). Avisa por
   Telegram, una vez por franja, y la franja se queda sin vídeo. Decidido el 2-12-2026 para no
   gastar API: todos los vídeos se hacen en local.

---

## 16. Configuración

| Variable | En GitHub | Qué es |
|---|---|---|
| `ELEVENLABS_API_KEY` | Solo local | Voces (y, una vez, efectos de sonido: permiso `sound_generation`) |
| `ELEVENLABS_MODEL_ID` | Solo local | `eleven_v4` por defecto |
| `HORAS_GENERACION` | Variable | `8,12,16` |
| `ZONA_HORARIA` | Variable | `Europe/Madrid` |
| `TELEGRAM_BOT_TOKEN` | Secret | El mismo bot de `tts-tv-ttt` |
| `TELEGRAM_CHAT_ID` | Secret | El mismo chat de `tts-tv-ttt` |
| `CALIDAD_RENDER` | Solo local | `alta` sin ponerlo; `rapida` para pruebas |
| `REMOTION_GL` | Solo local | Opcional; en el Mac, `angle` sin ponerlo |

Las voces van en `voces.json` y las reglas de famosos en `famosos.md`, no en variables.
`npm run github:sync` sube a GitHub solo lo que usa el workflow: Telegram y el horario. La API de
Claude no se usa en ningún sitio (en local, Claude Code con la suscripción).

---

## 17. Workflow (`.github/workflows/diario.yml`)

Dos jobs: `comprobar` (¿toca por la hora?) y `publicar` (el más antiguo de `pendientes` →
artefacto → Telegram → registro → `ESTADO.md` → commit → se borra de la release). No hay job de
render ni secrets de la API de Claude o de ElevenLabs. Tampoco cron de GitHub: lo lanza un cronjob
de [cron-job.org](https://cron-job.org):

- URL: `POST https://api.github.com/repos/ferzamo/tts-tv-3d/actions/workflows/diario.yml/dispatches`
- Horario: `5 8,12,16 * * *` en la zona Europe/Madrid del propio cronjob (o `5,35 8,12,16 * * *`
  como red de seguridad: una llamada con la franja ya hecha no hace nada).
- Cabeceras: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json` y
  `Content-Type: application/json`. Cuerpo: `{"ref":"main","inputs":{"modo":"programado"}}`.
- Token de grano fino con acceso a este repo y el permiso **Actions: Read and write**. GitHub
  responde `204`; un `401` es que el token ha caducado.
- Lanzado a mano (`modo: manual`) publica el siguiente preparado sin mirar la hora.

---

## 18. Música y efectos

- **Música**: el catálogo actual (CC0, `assets/musica/`). Para este formato encajan sobre todo
  `slice-of-life`, `city-sunshine`, `inspiration` (cotidiano), `satin-danger`,
  `patron-saint-of-heists`, `asking-questions`, `mysterious-lights` (planes y sigilo),
  `the-celebrated-minuet`, `martini-sunset` (elegancia, castillos), `driving-concern` (huidas),
  `the-drama`, `emotional-blockbuster-2`, `evil-incoming` (épica de broma) y `cumbish` (fiesta).
  Añadir 8-10 pistas de comedia de la copia de FreePD en archive.org (CC0, de donde salieron las
  actuales) con `node scripts/musica.mjs <archivo.mp3> <id>` y ambiente nuevo `comedia`.
- **Efectos**: catálogo nuevo, generado una vez con `scripts/efectos.mjs` (ElevenLabs Sound Effects,
  prompts en inglés). Además de los cuatro que se copian del catálogo actual (`impacto`, `barrido`, `destello`, `movil`):

  | id | prompt (inglés) |
  |---|---|
  | `pedo-corto` | Short comedic cartoon fart sound, quick and dry |
  | `pedo-largo` | Long squeaky comedic cartoon fart, wobbling pitch |
  | `disco-rayado` | Record scratch stop, vinyl scratch, comedic interruption |
  | `bonk` | Cartoon bonk, hollow comedic hit on the head |
  | `pop` | Short soft pop, bubble popping |
  | `idea` | Light magical ding, idea lightbulb chime |
  | `grillos` | Crickets chirping at night, awkward silence |
  | `ooh-multitud` | Small crowd going "ooooh" in surprise |
  | `abucheo` | Small crowd booing |
  | `aplauso` | Short polite applause, small audience |
  | `ascensor-ding` | Elevator arrival ding |
  | `puertas-ascensor` | Elevator doors sliding closed |
  | `motor-autobus` | City bus engine idling then pulling away |
  | `claxon` | Short car horn honk |
  | `pasos-corriendo` | Fast footsteps running on pavement |
  | `espadas` | Two metal swords clashing |
  | `trompeta-medieval` | Medieval fanfare trumpet, short royal announcement |
  | `tic-tac` | Clock ticking, tense |
  | `caida` | Person falling on the floor, comedic thud |
  | `ronquido` | Single loud comedic snore |

  Automáticos en la plantilla: `impacto` en el hook y los golpes de zoom, `barrido` en los cambios de
  set, el sonido del objeto que se saca, `caida` en `caerse`/`tropezar`. El resto los pide la
  dirección (`sonido`). Con las reglas de ahora para no saturar (0,6 s entre efectos, 3 s entre
  golpes fuertes).

---

## 19. Guion

### 19.1 Formato (`videos/<id>/guion.json`)

```json
{
  "id": "2027-01-10-pedo-en-el-ascensor",
  "tema": "sin-que-te-pillen",
  "titulo": "Cómo tirarte un pedo sin que te echen la culpa",
  "premisa": "Guía paso a paso, muy seria, para sobrevivir a un pedo en un ascensor lleno",
  "famosos": [],
  "datos": [],
  "hook": "Si te tiras un pedo en un ascensor, tienes cuatro segundos.",
  "caption": "Guárdalo: algún día te salvará la vida 🙏 #humor #consejos #paridas #ascensor",
  "musica": "patron-saint-of-heists",
  "reparto": [
    { "id": "tu", "nombre": null, "actor": "protagonista", "vestuario": "oficina",
      "colores": { "arriba": "#dfe7f2", "abajo": "#2b2f3a" }, "accesorios": [] },
    { "id": "senora", "nombre": "la señora del perfume", "actor": "abuela", "vestuario": "traje",
      "colores": { "arriba": "#7a1f3d", "abajo": "#3b1020" }, "accesorios": ["gafas"] }
  ],
  "sets": ["ascensor"],
  "frases": [
    { "texto": "La mayoría se queda quieta, mirando al techo.", "set": "ascensor",
      "luz": "fluorescente", "queSeVe": "Tú, rígido, mirando al techo. Los demás te miran de reojo." }
  ]
}
```

- `hook`: la primera frase que se oye y la que sale en grande en pantalla (≤ 12 palabras).
- `frases`: lo que dice el narrador después del hook, en orden. Una frase = una idea = un plano (o
  dos). Entre 3 y 16 palabras cada una; 20-32 frases por vídeo.
- `queSeVe`: qué se ve en esa frase, en palabras, usando solo actores del reparto, el set de la
  frase, objetos y acciones que existen en el catálogo. Lo convierte en valores concretos la dirección.
- `reparto`: 1-5 personajes. `nombre` es cómo los llama el narrador («la señora del perfume»), o
  `null` para «tú». `actor`: uno del catálogo o de `actoresNuevos`.
- `actoresNuevos` (0-3, casi siempre vacío): personajes que no puede hacer ningún actor del
  catálogo, con todos sus parámetros (sección 9). Al crearlos se quitan del guion.
- `setsNuevos` (0-1): `{ id, descripcion, interior, luces, sitios: [{ id, descripcion, sentado }] }`,
  un sitio que la historia necesita y no está en el catálogo. Los sitios (3-8) serán sus marcas. Al
  construirlo se quita del guion.
- `sets`: 1-3, del catálogo o de `setsNuevos`.
- `famosos`: 0 o 1 entradas `{ "nombre", "porQue" }` (sección 13).
- `datos`: solo en temas con `datos`: `{ "afirmacion", "fuente" }` por cada dato real que se cuenta.

### 19.2 Reglas del prompt

`promptSistema` en `scripts/guion.mjs` (el mismo para la API y para Claude Code). Borrador:

```
Escribes guiones de vídeos verticales de humor para TikTok, de más de un minuto, animados en 3D y
contados por un solo narrador en off: un hombre maduro de voz pulida que cuenta disparates con la
seriedad de un documental. Ningún personaje habla: todo lo dice el narrador.

Estructura:
- Hook: una frase que se entienda en 2 segundos y obligue a quedarse («Si te tiras un pedo en un
  ascensor, tienes cuatro segundos.»).
- Planteamiento: lo que hace la mayoría, o la situación, en 2-4 frases.
- Desarrollo: pasos, tipos o escenas que van subiendo de absurdo. Frases cortas, ritmo de corte cada
  2-3 segundos. Alterna frases largas con golpes secos de una o dos palabras («Error.»).
- Remate: un giro final que lo tuerce todo y cierra el vídeo. Sin moraleja.

Tono: seco, serio, preciso, como si fuera ciencia. Nunca explica el chiste. Frases citables.
Español neutro que se entienda igual en España y Latinoamérica; nada de modismos de un solo país.
Etiquetas de voz: como mucho 4 en todo el vídeo y nunca más de una por frase.

Cada frase tiene que poder rodarse con lo que hay: los actores, vestuarios, objetos, sets y acciones
del catálogo de abajo. Escribe en queSeVe acciones físicas visibles (correr, caerse, olfatear,
señalar, huir), no pensamientos. Cada 2-3 frases, algo se mueve o cambia de plano.

Prohibido: preguntas o llamadas al espectador («comenta», «sígueme», «¿y tú?»); menores; sexo;
violencia gráfica; drogas y alcohol; burlas a colectivos; marcas reales; política. Humor blanco o
pícaro: los pedos y el ridículo, sí.

[Si el tema tiene datos] Solo datos reales, conocidos y comprobables; cada uno en `datos` con su
fuente. Si no estás seguro de un dato, no lo uses.

[Famosos] Este vídeo {puede | no puede} llevar un famoso. Si puede, úsalo solo si la gracia sale de
quién es; si no, no lo metas. Reglas: famosos.md.

Lo que ya se ha contado (no repitas título, premisa ni chiste principal): …
Entre {PALABRAS_MIN} y {PALABRAS_MAX} palabras contando el hook (sin contar etiquetas).
```

### 19.3 Validaciones en código (`lib/validar`)

- Palabras dentro del rango; hook ≤ 12 palabras; cada frase entre 3 y 16 palabras.
- Etiquetas: válidas (`ETIQUETA_VALIDA`), ≤ 1 por frase y ≤ 4 en total.
- Ids que existen: tema, música, actores, vestuarios de cada actor, accesorios compatibles (nada de
  casco con melena), sets (en descanso solo si no hay otro), luces del set. Lo nuevo cuenta como
  existente si es válido: ids que no están en el catálogo, pelo y barba del género del cuerpo,
  parámetros dentro de sus límites, solo adultos, 3-8 sitios, y que se use en el guion.
- Cada frase usa un set del guion.
- Famosos: 0-1 y solo si el encargo lo permitía. `datos` obligatorio y no vacío en temas con `datos`.
- Palabras prohibidas en el texto y el caption: «comenta», «sígueme», «dale like», «suscríbete»…
- Título y premisa no repetidos (sección 14).
- Si falla, se le devuelven los problemas a Claude (máximo 2 reintentos), como ahora.

### 19.4 Ejemplo completo (159 palabras, ≈ 83 s)

| # | Texto | Qué se ve |
|---|---|---|
| hook | Si te tiras un pedo en un ascensor, tienes cuatro segundos. | Tú, quieto, mirando al frente; las puertas se cierran detrás de la señora |
| 1 | La mayoría se queda quieta, mirando al techo. | Tú, rígido, mirando al techo |
| 2 | Error. | Primer plano, golpe de zoom |
| 3 | Quien no se mueve, es culpable. | Los otros tres giran la cabeza hacia ti a la vez |
| 4 | Paso uno: arruga la nariz antes que nadie. | Tú olfateas exageradamente |
| 5 | El primero que lo huele nunca es sospechoso. | La señora te mira y asiente, aprobando |
| 6 | Paso dos: busca un culpable. | Tú miras a izquierda y derecha |
| 7 | El becario es perfecto. | El joven, con auriculares, bailando solo |
| 8 | Despistado y con auriculares: no se va a defender. | Primer plano del becario, ajeno |
| 9 | Míralo fijamente y niega con la cabeza, despacio. | Tú niegas con la cabeza mirándolo |
| 10 | Paso tres: di en voz alta que hoy había lentejas en el comedor. | Plano medio de ti, muy serio |
| 11 | Ahora todos sospechan del comedor, no de ti. | Todos asienten, pensativos |
| 12 | Paso cuatro, el más importante. | Acercamiento lento a tu cara |
| 13 | Cuando se abran las puertas, no salgas el primero. | Las puertas se abren; tú no te mueves |
| 14 | Salir el primero es una confesión. | Congelado, viñeta |
| 15 | Deja pasar a todos con una sonrisa educada. | Tú haces el gesto de «usted primero» |
| 16 | Si alguien te mira raro, abanica el aire: qué barbaridad. | Tú abanicando el aire |
| 17 | Con esto, nadie podrá demostrar nada. | Plano general, todos salen |
| 18 | Bueno. Casi nadie. | Corte seco |
| 19 | Porque el ascensor tiene cámara. | Vista cenital en blanco y negro, como de cámara de seguridad |
| 20 | Y el de seguridad lo ha visto todo. | El guardia, con un bocadillo, mirando el monitor (pantalla con el ascensor) |
| 21 | Y ya lo ha mandado al grupo de la oficina. | Primer plano del guardia, sonríe con el móvil en la mano |

Otro ejemplo, solo la premisa: **«Cómo sobreviviría Busquets en la Edad Media»** (tema «Cómo
sobreviviría X en Y», con famoso). Un mediocentro que nunca pierde un balón aparece en una plaza
medieval: convierte una batalla en un rondo, nadie consigue quitarle la pelota, el ejército enemigo
se rinde de puro mareo y el rey lo nombra caballero del pase corto. Remate: la guerra acaba en empate
porque nadie se atrevió a chutar. Actor `alto-barba`, vestuarios `futbolista` y luego `noble` con `peto`, sets
`plaza-medieval` y `salon-castillo`, luz `atardecer` y `velas`. Busquets no dice nada: lo cuenta el
narrador.

---

## 20. Dirección (encargo después del audio)

Como ahora: una llamada aparte por vídeo, con el guion ya escrito y la duración real de cada frase.
Schema plano, una entrada por frase:

```json
{ "frase": 2, "plano": "primer-plano", "sujeto": "tu", "movimiento": "fija",
  "actores": [
    { "id": "tu", "marca": "centro", "animacion": "quieto-nervioso", "destino": null,
      "miraA": "camara", "objeto": null },
    { "id": "senora", "marca": "puerta", "animacion": "olfatear", "destino": null,
      "miraA": "tu", "objeto": null }
  ],
  "pantalla": null, "efecto": "golpe-zoom", "sonido": "disco-rayado", "rotulo": "ERROR",
  "segundoPlano": null }
```

- `marca` y `destino`: marcas del set de esa frase (se valida en código: el enum dependería del set).
- `destino`: solo con animaciones que avanzan; la plantilla calcula si llega en la duración de la
  frase y, si no, acelera el clip hasta 1,3× o recorta el recorrido.
- `segundoPlano`: `null` o `{ "desdePalabra": n, …los mismos campos de plano }` para partir una frase
  larga.
- Validación: animación compatible con lo que lleva (manos libres si lleva objeto; `conducir` solo en
  una marca con volante), actores del reparto, un `sujeto` visible en el plano, nunca dos planos
  iguales seguidos. Si la dirección falla del todo, el vídeo sale con el montaje automático (8.4).

---

## 21. Fases

Cada fase acaba con algo que se puede ver y con `npm test` en verde. Al acabar cada una: commit,
push y actualizar el README con lo construido.

### Fase 0. Prueba técnica (antes de crear el repo de verdad)

Objetivo: saber si three.js en Remotion da la calidad de la referencia, cuánto tarda en el Mac Intel
y en Actions, y cómo se retargetean las animaciones. En una carpeta de prueba (puede ser ya el repo
nuevo, en una rama `prueba-3d`).

1. Instalar Blender 4.5 LTS y MPFB2. Crear el `protagonista` (calvo, camiseta blanca, vaqueros).
2. Descargar UAL 1 (glTF), Kenney City Kit (Roads + Commercial), un HDRI de cielo de Poly Haven (1k).
3. **Retargeting**: probar en este orden y quedarse con el primero que no deje los pies patinando
   ni los brazos retorcidos en `correr`, `estirarse` y `quieto`:
   1. Esqueleto de MPFB compatible con el de UAL (si los nombres y la pose de reposo coinciden o se
      mapean con una tabla): las animaciones se aplican directamente.
   2. Retargeting en three.js al cargar (`SkeletonUtils.retargetClip` con una tabla de huesos), y
      después horneado a un GLB para no hacerlo en cada render.
   3. Retargeting en Blender con un addon gratuito y horneado a la malla del actor.
   Apuntar el método elegido en el README.
4. Escena de 15 s en Remotion: la calle con piezas de Kenney y un autobús de cajas, el protagonista
   corriendo, parado y estirándose, 6 cortes de cámara (general, primer plano, contrapicado,
   seguimiento, retrovisor con `Pantalla`, cenital), luz `dia` → `atardecer` → `noche` con bloom,
   subtítulos con tiempos simulados.
5. Medir y apuntar:

   | Medida | Mac Intel (`angle`) | Linux/Actions (`swangle`) |
   |---|---|---|
   | s por fotograma a 1080×1920, perfil `alta` | | |
   | s por fotograma con perfil `rapida` | | |
   | Concurrencia que va mejor (1, 2, 4) | | |
   | Memoria máxima | | |
   | Mismo fotograma en dos renders: ¿idéntico? | | |

   Para Actions: un workflow `prueba-3d.yml` con `workflow_dispatch` que renderice la escena y suba
   el mp4 como artefacto.
6. **Seguir si**: en el Mac, un vídeo de 60 s se renderiza en ≤ 15 min; en Actions, en ≤ 90 min (o
   cabe partido en trozos); sin parpadeos; y el resultado se parece a la referencia. **Si no**, plan B
   (sección 3).

### Fase 1. Repo y esqueleto

- Crear el repo (sección 5), copiar lo de la sección 6, adaptar rutas, config, registro, cola,
  pendientes, publicar, marcar-publicada, toca-hoy y resumen a vídeos sueltos.
- Secrets y variables (`npm run github:sync`), chat de Telegram nuevo, cronjob de cron-job.org.
- `voces.json` con el narrador comprobado (sección 11).
- **Hecho cuando**: un mp4 cualquiera subido a mano a `pendientes` (con su JSON) se publica en su
  franja, llega a Telegram y queda en el registro y en `ESTADO.md`.

### Fase 2. Biblioteca mínima

- 8 actores (los 6 primeros de 9.1 y dos más) con `casual`, `oficina`, `futbolista` y `tunica`;
  40 animaciones; 6 sets (`calle-parada-autobus`, `interior-autobus`, `oficina`, `ascensor`,
  `salon-casa`, `plaza-medieval`); 15 objetos; las 7 luces.
- `scripts/biblioteca.mjs` (importar, revisar, sets), scripts de `blender/`, catálogos, galería.
- **Hecho cuando**: la galería se ve bien entera y el test de licencias y tamaños pasa.

### Fase 3. Plantilla 3D

- `Video3D`, `Set`, `Actor`, `Camara`, `Pantalla`, `Luz`, `Postpro`, `Paseantes`, subtítulos,
  rótulos, sonidos, montaje automático y perfiles de calidad.
- **Hecho cuando**: el guion del ejemplo 19.4, con dirección escrita a mano y tiempos simulados, da
  un vídeo de más de 60 s con buena pinta en `alta` y en `rapida`.

### Fase 4. Guion

- `temas.md`, `famosos.md`, `scripts/guion.mjs` (prompt), schemas desde los catálogos y
  validaciones. Los guiones los escribe Claude Code desde `./hacer-video.sh`.
- **Hecho cuando**: 5 guiones de temas distintos en la cola, que validan, y uno de ellos con famoso.

### Fase 5. Audio y dirección

- Audio por frase con el narrador, tiempos, encargo de dirección y de alargar, `props.mjs`.
- Recalibrar `PALABRAS_MIN`/`PALABRAS_MAX` con 3 guiones reales.
- **Hecho cuando**: un guion de la cola se convierte en un vídeo completo en local, de más de 60 s.

### Fase 6. Preparar en local

- `./hacer-video.sh` (sustituye a `preparar.mjs`, `preparar-todo.sh` y `cola.mjs`): 3 guiones
  propuestos, eliges uno, voz, dirección, render, subida a `pendientes` y copia en `preparados/`.
- **Hecho cuando**: un vídeo elegido así llega a `pendientes` y el workflow lo publica.

### Fase 7. Respaldo en Actions (descartada)

- Descartada el 2-12-2026: Actions solo publica lo preparado en local y, si no queda nada, avisa.
  `diario.mjs`, el job `generar` y el código que llamaba a la API se quitaron.

### Fase 8. Crecer y pulir (continuo)

- Skill `set-nuevo` y los 12 sets, los 12 actores, las 60 animaciones, los 25 objetos.
- Música de comedia, efectos nuevos.
- Expresiones faciales con shape keys (sorpresa, asco, sonrisa) para los primeros planos.
- Medir qué temas funcionan mejor en TikTok y ajustar `temas.md`.

---

## 22. Tests

Copiados (sección 6) y nuevos:

- `catalogo3d`: cada archivo con entrada y licencia `CC0-1.0`/`propio`; tamaños máximos; cada
  vestuario y accesorio de `actores.json` existe en su GLB (leyendo el JSON del GLB, sin WebGL).
- `sets`: piezas que existen, marcas sobre el suelo, cámaras con un objetivo, luces válidas.
- `guion`: validaciones de 19.3 con guiones buenos y malos.
- `direccion`: validaciones de la sección 20.
- `registro` y `cola`: FIFO, descansos de sets, tema que no repite, famosos (1 de cada 4, nunca dos
  seguidos), parecido de títulos y premisas.
- `pendientes`, `publicar`, `toca-hoy`: con los nombres nuevos.
- `tiempos`: pausas nuevas y duración estimada.
- `npm run test:render` (aparte, necesita Chrome): renderiza dos veces dos fotogramas fijos de una
  escena de prueba y comprueba que salen iguales.

---

## 23. Skills (`.claude/skills/`)

Los guiones y los vídeos ya no van por skills: los hace `./hacer-video.sh` (sección 15).

- `set-nuevo`: crear un set con piezas del catálogo (y piezas nuevas sencillas por código si
  faltan), revisar sus fotogramas y guardarlo. La usa también `./hacer-video.sh`, con `claude -p`,
  cuando un guion pide un set nuevo.

---

## 24. Costes

Todo se hace en local; Actions solo publica (gratis: el repo es público).

| | Coste |
|---|---|
| Guion y dirección | 0 (Claude Code con la suscripción; nada de API) |
| Narración | ElevenLabs: ~1.000 caracteres por vídeo, ~90.000 al mes (compartido con `tts-tv-ttt`) |
| Render | GPU del Mac |
| Biblioteca 3D | 0 (CC0), salvo UAL Pro si hace falta (~10 $, una vez) |
| Efectos de sonido | ElevenLabs, una vez |

---

## 25. Riesgos

| Riesgo | Qué hacer |
|---|---|
| Se acaban los vídeos preparados | Actions avisa al quedar menos de un día y en cada franja sin vídeo; `./hacer-video.sh` |
| Mac Intel lento con 3D | Fase 0 lo mide. Menos sombras, sin profundidad de campo, concurrencia ajustada; `hacer-video.sh` usa `caffeinate` |
| Blender 5 no funciona en Intel | Usar Blender 4.5 LTS (soporte hasta julio de 2027). Solo se usa para preparar la biblioteca |
| Retargeting con artefactos | Se prueba en la fase 0 con tres métodos; las animaciones malas no entran al catálogo |
| Personajes «raros» | Caras neutras como la referencia, cortes rápidos, planos variados |
| Parpadeos o fotogramas distintos | Reglas de 8.2 y `test:render` |
| Licencias | Solo CC0 o propio, comprobado por test |
| Famosos | Reglas de la sección 13, máximo 1 de cada 4, lista de vetados |
| Datos falsos en curiosidades | `datos` con fuente obligatoria y segunda revisión; ante la duda, fuera |
| Poca variedad con pocos sets | Rotación, luces, vestuarios y colores; un set nuevo cada 2-3 guiones |
| Peso del repo | GLB comprimidos, tope por archivo; release `biblioteca-3d` si pasa de ~300 MB |
| Créditos de ElevenLabs | Los dos repos gastan del mismo plan: vigilarlo y subir de plan si hace falta |
| El `voice_id` del narrador no es el bueno | Comprobarlo en la fase 1 (sección 11) |
