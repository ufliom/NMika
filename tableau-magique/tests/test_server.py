"""Tests du serveur, sans appeler la vraie API (client Claude simulé)."""

import json
import sys
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server  # noqa: E402

# Par défaut on teste le chemin « API » ; le chemin « abonnement » a son propre test.
server.BACKEND = "api"
server.MODEL = "claude-opus-5-5"

REPONSE = {
    "subject": "Maths",
    "theme": "ocean",
    "new_page": False,
    "page_title": "Le théorème de Pythagore",
    "page_subtitle": "Géométrie · Triangles rectangles",
    "layout": "focus", "mode": "", "background": "", "command": "",
    "operations": [
        {"op": "add", "id": "f-pyth", "kind": "formula", "title": "Pythagore", "text": "c est l'hypoténuse",
         "items": [], "image_query": "", "formula": "a^2 + b^2 = c^2", "icon": ""},
    ],
}


class FakeMessages:
    def __init__(self, text, stop_reason="end_turn"):
        self.text, self.stop_reason, self.calls = text, stop_reason, []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return SimpleNamespace(stop_reason=self.stop_reason,
                               content=[SimpleNamespace(type="text", text=self.text)])


def fake_client(text, stop_reason="end_turn"):
    m = FakeMessages(text, stop_reason)
    return SimpleNamespace(messages=m, beta=SimpleNamespace(messages=m)), m


class TestSanitize(unittest.TestCase):
    def test_borne_et_nettoie(self):
        out = server.sanitize({
            "theme": "inconnu",
            "operations": [{"op": "add", "id": "x", "kind": "bizarre", "title": "  a\n b  ", "text": "t" * 999,
                            "items": ["un", "", 3], "image_query": "", "formula": ""},
                           {"op": "supprimer", "id": "y"}],
        })
        self.assertEqual(out["theme"], "ocean")
        self.assertEqual(len(out["operations"]), 1)
        op = out["operations"][0]
        self.assertEqual(op["kind"], "key_point")
        self.assertEqual(op["title"], "a b")
        self.assertEqual(len(op["text"]), 320)
        self.assertEqual(op["items"], ["un"])

    def test_message_contient_le_tableau(self):
        msg = server.build_user_message({"speech": "bonjour", "board": [
            {"id": "d1", "kind": "definition", "title": "Atome", "text": "plus petite partie"}]})
        self.assertIn("[d1] (definition) Atome — plus petite partie", msg)
        self.assertIn("1 blocs (definition x1)", msg)
        self.assertIn("NOUVELLE PAROLE :\nbonjour", msg)

    def test_plan_et_champs_inconnus(self):
        msg = server.build_user_message({"speech": "x", "plan": ["Intro", "L'IA dans l'usine"], "page_index": 1})
        self.assertIn("1. Intro\n2. L'IA dans l'usine", msg)
        self.assertIn("PAGE ACTUELLE (n°2)", msg)
        out = server.sanitize({"layout": "bizarre", "mode": "nuit", "background": "lignes", "command": "effacer",
                               "operations": [{"op": "add", "id": "s", "kind": "diagram", "items": ["A | a", "B | b"],
                                               "icon": "🏭"}]})
        self.assertEqual((out["layout"], out["mode"], out["background"], out["command"]), ("", "nuit", "lignes", "effacer"))
        self.assertEqual(out["operations"][0]["kind"], "diagram")
        self.assertEqual(out["operations"][0]["icon"], "🏭")


class TestAskClaude(unittest.TestCase):
    def tearDown(self):
        server._client = None

    def test_reponse_valide(self):
        server._client, calls = fake_client(json.dumps(REPONSE))
        out = server.ask_claude({"speech": "a carré plus b carré égale c carré"})
        self.assertEqual(out["page_title"], "Le théorème de Pythagore")
        self.assertEqual(out["operations"][0]["formula"], "a^2 + b^2 = c^2")
        self.assertEqual(out["layout"], "focus")
        kw = calls.calls[0]
        self.assertEqual(kw["model"], server.MODEL)
        self.assertEqual(kw["output_config"]["format"]["type"], "json_schema")
        self.assertEqual(kw["fallbacks"], "default")

    def test_refus(self):
        server._client, _ = fake_client("", stop_reason="refusal")
        self.assertEqual(server.ask_claude({"speech": "x"})["operations"], [])


FAKE_CLAUDE = r"""
import json, sys
log = open(LOG, "a")
log.write(json.dumps({"argv": sys.argv[1:]}) + "\n")
for line in sys.stdin:
    msg = json.loads(line)
    log.write(json.dumps({"stdin": msg["message"]["content"]}) + "\n"); log.flush()
    out = json.dumps(REPONSE)
    for i in range(0, len(out), 40):
        ev = {"type": "stream_event", "event": {"type": "content_block_delta",
              "delta": {"type": "input_json_delta", "partial_json": out[i:i + 40]}}}
        print(json.dumps(ev), flush=True)
    print(json.dumps({"type": "result", "is_error": False, "result": "", "structured_output": REPONSE}), flush=True)
"""


@unittest.skipIf(sys.platform.startswith("win"), "faux script avec shebang")
class TestAbonnement(unittest.TestCase):
    """Chemin « abonnement » : on remplace la commande `claude` par un faux script qui parle stream-json."""

    def setUp(self):
        import tempfile

        self.dir = tempfile.mkdtemp()
        self.log = Path(self.dir) / "log.jsonl"
        fake = Path(self.dir) / "claude"
        fake.write_text(
            "#!" + sys.executable + "\n" + f"LOG = {str(self.log)!r}\nREPONSE = {REPONSE!r}\n" + FAKE_CLAUDE,
            encoding="utf-8",
        )
        fake.chmod(0o755)
        self.old = (server.BACKEND, server.CLAUDE_BIN)
        server.BACKEND, server.CLAUDE_BIN = "abonnement", str(fake)
        server.SESSION.close()

    def tearDown(self):
        server.SESSION.close()
        server.BACKEND, server.CLAUDE_BIN = self.old

    def entries(self):
        return [json.loads(line) for line in self.log.read_text(encoding="utf-8").splitlines()]

    def test_flux_et_processus_garde_ouvert(self):
        events = list(server.stream_board({"speech": "a carré plus b carré égale c carré"}))
        morceaux = "".join(v for k, v in events if k == "d")
        self.assertEqual(json.loads(morceaux)["page_title"], "Le théorème de Pythagore")
        self.assertEqual(events[-1][0], "done")
        self.assertEqual(events[-1][1]["layout"], "focus")
        # Deuxième phrase : même processus (un seul lancement dans le journal).
        out = server.ask_claude({"speech": "et maintenant un exemple"})
        self.assertEqual(out["subject"], "Maths")
        log = self.entries()
        launches = [e for e in log if "argv" in e]
        self.assertEqual(len(launches), 1)
        argv = launches[0]["argv"]
        self.assertIn("--json-schema", argv)
        self.assertIn("stream-json", argv)
        self.assertEqual(argv[argv.index("--tools") + 1], "")
        self.assertIn("a carré plus b carré", log[1]["stdin"])
        self.assertTrue(server.has_credentials())

    def test_relance_si_le_processus_meurt(self):
        list(server.stream_board({"speech": "première phrase du cours"}))
        server.SESSION.proc[0].kill()
        server.SESSION.proc[0].wait()
        out = dict(server.stream_board({"speech": "deuxième phrase du cours"}))
        self.assertEqual(out["done"]["subject"], "Maths")


class TestHttp(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server._client, _ = fake_client(json.dumps(REPONSE))
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        cls.base = f"http://127.0.0.1:{cls.httpd.server_address[1]}"
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        server._client = None

    def post(self, body):
        req = urllib.request.Request(self.base + "/api/board", data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read())

    def test_board(self):
        out = self.post({"speech": "Aujourd'hui, le théorème de Pythagore", "board": []})
        self.assertEqual(out["subject"], "Maths")

    def test_flux(self):
        req = urllib.request.Request(self.base + "/api/board/stream", data=json.dumps({"speech": "Pythagore"}).encode(),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req) as r:
            lines = [json.loads(line) for line in r.read().decode().splitlines() if line.strip()]
        self.assertEqual(lines[-1]["done"]["subject"], "Maths")

    def test_parole_vide(self):
        self.assertEqual(self.post({"speech": "  "})["operations"], [])

    def test_page_statique(self):
        with urllib.request.urlopen(self.base + "/") as r:
            self.assertIn(b"Tableau magique", r.read())


if __name__ == "__main__":
    unittest.main()
