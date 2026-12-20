// Test de bout en bout : un faux téléphone (caméra simulée par Chromium) + la télé,
// une manche complète en mode démo. Captures d'écran dans test/shots/.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // Playwright installé à part (npx playwright ou global)
import { spawn } from "node:child_process";
import fs from "node:fs";

const shots = new URL("./shots/", import.meta.url).pathname;
fs.mkdirSync(shots, { recursive: true });
const server = spawn("node", ["server.js"], { env: { ...process.env, BRICK_DEMO: "1", PORT: "8091", HTTPS_PORT: "8453" }, stdio: "inherit" });
await new Promise((r) => setTimeout(r, 1500));

const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
try {
  const phoneCtx = await browser.newContext({ ignoreHTTPSErrors: true, permissions: ["camera", "microphone"], viewport: { width: 800, height: 400 } });
  const tvCtx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const phone = await phoneCtx.newPage();
  const tv = await tvCtx.newPage();
  for (const [n, p] of [["phone", phone], ["tv", tv]]) {
    p.on("pageerror", (e) => errors.push(`${n}: ${e.message}`));
    p.on("console", (m) => { if (m.type() === "error") errors.push(`${n} console: ${m.text()}`); });
  }
  await tv.goto("http://localhost:8091/tv?fast=1&dur=10");
  await tv.screenshot({ path: shots + "1-accueil.png" });
  await phone.goto("https://localhost:8453/phone");
  await phone.click("#go");
  await tv.click("#startBtn");
  await tv.waitForFunction(() => document.getElementById("video").videoWidth > 0, null, { timeout: 15000 });
  console.log("✔ vidéo du téléphone reçue sur la télé");

  const waitListen = () => tv.waitForFunction(() => window.__brick.listeners.length > 0, null, { timeout: 20000 });
  const sayTv = (t) => tv.evaluate((t) => window.__brick.fakeSay(t), t);
  await waitListen(); await sayTv("je m'appelle Nathan");
  await waitListen(); await sayTv("moi c'est Léa");
  await waitListen();
  const names = await tv.evaluate(() => window.__brick.state.names);
  if (names.left !== "Nathan" || names.right !== "Léa") throw new Error("prénoms mal compris : " + JSON.stringify(names));
  console.log("✔ prénoms :", names);
  await sayTv("on est prêts");
  await tv.waitForSelector("#timer:not([hidden])", { timeout: 20000 });
  await tv.waitForTimeout(2500);
  await tv.screenshot({ path: shots + "2-construction.png" });
  console.log("✔ chrono lancé, thème :", await tv.textContent("#themeText"));
  await tv.waitForSelector("#reveal:not([hidden])", { timeout: 30000 });
  await tv.waitForTimeout(3000);
  await tv.screenshot({ path: shots + "3-comptage.png" });
  await tv.waitForSelector("#colR .verdict.show", { timeout: 30000 });
  await tv.waitForTimeout(1500);
  await tv.screenshot({ path: shots + "4-verdict.png" });
  await tv.waitForSelector("#scoreboard:not([hidden])", { timeout: 30000 });
  await tv.waitForTimeout(1500);
  await tv.screenshot({ path: shots + "5-classement.png" });
  const totals = await tv.evaluate(() => window.__brick.state.totals);
  console.log("✔ classement :", totals);
  await waitListen(); await sayTv("encore");
  await tv.waitForFunction(() => document.getElementById("captionText").textContent.includes("prêts"), null, { timeout: 15000 });
  console.log("✔ nouvelle manche proposée");
} finally {
  await browser.close();
  server.kill();
}
if (errors.length) { console.error("Erreurs JS :\n" + errors.join("\n")); process.exit(1); }
console.log("Tout est OK");
