// Sube la configuración del .env a GitHub (Settings → Secrets and variables → Actions)
// con la CLI de GitHub: las claves como secrets y el resto como variables. Las voces
// no van aquí: están en voces.json, dentro del repo.
// Las vacías se saltan. Requiere la CLI de GitHub (gh) y `gh auth login` una vez.
//
// Uso: npm run github:sync
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { RAIZ } from "./lib/rutas.mjs";

const SECRETOS = ["ANTHROPIC_API_KEY", "ELEVENLABS_API_KEY", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"];
const VARIABLES = [
  "ELEVENLABS_MODEL_ID",
  "PARTES_MIN",
  "PARTES_MAX",
  "HORAS_GENERACION",
  "ZONA_HORARIA",
  "RESPALDO",
];

const gh = (args, input) => spawnSync("gh", args, { input, encoding: "utf8", cwd: RAIZ });

const version = gh(["--version"]);
if (version.error?.code === "ENOENT") {
  console.error("No encuentro la CLI de GitHub. Instálala con `brew install gh` y ejecuta `gh auth login`.");
  process.exit(1);
}
const auth = gh(["auth", "status"]);
if (auth.status !== 0) {
  console.error("La CLI de GitHub no tiene sesión iniciada. Ejecuta `gh auth login`.");
  process.exit(1);
}

const rutaEnv = path.join(RAIZ, ".env");
if (!fs.existsSync(rutaEnv)) {
  console.error("No hay .env en la raíz del proyecto.");
  process.exit(1);
}
const env = parseEnv(fs.readFileSync(rutaEnv, "utf8"));

let fallos = 0;
for (const [nombre, bruto] of Object.entries(env)) {
  const valor = String(bruto ?? "").trim();
  const esSecreto = SECRETOS.includes(nombre);
  if (!esSecreto && !VARIABLES.includes(nombre)) {
    console.warn(`  ? ${nombre}: no es una variable del proyecto, no se sube`);
    continue;
  }
  if (!valor) {
    console.log(`  - ${nombre}: vacía, se salta`);
    continue;
  }
  // El valor de los secrets va por stdin para que no aparezca en la lista de procesos.
  const r = esSecreto ? gh(["secret", "set", nombre], valor) : gh(["variable", "set", nombre, "--body", valor]);
  if (r.status === 0) console.log(`  ✓ ${nombre} (${esSecreto ? "secret" : "variable"})`);
  else {
    fallos++;
    console.error(`  ✗ ${nombre}: ${(r.stderr || r.stdout).trim()}`);
  }
}
if (fallos) process.exit(1);
console.log("Configuración subida a GitHub.");
