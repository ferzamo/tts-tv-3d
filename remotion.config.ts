// Configuración de `remotion studio` / `remotion render` (CLI).
// El render del día a día usa la API de Node en scripts/render.mjs, que repite estas opciones.
import { Config } from "@remotion/cli/config";

// salida/ contiene audio/*.mp3 y props.json (datos del último vídeo preparado).
Config.setPublicDir("salida");
Config.setVideoImageFormat("jpeg");
Config.setCodec("h264");
