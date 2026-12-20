// Appel à Claude via Claude Code en mode commande (`claude -p`) : utilise l'abonnement
// Claude (Pro / Max) de la personne connectée dans Claude Code, sans clé API.
// Les images sont écrites dans un dossier temporaire et Claude les lit avec l'outil Read.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "cross-spawn"; // gère le lanceur claude.cmd de Windows

const CLAUDE_BIN = process.env.CLAUDE_BIN || "claude";

/** Vérifie que la commande `claude` existe (sans rien consommer). */
export function claudeCodeAvailable() {
  try {
    const r = spawnSync(CLAUDE_BIN, ["--version"], { encoding: "utf8", timeout: 15000 });
    return r.status === 0 ? String(r.stdout).trim() : null;
  } catch {
    return null;
  }
}

/**
 * Même interface que l'appel API : system (texte), content (blocs texte / image base64),
 * schema (JSON Schema de la réponse), effort. Renvoie l'objet JSON produit.
 */
export async function askClaudeCode({ system, content, schema, effort, model, timeoutMs = 180000 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brick-battle-"));
  try {
    let n = 0;
    const parts = [];
    for (const block of content) {
      if (block.type === "image") {
        const ext = block.source.media_type.split("/")[1].replace("jpeg", "jpg");
        const file = `image-${++n}.${ext}`;
        fs.writeFileSync(path.join(dir, file), Buffer.from(block.source.data, "base64"));
        parts.push(`[Image ${n} : ./${file} — lis-la avec l'outil Read]`);
      } else {
        parts.push(block.text);
      }
    }
    // les consignes passent avec le prompt par l'entrée standard : pas de souci de
    // longueur ni de retours à la ligne dans les arguments (surtout sous Windows)
    const prompt = `<consignes>\n${system}\n</consignes>\n\n${parts.join("\n\n")}\n\n` +
      "Commence par lire toutes les images avec l'outil Read, puis réponds uniquement au format JSON demandé.";

    const args = [
      "-p",
      "--output-format", "json",
      "--json-schema", JSON.stringify(schema),
      "--system-prompt", "Tu es le moteur d'un jeu de construction pour enfants. Suis les consignes données dans le message.",
      "--tools", "Read",
      "--allowedTools", "Read",
      "--no-session-persistence",
      "--setting-sources", "",
      "--strict-mcp-config",
    ];
    if (effort) args.push("--effort", effort);
    if (model) args.push("--model", model);

    const out = await new Promise((resolve, reject) => {
      const child = spawn(CLAUDE_BIN, args, { cwd: dir, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
      let stdout = "", stderr = "";
      const timer = setTimeout(() => { child.kill(); reject(new Error("Claude Code n'a pas répondu à temps")); }, timeoutMs);
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", (e) => { clearTimeout(timer); reject(e); });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code !== 0 && !stdout.trim()) return reject(new Error(`claude a échoué (code ${code}) : ${stderr.trim().slice(0, 300)}`));
        resolve(stdout);
      });
      child.stdin.end(prompt); // le prompt passe par l'entrée standard (pas de limite de longueur)
    });

    const res = JSON.parse(out);
    if (res.is_error) throw new Error(`Claude Code : ${String(res.result || res.subtype).slice(0, 300)}`);
    if (res.structured_output) return res.structured_output;
    return JSON.parse(res.result); // repli si la sortie structurée n'est pas renvoyée à part
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
