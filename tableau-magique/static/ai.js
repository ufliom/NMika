/* Connexion à l'IA.
   - En local : POST /api/board (server.py appelle Claude avec ta clé).
   - Publié comme page Claude (artifact) : l'IA du compte Claude de la personne, via claude.use("sample"),
     et la dictée de Claude via claude.use("dictation"). */
(function () {
  const inArtifact = !!(window.claude && typeof window.claude.use === "function");
  const KINDS = ["definition", "key_point", "image", "formula", "list", "example", "remember", "fact", "timeline", "warning", "quote"];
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
      });
    }
    return {
      subject: clean(data.subject, 30),
      theme: THEMES.includes(data.theme) ? data.theme : "",
      new_page: !!data.new_page,
      page_title: clean(data.page_title, 80),
      page_subtitle: clean(data.page_subtitle, 120),
      operations: ops,
    };
  }

  function userMessage(p) {
    const lines = (p.board || []).slice(0, 12).map((b) => {
      let d = b.title || "";
      if (b.text) d += ` — ${b.text}`;
      if (b.items && b.items.length) d += " — " + b.items.join(" / ");
      if (b.formula) d += ` — ${b.formula}`;
      return `- [${b.id}] (${b.kind}) ${d}`.slice(0, 400);
    });
    return `MATIÈRE ACTUELLE : ${clean(p.subject, 30) || "inconnue"}\n` +
      `PAGE ${(p.page_index || 0) + 1} — titre actuel : ${clean(p.page_title, 80) || "(aucun)"}\n\n` +
      `TABLEAU :\n${lines.join("\n") || "(page vide)"}\n\n` +
      `CONTEXTE (dit juste avant) :\n${clean(p.context, 3000) || "(début du cours)"}\n\n` +
      `NOUVELLE PAROLE :\n${clean(p.speech, 3000)}`;
  }

  const FORMAT = `
FORMAT DE RÉPONSE : réponds uniquement par un objet JSON, sans texte autour :
{"subject": string, "theme": "ocean"|"foret"|"braise"|"aurore"|"encre"|"solaire", "new_page": boolean,
 "page_title": string, "page_subtitle": string,
 "operations": [{"op": "add"|"update"|"remove", "id": string,
   "kind": "definition"|"key_point"|"image"|"formula"|"list"|"example"|"remember"|"fact"|"timeline"|"warning"|"quote",
   "title": string, "text": string, "items": [string], "image_query": string, "formula": string}]}
Tous les champs sont obligatoires (chaînes vides ou listes vides quand ils ne servent pas).`;

  async function ask(payload) {
    if (!inArtifact) {
      const r = await fetch("/api/board", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Erreur ${r.status}`);
      return sanitize(data);
    }
    await ready;
    if (!caps.sample) throw new Error("l'IA de Claude n'est pas disponible sur cette page.");
    const prompt = `${await getSystem()}\n${FORMAT}\n\n${userMessage(payload)}`;
    try {
      return sanitize(await caps.sample.json(prompt, { modelTier: "quick", cache: false }));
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

  window.TMAI = { inArtifact, ask, status, ready, dictation: () => caps.dictation };
})();
