/* Le tableau : pages (diapositives), blocs, mise en page maçonnerie et animations. */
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
  };
  const THEMES = ["ocean", "foret", "braise", "aurore", "encre", "solaire"];
  const ROW = 6; // hauteur d'une rangée de la grille (px), voir styles.css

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

  function newPageEl() {
    const el = document.createElement("section");
    el.className = "page after is-empty";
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
    const page = { el: newPageEl(), title: "", subtitle: "", blocks: new Map(), transcript: "" };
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

  function setTheme(theme) {
    if (!THEMES.includes(theme) || theme === state.theme) return;
    document.body.classList.remove("theme-" + state.theme);
    document.body.classList.add("theme-" + theme);
    state.theme = theme;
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
    if (!title || title === page.title) return;
    page.title = title;
    const h = page.el.querySelector(".page-title");
    h.classList.remove("placeholder");
    h.innerHTML = words(title, 0.05, 0.16) +
      `<svg class="underline" viewBox="0 0 400 14" preserveAspectRatio="none" aria-hidden="true">` +
      `<path d="M3 9 C 70 3, 150 12, 220 7 S 340 4, 397 8"/></svg>`;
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
      frame.innerHTML = `<div class="img-art"><span>${esc(query)}</span></div>`;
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

  function fill(card, b, d) {
    const label = b.kind === "list" ? (b.title || "") : LABELS[b.kind];
    const labelHTML = label ? `<div class="label">${esc(label)}</div>` : "";
    switch (b.kind) {
      case "image":
        return renderImage(card, b, d);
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

  const signature = (b) => JSON.stringify([b.kind, b.title, b.text, b.items, b.image_query, b.formula]);

  function upsert(page, b, order) {
    const existing = page.blocks.get(b.id);
    const d = order * 0.22;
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

  function masonry(page) {
    const grid = page.el.querySelector(".grid");
    for (const card of grid.children) {
      const mb = parseFloat(getComputedStyle(card).marginBottom) || 0;
      card.style.gridRowEnd = `span ${Math.max(1, Math.ceil((card.offsetHeight + mb) / ROW))}`;
    }
  }

  function fit(page) {
    const el = page.el;
    if (window.innerWidth <= 800) { el.style.setProperty("--fit", 1); masonry(page); return; }
    let f = 1;
    el.style.setProperty("--fit", f);
    masonry(page);
    while (el.scrollHeight > el.clientHeight + 2 && f > 0.5) {
      f -= 0.05;
      el.style.setProperty("--fit", f.toFixed(2));
      masonry(page);
    }
  }

  function layoutAll() {
    state.pages.forEach(fit);
  }

  /* ---------- API publique ---------- */

  function apply(resp) {
    if (!resp) return;
    let page = cur();
    if (resp.new_page && page.blocks.size > 0) {
      page = addPage();
      go(state.pages.length - 1);
    }
    setTheme(resp.theme);
    setSubject(resp.subject);
    setTitle(page, resp.page_title, resp.page_subtitle);
    let order = 0;
    for (const op of resp.operations || []) {
      if (op.op === "remove") remove(page, op.id);
      else upsert(page, op, order++);
    }
    scheduleLayout();
    setTimeout(scheduleLayout, 400);
    setTimeout(scheduleLayout, 1600);
    state.onChange();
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
    init, apply, snapshot, reset, go,
    next: () => go(state.current + 1),
    prev: () => go(state.current - 1),
    current: () => state.current,
    count: () => state.pages.length,
    page: cur,
    meta: () => ({ subject: state.subject, theme: state.theme }),
    relayout: scheduleLayout,
  };
})();
