// Claude Code sin interfaz (`claude -p`), para que ./preparar-todo.sh haga sin intervención lo que
// si no harías tú en una sesión de Claude Code: responder los encargos de los vídeos y escribir y
// dibujar historias para la cola. Gasta de la suscripción con la que está iniciada la CLI de
// Claude, no de la API: por eso a `claude` nunca le llega ANTHROPIC_API_KEY (con ella en el
// entorno cobraría por la API).
import { spawn } from "node:child_process";
import { RAIZ } from "./rutas.mjs";

export const MODELO_CLAUDE_CODE = "opus";

/** El entorno para `claude`, sin las claves con las que cobraría por la API en vez de por la suscripción. */
export const entornoSinApi = (env = process.env) => {
  const limpio = { ...env };
  delete limpio.ANTHROPIC_API_KEY;
  delete limpio.ANTHROPIC_AUTH_TOKEN;
  return limpio;
};

/**
 * Argumentos de `claude -p`.
 *   respuesta  { systemFile, schema }: sin herramientas, la respuesta en JSON que cumpla `schema`.
 *   agente     { allowedTools }: con su prompt de sistema de siempre y las herramientas por defecto,
 *              editando archivos sin preguntar y solo con los comandos de `allowedTools`.
 */
export const argumentosClaude = ({ systemFile, schema, allowedTools, effort }) => {
  const args = ["-p", "--model", MODELO_CLAUDE_CODE, "--output-format", "json", "--no-session-persistence"];
  if (effort) args.push("--effort", effort);
  if (schema) args.push("--tools", "", "--json-schema", JSON.stringify(schema));
  if (systemFile) args.push("--system-prompt-file", systemFile);
  if (allowedTools) args.push("--permission-mode", "acceptEdits", "--allowedTools", allowedTools.join(","));
  return args;
};

export const llamadasClaudeCode = { total: 0 };

/**
 * Lanza `claude -p` con `prompt` por la entrada estándar y devuelve su resultado (el JSON de
 * --output-format json: `result` y, con schema, `structured_output`).
 */
export const claudeCode = ({ prompt, minutos = 15, ...opciones }) =>
  new Promise((resolve, reject) => {
    llamadasClaudeCode.total++;
    const hijo = spawn("claude", argumentosClaude(opciones), { cwd: RAIZ, env: entornoSinApi(), stdio: ["pipe", "pipe", "inherit"] });
    let salida = "";
    const limite = setTimeout(() => {
      hijo.kill();
      reject(new Error(`Claude Code no terminó en ${minutos} min`));
    }, minutos * 60_000);
    hijo.stdout.on("data", (d) => (salida += d));
    hijo.on("error", (e) => {
      clearTimeout(limite);
      reject(new Error(e.code === "ENOENT" ? "No encuentro la CLI de Claude Code (`claude`)" : e.message));
    });
    hijo.on("close", (codigo) => {
      clearTimeout(limite);
      let r;
      try {
        r = JSON.parse(salida);
      } catch {
        return reject(new Error(`Claude Code terminó con código ${codigo} y sin respuesta: ${salida.slice(0, 300)}`));
      }
      if (r.is_error || r.subtype !== "success") return reject(new Error(`Claude Code: ${r.result ?? r.subtype ?? "error"}`));
      if (opciones.schema && !r.structured_output) return reject(new Error("Claude Code no devolvió la respuesta estructurada"));
      resolve(r);
    });
    hijo.stdin.end(prompt);
  });
