// Télé : affiche la vidéo du téléphone, anime le jeu et fait parler Maître Brique.

import { sfx, unlockAudio } from "./sound.js";
import { BuildViewer } from "./bricks3d.js";

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIDES = ["left", "right"];
const K = { left: "L", right: "R" };

const THEMES = [
  "Un château fort", "Une fusée", "Un robot", "Un dinosaure", "Une maison de rêve", "Un bateau pirate",
  "La tour la plus haute possible", "Un monstre gentil", "Une voiture de course", "Un pont", "Un animal de la ferme",
  "Un vaisseau spatial", "Une cabane dans les arbres", "Un gâteau d'anniversaire", "Un sous-marin", "Une licorne",
  "Un avion", "Un parc d'attractions", "Un arc-en-ciel", "Un dragon", "Un train", "Une ville du futur",
  "Un animal qui n'existe pas", "Un trône de roi ou de reine", "Un phare au bord de la mer", "Un igloo",
  "Une maison pour un chat", "Un camion de pompiers", "Un volcan", "Un serpent géant", "Une piscine", "Une fleur géante",
];

// ---------- État ----------

const params = new URLSearchParams(location.search);
const FAST = params.has("fast"); // tests automatisés : voix instantanée

const saved = JSON.parse(localStorage.getItem("brick-battle") || "{}");
const state = {
  names: saved.names || { left: "", right: "" },
  totals: saved.totals || { left: 0, right: 0 },
  duration: Number(params.get("dur")) || saved.duration || 180,
  mirror: saved.mirror ?? true,
  track: saved.track ?? 0, // repérage pendant la construction : coupé par défaut (≈ 2 appels IA toutes les N s)
  usedThemes: [],
  theme: "",
  bricks: { left: [], right: [] },
  busyTrack: false,
};
function save() {
  localStorage.setItem("brick-battle", JSON.stringify({
    names: state.names, totals: state.totals, duration: state.duration, mirror: state.mirror, track: state.track,
  }));
}

// ---------- Connexion au téléphone (WebRTC) ----------

let ws, pc;
let videoReady = false;

function send(msg) { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); }

function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?role=tv`);
  ws.onclose = () => setTimeout(connect, 1500);
  ws.onmessage = async (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === "offer") {
      pc?.close();
      pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
      pc.onicecandidate = (e) => e.candidate && send({ type: "ice", candidate: e.candidate });
      pc.ontrack = (e) => {
        $("video").srcObject = e.streams[0] || new MediaStream([e.track]);
        $("video").play().catch(() => {});
      };
      await pc.setRemoteDescription(msg.sdp);
      await pc.setLocalDescription(await pc.createAnswer());
      send({ type: "answer", sdp: pc.localDescription });
    } else if (msg.type === "ice" && pc) {
      try { await pc.addIceCandidate(msg.candidate); } catch {}
    } else if (msg.type === "speech") {
      onSpeech(msg.text, msg.final);
    }
  };
}

$("video").addEventListener("playing", () => { videoReady = true; videoWaiters.splice(0).forEach((r) => r()); });
const videoWaiters = [];
const waitVideo = () => (videoReady ? Promise.resolve() : new Promise((r) => videoWaiters.push(r)));

async function useWebcam() {
  const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
  $("video").srcObject = s;
}

// ---------- Voix de Maître Brique (synthèse vocale) ----------

let frVoice = null;
function pickVoice() {
  const voices = speechSynthesis?.getVoices?.() || [];
  frVoice = voices.find((v) => /fr[-_]FR/i.test(v.lang) && /google|natural|neural|online/i.test(v.name))
    || voices.find((v) => /^fr/i.test(v.lang)) || null;
}
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

let speaking = false;
function speakOne(text) {
  return new Promise((resolve) => {
    if (FAST) { setTimeout(resolve, 120); return; }
    const fallback = setTimeout(resolve, 1200 + text.length * 75); // si la synthèse ne marche pas
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "fr-FR";
    if (frVoice) u.voice = frVoice;
    u.rate = 1.05;
    u.pitch = 1.1;
    u.onend = u.onerror = () => { clearTimeout(fallback); resolve(); };
    speechSynthesis.speak(u);
  });
}

/** Fait parler Maître Brique (sous-titre + voix). */
async function say(text, { keep = false } = {}) {
  $("caption").hidden = false;
  $("captionText").textContent = text;
  $("caption").classList.add("talking");
  speaking = true;
  send({ type: "tts", speaking: true });
  // phrase par phrase : certains navigateurs coupent les longues phrases
  for (const part of text.match(/[^.!?…]+[.!?…]*/g) || [text]) await speakOne(part.trim());
  speaking = false;
  send({ type: "tts", speaking: false });
  $("caption").classList.remove("talking");
  if (!keep) setTimeout(() => { if (!speaking && $("captionText").textContent === text) $("caption").hidden = true; }, 2500);
}

// ---------- Écoute (ce que le téléphone entend, ou le clavier) ----------

const listeners = [];
let heardTimer;

function onSpeech(text, final) {
  if (speaking) return;
  $("heard").hidden = false;
  $("heardText").textContent = text;
  clearTimeout(heardTimer);
  heardTimer = setTimeout(() => ($("heard").hidden = true), 4000);
  if (!final) return;
  for (const l of [...listeners]) {
    const result = l.match(text);
    if (result) { listeners.splice(listeners.indexOf(l), 1); l.resolve(result); }
  }
}

/** Attend une phrase qui correspond. match(text) renvoie une valeur « vraie » pour accepter. */
function listen(match, { timeout = 0, key = null } = {}) {
  return new Promise((resolve) => {
    const l = { match, resolve, key };
    listeners.push(l);
    if (timeout) setTimeout(() => { const i = listeners.indexOf(l); if (i >= 0) { listeners.splice(i, 1); resolve(null); } }, timeout);
  });
}
function cancelListeners() { listeners.splice(0).forEach((l) => l.resolve(null)); }

const norm = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const isReady = (t) => /\b(pret|prets|prete|pretes|go|c'?est parti|on y va|allez|top|oui)\b/.test(norm(t)) && t;
const isFinished = (t) => /\b(on a|j'ai|nous avons|c'?est) (tous les deux )?(fini|termine)\b|\bstop\b/.test(norm(t)) && t;
const isAgain = (t) => /\b(encore|rejouer|revanche|nouvelle (partie|manche)|on recommence|oui|go|c'?est parti)\b/.test(norm(t)) && "again";
const isNewPlayers = (t) => /\b(nouveaux? joueurs?|changer de joueurs?|autres joueurs)\b/.test(norm(t)) && "players";

function extractName(text) {
  let t = text.trim().replace(/[.,!?]/g, " ");
  t = t.replace(/^(\s*(alors|euh|bon|ben|eh bien|bonjour|salut|coucou|oui)\s+)+/i, "");
  t = t.replace(/^(je m'appelle|je m appelle|moi c'est|moi c est|c'est|c est|je suis|mon nom c'est|mon nom est|mon prénom c'est|mon prénom est|elle s'appelle|il s'appelle|appelle-moi)\s+/i, "");
  const words = t.split(/\s+/).filter(Boolean).slice(0, 2);
  if (!words.length) return null;
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

// clavier : Espace = « prêts », F = « on a fini », V = taper, S = réglages
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  if (e.code === "Space") { e.preventDefault(); fakeSay("prêts"); }
  else if (e.key === "f" || e.key === "F") fakeSay("on a fini");
  else if (e.key === "v" || e.key === "V") { e.preventDefault(); $("typeBox").hidden = false; $("typeInput").focus(); }
  else if (e.key === "s" || e.key === "S") openSettings();
  else if (e.key === "Escape") { $("typeBox").hidden = true; $("settings").hidden = true; }
});
$("typeBox").addEventListener("submit", (e) => {
  e.preventDefault();
  const t = $("typeInput").value.trim();
  $("typeInput").value = "";
  $("typeBox").hidden = true;
  if (t) fakeSay(t);
});
function fakeSay(text) {
  const wasSpeaking = speaking;
  speaking = false;
  onSpeech(text, true);
  speaking = wasSpeaking;
}

// ---------- HUD ----------

function updateHud() {
  $("nameL").textContent = state.names.left || "Joueur 1";
  $("nameR").textContent = state.names.right || "Joueur 2";
  $("ptsL").textContent = state.totals.left;
  $("ptsR").textContent = state.totals.right;
  document.body.classList.toggle("mirror", !!state.mirror);
}

function setLive(side, text) { $("live" + K[side]).textContent = text; }

async function bigText(text, { small = false, ms = 900 } = {}) {
  const el = $("bigText");
  el.hidden = false;
  el.textContent = text;
  el.classList.toggle("small", small);
  el.classList.remove("pop");
  void el.offsetWidth;
  el.classList.add("pop");
  await sleep(ms);
  el.hidden = true;
}

function flash() { const f = $("flash"); f.classList.remove("on"); void f.offsetWidth; f.classList.add("on"); }

function show(screenId) {
  document.body.classList.toggle("revealing", screenId === "reveal");
  for (const id of ["welcome", "waiting", "analysis", "reveal", "scoreboard"]) $(id).hidden = id !== screenId;
}

// ---------- Capture de l'image (gel + envoi à l'IA) ----------

function grabFrame() {
  const v = $("video");
  const c = document.createElement("canvas");
  c.width = v.videoWidth || 1280;
  c.height = v.videoHeight || 720;
  const g = c.getContext("2d");
  if (state.mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(v, 0, 0, c.width, c.height);
  return c;
}

// moitié gauche / droite de l'image, telles qu'on les voit à l'écran
function halves(canvas, maxW = 1100) {
  const out = {};
  for (const side of SIDES) {
    const w = canvas.width / 2;
    const scale = Math.min(1, maxW / w);
    const c = document.createElement("canvas");
    c.width = Math.round(w * scale);
    c.height = Math.round(canvas.height * scale);
    c.getContext("2d").drawImage(canvas, side === "left" ? 0 : w, 0, w, canvas.height, 0, 0, c.width, c.height);
    out[side] = c.toDataURL("image/jpeg", 0.85);
  }
  return out;
}

function freezeFrame() {
  const src = grabFrame();
  const f = $("frozen");
  f.width = src.width;
  f.height = src.height;
  // l'image capturée est déjà dans le bon sens : on n'applique pas le miroir CSS dessus
  f.getContext("2d").drawImage(src, 0, 0);
  f.style.transform = "none";
  f.hidden = false;
  $("video").style.visibility = "hidden";
  return src;
}
function unfreeze() {
  $("frozen").hidden = true;
  $("video").style.visibility = "visible";
}

async function postJson(url, body) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  return r.json();
}

// repérage des briques pendant la construction (mise à jour incrémentale de leurs coordonnées)
async function trackOnce() {
  if (state.busyTrack || !videoReady) return;
  state.busyTrack = true;
  try {
    const imgs = halves(grabFrame(), 560);
    await Promise.all(SIDES.map(async (side) => {
      const res = await postJson("/api/track", { image: imgs[side], bricks: state.bricks[side], theme: state.theme });
      if (!roundActive) return;
      state.bricks[side] = res.bricks || state.bricks[side];
      setLive(side, `🧱 ${state.bricks[side].length} brique${state.bricks[side].length > 1 ? "s" : ""} repérée${state.bricks[side].length > 1 ? "s" : ""}`);
    }));
  } catch (e) { console.warn("repérage :", e); }
  state.busyTrack = false;
}

// ---------- Déroulé du jeu ----------

let roundActive = false;

async function askNames() {
  for (const side of SIDES) {
    const where = side === "left" ? "à gauche" : "à droite";
    let name = null;
    for (let attempt = 0; attempt < 2 && !name; attempt++) {
      await say(attempt === 0 ? `Le joueur qui construit ${where}, comment tu t'appelles ?` : `Je n'ai pas bien entendu. Ton prénom, ${where} ?`, { keep: true });
      const heard = await listen((t) => extractName(t), { timeout: 20000 });
      name = heard;
    }
    state.names[side] = name || (side === "left" ? "Joueur 1" : "Joueur 2");
    updateHud();
    sfx.ding();
    await say(`Enchanté ${state.names[side]} !`);
  }
  save();
}

function nextTheme() {
  let pool = THEMES.filter((t) => !state.usedThemes.includes(t));
  if (!pool.length) { state.usedThemes = []; pool = THEMES; }
  const t = pool[Math.floor(Math.random() * pool.length)];
  state.usedThemes.push(t);
  return t;
}

function fmt(s) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }
function durationWords(s) {
  if (s % 60 === 0) return `${s / 60} minute${s >= 120 ? "s" : ""}`;
  return `${Math.floor(s / 60)} minute${s >= 120 ? "s" : ""} ${s % 60}`;
}

async function playRound() {
  const L = state.names.left, R = state.names.right;
  state.bricks = { left: [], right: [] };
  setLive("left", ""); setLive("right", "");
  unfreeze();
  show(null);
  $("hud").hidden = false;
  document.body.classList.add("playing");

  await say(`${L}, tu construis à gauche de l'écran. ${R}, à droite. Vérifiez que vous voyez bien votre zone. Dites « prêts » quand vous êtes prêts !`, { keep: true });
  await listen(isReady);

  // tirage du thème
  state.theme = nextTheme();
  sfx.drumroll(1.6);
  await say("Le thème de cette manche est…");
  await sleep(300);
  const banner = $("themeBanner");
  $("themeText").textContent = state.theme;
  banner.hidden = false;
  banner.classList.remove("settle");
  banner.classList.add("reveal");
  sfx.fanfare();
  await say(`${state.theme} ! Vous avez ${durationWords(state.duration)}.`);
  banner.classList.add("settle");
  for (const n of ["3", "2", "1"]) { sfx.beep(); await bigText(n); }
  sfx.go();
  bigText("Construisez !", { small: true, ms: 1100 });

  // construction chronométrée
  const total = state.duration;
  const prog = $("timerProg");
  $("timer").hidden = false;
  $("timer").classList.remove("hurry", "final");
  roundActive = true;
  const start = performance.now();
  let lastTrack = start;
  let finishedEarly = false;
  const announced = new Set();
  listen(isFinished).then((t) => { if (t && roundActive) finishedEarly = true; });

  while (true) {
    const elapsed = (performance.now() - start) / 1000;
    const left = Math.max(0, Math.ceil(total - elapsed));
    $("timerText").textContent = fmt(left);
    prog.style.strokeDashoffset = String(326.7 * (1 - left / total));
    if (left <= 30) $("timer").classList.add("hurry");
    if (left <= 10) $("timer").classList.add("final");

    const marks = { [Math.floor(total / 2)]: `Moitié du temps ! Plus que ${durationWords(Math.floor(total / 2))}.`, 60: "Plus qu'une minute !", 30: "Trente secondes !" };
    if (marks[left] && !announced.has(left) && left < total - 5) { announced.add(left); say(marks[left]); }
    if (left <= 5 && left > 0 && !announced.has("c" + left)) { announced.add("c" + left); sfx.beep(); bigText(String(left), { ms: 800 }); }
    else if (left <= 10 && left > 5 && !announced.has("t" + left)) { announced.add("t" + left); sfx.tick(); }

    if (state.track && performance.now() - lastTrack > state.track * 1000 && left > 8) { lastTrack = performance.now(); trackOnce(); }
    if (left === 0 || finishedEarly) break;
    await sleep(200);
  }
  roundActive = false;
  cancelListeners();

  // STOP : on fige l'image
  const frame = freezeFrame();
  flash();
  sfx.stop();
  $("timer").hidden = true;
  bigText("STOP !", { ms: 1200 });
  const imgs = halves(frame, 800); // assez net pour des grosses briques, ~1000 tokens par image
  const players = SIDES.map((side) => ({ side, name: state.names[side], image: imgs[side], bricks: state.bricks[side] }));
  const verdictPromise = postJson("/api/judge", { theme: state.theme, players }).catch((e) => ({ error: String(e), players: [] }));

  await say(finishedEarly ? "Vous avez fini ? Très bien ! On ne touche plus à rien !" : "Le temps est écoulé ! Les mains en l'air, on ne touche plus à rien !");
  document.body.classList.remove("playing");
  $("themeBanner").hidden = true;
  show("analysis");
  $("analysisSub").textContent = "Je compte les briques et je les reconstruis en 3D";
  const filler = say("Hmm… laissez-moi regarder ça de très près…");
  const verdict = await verdictPromise;
  await filler;

  await reveal(verdict);
}

async function reveal(verdict) {
  show("reveal");
  const byside = Object.fromEntries((verdict.players || []).map((p) => [p.side, p]));
  const cols = {};
  for (const side of SIDES) {
    const col = $("col" + K[side]);
    const v = byside[side] || { title: "", comment: "Bravo pour ta construction !", highlights: [], scores: { creativite: 7, theme: 7, construction: 7 }, bricks: state.bricks[side] };
    col.querySelector(".pname").textContent = state.names[side];
    col.querySelector(".title").textContent = "";
    col.querySelector(".n").textContent = "0";
    col.querySelector(".verdict").classList.remove("show");
    col.querySelector(".comment").textContent = "";
    col.querySelector(".highlights").innerHTML = "";
    col.querySelector(".scores").innerHTML = "";
    col.classList.remove("focus");
    if (!col.viewer) col.viewer = new BuildViewer(col.querySelector(".view3d"));
    col.viewer.clear();
    cols[side] = { col, v };
  }
  await sleep(50);
  for (const side of SIDES) cols[side].col.viewer.resize();

  // 1. comptage des briques + construction 3D, un joueur après l'autre
  for (const side of SIDES) {
    const { col, v } = cols[side];
    col.classList.add("focus");
    await say(`Voyons la construction de ${state.names[side]}…`);
    const nEl = col.querySelector(".n");
    await col.viewer.build(v.bricks || [], {
      onLand: (n) => { nEl.textContent = n; nEl.classList.remove("bump"); void nEl.offsetWidth; nEl.classList.add("bump"); sfx.pop(n); },
    });
    const n = (v.bricks || []).length;
    col.querySelector(".lbl").textContent = n > 1 ? "briques" : "brique";
    sfx.ding();
    await say(`${n} brique${n > 1 ? "s" : ""} !`);
    col.classList.remove("focus");
  }

  // 2. le verdict de chacun
  const gains = {};
  for (const side of SIDES) {
    const { col, v } = cols[side];
    col.classList.add("focus");
    col.querySelector(".title").textContent = v.title ? `« ${v.title} »` : "";
    col.querySelector(".comment").textContent = v.comment;
    col.querySelector(".highlights").innerHTML = (v.highlights || []).map((h) => `<li>⭐ ${escapeHtml(h)}</li>`).join("");
    const s = v.scores;
    const rows = [["Créativité", s.creativite], ["Thème", s.theme], ["Construction", s.construction]];
    col.querySelector(".scores").innerHTML = rows.map(([k, val]) => `<span>${k}</span><div class="bar"><i data-w="${val * 10}"></i></div><b>${val}/10</b>`).join("")
      + `<div class="total">+${s.creativite + s.theme + s.construction} points</div>`;
    col.querySelector(".verdict").classList.add("show");
    requestAnimationFrame(() => col.querySelectorAll(".bar i").forEach((i) => (i.style.width = i.dataset.w + "%")));
    rows.forEach((_, i) => setTimeout(() => sfx.scoreUp(i * 4), 200 + i * 150));
    await say(`${v.title ? v.title + " ! " : ""}${v.comment}`);
    gains[side] = s.creativite + s.theme + s.construction;
    col.classList.remove("focus");
    await sleep(600);
  }
  if (verdict.demo) console.info("Verdict en mode démo", verdict.error || "");

  for (const side of SIDES) state.totals[side] += gains[side];
  save();
  updateHud();
  await sleep(1500);
  await scoreboard(gains);
}

async function scoreboard(gains) {
  show("scoreboard");
  const order = [...SIDES].sort((a, b) => state.totals[b] - state.totals[a]);
  const max = Math.max(1, ...SIDES.map((s) => state.totals[s]));
  const colors = { left: "var(--left)", right: "var(--right)" };
  $("podium").innerHTML = SIDES.map((side) => {
    const h = 12 + 22 * (state.totals[side] / max);
    const crown = order[0] === side && state.totals.left !== state.totals.right ? "👑 " : "";
    return `<div class="place"><div class="who">${crown}${escapeHtml(state.names[side])}</div><div class="gain">+${gains[side]} cette manche</div><div class="block" style="height:${h}vh;background:${colors[side]}">${state.totals[side]}</div></div>`;
  }).join("");
  sfx.fanfare();
  const [a, b] = order;
  const tie = state.totals.left === state.totals.right;
  await say(tie
    ? `Égalité parfaite ! ${state.totals.left} points chacun. Vous êtes aussi forts l'un que l'autre !`
    : `${state.names[a]} mène avec ${state.totals[a]} points, et ${state.names[b]} a ${state.totals[b]} points. Bravo à tous les deux, c'était magnifique !`);
  await say("On refait une manche ? Dites « encore » !", { keep: true });
  const answer = await listen((t) => isNewPlayers(t) || isAgain(t));
  if (answer === "players") {
    state.names = { left: "", right: "" };
    state.totals = { left: 0, right: 0 };
    save();
    show(null);
    updateHud();
    await askNames();
  } else {
    await say("C'est reparti ! Démontez vos constructions et préparez vos briques.");
  }
  playRound();
}

function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); }

// ---------- Réglages ----------

function openSettings() {
  $("optDuration").value = String(state.duration);
  $("optMirror").checked = !!state.mirror;
  $("optTrack").value = String(state.track);
  $("optNameL").value = state.names.left;
  $("optNameR").value = state.names.right;
  $("settings").hidden = false;
}
$("optClose").onclick = () => {
  state.duration = Number($("optDuration").value);
  state.mirror = $("optMirror").checked;
  state.track = Number($("optTrack").value);
  state.names.left = $("optNameL").value.trim() || state.names.left;
  state.names.right = $("optNameR").value.trim() || state.names.right;
  save();
  updateHud();
  $("settings").hidden = true;
};
$("optReset").onclick = () => { state.totals = { left: 0, right: 0 }; save(); updateHud(); };

// ---------- Démarrage ----------

async function init() {
  updateHud();
  try {
    const st = await (await fetch("/api/status")).json();
    const url = st.phoneUrls?.[0] || `https://<adresse-de-ce-pc>:8443/phone`;
    $("phoneUrl").textContent = url;
    $("phoneUrl2").textContent = url;
    $("aiMode").textContent = `IA : ${st.ai.label}` + (st.ai.mode === "demo" ? " — le jeu marche, mais les verdicts sont inventés." : "");
  } catch {}
  connect();
}

$("startBtn").onclick = async () => {
  unlockAudio();
  if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance("")); // débloque la voix
  document.documentElement.requestFullscreen?.().catch(() => {});
  if (params.get("source") === "webcam") await useWebcam().catch((e) => alert("Webcam : " + e.message));
  if (!videoReady) {
    show("waiting");
    await waitVideo();
  }
  show(null);
  sfx.whoosh();
  await say("Bienvenue dans Brick Battle ! Je suis Maître Brique, et c'est moi qui arbitre le grand concours de construction.");
  if (!state.names.left || !state.names.right) await askNames();
  else await say(`Re-bonjour ${state.names.left} et ${state.names.right} !`);
  playRound();
};

init();

// accès pour les tests automatisés
window.__brick = { state, fakeSay, listeners };
