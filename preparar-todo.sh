#!/bin/sh
# Prepara de principio a fin, sin intervención, los vídeos de los próximos N días (3 al día) y los
# deja en la release "pendientes" de GitHub: el workflow los manda por Telegram cada uno en su franja.
#
# Sin la API de Claude: lo que harías en una sesión de Claude Code lo hace Claude Code sin interfaz
# (`claude -p`), con tu suscripción. Solo se paga ElevenLabs.
#
# - Coge los guiones de la cola, por orden. Si la cola se acaba, Claude Code escribe guiones nuevos
#   (skill guion-para-la-cola, solo con los sets del catálogo), que se encolan y se suben.
# - Claude Code alarga (si hace falta) y dirige cada vídeo (los mismos encargos que
#   `npm run preparar`), ElevenLabs pone la voz, se renderiza con la GPU del Mac y cada vídeo se
#   sube en cuanto está.
# - Cuenta los que ya hay preparados: con 3 días y 4 ya en GitHub, prepara 5. Si se corta,
#   volver a lanzarlo sigue desde ahí. Hace solo los commits y los push (rama principal).
#
# Uso: ./preparar-todo.sh 3        Ver la sección 15 del README.
set -e
cd "$(dirname "$0")"

if [ -z "$1" ]; then
  echo "Uso: ./preparar-todo.sh <días>   (p. ej. 3: deja preparados los vídeos de 3 días, 3 al día)"
  exit 1
fi

# Que el Mac no se duerma a mitad de un render.
if command -v caffeinate >/dev/null 2>&1; then
  exec caffeinate -i node --env-file=.env scripts/preparar.mjs todo "$1"
fi
exec node --env-file=.env scripts/preparar.mjs todo "$1"
