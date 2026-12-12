"""Tableau magique : serveur local.

Sert l'interface (dossier static/) et expose POST /api/board : on lui envoie ce que
le prof vient de dire + l'état du tableau, Claude répond par des opérations
(ajouter / modifier / retirer des blocs, changer de page).

Lancement :  python3 server.py   puis ouvrir http://localhost:8000
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import queue
import tempfile
import threading
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
# Deux façons de parler à Claude :
#  - "abonnement" : passe par Claude Code (commande `claude`), connecté à ton abonnement Claude ;
#  - "api"        : passe par l'API avec une clé (ANTHROPIC_API_KEY).
# "auto" choisit l'API si une clé est définie, sinon l'abonnement si `claude` est installé.
BACKEND = os.environ.get("TABLEAU_BACKEND", "auto").lower()
CLAUDE_BIN = os.environ.get("TABLEAU_CLAUDE_BIN") or shutil.which("claude")


def backend() -> str:
    if BACKEND in ("api", "abonnement"):
        return BACKEND
    if os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"):
        return "api"
    return "abonnement" if CLAUDE_BIN else "api"


# Par l'abonnement, on prend Sonnet par défaut : rapide, et ça use moins ton quota.
MODEL = os.environ.get("TABLEAU_MODEL") or ("sonnet" if backend() == "abonnement" else "claude-opus-5-5")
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
    "diagram",     # schéma : items = étapes « Étape | précision », reliées par des flèches
    "graph",       # courbe : formula = expression en x (syntaxe calculatrice), items = [xmin, xmax]
    "timer",       # minuteur : text = durée (« 5 min »)
]
LAYOUTS = ["", "grille", "focus", "schema", "titre", "comparaison"]
MODES = ["", "jour", "nuit"]
BACKGROUNDS = ["", "points", "grille", "lignes", "uni", "aurore"]
COMMANDS = ["", "suivante", "precedente", "effacer"]
THEMES = ["ocean", "foret", "braise", "aurore", "encre", "solaire"]

RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "subject": {"type": "string"},
        "theme": {"type": "string", "enum": THEMES},
        "new_page": {"type": "boolean"},
        "page_title": {"type": "string"},
        "page_subtitle": {"type": "string"},
        "layout": {"type": "string", "enum": LAYOUTS},
        "mode": {"type": "string", "enum": MODES},
        "background": {"type": "string", "enum": BACKGROUNDS},
        "command": {"type": "string", "enum": COMMANDS},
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
                    "icon": {"type": "string"},
                },
                "required": ["op", "id", "kind", "title", "text", "items", "image_query", "formula", "icon"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["subject", "theme", "new_page", "page_title", "page_subtitle", "layout", "mode",
                 "background", "command", "operations"],
    "additionalProperties": False,
}

SYSTEM_PROMPT = json.loads((STATIC / "prompt.json").read_text(encoding="utf-8"))["system"]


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
                "icon": _clean_str(op.get("icon"), 8),
            }
        )
    theme = data.get("theme") if data.get("theme") in THEMES else "ocean"
    return {
        "subject": _clean_str(data.get("subject"), 30),
        "theme": theme,
        "new_page": bool(data.get("new_page")),
        "page_title": _clean_str(data.get("page_title"), 80),
        "page_subtitle": _clean_str(data.get("page_subtitle"), 120),
        "layout": data.get("layout") if data.get("layout") in LAYOUTS else "",
        "mode": data.get("mode") if data.get("mode") in MODES else "",
        "background": data.get("background") if data.get("background") in BACKGROUNDS else "",
        "command": data.get("command") if data.get("command") in COMMANDS else "",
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
            detail += " — " + " / ".join(str(i) for i in b["items"])
        if b.get("formula"):
            detail += f" — {b['formula']}"
        lines.append(f"- [{b.get('id')}] ({b.get('kind')}) {detail}"[:400])
    kinds = [b.get("kind") for b in board if isinstance(b, dict)]
    counts = ", ".join(f"{k} x{kinds.count(k)}" for k in sorted(set(kinds), key=str)) or "aucun"
    plan = [_clean_str(t, 80) or "(sans titre)" for t in (payload.get("plan") or [])[:30]]
    plan_txt = "\n".join(f"{i + 1}. {t}" for i, t in enumerate(plan)) or "(début du cours)"
    page_index = int(payload.get("page_index") or 0)
    return (
        f"MATIÈRE ACTUELLE : {_clean_str(payload.get('subject'), 30) or 'inconnue'}\n"
        f"PLAN :\n{plan_txt}\n\n"
        f"PAGE ACTUELLE (n°{page_index + 1}) : « {_clean_str(payload.get('page_title'), 80) or 'sans titre'} » "
        f"({_clean_str(payload.get('layout'), 20) or 'grille'}) : {len(lines)} blocs ({counts})\n"
        f"{chr(10).join(lines) or '(page vide)'}\n\n"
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


_prompt_file = None


def _prompt_path() -> str:
    global _prompt_file
    if _prompt_file is None or not Path(_prompt_file).exists():
        fd, _prompt_file = tempfile.mkstemp(prefix="tableau-prompt-", suffix=".txt")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(SYSTEM_PROMPT)
    return _prompt_file


class ClaudeCodeSession:
    """Un seul `claude` lancé en continu (pas de démarrage à chaque phrase), qui répond au fil de l'eau.

    On lui envoie chaque phrase comme un nouveau message ; il renvoie des événements JSON ligne par ligne.
    Les morceaux de la réponse (input_json_delta) partent tout de suite vers le navigateur.
    Toutes les MAX_TURNS phrases, on repart d'un processus neuf pour que l'historique ne s'allonge pas.
    """

    MAX_TURNS = 20
    TIMEOUT = 90

    def __init__(self):
        self.lock = threading.Lock()
        self.proc = None  # (Popen, file d'attente des lignes)
        self.turns = 0
        self.unfinished = 0  # réponses abandonnées à vider avant la suivante

    def _spawn(self):
        cmd = [
            CLAUDE_BIN, "-p",
            "--input-format", "stream-json",
            "--output-format", "stream-json",
            "--verbose",
            "--include-partial-messages",
            "--json-schema", json.dumps(RESPONSE_SCHEMA, ensure_ascii=True, separators=(",", ":")),
            "--system-prompt-file", _prompt_path(),
            "--tools", "",
            "--no-session-persistence",
            "--strict-mcp-config",
            "--setting-sources", "",
            "--model", MODEL,
            "--effort", EFFORT,
        ]
        proc = subprocess.Popen(
            cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding="utf-8", bufsize=1, cwd=tempfile.gettempdir(),
        )
        lines = queue.Queue()

        def pump():
            try:
                for line in proc.stdout:
                    lines.put(line)
            finally:
                lines.put(None)

        threading.Thread(target=pump, daemon=True).start()
        self.proc = (proc, lines)
        self.turns = 0
        self.unfinished = 0

    def _alive(self) -> bool:
        return self.proc is not None and self.proc[0].poll() is None

    def close(self):
        if self.proc is not None:
            try:
                self.proc[0].kill()
            except OSError:
                pass
        self.proc = None

    def warm(self):
        """Lance `claude` à l'avance, pour que la première phrase soit aussi rapide que les autres."""
        with self.lock:
            if not self._alive():
                self._spawn()

    def _next(self, lines):
        try:
            line = lines.get(timeout=self.TIMEOUT)
        except queue.Empty:
            self.close()
            raise RuntimeError("Claude Code ne répond plus") from None
        if line is None:
            return None
        try:
            return json.loads(line)
        except ValueError:
            return {}

    def stream(self, payload: dict):
        """Génère ("d", morceau de JSON) au fil de l'eau, puis ("done", réponse nettoyée)."""
        message = json.dumps(
            {"type": "user", "message": {"role": "user", "content": build_user_message(payload)}},
            ensure_ascii=False,
        )
        with self.lock:
            for _attempt in range(2):
                if not self._alive():
                    self._spawn()
                proc, lines = self.proc
                # Une réponse précédente a été abandonnée (navigateur fermé) : on la laisse finir.
                while self.unfinished:
                    ev = self._next(lines)
                    if ev is None:
                        break
                    if ev.get("type") == "result":
                        self.unfinished -= 1
                if not self._alive():
                    self.close()
                    continue
                try:
                    proc.stdin.write(message + "\n")
                    proc.stdin.flush()
                except OSError:
                    self.close()
                    continue
                self.unfinished += 1
                started = False
                while True:
                    ev = self._next(lines)
                    if ev is None:
                        break
                    kind = ev.get("type")
                    if kind == "stream_event":
                        delta = (ev.get("event") or {}).get("delta") or {}
                        if delta.get("type") == "input_json_delta" and delta.get("partial_json"):
                            started = True
                            yield "d", delta["partial_json"]
                    elif kind == "result":
                        self.unfinished -= 1
                        self.turns += 1
                        if ev.get("is_error"):
                            raise RuntimeError("Claude Code : " + str(ev.get("result") or ev.get("subtype"))[:240])
                        data = ev.get("structured_output")
                        if not isinstance(data, dict):
                            text = str(ev.get("result") or "")
                            a, b = text.find("{"), text.rfind("}")
                            data = json.loads(text[a:b + 1]) if a >= 0 else {"operations": []}
                        if self.turns >= self.MAX_TURNS:
                            self.close()
                            self._spawn()  # le suivant démarre déjà pendant qu'on affiche
                        yield "done", sanitize(data)
                        return
                self.close()
                if started:
                    raise RuntimeError("Claude Code s'est arrêté en pleine réponse")
            raise RuntimeError("Claude Code ne démarre pas : vérifie qu'il est installé et connecté (tape `claude`).")


SESSION = ClaudeCodeSession()


def stream_board(payload: dict):
    """Réponse au fil de l'eau : ("d", morceau) … puis ("done", réponse complète)."""
    if not _clean_str(payload.get("speech"), 10):
        yield "done", sanitize({"operations": []})
        return
    if backend() == "abonnement":
        yield from SESSION.stream(payload)
    else:
        yield "done", ask_claude(payload)


def ask_claude(payload: dict) -> dict:
    if backend() == "abonnement":
        for kind, value in SESSION.stream(payload):
            if kind == "done":
                return value
        raise RuntimeError("Claude Code n'a rien renvoyé")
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
    if backend() == "abonnement":
        return bool(CLAUDE_BIN)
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

    def _stream(self, payload: dict):
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

        def send(obj):
            self.wfile.write((json.dumps(obj, ensure_ascii=False) + "\n").encode())
            self.wfile.flush()

        try:
            for kind, value in stream_board(payload):
                send({"d": value} if kind == "d" else {"done": value})
        except (BrokenPipeError, ConnectionResetError):
            return
        except Exception as exc:  # l'erreur s'affiche dans le tableau au lieu de planter le cours
            name = type(exc).__name__
            sys.stderr.write(f"[tableau] erreur Claude : {name}: {exc}\n")
            try:
                send({"error": f"{exc}"[:300]})
            except OSError:
                pass

    def do_POST(self):
        if self.path not in ("/api/board", "/api/board/stream"):
            return self._json(404, {"error": "introuvable"})
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            return self._json(413, {"error": "requête trop grosse"})
        try:
            payload = json.loads(self.rfile.read(length))
        except (ValueError, UnicodeDecodeError):
            return self._json(400, {"error": "JSON invalide"})
        if not isinstance(payload, dict):
            return self._json(400, {"error": "JSON invalide"})
        if self.path == "/api/board/stream":
            return self._stream(payload)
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
    url = f"http://localhost:{port}"
    via = "ton abonnement Claude (Claude Code)" if backend() == "abonnement" else "l'API Claude"
    print(f"Tableau magique prêt : {url}   (via {via}, modèle : {MODEL})")
    if not has_credentials():
        print("⚠  Claude introuvable : seul le mode démo marchera.")
        print("   Installe Claude Code et connecte-toi une fois avec la commande `claude`,")
        print("   ou définis ANTHROPIC_API_KEY pour passer par l'API.")
    if backend() == "abonnement" and CLAUDE_BIN:
        threading.Thread(target=SESSION.warm, daemon=True).start()
    if os.environ.get("TABLEAU_NO_BROWSER") != "1":
        import webbrowser

        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nÀ bientôt !")
    finally:
        SESSION.close()


if __name__ == "__main__":
    main()
