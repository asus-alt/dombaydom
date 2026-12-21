#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Небольшие контрактные проверки приёмника заявок (stdlib unittest)."""
import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from lead_capture import LeadHandler, LeadServer, init_db, counts, extract_phone

ORIGIN = "https://rdevlp.ru"
BASE = "/dombaydom/api/lead"


class LeadApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Path(self.tmp.name) / "leads.sqlite"
        init_db(self.db)
        self.srv = LeadServer(("127.0.0.1", 0), LeadHandler, self.db, {ORIGIN})
        self.port = self.srv.server_address[1]
        self.thread = threading.Thread(target=self.srv.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        self.tmp.cleanup()

    def post(self, action, payload, origin=ORIGIN, ctype="application/json"):
        data = json.dumps(payload).encode("utf-8") if not isinstance(payload, bytes) else payload
        req = Request(f"http://127.0.0.1:{self.port}{BASE}/{action}", data=data, method="POST")
        req.add_header("Content-Type", ctype)
        if origin:
            req.add_header("Origin", origin)
        try:
            with urlopen(req, timeout=5) as r:
                return r.status, json.loads(r.read().decode("utf-8")), dict(r.headers)
        except HTTPError as e:
            return e.code, json.loads(e.read().decode("utf-8")), dict(e.headers)

    def test_draft_then_submit_one_card(self):
        sid = "test-session-0000000001"
        body = {"session_id": sid, "name": "Анна", "phone": "8 909 123", "page": "/dombaydom/concepts/main-showcase.html", "notice_shown": True}
        code, res, _ = self.post("snapshot", body)
        self.assertEqual(code, 200); self.assertEqual(res["status"], "draft")
        cid = res["id"]
        self.assertEqual(counts(self.db), {"total": 1, "draft": 1, "submitted": 0})
        body["phone"] = "+7 909 123-45-67"
        code, res, _ = self.post("snapshot", body)
        self.assertEqual(code, 200); self.assertEqual(res["id"], cid)
        self.assertEqual(counts(self.db)["draft"], 1)
        sub = dict(body, consent=True, reason="submit")
        code, res, _ = self.post("submit", sub)
        self.assertEqual(code, 200); self.assertEqual(res["status"], "submitted")
        self.assertEqual(counts(self.db), {"total": 1, "draft": 0, "submitted": 1})
        code, res2, _ = self.post("submit", sub)
        self.assertEqual(code, 200); self.assertTrue(res2["already_submitted"])
        # опоздавший снимок не должен откатить заявку обратно в черновик
        code, res3, _ = self.post("snapshot", body)
        self.assertEqual(code, 200); self.assertEqual(res3["status"], "submitted")
        self.assertEqual(counts(self.db), {"total": 1, "draft": 0, "submitted": 1})

    def test_validation(self):
        base = {"session_id": "test-session-0000000002", "name": "Иван", "phone": "+7 909 000 00 00"}
        self.assertEqual(self.post("snapshot", {**base, "session_id": "bad"})[0], 400)
        self.assertEqual(self.post("snapshot", base, origin="https://evil.example")[0], 403)
        self.assertEqual(self.post("snapshot", base, ctype="application/x-www-form-urlencoded")[0], 415)
        self.assertEqual(self.post("submit", {**base, "phone": "12345", "consent": True})[0], 400)
        self.assertEqual(self.post("submit", {**base, "consent": False})[0], 400)
        code, res, _ = self.post("snapshot", {"session_id": base["session_id"], "name": "", "phone": ""})
        self.assertEqual(code, 200); self.assertTrue(res.get("ignored"))
        self.assertEqual(counts(self.db)["total"], 0)

    def test_honeypot(self):
        body = {"session_id": "test-session-0000000003", "name": "Бот", "phone": "+7 909 000 00 00", "website": "spam", "consent": True}
        code, res, _ = self.post("submit", body)
        self.assertEqual(code, 200); self.assertTrue(res.get("ignored"))
        self.assertEqual(counts(self.db)["total"], 0)

    def test_beacon_text_plain_json(self):
        # sendBeacon из браузера шлёт JSON как text/plain, чтобы не требовать preflight.
        body = json.dumps({"session_id": "test-session-0000000004", "name": "Мария", "phone": "8 909 000-11-22"}).encode("utf-8")
        code, res, _ = self.post("snapshot", body, ctype="text/plain;charset=UTF-8")
        self.assertEqual(code, 200); self.assertEqual(res["status"], "draft")
        self.assertEqual(counts(self.db)["total"], 1)

    def test_cors_preflight(self):
        req = Request(f"http://127.0.0.1:{self.port}{BASE}/snapshot", method="OPTIONS")
        req.add_header("Origin", ORIGIN)
        with urlopen(req, timeout=5) as r:
            self.assertEqual(r.status, 204)
            self.assertEqual(r.headers.get("Access-Control-Allow-Origin"), ORIGIN)
            self.assertIn("POST", r.headers.get("Access-Control-Allow-Methods", ""))
        req = Request(f"http://127.0.0.1:{self.port}{BASE}/snapshot", method="OPTIONS")
        req.add_header("Origin", "https://evil.example")
        try:
            urlopen(req, timeout=5)
            self.fail("ожидался 403")
        except HTTPError as e:
            self.assertEqual(e.code, 403)

    def test_health(self):
        with urlopen(f"http://127.0.0.1:{self.port}{BASE}/health", timeout=5) as r:
            doc = json.loads(r.read().decode("utf-8"))
        self.assertTrue(doc["ok"]); self.assertEqual(doc["delivery"], "stored_only")
        self.assertEqual(doc["integrations"], {"crm": False, "telegram": False})

    def test_phone_country_codes(self):
        # Российские номера — как раньше; после «+» принимаем и другой код страны.
        self.assertEqual(extract_phone("+7 909 409-58-68"), ("79094095868", True, "+79094095868"))
        self.assertEqual(extract_phone("8 909 409-58-68"), ("79094095868", True, "+79094095868"))
        self.assertEqual(extract_phone("+380 50 123 45 67"), ("380501234567", True, "+380501234567"))
        self.assertEqual(extract_phone("+995 555 12 34 56"), ("995555123456", True, "+995555123456"))
        self.assertEqual(extract_phone("+7 909"), ("7909", False, ""))
        self.assertEqual(extract_phone("+1234567"), ("1234567", False, ""))
        self.assertEqual(extract_phone("+1234567890123456"), ("1234567890123456", False, ""))
        body = {"session_id": "test-session-0000000005", "name": "Зарубежный", "phone": "+380 50 123 45 67", "consent": True, "reason": "submit"}
        code, res, _ = self.post("submit", body)
        self.assertEqual(code, 200); self.assertEqual(res["status"], "submitted")


if __name__ == "__main__":
    unittest.main(verbosity=2)
