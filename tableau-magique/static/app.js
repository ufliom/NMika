/* Chef d'orchestre : micro → morceaux de parole → serveur (Claude) → tableau. */
(function () {
  const $ = (id) => document.getElementById(id);
  const ui = {
    welcome: $("welcome"), caption: $("caption"), thinking: $("thinking"), mic: $("micBtn"),
    dotnav: $("dotnav"), pageCount: $("pageCount"), toast: $("toast"), typeBox: $("typeBox"),
    typeInput: $("typeInput"), aiStatus: $("aiStatus"),
  };

  const SEND_WORDS = 22;   // on envoie dès qu'on a ~22 mots…
  const SEND_PAUSE = 4500; // …ou après une pause du prof (ms)

  let aiReady = false;
  let mode = "idle"; // idle | live | demo
  let pending = "";
  let pauseTimer = 0;
  let inFlight = false;
  let finalText = "";
  let demoStop = false;

  /* ---------- Interface ---------- */

  const escapeHtml = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  function caption(finals, interim = "") {
    const f = finals.slice(-300);
    ui.caption.innerHTML = `<bdi>${escapeHtml(f)} <span class="interim">${escapeHtml(interim)}</span></bdi>`;
  }

  let toastTimer = 0;
  function toast(msg, kind = "error", ms = 6000) {
    ui.toast.textContent = msg;
    ui.toast.className = `toast on ${kind === "info" ? "info" : ""}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove("on"), ms);
  }

  function thinking(on) { ui.thinking.classList.toggle("on", on); }

  function refreshNav() {
    const n = TMBoard.count();
    const c = TMBoard.current();
    ui.pageCount.textContent = n > 1 ? `${String(c + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}` : "";
    ui.dotnav.innerHTML = "";
    for (let i = 0; i < n; i++) {
      const b = document.createElement("button");
      b.className = i === c ? "cur" : "";
      b.title = `Page ${i + 1}`;
      b.onclick = () => TMBoard.go(i);
      ui.dotnav.appendChild(b);
    }
  }

  function hideWelcome() { ui.welcome.classList.add("gone"); document.body.classList.remove("welcoming"); }

  /* ---------- Envoi à l'IA ---------- */

  const wordCount = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);

  function onFinal(text) {
    if (!text) return;
    pending += (pending ? " " : "") + text;
    finalText += (finalText ? " " : "") + text;
    caption(finalText);
    clearTimeout(pauseTimer);
    if (wordCount(pending) >= SEND_WORDS) flush();
    else pauseTimer = setTimeout(flush, SEND_PAUSE);
  }

  async function flush() {
    clearTimeout(pauseTimer);
    if (inFlight || !pending.trim()) return;
    const speech = pending;
    pending = "";
    const page = TMBoard.page();
    const context = page.transcript.slice(-1500);
    page.transcript += " " + speech;
    inFlight = true;
    thinking(true);
    try {
      const meta = TMBoard.meta();
      const r = await fetch("/api/board", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speech, context, board: TMBoard.snapshot(),
          page_title: page.title, page_index: TMBoard.current(),
          subject: meta.subject, theme: meta.theme,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Erreur ${r.status}`);
      TMBoard.apply(data);
    } catch (e) {
      toast("L'IA n'a pas pu répondre : " + e.message);
    } finally {
      inFlight = false;
      thinking(false);
      if (pending.trim()) setTimeout(flush, 50);
    }
  }

  /* ---------- Micro ---------- */

  const speech = TMSpeech.create({
    onInterim: (t) => caption(finalText, t),
    onFinal,
    onError: (m) => { toast(m); setMic(false); },
    onLevel: (v) => ui.mic.style.setProperty("--level", v.toFixed(3)),
  });

  function setMic(on) {
    ui.mic.classList.toggle("on", on);
    ui.mic.setAttribute("aria-label", on ? "Couper le micro" : "Activer le micro");
    document.body.classList.toggle("idle", on);
  }

  function startLive() {
    if (mode === "demo") stopDemo();
    if (!aiReady) toast("Aucune clé Claude détectée côté serveur : le tableau ne pourra pas se remplir. Essaie la démo, ou lis le README.", "error", 9000);
    hideWelcome();
    mode = "live";
    if (speech.start()) {
      setMic(true);
      caption(finalText, "J'écoute…");
    }
  }

  function stopLive() {
    speech.stop();
    setMic(false);
    mode = "idle";
    flush();
  }

  /* ---------- Démo ---------- */

  async function startDemo() {
    if (mode === "live") stopLive();
    hideWelcome();
    TMBoard.reset();
    refreshNav();
    mode = "demo";
    demoStop = false;
    finalText = "";
    let said = "";
    await TMDemo.play({
      caption: (t, interim) => { if (interim) caption(said, t); else { said += (said ? " " : "") + t; caption(said); } },
      thinking,
      apply: (resp) => TMBoard.apply(resp),
      shouldStop: () => demoStop,
    });
    thinking(false);
    if (mode === "demo") {
      mode = "idle";
      toast("Fin de la démo. Clique sur le micro pour faire ton propre cours !", "info", 7000);
    }
  }

  function stopDemo() { demoStop = true; mode = "idle"; }

  /* ---------- Boutons et raccourcis ---------- */

  $("startBtn").onclick = startLive;
  $("demoBtn").onclick = startDemo;
  ui.mic.onclick = () => (speech.active ? stopLive() : startLive());
  $("prevBtn").onclick = () => TMBoard.prev();
  $("nextBtn").onclick = () => TMBoard.next();
  $("modeBtn").onclick = () => {
    const jour = document.body.classList.toggle("mode-jour");
    document.body.classList.toggle("mode-nuit", !jour);
    TMBoard.relayout();
  };
  $("exportBtn").onclick = () => window.print();
  $("fsBtn").onclick = toggleFullscreen;
  $("typeBtn").onclick = () => {
    const on = ui.typeBox.classList.toggle("on");
    if (on) { hideWelcome(); ui.typeInput.focus(); }
  };
  $("typeStartBtn").onclick = () => {
    if (mode === "demo") stopDemo();
    if (!aiReady) toast("Aucune clé Claude détectée côté serveur : le tableau ne pourra pas se remplir. Lis le README.", "error", 9000);
    $("typeBtn").click();
  };
  ui.typeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && ui.typeInput.value.trim()) {
      if (mode === "demo") stopDemo();
      onFinal(ui.typeInput.value.trim());
      ui.typeInput.value = "";
      flush();
    } else if (e.key === "Escape") {
      ui.typeBox.classList.remove("on");
      ui.typeInput.blur();
    }
  });

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.key === "ArrowRight" || e.key === "PageDown") TMBoard.next();
    else if (e.key === "ArrowLeft" || e.key === "PageUp") TMBoard.prev();
    else if (e.key.toLowerCase() === "f") toggleFullscreen();
    else if (e.key.toLowerCase() === "m") ui.mic.click();
  });

  /* ---------- Démarrage ---------- */

  TMBoard.init($("stage"), refreshNav);

  fetch("/api/status").then((r) => r.json()).then((s) => {
    aiReady = !!s.ai;
    ui.aiStatus.textContent = aiReady ? `IA connectée (${s.model})` : "Clé Claude introuvable : seule la démo fonctionne";
    ui.aiStatus.classList.add(aiReady ? "ok" : "ko");
  }).catch(() => {
    ui.aiStatus.textContent = "Serveur non lancé : seule la démo fonctionne (lance python3 server.py)";
    ui.aiStatus.classList.add("ko");
  });

  if (new URLSearchParams(location.search).has("demo")) startDemo();
})();
