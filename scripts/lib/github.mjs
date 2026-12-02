// API REST de GitHub, sin dependencias (el workflow publica sin `npm ci`).
//
// En Actions usa GITHUB_TOKEN y GITHUB_REPOSITORY; en local, el token de la CLI (`gh auth token`)
// y el repo del remoto `origin`.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { RAIZ } from "./rutas.mjs";

/** "owner/repo" de una URL de remoto de GitHub (https o ssh), o null. */
export const repoDeRemoto = (url) => /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(url?.trim() ?? "")?.[1] ?? null;

const ejecutar = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: RAIZ, encoding: "utf8" });
  if (r.error?.code === "ENOENT") return null;
  return r.status === 0 ? r.stdout.trim() : null;
};

const tokenLocal = () => {
  const t = ejecutar("gh", ["auth", "token"]);
  if (t === null && ejecutar("gh", ["--version"]) === null) {
    throw new Error("No encuentro la CLI de GitHub (gh): instálala y ejecuta `gh auth login`");
  }
  if (!t) throw new Error("La CLI de GitHub no tiene sesión iniciada: ejecuta `gh auth login`");
  return t;
};

/** Cliente para el repo de este proyecto. */
export const clienteGitHub = () => {
  const repo = process.env.GITHUB_REPOSITORY?.trim() || repoDeRemoto(ejecutar("git", ["remote", "get-url", "origin"]));
  if (!repo) throw new Error("No sé cuál es el repo de GitHub: falta GITHUB_REPOSITORY y el remoto origin no es de GitHub");
  const base = process.env.GITHUB_API_URL ?? "https://api.github.com";
  let token = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim() || null;
  const cabeceras = (extra = {}) => {
    token ??= tokenLocal();
    return { authorization: `Bearer ${token}`, "x-github-api-version": "2022-11-28", ...extra };
  };

  /** Llama a la API. `ruta` empieza por "/" (se le pone delante la API) o es una URL completa. */
  const api = async (ruta, { method = "GET", body, accept = "application/vnd.github+json", tipo } = {}) => {
    const url = ruta.startsWith("http") ? ruta : `${base}${ruta}`;
    const headers = cabeceras({ accept });
    let cuerpo = body;
    if (body !== undefined && !(body instanceof Blob)) {
      headers["content-type"] = "application/json";
      cuerpo = JSON.stringify(body);
    } else if (tipo) headers["content-type"] = tipo;
    let r;
    try {
      r = await fetch(url, { method, headers, body: cuerpo });
    } catch (e) {
      throw new Error(`GitHub ${method} ${ruta}: no se pudo conectar (${e.cause?.code ?? e.message})`);
    }
    if (!r.ok) {
      const texto = await r.text().catch(() => "");
      const error = new Error(`GitHub ${method} ${ruta}: HTTP ${r.status} ${texto.slice(0, 300)}`);
      error.status = r.status;
      throw error;
    }
    return r;
  };
  const json = async (ruta, opciones) => {
    const r = await api(ruta, opciones);
    return r.status === 204 ? null : r.json();
  };

  return {
    repo,
    api,
    json,
    /** Rama por defecto del repo (la que usa el workflow). */
    ramaPrincipal: async () => (await json(`/repos/${repo}`)).default_branch,
    /** Contenido de un archivo del repo en una rama, tal cual. */
    leerArchivo: async (ruta, rama) =>
      (await api(`/repos/${repo}/contents/${ruta}?ref=${encodeURIComponent(rama)}`, { accept: "application/vnd.github.raw+json" })).text(),
    /** Descarga un asset de una release a `destino`. */
    descargarAsset: async (asset, destino) => {
      const r = await api(`/repos/${repo}/releases/assets/${asset.id}`, { accept: "application/octet-stream" });
      await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(destino));
    },
    /** Lee un asset JSON de una release. */
    leerAssetJSON: async (asset) =>
      (await api(`/repos/${repo}/releases/assets/${asset.id}`, { accept: "application/octet-stream" })).json(),
    /** Sube un archivo como asset de `release` con el nombre `nombre`. */
    subirAsset: async (release, nombre, archivo, tipo) => {
      const url = `${release.upload_url.replace(/\{.*\}$/, "")}?name=${encodeURIComponent(nombre)}`;
      const blob = await fs.openAsBlob(archivo, { type: tipo });
      return json(url, { method: "POST", body: blob, tipo });
    },
    borrarAsset: (asset) => json(`/repos/${repo}/releases/assets/${asset.id}`, { method: "DELETE" }),
  };
};
