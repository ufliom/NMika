// Téléphone : envoie la vidéo de la caméra à la télé (WebRTC) et ce qu'il entend (reconnaissance vocale).

const $ = (id) => document.getElementById(id);
const ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

let ws, pc, stream;
let facing = "environment";
let tvSpeaking = false;
let tvSpeakingUntil = 0;

function send(msg) { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); }
function dot(id, on) { $(id).classList.toggle("on", !!on); }

// ---------- Caméra ----------

async function openCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false, // le micro sert à la reconnaissance vocale, pas au flux
    video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
  });
  const track = stream.getVideoTracks()[0];
  track.contentHint = "detail"; // privilégier la netteté (on compte des briques !)
  $("preview").srcObject = stream;
  if (pc) {
    const sender = pc.getSenders().find((s) => s.track?.kind === "video");
    if (sender) await sender.replaceTrack(track);
  }
}

// ---------- WebRTC ----------

async function call() {
  pc?.close();
  pc = new RTCPeerConnection(ICE);
  const track = stream.getVideoTracks()[0];
  const sender = pc.addTrack(track, stream);
  pc.onicecandidate = (e) => e.candidate && send({ type: "ice", candidate: e.candidate });
  pc.onconnectionstatechange = () => dot("dotVideo", pc.connectionState === "connected");
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  send({ type: "offer", sdp: pc.localDescription });
  // débit élevé : la télé doit voir les petits détails
  try {
    const p = sender.getParameters();
    p.encodings = p.encodings?.length ? p.encodings : [{}];
    p.encodings[0].maxBitrate = 6_000_000;
    p.degradationPreference = "maintain-resolution";
    await sender.setParameters(p);
  } catch { /* pas grave */ }
}

function connect() {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?role=phone`);
  ws.onopen = () => send({ type: "hello" });
  ws.onclose = () => { dot("dotTv", false); setTimeout(connect, 1500); };
  ws.onmessage = async (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === "peer-joined" && msg.role === "tv") { dot("dotTv", true); call(); }
    else if (msg.type === "peer-left") { dot("dotTv", false); dot("dotVideo", false); }
    else if (msg.type === "answer") await pc.setRemoteDescription(msg.sdp);
    else if (msg.type === "ice" && pc) { try { await pc.addIceCandidate(msg.candidate); } catch {} }
    else if (msg.type === "tts") {
      tvSpeaking = msg.speaking;
      if (!msg.speaking) tvSpeakingUntil = Date.now() + 700; // l'écho de la télé met un instant à s'éteindre
    }
  };
}

// ---------- Reconnaissance vocale ----------

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec, micWanted = true;

function startMic() {
  if (!SR) { $("heard").textContent = "Reconnaissance vocale indisponible sur ce navigateur (essaie Chrome ou Safari)."; return; }
  rec = new SR();
  rec.lang = "fr-FR";
  rec.continuous = true;
  rec.interimResults = true;
  rec.onstart = () => dot("dotMic", true);
  rec.onerror = (e) => { if (e.error === "not-allowed") { micWanted = false; $("heard").textContent = "Micro refusé."; } };
  rec.onend = () => { dot("dotMic", false); if (micWanted) setTimeout(() => { try { rec.start(); } catch {} }, 250); };
  rec.onresult = (e) => {
    // pendant que la télé parle, le micro l'entend : on ignore pour ne pas se répondre à soi-même
    if (tvSpeaking || Date.now() < tvSpeakingUntil) return;
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const text = e.results[i][0].transcript.trim();
      if (!text) continue;
      const final = e.results[i].isFinal;
      $("heard").textContent = `« ${text} »`;
      send({ type: "speech", text, final });
    }
  };
  try { rec.start(); } catch {}
}

$("micBtn").onclick = () => {
  micWanted = !micWanted;
  if (micWanted) startMic(); else { rec?.stop(); dot("dotMic", false); }
};

$("flip").onclick = async () => {
  facing = facing === "environment" ? "user" : "environment";
  await openCamera();
};

// garder l'écran allumé
async function keepAwake() {
  try {
    const lock = await navigator.wakeLock?.request("screen");
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") keepAwake(); }, { once: true });
    return lock;
  } catch {}
}

$("go").onclick = async () => {
  try {
    await openCamera();
  } catch (e) {
    alert("Impossible d'ouvrir la caméra : " + e.message + "\n(Il faut ouvrir la page en https et autoriser la caméra.)");
    return;
  }
  $("start").remove();
  keepAwake();
  startMic();
  connect();
};
