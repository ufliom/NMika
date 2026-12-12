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

    def test_parole_vide(self):
        self.assertEqual(self.post({"speech": "  "})["operations"], [])

    def test_page_statique(self):
        with urllib.request.urlopen(self.base + "/") as r:
            self.assertIn(b"Tableau magique", r.read())


if __name__ == "__main__":
    unittest.main()
