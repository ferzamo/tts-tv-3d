// Bot de Telegram que manda cada vídeo nuevo, con su descripción, a un chat que hace de cola
// para subirlos a TikTok a mano. API de bots: https://core.telegram.org/bots/api
import fs from "node:fs";
import path from "node:path";

const API = "https://api.telegram.org";

/** Los bots pueden subir archivos de hasta 50 MB. */
export const MAX_BYTES = 50 * 1024 * 1024;
/** Límite del texto que acompaña a un vídeo. */
const MAX_PIE = 1024;

/** Llama a un método de la API. El token va en la URL: nunca se escribe en los mensajes de error. */
export const llamar = async (token, metodo, cuerpo = {}) => {
  const opciones =
    cuerpo instanceof FormData
      ? { method: "POST", body: cuerpo }
      : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) };
  let r;
  try {
    r = await fetch(`${API}/bot${token}/${metodo}`, opciones);
  } catch (e) {
    throw new Error(`Telegram ${metodo}: no se pudo conectar (${e.cause?.code ?? e.message})`);
  }
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`Telegram ${metodo}: ${j.description ?? `HTTP ${r.status}`}`);
  return j.result;
};

const escapar = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Texto en monoespaciada: en el móvil se copia entero con un toque. */
export const copiable = (t) => `<code>${escapar(t.trim())}</code>`;

/** Cabecera del mensaje: qué vídeo es (y qué parte, si tuviera partes). */
export const cabecera = ({ titulo, parte, total }) => `🎬 <b>${escapar(titulo)}</b>${parte ? ` · parte ${parte} de ${total}` : ""}`;

/**
 * Texto del vídeo: la cabecera y la descripción para TikTok en monoespaciada, que en el móvil
 * se copia entera con un toque. null si no cabe en el pie del vídeo (va en un mensaje aparte).
 */
export const pieVideo = ({ titulo, parte, total, descripcion }) => {
  const texto = `${cabecera({ titulo, parte, total })}\n\n${copiable(descripcion)}`;
  return texto.replace(/<[^>]+>/g, "").length <= MAX_PIE ? texto : null;
};

export const enviarTexto = (token, chatId, texto) =>
  llamar(token, "sendMessage", { chat_id: chatId, text: texto, parse_mode: "HTML", link_preview_options: { is_disabled: true } });

/** Sube el vídeo (vertical 1080×1920) con su pie. `nombre` es el nombre del archivo al guardarlo. */
export const enviarVideo = async ({ token, chatId, archivo, nombre, pie, duracion }) => {
  const form = new FormData();
  form.set("chat_id", String(chatId));
  if (pie) {
    form.set("caption", pie);
    form.set("parse_mode", "HTML");
  }
  form.set("supports_streaming", "true");
  form.set("width", "1080");
  form.set("height", "1920");
  if (duracion) form.set("duration", String(Math.round(duracion)));
  form.set("video", await fs.openAsBlob(archivo, { type: "video/mp4" }), nombre ?? path.basename(archivo));
  return llamar(token, "sendVideo", form);
};

/**
 * Manda un aviso de texto (HTML) si Telegram está configurado (TELEGRAM_BOT_TOKEN y
 * TELEGRAM_CHAT_ID). Un fallo no corta nada: solo se dice en el log. Devuelve si se mandó.
 */
export const avisar = async (texto) => {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) {
    console.log(`Telegram no está configurado; el aviso era: ${texto.replace(/<[^>]+>/g, "")}`);
    return false;
  }
  try {
    await enviarTexto(token, chatId, texto);
    return true;
  } catch (e) {
    console.warn(`No se pudo avisar por Telegram: ${e.message}`);
    return false;
  }
};
