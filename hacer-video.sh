#!/bin/sh
# Hace un vídeo de principio a fin, en local: Claude Code te propone 3 guiones (un resumen de cada
# uno), eliges uno (y pides cambios si quieres) y se genera la voz, se dirige, se renderiza con la
# GPU del Mac y se sube a la release "pendientes", que el workflow publica en su franja.
#
# Sin la API de Claude: lo hace Claude Code sin interfaz (`claude -p`), con tu suscripción. Solo se
# paga ElevenLabs. Hace los commits y los push. Ver la sección 15 del README.
#
# Uso: ./hacer-video.sh        (en una terminal: te pregunta qué guion hacer)
set -e
cd "$(dirname "$0")"

# Que el Mac no se duerma a mitad del render.
if command -v caffeinate >/dev/null 2>&1; then
  exec caffeinate -i node --env-file=.env scripts/hacer-video.mjs
fi
exec node --env-file=.env scripts/hacer-video.mjs
