/* Connexion à l'IA.
   - En local : POST /api/board (server.py appelle Claude avec ta clé).
   - Publié comme page Claude (artifact) : l'IA du compte Claude de la personne, via claude.use("sample"),
     et la dictée de Claude via claude.use("dictation"). */
(function () {
  const inArtifact = !!(window.claude && typeof window.claude.use === "function");
  const KINDS = ["definition", "key_point", "image", "formula", "list", "example", "remember", "fact", "timeline", "warning", "quote", "diagram", "graph", "timer"];
  const LAYOUTS = ["grille", "focus", "schema", "titre", "comparaison"];
  const MODES = ["jour", "nuit"];
  const BACKGROUNDS = ["points", "grille", "lignes", "uni", "aurore"];
  const COMMANDS = ["suivante", "precedente", "effacer"];
  const pick = (v, list) => (list.includes(v) ? v : "");
  const THEMES = ["ocean", "foret", "braise", "aurore", "encre", "solaire"];

  let caps = { sample: null, dictation: null };
  const ready = inArtifact
    ? Promise.all([window.claude.use("sample"), window.claude.use("dictation")])
        .then(([sample, dictation]) => { caps = { sample, dictation }; return caps; })
        .catch(() => caps)
    : Promise.resolve(caps);

  let systemPrompt = null;
  async function getSystem() {
    if (!systemPrompt) systemPrompt = (await (await fetch("prompt.json")).json()).system;
    return systemPrompt;
  }

  const clean = (v, n) => (typeof v === "string" ? v.split(/\s+/).filter(Boolean).join(" ").slice(0, n) : "");

  // Même nettoyage que server.py : on ne fait jamais confiance aveuglément à la réponse.
  function sanitize(data) {
    data = data && typeof data === "object" ? data : {};
    const ops = [];
    for (const op of (Array.isArray(data.operations) ? data.operations : []).slice(0, 12)) {
      if (!op || !["add", "update", "remove"].includes(op.op)) continue;
      ops.push({
        op: op.op,
        id: clean(op.id, 60) || `b-${ops.length}`,
        kind: KINDS.includes(op.kind) ? op.kind : "key_point",
        title: clean(op.title, 90),
        text: clean(op.text, 320),
        items: (Array.isArray(op.items) ? op.items : []).map((i) => clean(i, 120)).filter(Boolean).slice(0, 6),
        image_query: clean(op.image_query, 90),
        formula: typeof op.formula === "string" ? op.formula.slice(0, 300) : "",
        icon: clean(op.icon, 8),
      });
    }
    return {
      subject: clean(data.subject, 30),
      theme: THEMES.includes(data.theme) ? data.theme : "",
      new_page: !!data.new_page,
      page_title: clean(data.page_title, 80),
      page_subtitle: clean(data.page_subtitle, 120),
      layout: pick(data.layout, LAYOUTS),
      mode: pick(data.mode, MODES),
      background: pick(data.background, BACKGROUNDS),
      command: pick(data.command, COMMANDS),
      operations: ops,
    };
  }

  function userMessage(p) {
    const board = (p.board || []).slice(0, 12);
    const lines = board.map((b) => {
      let d = b.title || "";
      if (b.text) d += ` — ${b.text}`;
      if (b.items && b.items.length) d += " — " + b.items.join(" / ");
      if (b.formula) d += ` — ${b.formula}`;
      return `- [${b.id}] (${b.kind}) ${d}`.slice(0, 400);
    });
    const kinds = board.map((b) => b.kind);
    const counts = [...new Set(kinds)].sort().map((k) => `${k} x${kinds.filter((x) => x === k).length}`).join(", ") || "aucun";
    const plan = (p.plan || []).slice(0, 30).map((t, i) => `${i + 1}. ${clean(t, 80) || "(sans titre)"}`).join("\n") || "(début du cours)";
    return `MATIÈRE ACTUELLE : ${clean(p.subject, 30) || "inconnue"}\n` +
      `PLAN :\n${plan}\n\n` +
      `PAGE ACTUELLE (n°${(p.page_index || 0) + 1}) : « ${clean(p.page_title, 80) || "sans titre"} » (${clean(p.layout, 20) || "grille"}) : ${lines.length} blocs (${counts})\n` +
      `${lines.join("\n") || "(page vide)"}\n\n` +
      `CONTEXTE (dit juste avant) :\n${clean(p.context, 3000) || "(début du cours)"}\n\n` +
      `NOUVELLE PAROLE :\n${clean(p.speech, 3000)}`;
  }

  const FORMAT = `
FORMAT DE RÉPONSE : réponds uniquement par un objet JSON, sans texte autour :
{"subject": string, "theme": "ocean"|"foret"|"braise"|"aurore"|"encre"|"solaire", "new_page": boolean,
 "page_title": string, "page_subtitle": string,
 "layout": ""|"grille"|"focus"|"schema"|"titre"|"comparaison", "mode": ""|"jour"|"nuit",
 "background": ""|"points"|"grille"|"lignes"|"uni"|"aurore", "command": ""|"suivante"|"precedente"|"effacer",
 "operations": [{"op": "add"|"update"|"remove", "id": string,
   "kind": "definition"|"key_point"|"image"|"formula"|"list"|"example"|"remember"|"fact"|"timeline"|"warning"|"quote"|"diagram"|"graph"|"timer",
   "title": string, "text": string, "items": [string], "image_query": string, "formula": string, "icon": string}]}
Tous les champs sont obligatoires (chaînes vides ou listes vides quand ils ne servent pas).

IMPORTANT : sur cet écran, les images ne peuvent pas s'afficher. N'utilise JAMAIS le type "image" : montre plutôt un graph, un diagram, une formula ou un fact.`;

  /* Lecture d'une réponse JSON *pendant* qu'elle s'écrit : dès que l'en-tête (titre, page, mise en page…)
     est complet on l'annonce, puis chaque bloc dès que son objet se ferme. On relit tout le texte reçu à
     chaque fois (quelques Ko : c'est instantané) et on ne signale que les nouveautés. */
  function streamReader(onMeta, onOp) {
    let metaSent = false, opsSent = 0, waiting = [];
    const sendOp = (op) => {
      const clean1 = sanitize({ operations: [op] }).operations[0];
      if (clean1) onOp(clean1);
    };
    const sendMeta = (m) => {
      if (metaSent) return;
      metaSent = true;
      const { operations, ...head } = m || {};
      onMeta(sanitize(head));
      waiting.forEach(sendOp);
      waiting = [];
    };
    function scan(text) {
      const begin = text.indexOf("{");
      if (begin < 0) return { ops: [] };
      let depth = 0, inStr = false, esc = false, opStart = -1, inOps = false, head = null, whole = null;
      const ops = [];
      for (let i = begin; i < text.length; i++) {
        const c = text[i];
        if (inStr) {
          if (esc) esc = false;
          else if (c === "\\") esc = true;
          else if (c === '"') inStr = false;
          continue;
        }
        if (c === '"') inStr = true;
        else if (c === "{") { depth++; if (inOps && depth === 3) opStart = i; }
        else if (c === "[") {
          depth++;
          if (depth === 2) {
            inOps = true;
            const key = text.lastIndexOf('"operations"', i);
            if (key > begin) {
              try { head = JSON.parse(text.slice(begin, key).trimEnd().replace(/,$/, "") + "}"); } catch (e) { head = null; }
            }
          }
        } else if (c === "]") { depth--; if (depth === 1) inOps = false; }
        else if (c === "}") {
          depth--;
          if (inOps && depth === 2 && opStart >= 0) {
            try { ops.push(JSON.parse(text.slice(opStart, i + 1))); } catch (e) { /* bloc incomplet */ }
            opStart = -1;
          } else if (depth === 0) {
            try { whole = JSON.parse(text.slice(begin, i + 1)); } catch (e) { whole = null; }
            break;
          }
        }
      }
      return { head, ops, whole };
    }
    return {
      update(text) {
        const { head, ops, whole } = scan(text || "");
        // L'en-tête n'est fiable que s'il contient la décision de page (sinon on attend la fin).
        if (!metaSent && head && "new_page" in head) sendMeta(head);
        if (!metaSent && whole) sendMeta(whole);
        for (; opsSent < ops.length; opsSent++) {
          if (metaSent) sendOp(ops[opsSent]); else waiting.push(ops[opsSent]);
        }
      },
      // Fin de réponse : on rattrape tout ce que la lecture au fil de l'eau aurait raté.
      finish(full) {
        full = full && typeof full === "object" ? full : {};
        sendMeta(full);
        const all = Array.isArray(full.operations) ? full.operations : [];
        for (; opsSent < all.length; opsSent++) sendOp(all[opsSent]);
      },
    };
  }

  // Demande au modèle. `on.meta(enTête)` et `on.op(bloc)` sont appelés au fur et à mesure.
  async function ask(payload, on = {}) {
    const reader = streamReader(on.meta || (() => {}), on.op || (() => {}));
    if (!inArtifact) {
      const r = await fetch("/api/board/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!r.ok || !r.body) {
        const data = await r.json().catch(() => ({}));
        throw new Error(data.error || `Erreur ${r.status}`);
      }
      const dec = new TextDecoder();
      const rd = r.body.getReader();
      let text = "", rest = "", final = null;
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        rest += dec.decode(value, { stream: true });
        let nl;
        while ((nl = rest.indexOf("\n")) >= 0) {
          const line = rest.slice(0, nl).trim();
          rest = rest.slice(nl + 1);
          if (!line) continue;
          const msg = JSON.parse(line);
          if (msg.d) { text += msg.d; reader.update(text); }
          else if (msg.error) throw new Error(msg.error);
          else if (msg.done) final = msg.done;
        }
      }
      if (!final) throw new Error("réponse coupée");
      reader.finish(final);
      return sanitize(final);
    }
    await ready;
    if (!caps.sample) throw new Error("l'IA de Claude n'est pas disponible sur cette page.");
    const prompt = `${await getSystem()}\n${FORMAT}\n\n${userMessage(payload)}`;
    try {
      const res = await caps.sample(prompt, {
        modelTier: "default", cache: false,
        onText: ({ text }) => reader.update(text),
      });
      const text = (res && res.text) || "";
      const a = text.indexOf("{"), b = text.lastIndexOf("}");
      const full = JSON.parse(text.slice(a, b + 1));
      reader.finish(full);
      return sanitize(full);
    } catch (e) {
      if (e && e.code === "rate_limited") throw new Error("trop de demandes d'un coup, on réessaie dans un instant.");
      if (e && e.code === "not_granted") throw new Error("accès à Claude refusé pour cette page.");
      throw new Error((e && e.message) || "réponse illisible");
    }
  }

  async function status() {
    if (inArtifact) {
      await ready;
      return { ai: !!caps.sample, label: caps.sample ? "IA de Claude connectée" : "IA de Claude indisponible ici : seule la démo fonctionne" };
    }
    const s = await (await fetch("/api/status")).json();
    return { ai: !!s.ai, label: s.ai ? `IA connectée (${s.model})` : "Clé Claude introuvable : seule la démo fonctionne" };
  }

  window.TMAI = { inArtifact, ask, status, ready, streamReader, dictation: () => caps.dictation };
})();
