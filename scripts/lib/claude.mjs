// Llamadas a la API de Claude: siempre en streaming (respuestas largas), con el
// fallback del servidor para rechazos y comprobando stop_reason antes de usar nada.
import Anthropic from "@anthropic-ai/sdk";
import { exigir } from "./config.mjs";

export const MODELO = "claude-opus-5-5";
// Precio por millón de tokens de claude-opus-5-5, solo para el resumen de gasto.
const PRECIO = { entrada: 4, salida: 20 };

let cliente;
const claude = () => {
  exigir("ANTHROPIC_API_KEY");
  cliente ??= new Anthropic({ maxRetries: 3 });
  return cliente;
};

export const gasto = { llamadas: 0, entrada: 0, salida: 0 };
export const dolares = () => (gasto.entrada * PRECIO.entrada + gasto.salida * PRECIO.salida) / 1e6;

export class ErrorClaude extends Error {}

/**
 * @param {object} o
 * @param {string} o.system
 * @param {import("@anthropic-ai/sdk").default.Beta.BetaMessageParam[]} o.messages
 * @param {object} [o.schema]  JSON Schema para la salida estructurada
 * @param {"low"|"medium"|"high"|"xhigh"|"max"} [o.effort]
 * @param {number} [o.maxTokens]
 * @param {string} o.etiqueta  para los logs
 * @returns {Promise<{ mensaje: object, texto: string, datos: any }>}
 */
export const pedir = async ({ system, messages, schema, effort = "high", maxTokens = 64000, etiqueta }) => {
  const inicio = Date.now();
  const stream = claude().beta.messages.stream({
    model: MODELO,
    max_tokens: maxTokens,
    system,
    messages,
    thinking: { type: "adaptive" },
    output_config: { effort, ...(schema ? { format: { type: "json_schema", schema } } : {}) },
    // Si los clasificadores rechazan la petición, el servidor la reintenta con el modelo recomendado.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  const mensaje = await stream.finalMessage();

  gasto.llamadas++;
  gasto.entrada += (mensaje.usage.input_tokens ?? 0) + (mensaje.usage.cache_creation_input_tokens ?? 0);
  gasto.salida += mensaje.usage.output_tokens ?? 0;
  const segundos = ((Date.now() - inicio) / 1000).toFixed(0);
  console.log(
    `  claude [${etiqueta}] ${segundos} s, ${mensaje.usage.input_tokens} in / ${mensaje.usage.output_tokens} out` +
      (mensaje.model !== MODELO ? ` (servido por ${mensaje.model})` : ""),
  );

  if (mensaje.stop_reason === "refusal") {
    const d = mensaje.stop_details;
    throw new ErrorClaude(`Claude rechazó la petición [${etiqueta}]${d?.category ? ` (${d.category})` : ""}: ${d?.explanation ?? ""}`);
  }
  if (mensaje.stop_reason === "max_tokens") {
    throw new ErrorClaude(`La respuesta de Claude se cortó por max_tokens [${etiqueta}]`);
  }
  const texto = mensaje.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  let datos = null;
  if (schema) {
    try {
      datos = JSON.parse(texto);
    } catch {
      throw new ErrorClaude(`Claude no devolvió JSON válido [${etiqueta}]: ${texto.slice(0, 200)}`);
    }
  }
  return { mensaje, texto, datos };
};
