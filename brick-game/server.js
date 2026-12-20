// Serveur du jeu : pages web (télé + téléphone), relais WebRTC (signalisation) et API IA.
//   Télé      : http://localhost:8080/tv        (sur l'ordinateur branché à la télé)
//   Téléphone : https://<ip-du-pc>:8443/phone   (HTTPS obligatoire pour la caméra)

import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import selfsigned from "selfsigned";
import { trackBricks, judge, aiStatus } from "./lib/ai.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 8443);

const STATIC = [
  ["/vendor/three/", path.join(here, "node_modules/three/")],
  ["/", path.join(here, "public/")],
];
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon",
};
const ROUTES = { "/": "/index.html", "/tv": "/tv.html", "/phone": "/phone.html" };

function serveStatic(req, res) {
  let url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  url = ROUTES[url] || url;
  for (const [prefix, dir] of STATIC) {
    if (!url.startsWith(prefix)) continue;
    const file = path.normalize(path.join(dir, url.slice(prefix.length)));
    if (!file.startsWith(dir)) break; // pas de sortie du dossier
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
      fs.createReadStream(file).pipe(res);
      return;
    }
  }
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("Introuvable");
}

function readJson(req, limit = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new Error("requête trop grosse")); req.destroy(); }
      else chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

function sendJson(res, code, data) {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8" }).end(JSON.stringify(data));
}

async function handle(req, res) {
  const { pathname } = new URL(req.url, "http://x");
  try {
    if (req.method === "GET" && pathname === "/api/status") {
      return sendJson(res, 200, { ai: aiStatus(), phoneUrls: phoneUrls(), phoneConnected: !!peers.phone, tvConnected: !!peers.tv });
    }
    if (req.method === "POST" && pathname === "/api/track") {
      const body = await readJson(req);
      return sendJson(res, 200, await trackBricks(body));
    }
    if (req.method === "POST" && pathname === "/api/judge") {
      const body = await readJson(req);
      return sendJson(res, 200, await judge(body));
    }
    if (req.method === "GET") return serveStatic(req, res);
    sendJson(res, 405, { error: "méthode non gérée" });
  } catch (e) {
    console.error("[http]", e);
    sendJson(res, 500, { error: String(e?.message || e) });
  }
}

// ---------- Signalisation WebRTC : un téléphone, une télé ----------

const peers = { phone: null, tv: null };

function attachSignaling(server) {
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws, req) => {
    const role = new URL(req.url, "http://x").searchParams.get("role");
    if (role !== "phone" && role !== "tv") return ws.close();
    const other = role === "phone" ? "tv" : "phone";
    if (peers[role]) peers[role].close(); // une nouvelle page remplace l'ancienne
    peers[role] = ws;
    console.log(`[ws] ${role} connecté`);
    // chacun apprend que l'autre est là (le téléphone lance alors l'appel vidéo)
    if (peers[other]) {
      peers[other].send(JSON.stringify({ type: "peer-joined", role }));
      ws.send(JSON.stringify({ type: "peer-joined", role: other }));
    }
    ws.on("message", (data) => {
      // tout message est relayé tel quel à l'autre appareil
      if (peers[other]?.readyState === 1) peers[other].send(data.toString());
    });
    ws.on("close", () => {
      if (peers[role] === ws) {
        peers[role] = null;
        console.log(`[ws] ${role} déconnecté`);
        peers[other]?.send(JSON.stringify({ type: "peer-left", role }));
      }
    });
  });
}

// ---------- Démarrage ----------

function lanAddresses() {
  return Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
}
function phoneUrls() {
  return lanAddresses().map((ip) => `https://${ip}:${HTTPS_PORT}/phone`);
}

async function loadCert() {
  const dir = path.join(here, ".cert");
  const keyFile = path.join(dir, "key.pem"), certFile = path.join(dir, "cert.pem");
  if (!fs.existsSync(keyFile)) {
    const altNames = [{ type: 2, value: "localhost" }, ...lanAddresses().map((ip) => ({ type: 7, ip }))];
    const pems = await selfsigned.generate([{ name: "commonName", value: "brick-game.local" }], {
      days: 3650, keySize: 2048, extensions: [{ name: "subjectAltName", altNames }],
    });
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(keyFile, pems.private);
    fs.writeFileSync(certFile, pems.cert);
  }
  return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) };
}

const httpServer = http.createServer(handle);
attachSignaling(httpServer);
httpServer.listen(PORT, () => {
  const ai = aiStatus();
  console.log("\n🧱  Brick Battle est lancé !\n");
  console.log(`  Télé       : http://localhost:${PORT}/tv`);
  for (const u of phoneUrls()) console.log(`  Téléphone  : ${u}`);
  console.log(`  IA         : ${ai.mode === "claude" ? `Claude (${ai.model})` : `mode démo — ${ai.reason}`}\n`);
});

loadCert().then((opts) => {
  const httpsServer = https.createServer(opts, handle);
  attachSignaling(httpsServer);
  httpsServer.listen(HTTPS_PORT);
}).catch((e) => console.error("[https] impossible de démarrer HTTPS :", e.message));
