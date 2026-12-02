import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentosClaude, entornoSinApi } from "../lib/claude-code.mjs";

test("a `claude` nunca le llega la clave de la API (cobraría por la API y no por la suscripción)", () => {
  const env = entornoSinApi({ ANTHROPIC_API_KEY: "sk-ant-x", ANTHROPIC_AUTH_TOKEN: "t", PATH: "/bin", ELEVENLABS_API_KEY: "e" });
  assert.deepEqual(env, { PATH: "/bin", ELEVENLABS_API_KEY: "e" });
});

test("argumentos de claude -p: respuesta con schema y sin herramientas, o agente con permisos acotados", () => {
  const schema = { type: "object" };
  const r = argumentosClaude({ systemFile: "s.md", schema, effort: "medium" });
  assert.equal(r[0], "-p");
  assert.deepEqual(r.slice(r.indexOf("--tools"), r.indexOf("--tools") + 2), ["--tools", ""]);
  assert.equal(r[r.indexOf("--json-schema") + 1], JSON.stringify(schema));
  assert.equal(r[r.indexOf("--system-prompt-file") + 1], "s.md");
  assert.ok(!r.includes("--permission-mode"));

  const a = argumentosClaude({ allowedTools: ["Read", "Bash(node x:*)"], effort: "high" });
  assert.equal(a[a.indexOf("--permission-mode") + 1], "acceptEdits");
  assert.equal(a[a.indexOf("--allowedTools") + 1], "Read,Bash(node x:*)");
  assert.ok(!a.includes("--tools") && !a.includes("--json-schema") && !a.includes("--system-prompt-file"));
});
