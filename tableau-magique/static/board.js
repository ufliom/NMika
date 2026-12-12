/* Le tableau : pages (diapositives), mises en page, blocs et animations. */
(function () {
  const LABELS = {
    definition: "Définition",
    key_point: "Idée clé",
    example: "Exemple",
    list: "",
    warning: "Attention !",
    fact: "Chiffre clé",
    formula: "Formule",
    quote: "Citation",
    remember: "À retenir",
    timeline: "Frise",
    image: "",
    diagram: "Schéma",
    graph: "Courbe",
    timer: "Chrono",
  };
  const THEMES = ["ocean", "foret", "braise", "aurore", "encre", "solaire"];
  const LAYOUTS = ["grille", "focus", "schema", "titre", "comparaison"];
  const BACKGROUNDS = ["points", "grille", "lignes", "uni", "aurore"];
  const HERO_KINDS = ["diagram", "graph", "image", "formula", "fact", "timer", "quote", "timeline"];
  const ROW = 6; // hauteur d'une rangée de la grille (px), voir styles.css
  const EASE = "cubic-bezier(.16, 1, .3, 1)";
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Texte qui « s'écrit » mot par mot.
  function words(text, delay = 0, step = 0.045) {
    return String(text || "").split(/(\s+)/).filter(Boolean).map((w, i) => {
      if (/^\s+$/.test(w)) return " ";
      return `<span class="w" style="animation-delay:${(delay + i * step / 2).toFixed(2)}s">${esc(w)}</span>`;
    }).join("");
  }

  const state = {
    stage: null,
    pages: [],
    current: 0,
    subject: "",
    theme: "ocean",
    onChange: () => {},
  };

  /* ---------- Pages ---------- */

  function newPageEl() {
    const el = document.createElement("section");
    el.className = "page after is-empty";
    el.dataset.layout = "grille";
    el.innerHTML = `
      <div class="page-head">
        <div class="eyebrow"></div>
        <h1 class="page-title placeholder">Le cours va commencer…</h1>
      </div>
      <div class="grid"></div>
      <div class="empty-hint">Parle, le tableau s'écrit tout seul ✦</div>`;
    state.stage.appendChild(el);
    return el;
  }

  function addPage() {
    const page = { el: newPageEl(), title: "", subtitle: "", layout: "grille", blocks: new Map(), transcript: "" };
    state.pages.push(page);
    return page;
  }

  function go(index) {
    index = Math.max(0, Math.min(state.pages.length - 1, index));
    state.current = index;
    state.pages.forEach((p, i) => {
      p.el.classList.toggle("before", i < index);
      p.el.classList.toggle("after", i > index);
      p.el.setAttribute("aria-hidden", i === index ? "false" : "true");
    });
    scheduleLayout();
    state.onChange();
  }

  const cur = () => state.pages[state.current];

  /* ---------- Apparence ---------- */

  function wipe() {
    if (reduced()) return;
    const w = document.createElement("div");
    w.className = "wipe";
    document.body.appendChild(w);
    setTimeout(() => w.remove(), 1600);
  }

  function setTheme(theme) {
    if (!THEMES.includes(theme) || theme === state.theme) return;
    document.body.classList.remove("theme-" + state.theme);
    document.body.classList.add("theme-" + theme);
    state.theme = theme;
    wipe();
  }

  function setMode(mode) {
    if (mode !== "jour" && mode !== "nuit") return;
    if (document.body.classList.contains("mode-" + mode)) return;
    document.body.classList.toggle("mode-jour", mode === "jour");
    document.body.classList.toggle("mode-nuit", mode === "nuit");
    wipe();
    scheduleLayout();
  }

  function setBackground(bg) {
    if (!BACKGROUNDS.includes(bg)) return;
    BACKGROUNDS.forEach((b) => document.body.classList.toggle("bg-" + b, b === bg));
  }

  function setSubject(subject) {
    if (!subject || subject === state.subject) return;
    state.subject = subject;
    const chip = document.getElementById("subject");
    chip.classList.remove("on");
    setTimeout(() => { chip.textContent = subject; chip.classList.add("on"); }, 250);
  }

  function setTitle(page, title, subtitle) {
    if (subtitle && subtitle !== page.subtitle) {
      page.subtitle = subtitle;
      page.el.querySelector(".eyebrow").innerHTML = words(subtitle, 0, 0.03);
    }
    if (!title || title === page.title) return false;
    page.title = title;
    const h = page.el.querySelector(".page-title");
    h.classList.remove("placeholder");
    h.innerHTML = words(title, 0.05, 0.16) +
      `<svg class="underline" viewBox="0 0 400 14" preserveAspectRatio="none" aria-hidden="true">` +
      `<path d="M3 9 C 70 3, 150 12, 220 7 S 340 4, 397 8"/></svg>`;
    return true;
  }

  function setLayout(page, layout) {
    if (!LAYOUTS.includes(layout) || layout === page.layout) return;
    page.layout = layout;
    page.el.dataset.layout = layout;
  }

  // Nouvelle partie : le titre apparaît en grand au centre de l'écran, puis file à sa place.
  function introTitle(page) {
    if (reduced() || window.innerWidth <= 800) return;
    const head = page.el.querySelector(".page-head");
    const h = page.el.querySelector(".page-title");
    const r = h.getBoundingClientRect();
    if (!r.width) return;
    const hr = head.getBoundingClientRect();
    const dx = window.innerWidth / 2 - (r.left + r.width / 2);
    const dy = window.innerHeight * 0.42 - (r.top + r.height / 2);
    head.style.transformOrigin = `${r.left + r.width / 2 - hr.left}px ${r.top + r.height / 2 - hr.top}px`;
    const big = `translate(${dx}px, ${dy}px) scale(1.45)`;
    head.animate(
      [{ transform: big, offset: 0 }, { transform: big, offset: 0.5 }, { transform: "none" }],
      { duration: 2000, easing: "cubic-bezier(.65, 0, .35, 1)" },
    );
    const veil = document.createElement("div");
    veil.className = "veil";
    page.el.appendChild(veil);
    setTimeout(() => veil.remove(), 2000);
  }

  /* ---------- Contenu des blocs ---------- */

  function factNumber(el, title) {
    // Compteur animé pour les grands nombres (pas pour les années).
    const m = String(title).match(/^(\d{1,3}(?:[   ]\d{3})+|\d+)(.*)$/);
    if (!m) return;
    const target = parseInt(m[1].replace(/\D/g, ""), 10);
    const isYear = /^\d{4}$/.test(m[1]) && target > 1000 && target < 2200;
    if (!target || isYear || target < 10) return;
    const suffix = m[2];
    const t0 = performance.now();
    const dur = 1400;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      const v = Math.round(target * (1 - Math.pow(1 - k, 4)));
      el.textContent = v.toLocaleString("fr-FR") + suffix;
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function renderFormula(box, tex) {
    box.classList.remove("raw");
    try {
      if (!window.katex) throw new Error("katex absent");
      window.katex.render(tex, box, { displayMode: true, throwOnError: false, strict: "ignore" });
    } catch (e) {
      box.classList.add("raw");
      box.textContent = tex;
    }
  }

  function renderImage(card, b, d) {
    card.style.setProperty("--rot", ((Math.random() * 3 - 1.5)).toFixed(2) + "deg");
    card.innerHTML = `
      <figure>
        <div class="img-frame"><div class="loading"></div></div>
        <figcaption>${words(b.title || b.image_query, d + 0.4, 0.08)}</figcaption>
        <a class="credit" target="_blank" rel="noopener"></a>
      </figure>`;
    const frame = card.querySelector(".img-frame");
    const credit = card.querySelector(".credit");
    const query = b.image_query || b.title;
    const fallback = () => {
      card.classList.add("art"); // simple illustration : jamais en vedette, format réduit
      frame.innerHTML = `<div class="img-art">${b.icon ? `<i>${esc(b.icon)}</i>` : ""}<span>${esc(query)}</span></div>`;
      scheduleLayout();
    };
    window.TMImages.find(query).then((res) => {
      if (!card.isConnected) return;
      if (!res) return fallback();
      const img = new Image();
      img.alt = b.title || query;
      img.referrerPolicy = "no-referrer";
      img.onload = () => {
        frame.innerHTML = "";
        frame.appendChild(img);
        requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add("shown")));
        credit.textContent = res.credit;
        credit.href = res.link;
        scheduleLayout();
      };
      img.onerror = fallback;
      img.src = res.url;
    });
  }

  // Schéma : étapes reliées par des flèches qui se dessinent l'une après l'autre.
  function renderDiagram(card, b, d) {
    const steps = (b.items && b.items.length ? b.items : [b.text]).filter(Boolean).map((it) => {
      const [t, ...rest] = String(it).split("|");
      return { t: t.trim(), s: rest.join("|").trim() };
    });
    const parts = [];
    steps.forEach((st, i) => {
      const t = d + 0.35 + i * 0.45;
      if (i) parts.push(`<div class="arrow" style="--t:${(t - 0.2).toFixed(2)}s"><svg viewBox="0 0 48 20" aria-hidden="true"><path d="M2 10 H40"/><path d="M33 3 L42 10 L33 17"/></svg></div>`);
      parts.push(`<div class="node" style="--t:${t.toFixed(2)}s"><span class="num">${i + 1}</span><b>${esc(st.t)}</b>${st.s ? `<small>${esc(st.s)}</small>` : ""}</div>`);
    });
    card.innerHTML = `<div class="label">${b.icon ? `<span class="ico">${esc(b.icon)}</span>` : ""}${esc(LABELS.diagram)}</div>` +
      `${b.title ? `<h3>${words(b.title, d + 0.1, 0.1)}</h3>` : ""}<div class="flow" style="--n:${steps.length}">${parts.join("")}</div>`;
  }

  // Courbe d'une fonction, tracée pour de vrai.
  function renderGraph(card, b, d) {
    const [a, z] = (b.items || []).map((v) => parseFloat(String(v).replace(",", ".")));
    card.innerHTML = `<div class="label">${esc(LABELS.graph)}</div>${b.title ? `<h3>${words(b.title, d + 0.1, 0.1)}</h3>` : ""}` +
      `<div class="plot-box"></div>${b.text ? `<p>${words(b.text, d + 0.9)}</p>` : ""}`;
    const box = card.querySelector(".plot-box");
    try {
      box.innerHTML = window.TMPlot.svg(b.formula || b.title, Number.isFinite(a) ? a : -5, Number.isFinite(z) ? z : 5);
      box.style.setProperty("--t", (d + 0.3).toFixed(2) + "s");
    } catch (e) {
      box.className = "formula-box raw";
      box.textContent = b.formula || b.title;
    }
  }

  // Minuteur : anneau qui se vide, temps restant en grand.
  function renderTimer(card, b, d) {
    const src = `${b.text} ${b.title}`;
    const m = src.match(/(\d+(?:[.,]\d+)?)\s*(h|min|mn|m\b|minutes?|s\b|sec|secondes?)/i);
    let secs = 300;
    if (m) {
      const n = parseFloat(m[1].replace(",", "."));
      const u = m[2].toLowerCase();
      secs = u.startsWith("h") ? n * 3600 : u.startsWith("s") ? n : n * 60;
    }
    secs = Math.max(5, Math.min(3 * 3600, Math.round(secs)));
    card.innerHTML = `<div class="label">⏱ ${esc(b.title || LABELS.timer)}</div>
      <div class="timer"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="52"/><circle class="ring" cx="60" cy="60" r="52" pathLength="1"/></svg>
      <div class="clock">--:--</div></div><p class="timer-msg"></p>`;
    const ring = card.querySelector(".ring"), clock = card.querySelector(".clock"), msg = card.querySelector(".timer-msg");
    const end = Date.now() + secs * 1000 + d * 1000;
    clearInterval(card._timer);
    const tick = () => {
      if (!card.isConnected) { clearInterval(card._timer); return; }
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      clock.textContent = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
      ring.style.strokeDashoffset = String(1 - left / secs);
      card.classList.toggle("last", left <= 10 && left > 0);
      if (!left) {
        clearInterval(card._timer);
        card.classList.add("done");
        msg.textContent = "Temps écoulé !";
      }
    };
    tick();
    card._timer = setInterval(tick, 250);
  }

  function fill(card, b, d) {
    const label = b.kind === "list" ? (b.title || "") : LABELS[b.kind];
    const labelHTML = label ? `<div class="label">${esc(label)}</div>` : "";
    switch (b.kind) {
      case "image":
        return renderImage(card, b, d);
      case "diagram":
        return renderDiagram(card, b, d);
      case "graph":
        return renderGraph(card, b, d);
      case "timer":
        return renderTimer(card, b, d);
      case "definition":
      case "key_point":
      case "example":
      case "warning":
        card.innerHTML = `${labelHTML}${b.title ? `<h3>${words(b.title, d + 0.15, 0.1)}</h3>` : ""}<p>${words(b.text, d + 0.4)}</p>`;
        break;
      case "remember":
        card.innerHTML = `<div class="label">✦ ${esc(LABELS.remember)}</div>${b.title ? `<h3>${words(b.title, d + 0.15, 0.1)}</h3>` : ""}<p>${words(b.text, d + 0.35)}</p>`;
        break;
      case "list": {
        const items = (b.items && b.items.length ? b.items : [b.text]).filter(Boolean);
        card.innerHTML = `${labelHTML}<ul>${items.map((it, i) => `<li style="animation-delay:${(d + 0.3 + i * 0.18).toFixed(2)}s">${esc(it)}</li>`).join("")}</ul>`;
        break;
      }
      case "fact":
        card.innerHTML = `${labelHTML}<div class="fact-num${String(b.title).length > 9 ? " long" : ""}">${esc(b.title)}</div><p>${words(b.text, d + 0.3)}</p>`;
        factNumber(card.querySelector(".fact-num"), b.title);
        break;
      case "formula":
        card.innerHTML = `${labelHTML.replace(LABELS.formula, esc(b.title || LABELS.formula))}<div class="formula-box"></div>${b.text ? `<p>${words(b.text, d + 0.5)}</p>` : ""}`;
        renderFormula(card.querySelector(".formula-box"), b.formula || b.text);
        break;
      case "quote":
        card.innerHTML = `${labelHTML}<blockquote>${words(b.text, d + 0.2, 0.06)}</blockquote>${b.title ? `<cite>— ${esc(b.title)}</cite>` : ""}`;
        break;
      case "timeline": {
        const items = (b.items || []).map((it) => {
          const [date, ...rest] = String(it).split("|");
          return { date: date.trim(), event: rest.join("|").trim() };
        });
        card.innerHTML = `<div class="label">${esc(b.title || LABELS.timeline)}</div><div class="timeline">${items.map((it, i) =>
          `<div class="tl-item" style="animation-delay:${(d + 0.4 + i * 0.2).toFixed(2)}s"><div class="tl-date">${esc(it.date)}</div><div class="tl-event">${esc(it.event)}</div></div>`).join("")}</div>`;
        break;
      }
      default:
        card.innerHTML = `${labelHTML}<h3>${words(b.title, d)}</h3><p>${words(b.text, d + 0.3)}</p>`;
    }
  }

  const signature = (b) => JSON.stringify([b.kind, b.title, b.text, b.items, b.image_query, b.formula, b.icon]);

  // Le bloc qui vient de bouger est mis en lumière quelques secondes.
  function spotlight(page, card) {
    page.el.querySelectorAll(".card.fresh").forEach((c) => c !== card && c.classList.remove("fresh"));
    card.classList.add("fresh");
    clearTimeout(card._fresh);
    card._fresh = setTimeout(() => card.classList.remove("fresh"), 5000);
  }

  function upsert(page, b, d) {
    const existing = page.blocks.get(b.id);
    if (existing) {
      if (signature(existing.data) === signature(b)) return;
      const card = existing.el;
      card.className = `card k-${b.kind}`;
      // une image ne se recharge que si la recherche change
      if (b.kind === "image" && existing.data.kind === "image" && existing.data.image_query === b.image_query) {
        const cap = card.querySelector("figcaption");
        if (cap) cap.innerHTML = words(b.title, 0, 0.08);
      } else {
        fill(card, b, 0);
      }
      void card.offsetWidth;
      card.classList.add("updated");
      setTimeout(() => card.classList.remove("updated"), 1300);
      existing.data = b;
      spotlight(page, card);
      return;
    }
    const card = document.createElement("article");
    card.className = `card k-${b.kind}`;
    card.dataset.id = b.id;
    card.style.animationDelay = d.toFixed(2) + "s";
    fill(card, b, d);
    page.el.querySelector(".grid").appendChild(card);
    page.blocks.set(b.id, { el: card, data: b });
    page.el.classList.remove("is-empty");
    spotlight(page, card);
  }

  function remove(page, id) {
    const existing = page.blocks.get(id);
    if (!existing) return;
    page.blocks.delete(id);
    existing.el.classList.add("leaving");
    setTimeout(() => { existing.el.remove(); scheduleLayout(); }, 500);
    if (!page.blocks.size) page.el.classList.add("is-empty");
  }

  /* ---------- Mise en page ---------- */

  let layoutQueued = false;
  function scheduleLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(() => { layoutQueued = false; layoutAll(); });
  }

  // Dans les mises en page « focus » et « schéma », le premier visuel devient la vedette.
  function markHero(page) {
    let hero = null;
    if (page.layout === "focus" || page.layout === "schema") {
      const want = page.layout === "schema" ? ["diagram", ...HERO_KINDS] : HERO_KINDS;
      for (const k of want) {
        hero = [...page.blocks.values()].find((b) => b.data.kind === k && !b.el.classList.contains("art"));
        if (hero) break;
      }
    }
    page.blocks.forEach((b) => b.el.classList.toggle("hero", b === hero));
  }

  function masonry(page) {
    const grid = page.el.querySelector(".grid");
    for (const card of grid.children) {
      const mb = parseFloat(getComputedStyle(card).marginBottom) || 0;
      card.style.gridRowEnd = `span ${Math.max(1, Math.ceil((card.offsetHeight + mb) / ROW))}`;
    }
  }

  // Une formule trop large rétrécit jusqu'à tenir dans sa carte.
  function fitFormulas(page) {
    page.el.querySelectorAll(".formula-box").forEach((box) => {
      box.style.fontSize = "";
      let k = 1;
      while (box.scrollWidth > box.clientWidth + 1 && k > 0.4) {
        k *= 0.9;
        box.style.fontSize = `calc(${k.toFixed(3)} * var(--formula-size, 1.55em))`;
      }
    });
  }

  // Le contenu dépasse-t-il la zone visible (au-dessus de la barre du bas) ?
  function overflows(el) {
    const g = el.querySelector(".grid");
    const pb = parseFloat(getComputedStyle(el).paddingBottom) || 0;
    let bottom = 0;
    for (const c of g.children) bottom = Math.max(bottom, c.offsetTop + c.offsetHeight);
    return g.offsetTop + bottom > el.clientHeight - pb + 2 || el.scrollHeight > el.clientHeight + 2;
  }

  function fit(page) {
    const el = page.el;
    markHero(page);
    fitFormulas(page);
    if (window.innerWidth <= 800) { el.style.setProperty("--fit", 1); masonry(page); return; }
    let f = 1;
    el.style.setProperty("--fit", f);
    masonry(page);
    while (overflows(el) && f > 0.5) {
      f -= 0.05;
      el.style.setProperty("--fit", f.toFixed(2));
      fitFormulas(page);
      masonry(page);
    }
  }

  // Les cartes glissent vers leur nouvelle place au lieu de sauter (technique FLIP).
  function layoutAll() {
    const page = cur();
    const cards = page ? [...page.el.querySelectorAll(".card")] : [];
    const before = new Map(cards.map((c) => [c, [c.offsetLeft, c.offsetTop]]));
    state.pages.forEach(fit);
    if (reduced()) return;
    for (const c of cards) {
      const [x, y] = before.get(c);
      const dx = x - c.offsetLeft;
      const dy = y - c.offsetTop;
      if (Math.abs(dx) + Math.abs(dy) < 3 || !c.isConnected) continue;
      c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
        { duration: 750, easing: EASE, composite: "add" });
    }
  }

  /* ---------- API publique ---------- */

  function clearPage(page) {
    [...page.blocks.keys()].forEach((id) => remove(page, id));
  }

  // Réponse en direct : begin() applique l'en-tête (page, titre, mise en page, apparence),
  // puis addOp() pose chaque bloc dès qu'il arrive.
  let live = null;

  function begin(resp) {
    if (!resp) return;
    let page = cur();

    if (resp.command === "suivante" && state.current < state.pages.length - 1) go(state.current + 1);
    else if (resp.command === "precedente") go(state.current - 1);
    page = cur();
    if (resp.command === "effacer") clearPage(page);

    setMode(resp.mode);
    setBackground(resp.background);
    setTheme(resp.theme);
    setSubject(resp.subject);

    let base = 0;
    let fresh = false;
    if (resp.new_page && (page.blocks.size > 0 || page.title)) {
      page = addPage();
      go(state.pages.length - 1);
      fresh = true;
      base = 0.8; // le titre arrive d'abord, puis les blocs
    }
    setLayout(page, resp.layout);
    const titled = setTitle(page, resp.page_title, resp.page_subtitle);
    if (fresh && titled) requestAnimationFrame(() => requestAnimationFrame(() => introTitle(page)));
    live = { page, base, t0: performance.now(), order: 0 };
    scheduleLayout();
    state.onChange();
  }

  function addOp(op, delay) {
    if (!live || !op) return;
    const { page } = live;
    if (op.op === "remove") remove(page, op.id);
    else {
      // Pendant l'intro du titre on attend un peu ; ensuite, le bloc apparaît tout de suite.
      const wait = delay ?? Math.max(0, live.base - (performance.now() - live.t0) / 1000) + 0.08 * Math.min(live.order, 3);
      live.order++;
      upsert(page, op, wait);
    }
    scheduleLayout();
    setTimeout(scheduleLayout, 400);
    setTimeout(scheduleLayout, 1600);
    state.onChange();
  }

  function apply(resp) {
    if (!resp) return;
    begin(resp);
    const base = live.base;
    let order = 0;
    for (const op of resp.operations || []) addOp(op, op.op === "remove" ? 0 : base + 0.22 * order++);
  }

  function snapshot() {
    const page = cur();
    return [...page.blocks.values()].map(({ data }) => ({
      id: data.id, kind: data.kind, title: data.title, text: data.text, items: data.items, formula: data.formula,
    }));
  }

  function reset() {
    state.stage.innerHTML = "";
    state.pages = [];
    state.subject = "";
    document.getElementById("subject").classList.remove("on");
    setMode("jour");
    setBackground("points");
    addPage();
    go(0);
  }

  function init(stage, onChange) {
    state.stage = stage;
    state.onChange = onChange || (() => {});
    addPage();
    go(0);
    window.addEventListener("resize", scheduleLayout);
    if (document.fonts) document.fonts.ready.then(scheduleLayout);
  }

  window.TMBoard = {
    init, apply, begin, addOp, snapshot, reset, go,
    next: () => go(state.current + 1),
    prev: () => go(state.current - 1),
    current: () => state.current,
    count: () => state.pages.length,
    page: cur,
    plan: () => state.pages.map((p) => p.title),
    meta: () => ({ subject: state.subject, theme: state.theme }),
    setMode,
    setBackground,
    relayout: scheduleLayout,
  };
})();
