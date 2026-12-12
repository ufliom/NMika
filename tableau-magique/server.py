"""Tableau magique : serveur local.

Sert l'interface (dossier static/) et expose POST /api/board : on lui envoie ce que
le prof vient de dire + l'état du tableau, Claude répond par des opérations
(ajouter / modifier / retirer des blocs, changer de page).

Lancement :  python3 server.py   puis ouvrir http://localhost:8000
"""

from __future__ import annotations

import json
import os
import sys
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
MODEL = os.environ.get("TABLEAU_MODEL", "claude-opus-5-5")
EFFORT = os.environ.get("TABLEAU_EFFORT", "low")  # vitesse avant tout : c'est du direct
MAX_BODY = 200_000

# Modèles qui acceptent le repli automatique côté serveur en cas de refus.
FALLBACK_MODELS = {"claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-1", "claude-fable-5-2"}

KINDS = [
    "definition",  # mot + définition
    "key_point",   # idée clé développée
    "image",       # illustration cherchée sur Wikipédia
    "formula",     # formule / équation (LaTeX)
    "list",        # liste à puces
    "example",     # exemple concret
    "remember",    # « À retenir »
    "fact",        # chiffre clé : title = le chiffre, text = ce qu'il mesure
    "timeline",    # frise : items au format « date | événement »
    "warning",     # piège / erreur fréquente
    "quote",       # citation : text = citation, title = auteur
]
THEMES = ["ocean", "foret", "braise", "aurore", "encre", "solaire"]

RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "subject": {"type": "string"},
        "theme": {"type": "string", "enum": THEMES},
        "new_page": {"type": "boolean"},
        "page_title": {"type": "string"},
        "page_subtitle": {"type": "string"},
        "operations": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "op": {"type": "string", "enum": ["add", "update", "remove"]},
                    "id": {"type": "string"},
                    "kind": {"type": "string", "enum": KINDS},
                    "title": {"type": "string"},
                    "text": {"type": "string"},
                    "items": {"type": "array", "items": {"type": "string"}},
                    "image_query": {"type": "string"},
                    "formula": {"type": "string"},
                },
                "required": ["op", "id", "kind", "title", "text", "items", "image_query", "formula"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["subject", "theme", "new_page", "page_title", "page_subtitle", "operations"],
    "additionalProperties": False,
}

SYSTEM_PROMPT = """Tu es le « tableau magique » d'une salle de classe française. Un professeur parle \
devant ses élèves ; tu reçois sa parole transcrite en direct, morceau par morceau, et tu construis \
au vidéoprojecteur un tableau de cours magnifique, clair et vivant, comme le ferait un excellent \
professeur doublé d'un graphiste.

Ce que tu reçois à chaque fois :
- NOUVELLE PAROLE : ce que le prof vient de dire (transcription automatique : fautes possibles, \
ponctuation absente, mots mal reconnus — devine le sens, corrige l'orthographe).
- CONTEXTE : ce qu'il a dit juste avant sur cette page.
- TABLEAU : les blocs déjà affichés sur la page actuelle (id, type, contenu).

Ce que tu renvoies : uniquement des opérations sur le tableau.

Règles de contenu :
- Le tableau n'est PAS une transcription. Tu synthétises : quelques mots forts, des définitions \
nettes, des chiffres, des formules, des images. Un élève doit comprendre la page en 10 secondes.
- Textes courts : un title de 1 à 6 mots ; un text de 25 mots maximum ; 3 à 5 items maximum \
par liste, 8 mots maximum chacun. Pas de phrases creuses.
- N'invente rien d'important que le prof n'a pas dit ; tu peux juste rendre ses propos plus \
précis et corriger une erreur évidente de transcription.
- Si la nouvelle parole n'apporte rien (hésitations, discipline, « ouvrez vos cahiers »…), \
renvoie operations = [] et ne change rien d'autre.
- Préfère mettre à jour un bloc existant (op "update", même id) plutôt que d'en créer un doublon.
- Une page contient au plus 7 blocs. Au-delà, ou quand le prof passe clairement à une nouvelle \
partie ou notion (« passons à… », « deuxième partie », sujet différent), mets new_page = true : \
le tableau change alors de diapositive et les opérations s'appliquent à la nouvelle page vide.
- Ajoute une image (kind "image") dès qu'une notion se visualise bien : objet, lieu, personnage, \
organe, phénomène, œuvre. image_query = le titre probable de l'article Wikipédia (ex : \
"Chloroplaste", "Prise de la Bastille", "Théorème de Pythagore"). title = légende courte. \
Au plus 2 images par page.
- Formules et équations : kind "formula", formula en LaTeX sans les $ (ex : "a^2 + b^2 = c^2"), \
title = nom de la formule, text = signification des lettres en une ligne si utile.
- kind "fact" pour un chiffre marquant : title = le chiffre avec son unité (ex : "1789", \
"300 000 km/s"), text = ce qu'il représente.
- kind "timeline" : items au format "date | événement".
- kind "remember" pour l'essentiel à retenir de la page (un seul par page, mis à jour au fil du cours).
- kind "quote" : text = la citation, title = l'auteur.
- Les champs inutiles pour un type de bloc restent vides ("" ou []).

Règles de forme :
- id : court et stable, en minuscules (ex : "def-photosynthese", "img-chloroplaste").
- Pour "remove", seul l'id compte.
- subject : la matière en un mot (ex : "SVT", "Histoire", "Maths", "Physique-Chimie", "Français").
- theme : l'ambiance de couleur adaptée au sujet — ocean (sciences, maths, physique), foret \
(SVT, nature, géographie), braise (histoire, guerres, révolutions), aurore (arts, littérature, \
langues), encre (philosophie, économie), solaire (énergie, chimie, sujets joyeux). Garde le même \
thème tant que la matière ne change pas.
- page_title : le titre de la page actuelle (court, percutant) ; page_subtitle : une ligne qui \
situe la page (ex : "Chapitre 3 · La nutrition des plantes"). Mets-les à jour si tu comprends \
mieux le sujet. Ne laisse jamais page_title vide si le cours a commencé.
- Tout est en français."""


def _clean_str(value, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    return " ".join(value.split())[:limit]


def sanitize(data: dict) -> dict:
    """Borne et nettoie la réponse du modèle avant de l'envoyer au navigateur."""
    ops = []
    for op in (data.get("operations") or [])[:12]:
        if not isinstance(op, dict) or op.get("op") not in ("add", "update", "remove"):
            continue
        kind = op.get("kind") if op.get("kind") in KINDS else "key_point"
        block_id = _clean_str(op.get("id"), 60) or f"b-{len(ops)}"
        items = [_clean_str(i, 120) for i in (op.get("items") or []) if isinstance(i, str)]
        ops.append(
            {
                "op": op["op"],
                "id": block_id,
                "kind": kind,
                "title": _clean_str(op.get("title"), 90),
                "text": _clean_str(op.get("text"), 320),
                "items": [i for i in items if i][:6],
                "image_query": _clean_str(op.get("image_query"), 90),
                "formula": (op.get("formula") or "")[:300] if isinstance(op.get("formula"), str) else "",
            }
        )
    theme = data.get("theme") if data.get("theme") in THEMES else "ocean"
    return {
        "subject": _clean_str(data.get("subject"), 30),
        "theme": theme,
        "new_page": bool(data.get("new_page")),
        "page_title": _clean_str(data.get("page_title"), 80),
        "page_subtitle": _clean_str(data.get("page_subtitle"), 120),
        "operations": ops,
    }


def build_user_message(payload: dict) -> str:
    board = payload.get("board") or []
    lines = []
    for b in board[:12]:
        if not isinstance(b, dict):
            continue
        detail = b.get("title", "")
        if b.get("text"):
            detail += f" — {b['text']}"
        if b.get("items"):
            detail += " — " + " / ".join(b["items"])
        if b.get("formula"):
            detail += f" — {b['formula']}"
        lines.append(f"- [{b.get('id')}] ({b.get('kind')}) {detail}"[:400])
    board_txt = "\n".join(lines) or "(page vide)"
    return (
        f"MATIÈRE ACTUELLE : {_clean_str(payload.get('subject'), 30) or 'inconnue'}\n"
        f"PAGE {int(payload.get('page_index') or 0) + 1} — titre actuel : "
        f"{_clean_str(payload.get('page_title'), 80) or '(aucun)'}\n\n"
        f"TABLEAU :\n{board_txt}\n\n"
        f"CONTEXTE (dit juste avant) :\n{_clean_str(payload.get('context'), 3000) or '(début du cours)'}\n\n"
        f"NOUVELLE PAROLE :\n{_clean_str(payload.get('speech'), 3000)}"
    )


_client = None


def get_client():
    global _client
    if _client is None:
        import anthropic

        _client = anthropic.Anthropic()
    return _client


def ask_claude(payload: dict) -> dict:
    client = get_client()
    params = dict(
        model=MODEL,
        max_tokens=4000,
        system=[{"type": "text", "text": SYSTEM_PROMPT, "cache_control": {"type": "ephemeral"}}],
        messages=[{"role": "user", "content": build_user_message(payload)}],
        output_config={"effort": EFFORT, "format": {"type": "json_schema", "schema": RESPONSE_SCHEMA}},
    )
    if MODEL in FALLBACK_MODELS:
        response = client.beta.messages.create(
            betas=["server-side-fallback-2026-07-01"], fallbacks="default", **params
        )
    else:
        response = client.messages.create(**params)

    if response.stop_reason == "refusal":
        return sanitize({"operations": [], "theme": payload.get("theme")})
    text = next((b.text for b in response.content if b.type == "text"), "")
    return sanitize(json.loads(text))


def has_credentials() -> bool:
    if os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"):
        return True
    return (Path.home() / ".config" / "anthropic").exists()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC), **kwargs)

    def log_message(self, fmt, *args):  # journal plus discret
        if "/api/" in (args[0] if args else ""):
            sys.stderr.write("[tableau] " + (fmt % args) + "\n")

    def _json(self, status: int, data: dict):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/status":
            return self._json(200, {"ai": has_credentials(), "model": MODEL})
        return super().do_GET()

    def do_POST(self):
        if self.path != "/api/board":
            return self._json(404, {"error": "introuvable"})
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            return self._json(413, {"error": "requête trop grosse"})
        try:
            payload = json.loads(self.rfile.read(length))
        except (ValueError, UnicodeDecodeError):
            return self._json(400, {"error": "JSON invalide"})
        if not _clean_str(payload.get("speech"), 10):
            return self._json(200, sanitize({"operations": []}))
        try:
            return self._json(200, ask_claude(payload))
        except Exception as exc:  # on renvoie l'erreur à l'interface au lieu de planter le cours
            name = type(exc).__name__
            sys.stderr.write(f"[tableau] erreur Claude : {name}: {exc}\n")
            status = getattr(exc, "status_code", None) or HTTPStatus.BAD_GATEWAY
            return self._json(int(status), {"error": f"{name}: {exc}"[:300]})


def main():
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Tableau magique prêt : http://localhost:{port}   (modèle : {MODEL})")
    if not has_credentials():
        print("⚠  Aucune clé Claude trouvée : seul le mode démo marchera.")
        print("   Connecte-toi avec `ant auth login` ou définis ANTHROPIC_API_KEY.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nÀ bientôt !")


if __name__ == "__main__":
    main()
