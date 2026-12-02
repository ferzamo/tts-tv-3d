// Telegram: cada vídeo nuevo te llega a un chat con su descripción para TikTok. El chat es la
// cola: los vídeos llegan en orden y se suben a TikTok a mano, del más antiguo al más nuevo.
//
//   npm run telegram:configurar        una vez, después de crear el bot con @BotFather, poner
//                                      TELEGRAM_BOT_TOKEN en .env y escribirle un mensaje al bot:
//                                      guarda TELEGRAM_CHAT_ID en .env y manda un mensaje de prueba.
//   node scripts/telegram.mjs enviar   (lo usa el workflow) manda salida/video.mp4 con su descripción.
//                                      Sin TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID no hace nada.
import fs from "node:fs/promises";
import path from "node:path";
import { escribirJSON, esperar, leerJSON } from "./lib/archivos.mjs";
import { exigir } from "./lib/config.mjs";
import { DESCRIPCION, ENVIO_TELEGRAM, ESTADO, RAIZ, VIDEO, esPrincipal, rutaGuion } from "./lib/rutas.mjs";
import { MAX_BYTES, cabecera, copiable, enviarTexto, enviarVideo, llamar, pieVideo } from "./lib/telegram.mjs";
import { slug } from "./lib/validar.mjs";

/** Pone `NOMBRE=valor` en el texto de un .env: cambia la línea si existe y si no la añade al final. */
export const ponerVariable = (texto, nombre, valor) => {
  const linea = `${nombre}=${valor}`;
  const re = new RegExp(`^${nombre}=.*$`, "m");
  return re.test(texto) ? texto.replace(re, linea) : `${texto.replace(/\n*$/, "\n")}${linea}\n`;
};

const configurar = async () => {
  const token = exigir("TELEGRAM_BOT_TOKEN");
  const bot = await llamar(token, "getMe");
  console.log(`Bot: @${bot.username}`);
  const updates = await llamar(token, "getUpdates", { allowed_updates: ["message"] });
  const chat = updates.map((u) => u.message?.chat).filter((c) => c?.type === "private").at(-1);
  if (!chat) {
    console.error(`El bot todavía no tiene ningún mensaje tuyo. Abre @${bot.username} en Telegram, pulsa Iniciar (o escríbele "hola") y vuelve a ejecutar esto.`);
    process.exit(1);
  }
  const rutaEnv = path.join(RAIZ, ".env");
  await fs.writeFile(rutaEnv, ponerVariable(await fs.readFile(rutaEnv, "utf8"), "TELEGRAM_CHAT_ID", chat.id));
  await enviarTexto(
    token,
    chat.id,
    `Listo, ${chat.first_name ?? "hola"} 👋\nAquí te llegará cada vídeo nuevo, en orden: súbelos a TikTok del más antiguo al más nuevo.\nToca la descripción para copiarla.`,
  );
  console.log(`Chat de ${chat.first_name ?? chat.id} guardado en .env (TELEGRAM_CHAT_ID). Te he mandado un mensaje de prueba.`);
  console.log("Ahora sube la configuración a GitHub con `npm run github:sync`.");
};

const enviar = async () => {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) {
    console.log("Telegram no está configurado (TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID): no se envía nada.");
    return;
  }
  const estado = await leerJSON(ESTADO);
  const guion = await leerJSON(rutaGuion(estado.video));
  const datos = { titulo: guion.titulo, descripcion: await fs.readFile(DESCRIPCION, "utf8") };
  const { size } = await fs.stat(VIDEO);
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  const ejecucion = GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null;

  if (size > MAX_BYTES) {
    // Demasiado grande para un bot: se avisa con el enlace al artefacto de Actions.
    const mb = (size / 1024 / 1024).toFixed(1);
    await enviarTexto(
      token,
      chatId,
      `${cabecera(datos)}\n\nEl vídeo ocupa ${mb} MB y Telegram solo admite 50: descárgalo de ${ejecucion ?? "GitHub Actions"}\n\n${copiable(datos.descripcion)}`,
    );
    console.log(`El vídeo ocupa ${mb} MB: enviado solo el aviso con el enlace.`);
    await escribirJSON(ENVIO_TELEGRAM, { video: estado.video, enviado: false });
    return;
  }

  const pie = pieVideo(datos);
  const nombre = `${slug(guion.titulo)}.mp4`;
  for (let intento = 1; ; intento++) {
    try {
      await enviarVideo({ token, chatId, archivo: VIDEO, nombre, pie: pie ?? cabecera(datos), duracion: estado.duracion });
      break;
    } catch (e) {
      if (intento >= 3) throw e;
      console.warn(`  ${e.message}; reintento en ${intento * 10} s`);
      await esperar(intento * 10_000);
    }
  }
  // Si la descripción no cabía en el pie del vídeo, va justo después en un mensaje aparte.
  if (!pie) await enviarTexto(token, chatId, copiable(datos.descripcion));
  // Para el registro (marcar-publicada.mjs) y ESTADO.md: este vídeo sí llegó a Telegram.
  await escribirJSON(ENVIO_TELEGRAM, { video: estado.video, enviado: true });
  console.log(`Enviado por Telegram: «${guion.titulo}» (${(size / 1024 / 1024).toFixed(1)} MB).`);
};

if (esPrincipal(import.meta)) {
  const orden = process.argv[2];
  try {
    if (orden === "configurar") await configurar();
    else if (orden === "enviar") await enviar();
    else {
      console.error("Uso: node --env-file=.env scripts/telegram.mjs configurar | enviar");
      process.exit(1);
    }
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }
}
