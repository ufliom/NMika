// L'« œil » et le « juge » du jeu : appels à Claude (vision + sortie JSON structurée).
//
// Trois moteurs possibles (variable BRICK_AI, sinon choix automatique) :
//   - "claude-code" : passe par Claude Code (`claude -p`) → utilise l'abonnement Claude, sans clé API ;
//   - "api"         : API Claude (ANTHROPIC_API_KEY ou `ant auth login`), facturée à l'usage ;
//   - "demo"        : réponses inventées, pour essayer le jeu sans IA.
// Choix automatique : "api" si ANTHROPIC_API_KEY est défini, sinon "claude-code" si la
// commande `claude` est installée, sinon "demo".

import Anthropic from "@anthropic-ai/sdk";
import { askClaudeCode, claudeCodeAvailable } from "./claude-code.js";
import {
  FORMAT_IDS, COLOR_NAMES, ROTATIONS, GRID, catalogForPrompt, sanitizeBrick, footprint,
} from "../public/catalog.js";

const API_MODEL = process.env.BRICK_MODEL || "claude-opus-5-5";
const CC_MODEL = process.env.BRICK_MODEL || null; // null = le modèle par défaut de Claude Code

let backend = "demo";
let client = null;
let demoReason = null;
let ccVersion = null;

const wanted = process.env.BRICK_DEMO === "1" ? "demo"
  : process.env.BRICK_AI || (process.env.ANTHROPIC_API_KEY ? "api" : "auto");

if (wanted === "demo") {
  demoReason = "mode démo demandé";
} else if (wanted === "api") {
  try { client = new Anthropic(); backend = "api"; } catch { demoReason = "pas d'identifiants pour l'API Claude"; }
} else {
  ccVersion = claudeCodeAvailable();
  if (ccVersion) backend = "claude-code";
  else demoReason = "Claude Code introuvable (installe-le puis connecte-toi avec ton compte Claude)";
}

export function aiStatus() {
  if (backend === "api") return { mode: "api", model: API_MODEL, label: `API Claude (${API_MODEL})` };
  if (backend === "claude-code") return { mode: "claude-code", label: `Claude Code, avec ton abonnement Claude (${ccVersion})` };
  return { mode: "demo", reason: demoReason, label: `mode démo — ${demoReason}` };
}

// ---------- Schémas JSON (sortie structurée) ----------

const BRICK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["format", "color", "x", "y", "z", "rot"],
  properties: {
    format: { type: "string", enum: FORMAT_IDS },
    color: { type: "string", enum: COLOR_NAMES },
    x: { type: "number", description: `colonne du coin gauche, 0 à ${GRID.x - 1}` },
    y: { type: "number", description: `profondeur du coin avant, 0 (côté caméra) à ${GRID.y - 1}` },
    z: { type: "number", description: "étage, 0 = posée sur la table" },
    rot: { type: "integer", enum: ROTATIONS },
  },
};

const TRACK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["bricks"],
  properties: { bricks: { type: "array", items: BRICK_SCHEMA } },
};

const JUDGE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["players"],
  properties: {
    players: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["side", "title", "comment", "highlights", "scores", "bricks"],
        properties: {
          side: { type: "string", enum: ["left", "right"] },
          title: { type: "string", description: "nom rigolo et flatteur de la création, 2 à 6 mots" },
          comment: { type: "string", description: "2 ou 3 phrases chaleureuses, adressées au joueur par son prénom" },
          highlights: { type: "array", items: { type: "string" }, description: "2 ou 3 points forts très courts" },
          scores: {
            type: "object",
            additionalProperties: false,
            required: ["creativite", "theme", "construction"],
            properties: {
              creativite: { type: "integer" },
              theme: { type: "integer" },
              construction: { type: "integer" },
            },
          },
          bricks: { type: "array", items: BRICK_SCHEMA },
        },
      },
    },
  },
};

// ---------- Prompts ----------

const GEOMETRY_RULES = `Les briques sont des Abrick (Écoiffier) : des briques en plastique pour enfants, faites d'un pavé assez bas surmonté de plots ronds hauts. Reconnais d'abord la famille (taille des plots), puis compte les plots pour le format. Quand on empile, les plots de la brique du dessous s'enfoncent entièrement dans celle du dessus : on ne les voit plus.
Formats possibles (choisis toujours le plus proche) :
${catalogForPrompt()}

Repère de la zone de construction d'un joueur (vue depuis la caméra) :
- x : colonne en plots, de 0 (gauche de l'image) à ${GRID.x - 1} (droite) ;
- y : profondeur en plots, de 0 (le plus près de la caméra) à ${GRID.y - 1} (au fond) ;
- z : étage, 0 = posée sur la table, 1 = sur une brique, etc. (une fenêtre occupe 2 étages) ;
- x, y = coin avant-gauche de la brique ; rot (0, 90, 180, 270) tourne la brique : à 0 le grand côté suit x, à 90 il suit y. Pour une pente, rot indique de quel côté le toit descend (0 = vers l'avant).
Les briques empilées doivent s'appuyer sur celles du dessous (pas de brique qui flotte). Une plaque de base sous la construction ne compte pas.
Les coordonnées sont des nombres entiers.
Le but est un modèle 3D crédible et joli de la construction, pas une précision au millimètre : estime au mieux les parties cachées.`;

const TRACK_SYSTEM = `Tu es l'œil d'un jeu de construction pour enfants. On te montre la zone de construction d'UN joueur, filmée par un téléphone pendant qu'il construit, et la liste des briques déjà repérées.
${GEOMETRY_RULES}

Mets la liste à jour :
- garde les briques déjà repérées avec EXACTEMENT les mêmes valeurs, sauf si elles ont clairement bougé ;
- ajoute les briques nouvellement posées ;
- ne retire une brique que si elle a clairement été enlevée. Une main ou un bras peut cacher des briques : dans le doute, garde-les.
- ignore les briques en vrac sur la table qui ne font pas partie de la construction.`;

const JUDGE_SYSTEM = `Tu es le maître du jeu d'un concours de construction en famille (souvent un adulte et un enfant). Le temps est écoulé : tu vois l'image finale de chaque construction, le thème imposé et les briques repérées pendant la partie.
${GEOMETRY_RULES}

Pour chaque joueur :
1. bricks : la liste finale et complète des briques (pars de la liste repérée pendant la partie, corrige-la avec l'image finale) ;
2. title, comment, highlights : en français, ton enthousiaste et bienveillant d'animateur. Tu parles à voix haute à des enfants : phrases simples, pas d'émoji, pas de critique, seulement du positif et des encouragements concrets sur ce qu'on voit vraiment ;
3. scores (entiers de 5 à 10) pour creativite, theme (respect du thème) et construction (solidité, taille, détails). Tout le monde doit être content : l'écart de total entre les joueurs ne dépasse pas 3 points, et une construction vide ou presque reçoit quand même des encouragements et 5 partout.`;

// ---------- Appels Claude ----------

function imageBlock(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl || "");
  if (!m) throw new Error("image invalide");
  return { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } };
}

async function askClaude(req) {
  if (backend === "claude-code") return askClaudeCode({ ...req, model: CC_MODEL });
  return askClaudeApi(req);
}

async function askClaudeApi({ system, content, schema, effort }) {
  const res = await client.beta.messages.create({
    model: API_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default", // si le modèle refuse, l'API relance sur un modèle de secours
    output_config: { effort, format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new Error("refus du modèle");
  if (res.stop_reason === "max_tokens") throw new Error("réponse tronquée");
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}

// En cas d'échec, réponse de démo pour cet appel (le jeu doit continuer) ;
// si les identifiants API sont refusés, on passe en démo pour de bon.
async function guarded(fn, demoFn) {
  if (backend === "demo") return { ...demoFn(), demo: true };
  try {
    return await fn();
  } catch (e) {
    const noCreds = e?.constructor?.name === "CredentialsError";
    if (noCreds || e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      demoReason = noCreds ? "pas d'identifiants pour l'API Claude" : "identifiants API Claude refusés";
      client = null;
      backend = "demo";
    }
    console.error("[ai] échec de l'appel Claude :", e?.message || e);
    return { ...demoFn(), demo: true, error: String(e?.message || e) };
  }
}

/** Mise à jour incrémentale des briques d'un joueur pendant la construction. */
export async function trackBricks({ image, bricks = [], theme }) {
  const previous = bricks.map(sanitizeBrick);
  return guarded(
    async () => {
      const out = await askClaude({
        system: TRACK_SYSTEM,
        effort: "low",
        schema: TRACK_SCHEMA,
        content: [
          imageBlock(image),
          {
            type: "text",
            text: `Thème de la manche : ${theme || "libre"}\nBriques déjà repérées (${previous.length}) :\n${JSON.stringify(previous)}`,
          },
        ],
      });
      return { bricks: out.bricks.map(sanitizeBrick) };
    },
    () => ({ bricks: demoGrow(previous, 1 + Math.floor(Math.random() * 3)) }),
  );
}

/** Jugement final des deux constructions. */
export async function judge({ theme, players }) {
  return guarded(
    async () => {
      const content = [];
      for (const p of players) {
        content.push({ type: "text", text: `Joueur ${p.side === "left" ? "de gauche" : "de droite"} (side="${p.side}") : ${p.name}. Briques repérées pendant la partie (${(p.bricks || []).length}) : ${JSON.stringify((p.bricks || []).map(sanitizeBrick))}` });
        content.push(imageBlock(p.image));
      }
      content.push({ type: "text", text: `Thème imposé : « ${theme} ». Juge les ${players.length} constructions.` });
      const out = await askClaude({ system: JUDGE_SYSTEM, effort: "medium", schema: JUDGE_SCHEMA, content });
      return { players: players.map((p) => normalizeVerdict(out.players.find((v) => v.side === p.side), p, theme)) };
    },
    () => ({ players: players.map((p) => demoVerdict(p, theme)) }),
  );
}

function normalizeVerdict(v, p, theme) {
  if (!v) return demoVerdict(p, theme);
  const s = (n) => Math.min(10, Math.max(5, Math.round(Number(n) || 7)));
  return {
    side: p.side,
    title: String(v.title || "Une super création"),
    comment: String(v.comment || ""),
    highlights: (v.highlights || []).slice(0, 3).map(String),
    scores: { creativite: s(v.scores?.creativite), theme: s(v.scores?.theme), construction: s(v.scores?.construction) },
    bricks: (v.bricks || []).map(sanitizeBrick),
  };
}

// ---------- Mode démo ----------

const DEMO_COLORS = ["rouge", "bleu", "jaune", "vert fluo", "orange", "blanc", "bleu clair", "rose"];
const DEMO_SHAPES = ["2", "2", "2", "4", "4", "1", "3", "4L", "8", "toit-2x2", "fenetre"];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Ajoute n briques posées sur la table ou sur une brique existante.
function demoGrow(bricks, n) {
  const out = [...bricks];
  const family = bricks[0]?.format.startsWith("maxi") ? "maxi" : bricks.length ? "abrick" : pick(["abrick", "maxi"]);
  for (let i = 0; i < n; i++) {
    const format = `${family}-${pick(DEMO_SHAPES)}`;
    const rot = pick([0, 0, 90]);
    const fp = footprint({ format, rot });
    let x = 3 + Math.floor(Math.random() * Math.max(1, GRID.x - fp.sx - 5));
    let y = 2 + Math.floor(Math.random() * Math.max(1, GRID.y - fp.sy - 3));
    let z = 0;
    const support = out.filter((b) => footprint(b).kind === "brique");
    if (support.length && Math.random() < 0.7) {
      const base = pick(support);
      const bf = footprint(base);
      x = Math.min(GRID.x - fp.sx, base.x + Math.floor(Math.random() * Math.max(1, bf.sx - 1)));
      y = Math.min(GRID.y - fp.sy, base.y);
      z = base.z + bf.h;
    }
    // monte tant que ça chevauche une brique du même étage
    while (out.some((b) => overlaps(b, { format, rot, x, y, z })) && z < GRID.z - 1) z += 1;
    out.push(sanitizeBrick({ format, rot, x, y, z, color: pick(DEMO_COLORS) }));
  }
  return out;
}

function overlaps(a, b) {
  const fa = footprint(a), fb = footprint(b);
  return a.x < b.x + fb.sx && b.x < a.x + fa.sx && a.y < b.y + fb.sy && b.y < a.y + fa.sy &&
    a.z < b.z + fb.h && b.z < a.z + fa.h;
}

function demoVerdict(p, theme) {
  const bricks = (p.bricks && p.bricks.length ? p.bricks.map(sanitizeBrick) : demoGrow([], 8 + Math.floor(Math.random() * 10)));
  const name = p.name || "champion";
  const titles = ["Le chef-d'œuvre", "La création légendaire", "L'œuvre d'art en briques", "Le projet top secret", "La merveille du jour"];
  return {
    side: p.side,
    title: titles[(Math.floor(Date.now() / 1000) + (p.side === "left" ? 0 : 2)) % titles.length],
    comment: [
      `Bravo ${name} ! Avec ${bricks.length} briques, tu as construit quelque chose de vraiment original. J'adore les couleurs que tu as choisies !`,
      `Waouh ${name}, quelle imagination ! On reconnaît bien le thème, et ta construction tient super bien debout.`,
      `${name}, c'est magnifique ! Tu as pensé aux détails, et ça se voit. Continue comme ça !`,
    ][(Math.floor(Date.now() / 1000) + (p.side === "left" ? 0 : 1)) % 3],
    highlights: ["Très créatif", "Belles couleurs", "Bien solide"],
    scores: { creativite: 7 + Math.floor(Math.random() * 4), theme: 7 + Math.floor(Math.random() * 4), construction: 7 + Math.floor(Math.random() * 4) },
    bricks,
  };
}
