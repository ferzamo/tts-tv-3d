---
name: preparar-videos
description: Preparar en local, sin la API de Claude, los próximos vídeos 3D de tts-tv-3d (audio, dirección, render con la GPU) y subirlos a la release "pendientes" de GitHub para que el workflow solo los publique en su franja. Úsalo cuando pidan preparar, renderizar o adelantar vídeos, "los vídeos de los próximos días" o "que no quedan vídeos preparados".
---

# Preparar vídeos en local

Lo que la API haría en cada vídeo (la dirección y, si un guion se queda corto, alargarlo) lo haces tú
(Claude Code) respondiendo encargos: mismo prompt, mismo schema y mismas validaciones. Solo se paga
ElevenLabs. El proceso está en el README, sección 15, punto 3. Resumen:

1. `git pull --rebase` (el bot de Actions commitea el registro en cada publicación; `plan` lo exige).
2. `npm run preparar` enseña cuántos hay ya preparados en GitHub (y para cuántos días dan) y cuántos
   guiones quedan en la cola sin preparar. Si piden "N días", son N × 3 vídeos (3 franjas al día).
3. `npm run preparar -- plan N`: coge los N siguientes de la cola, genera el audio y deja los encargos
   en `salida/preparar/<orden>-<tipo>/`. Si avisa de que la cola se acaba, ofrece escribir más con la
   skill `guion-para-la-cola`.
4. Para cada encargo, lee **entero** su `prompt.md` (es exactamente lo que recibiría la API) y escribe
   `respuesta.json` en la misma carpeta cumpliendo `schema.json`:
   - `direccion`: un plano por frase (el hook es la frase 0), en orden. Varía los planos (nunca dos
     iguales seguidos), usa las marcas y cámaras del set, 2-4 reacciones de los que escuchan, un
     `segundoPlano` cuando la frase es larga y el remate en primer plano o con un efecto.
   - `alargar`: el guion completo, con más frases en el desarrollo, sin tocar hook, remate, título
     ni reparto.
5. `npm run preparar -- seguir`. Si una respuesta no pasa la validación, los problemas quedan en
   `errores.md` de su carpeta: corrige `respuesta.json` y repite. Un alargado genera después el
   encargo de dirección de ese vídeo. Cuando no falta ninguno, renderiza y sube los vídeos en orden:
   tarda varios minutos por vídeo, así que lánzalo en segundo plano y espera a que acabe.
6. Commit de `videos/` ("Vídeos preparados en local: …"), `git pull --rebase` y push a main
   (autorizado en este repo): la dirección queda en `videos/<id>/direccion.json`.

Antes de subir conviene mirar algún fotograma: `npm run render -- --planos` saca uno por frase del
último vídeo preparado (`salida/props.json`) en `salida/revision/`.

Si piden hacerlo todo de una vez o sin intervención (también escribir guiones si la cola se acaba),
es `./preparar-todo.sh <días>`: lo mismo, con Claude Code sin interfaz (`claude -p`, de la
suscripción, sin API) respondiendo los encargos y escribiendo los guiones, y con los commits y los
push. Tarda bastante por vídeo: lo lanza el usuario (`! ./preparar-todo.sh 3`) o va en segundo plano.

Los vídeos subidos quedan copiados en `preparados/` por si se quieren ver antes de que salgan.
Si algo se tuerce a medias, `npm run preparar -- seguir` retoma donde se quedó (lo subido no se
repite); `npm run preparar -- descartar` olvida el plan.
