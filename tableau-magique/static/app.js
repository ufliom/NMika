/* Chef d'orchestre : micro → morceaux de parole → serveur (Claude) → tableau. */
(function () {
  const $ = (id) => document.getElementById(id);
  const ui = {
    welcome: $("welcome"), caption: $("caption"), thinking: $("thinking"), mic: $("micBtn"),
    dotnav: $("dotnav"), pageCount: $("pageCount"), toast: $("toast"), typeBox: $("typeBox"),
    typeInput: $("typeInput"), aiStatus: $("aiStatus"),
  };

  const SEND_WORDS = 9;    // on envoie dès qu'on a ~9 mots…
  const SEND_PAUSE = 900;  // …ou dès que le prof marque une petite pause (ms)

  let aiReady = false;
  const NO_AI = TMAI.inArtifact
    ? "L'IA de Claude n'est pas disponible ici : le tableau ne pourra pas se remplir. Essaie la démo."
    : "Aucune clé Claude détectée côté serveur : le tableau ne pourra pas se remplir. Essaie la démo, ou lis le README.";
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

  // Après la démo, le premier vrai cours repart d'un tableau vierge.
  let boardFromDemo = false;
  function ownCourse() {
    if (mode === "demo") stopDemo();
    if (boardFromDemo) {
      boardFromDemo = false;
      TMBoard.reset();
      finalText = "";
      caption("");
    }
  }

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
      // Le tableau se construit pendant que l'IA écrit sa réponse (pas d'attente de la fin).
      await TMAI.ask({
        speech, context, board: TMBoard.snapshot(), plan: TMBoard.plan(),
        page_title: page.title, page_index: TMBoard.current(), layout: page.layout,
        subject: meta.subject, theme: meta.theme,
      }, {
        meta: (head) => TMBoard.begin(head),
        op: (op) => { thinking(false); TMBoard.addOp(op); },
      });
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
    onStopped: () => { setMic(false); if (mode === "live") mode = "idle"; flush(); },
    dictation: TMAI.inArtifact ? TMAI.dictation : null,
  });

  function setMic(on) {
    ui.mic.classList.toggle("on", on);
    ui.mic.setAttribute("aria-label", on ? "Couper le micro" : "Activer le micro");
    document.body.classList.toggle("idle", on);
  }

  function startLive() {
    ownCourse();
    if (!aiReady) toast(NO_AI, "error", 9000);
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
    boardFromDemo = true;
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
  $("modeBtn").onclick = () => TMBoard.setMode(document.body.classList.contains("mode-jour") ? "nuit" : "jour");
  $("exportBtn").onclick = () => window.print();
  $("fsBtn").onclick = toggleFullscreen;
  $("typeBtn").onclick = () => {
    const on = ui.typeBox.classList.toggle("on");
    syncTyping();
    if (on) { hideWelcome(); ui.typeInput.focus(); }
  };
  // Le champ clavier mange un peu de hauteur : on réserve la place pour ne rien cacher.
  function syncTyping() {
    document.body.classList.toggle("typing", ui.typeBox.classList.contains("on"));
    setTimeout(() => TMBoard.relayout && TMBoard.relayout(), 50);
  }
  $("typeStartBtn").onclick = () => {
    if (mode === "demo") stopDemo();
    if (!aiReady) toast(NO_AI, "error", 9000);
    $("typeBtn").click();
  };
  ui.typeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && ui.typeInput.value.trim()) {
      ownCourse();
      onFinal(ui.typeInput.value.trim());
      ui.typeInput.value = "";
      flush();
    } else if (e.key === "Escape") {
      ui.typeBox.classList.remove("on");
      syncTyping();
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

  if (TMAI.inArtifact) {
    document.body.classList.add("in-artifact");
    $("exportBtn").hidden = true; // l'impression est bloquée dans une page Claude
  }
  TMAI.status().then((s) => {
    aiReady = s.ai;
    ui.aiStatus.textContent = s.label;
    ui.aiStatus.classList.add(aiReady ? "ok" : "ko");
  }).catch(() => {
    ui.aiStatus.textContent = "Serveur non lancé : seule la démo fonctionne (lance python3 server.py)";
    ui.aiStatus.classList.add("ko");
  });

  if (new URLSearchParams(location.search).has("demo")) startDemo();
})();
