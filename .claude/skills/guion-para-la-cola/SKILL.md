---
name: guion-para-la-cola
description: Escribir en local, sin la API de Claude, un guion nuevo para un vídeo 3D de tts-tv-3d (narrador en off, actores, sets y planos del catálogo) y dejarlo en la cola para que se prepare y publique. Úsalo cuando pidan generar, escribir o encolar guiones o vídeos nuevos, ideas para vídeos, o "que la cola se acaba".
---

# Guion para la cola

El guion lo escribes tú (Claude Code) en lugar de la API: mismo prompt, mismo schema y mismas
validaciones (`scripts/guion.mjs`). El proceso está en el README, sección 15, punto 1. Resumen:

1. `git pull --rebase` (el bot de Actions commitea el registro en cada publicación).
2. `node --env-file=.env scripts/cola.mjs encargo [--tema <id>]`. Lee **entero**
   `salida/encargo/prompt.md`: es exactamente lo que recibiría la API (tema, si puede llevar famoso,
   sets disponibles y los que descansan, catálogo de actores, vestuarios, accesorios, objetos,
   animaciones y música, y lo ya publicado). Si el usuario pidió un tema, pásalo con `--tema` (ids en
   `temas.md`); así no cuenta la regla de no repetir el tema anterior.
3. Escribe `salida/encargo/guion.json` cumpliendo `salida/encargo/schema.json`:
   - Apunta a la parte alta del rango de palabras: si el audio no llega a 60 s, habrá que alargarlo al
     preparar el vídeo (un encargo más).
   - Cada frase tiene que poder rodarse con lo que hay. En `queSeVe`, acciones físicas visibles con
     animaciones del catálogo (no pensamientos), y un set y una luz que ese set tenga.
   - El remate es lo más importante: un giro que lo tuerce todo, sin moraleja ni preguntas al espectador.
4. `node scripts/cola.mjs guion`. Corrige hasta que valide; enseña palabras, duración estimada,
   reparto y sets.
5. Si al guion le vendría muy bien un set que no existe, crea el set antes con la skill `set-nuevo`,
   vuelve a pedir el encargo (para que el set esté en el catálogo) y adapta el guion. Si no, usa los
   del catálogo. Sin intervención (`./preparar-todo.sh`) nunca se crean sets.
6. `node scripts/cola.mjs guardar`: lo encola en `videos/<id>/guion.json` (vuelve a validar con el
   registro y la cola de ahora).
7. Commit de `videos/` (y `assets/` si creaste un set), `git pull --rebase` y push a main
   (autorizado en este repo).

Para varios guiones, uno detrás de otro: cada encargo tiene en cuenta los que ya están en la cola
(temas, sets en descanso, protagonista y famosos). `node scripts/cola.mjs` enseña lo publicado
últimamente y la cola; `node scripts/cola.mjs cancelar <id>` saca uno sin borrarlo.
