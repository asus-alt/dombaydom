#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Приём черновиков и заявок формы «Оставить контакты» сайта Домбайский вальс.

Только стандартная библиотека Python. Хранит карточки в SQLite на VPS.
CRM и Telegram НЕ подключены: карточки никуда не пересылаются.

Маршруты (за nginx: /dombaydom/api/lead/...):
  POST .../snapshot  — черновик: одна карточка на session_id, обновляется
  POST .../submit    — отправленная заявка (тот же session_id становится submitted)
  GET  .../health    — состояние сервиса без персональных данных

Запуск: python3 lead_capture.py --host 127.0.0.1 --port 8099 \
           --db /var/lib/dombay-leads/leads.sqlite
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import sys
import threading
import time
from collections import deque
from contextlib import closing
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

MSK = timezone(timedelta(hours=3))
DEFAULT_DB = Path(os.environ.get("DW_LEADS_DB", "/var/lib/dombay-leads/leads.sqlite"))
DEFAULT_ALLOWED = "https://rdevlp.ru,https://www.rdevlp.ru,https://asus-alt.github.io,http://45.129.2.192"
API_BASES = ("/dombaydom/api/lead", "/api/lead")
MAX_BODY = 16 * 1024
RATE_LIMIT = 300          # запросов с одного IP за окно
RATE_WINDOW = 10 * 60     # секунд
DRAFT_RETENTION_DAYS = int(os.environ.get("DW_LEADS_DRAFT_RETENTION_DAYS", "90"))
UTM_KEYS = ("utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term")

SCHEMA = """
CREATE TABLE IF NOT EXISTS lead_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    first_seen TEXT NOT NULL,
    last_seen TEXT NOT NULL,
    submitted_at TEXT,
    name TEXT NOT NULL DEFAULT '',
    phone_raw TEXT NOT NULL DEFAULT '',
    phone_digits TEXT NOT NULL DEFAULT '',
    phone_normalized TEXT NOT NULL DEFAULT '',
    phone_complete INTEGER NOT NULL DEFAULT 0,
    page TEXT NOT NULL DEFAULT '',
    referrer TEXT NOT NULL DEFAULT '',
    utm_source TEXT NOT NULL DEFAULT '',
    utm_medium TEXT NOT NULL DEFAULT '',
    utm_campaign TEXT NOT NULL DEFAULT '',
    utm_content TEXT NOT NULL DEFAULT '',
    utm_term TEXT NOT NULL DEFAULT '',
    elapsed_ms INTEGER NOT NULL DEFAULT 0,
    snapshots INTEGER NOT NULL DEFAULT 0,
    last_reason TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    ip TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    viewport TEXT NOT NULL DEFAULT '',
    notice_shown INTEGER NOT NULL DEFAULT 0,
    consent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_lead_cards_status ON lead_cards(status);
CREATE INDEX IF NOT EXISTS idx_lead_cards_updated ON lead_cards(updated_at);
CREATE INDEX IF NOT EXISTS idx_lead_cards_phone ON lead_cards(phone_normalized);
"""


def now_iso() -> str:
    return datetime.now(MSK).replace(microsecond=0).isoformat()


def log(message: str) -> None:
    stamp = datetime.now(MSK).strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{stamp}] {message}", flush=True)


def connect(db_path: Path) -> sqlite3.Connection:
    con = sqlite3.connect(str(db_path), timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA busy_timeout = 5000")
    return con


def init_db(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with closing(connect(db_path)) as con:
        con.execute("PRAGMA journal_mode = WAL")
        con.executescript(SCHEMA)
        con.commit()


def purge_expired(db_path: Path, days: int) -> int:
    """Удаляет только старые черновики; отправленные заявки не трогает."""
    if days <= 0:
        return 0
    cutoff = (datetime.now(MSK) - timedelta(days=days)).replace(microsecond=0).isoformat()
    try:
        with closing(connect(db_path)) as con:
            cur = con.execute("DELETE FROM lead_cards WHERE status = 'draft' AND updated_at < ?", (cutoff,))
            con.commit()
            return int(cur.rowcount or 0)
    except sqlite3.Error as exc:
        log(f"retention: ошибка очистки: {exc}")
        return 0


def clean_text(value, limit: int) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        value = str(value)
    value = "".join(ch for ch in value if ch in "\n\t" or ord(ch) >= 32)
    value = re.sub(r"\s+", " ", value).strip()
    return value[:limit]


def truthy(value) -> bool:
    if isinstance(value, bool):
        return value
    return str(value or "").strip().lower() in ("1", "true", "on", "yes", "да")


def safe_int(value, default: int = 0) -> int:
    try:
        return max(0, min(10**12, int(float(value))))
    except (TypeError, ValueError, OverflowError):
        return default


def extract_phone(raw: str) -> tuple[str, bool, str]:
    """Возвращает (digits, complete, normalized).

    Российские номера без плюса (10 цифр или 8+10) по-прежнему приводим к +7.
    Если ввод начинается с «+», принимаем код любой страны: для +7 нужно ровно
    11 цифр, для остальных — от 8 до 15 цифр (E.164). Так семёрку в поле можно
    стереть и ввести телефон с другим кодом.
    """
    s = str(raw or "").strip()
    digits = re.sub(r"\D", "", s)
    if not s.startswith("+"):
        if len(digits) == 11 and digits[0] == "8":
            digits = "7" + digits[1:]
        elif len(digits) == 10:
            digits = "7" + digits
    normalized = ""
    complete = False
    if s.startswith("+"):
        if digits[:1] == "7":
            if len(digits) == 11:
                normalized = "+" + digits
                complete = True
        elif 8 <= len(digits) <= 15:
            normalized = "+" + digits
            complete = True
    elif len(digits) == 11 and digits[0] == "7":
        normalized = "+" + digits
        complete = True
    return digits[:20], complete, normalized


def extract_card(payload: dict) -> dict:
    name = clean_text(payload.get("name"), 80)
    phone_raw = clean_text(payload.get("phone"), 40)
    phone_digits, phone_complete, phone_normalized = extract_phone(phone_raw)
    card = {
        "name": name,
        "phone_raw": phone_raw,
        "phone_digits": phone_digits,
        "phone_complete": int(phone_complete),
        "phone_normalized": phone_normalized,
        "page": clean_text(payload.get("page"), 300),
        "referrer": clean_text(payload.get("referrer"), 500),
        "elapsed_ms": safe_int(payload.get("elapsed_ms")),
        "last_reason": clean_text(payload.get("reason"), 24),
        "source": clean_text(payload.get("source") or "main-lead-tab", 64),
        "viewport": clean_text(payload.get("viewport"), 32),
        "notice_shown": int(truthy(payload.get("notice_shown", True))),
        "consent": int(truthy(payload.get("consent"))),
    }
    for key in UTM_KEYS:
        card[key] = clean_text(payload.get(key), 160)
    return card


def parse_session_id(value) -> str | None:
    sid = value.strip() if isinstance(value, str) else ""
    if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{15,63}", sid):
        return sid
    return None


def find_card(db_path: Path, session_id: str):
    with closing(connect(db_path)) as con:
        return con.execute("SELECT * FROM lead_cards WHERE session_id = ?", (session_id,)).fetchone()


CARD_COLUMNS = (
    "name", "phone_raw", "phone_digits", "phone_complete", "phone_normalized",
    "page", "referrer", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term",
    "elapsed_ms", "last_reason", "source", "ip", "user_agent", "viewport", "notice_shown", "consent",
)


def insert_card(db_path: Path, session_id: str, card: dict, status: str, ip: str, ua: str) -> int:
    now = now_iso()
    values = dict(card)
    values["ip"] = ip
    values["user_agent"] = ua
    cols = ("session_id", "status", "created_at", "updated_at", "first_seen", "last_seen", "submitted_at", "snapshots") + CARD_COLUMNS
    vals = [session_id, status, now, now, now, now, now if status == "submitted" else None, 1] + [values.get(k, "") for k in CARD_COLUMNS]
    sql = f"INSERT INTO lead_cards ({chr(44).join(cols)}) VALUES ({chr(44).join([chr(63)] * len(cols))})"
    with closing(connect(db_path)) as con:
        cur = con.execute(sql, vals)
        con.commit()
        return int(cur.lastrowid)


def update_snapshot(db_path: Path, session_id: str, card: dict, ip: str, ua: str) -> tuple[bool, int | None]:
    now = now_iso()
    values = [card.get(k, "") for k in CARD_COLUMNS]
    with closing(connect(db_path)) as con:
        cur = con.execute(
            """UPDATE lead_cards SET
               name=?, phone_raw=?, phone_digits=?, phone_complete=?, phone_normalized=?,
               page=?, referrer=?, utm_source=?, utm_medium=?, utm_campaign=?, utm_content=?, utm_term=?,
               elapsed_ms=MAX(elapsed_ms, ?), last_reason=?, source=?, ip=?, user_agent=?, viewport=?, notice_shown=?, consent=?,
               updated_at=?, last_seen=?, snapshots=snapshots+1
               WHERE session_id=? AND status='draft'""",
            values + [now, now, session_id],
        )
        con.commit()
        return cur.rowcount > 0, None


def upsert_submit(db_path: Path, session_id: str, card: dict, ip: str, ua: str) -> tuple[int, bool]:
    """Возвращает (id, already_submitted). Повторный submit идемпотентен."""
    existing = find_card(db_path, session_id)
    now = now_iso()
    if existing is not None and existing["status"] == "submitted":
        return int(existing["id"]), True
    if existing is None:
        card = dict(card)
        card["consent"] = 1
        return insert_card(db_path, session_id, card, "submitted", ip, ua), False
    values = [card.get(k, "") for k in CARD_COLUMNS if k != "last_reason"]
    with closing(connect(db_path)) as con:
        con.execute(
            """UPDATE lead_cards SET
               status='submitted', submitted_at=?, updated_at=?, last_seen=?,
               name=?, phone_raw=?, phone_digits=?, phone_complete=?, phone_normalized=?,
               page=?, referrer=?, utm_source=?, utm_medium=?, utm_campaign=?, utm_content=?, utm_term=?,
               elapsed_ms=MAX(elapsed_ms, ?), last_reason='submit', source=?, ip=?, user_agent=?, viewport=?, notice_shown=?, consent=?,
               snapshots=snapshots+1
               WHERE session_id=? AND status <> 'submitted'""",
            [now, now, now] + values + [session_id],
        )
        con.commit()
    return int(existing["id"]), False


def counts(db_path: Path) -> dict:
    with closing(connect(db_path)) as con:
        row = con.execute(
            "SELECT COUNT(*) AS total, COALESCE(SUM(status='draft'),0) AS draft, COALESCE(SUM(status='submitted'),0) AS submitted FROM lead_cards"
        ).fetchone()
    return {"total": int(row["total"]), "draft": int(row["draft"]), "submitted": int(row["submitted"])}


class RateLimiter:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, deque] = {}

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - RATE_WINDOW
        with self._lock:
            q = self._hits.setdefault(key, deque())
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= RATE_LIMIT:
                return False
            q.append(now)
            if len(self._hits) > 5000:
                self._hits = {k: v for k, v in self._hits.items() if v and v[-1] >= cutoff}
            return True


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


class LeadHandler(BaseHTTPRequestHandler):
    server_version = "DombayLeads/1.0"
    protocol_version = "HTTP/1.1"

    @property
    def db_path(self) -> Path:
        return self.server.db_path

    @property
    def allowed_origins(self) -> set[str]:
        return self.server.allowed_origins

    @property
    def limiter(self) -> RateLimiter:
        return self.server.limiter

    def log_message(self, fmt, *args):
        log(fmt % args)

    def _origin(self) -> str:
        return (self.headers.get("Origin") or "").strip()

    def _origin_ok(self) -> bool:
        origin = self._origin()
        return not origin or origin in self.allowed_origins

    def _cors_headers(self) -> None:
        origin = self._origin()
        if origin and origin in self.allowed_origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Max-Age", "86400")

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self._cors_headers()
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _route(self) -> tuple[str, str] | None:
        path = urlparse(self.path).path.rstrip("/")
        for base in API_BASES:
            if path == base + "/health":
                return "health", base
            if path == base + "/snapshot":
                return "snapshot", base
            if path == base + "/submit":
                return "submit", base
        return None

    def do_OPTIONS(self):
        if not self._origin_ok():
            self._send_json(403, {"ok": False, "error": "origin_not_allowed"})
            return
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self._cors_headers()
        self.end_headers()

    def do_GET(self):
        route = self._route()
        if not route or route[0] != "health":
            self._send_json(404, {"ok": False, "error": "not_found"})
            return
        try:
            c = counts(self.db_path)
        except sqlite3.Error:
            self._send_json(500, {"ok": False, "error": "storage_error"})
            return
        self._send_json(200, {
            "ok": True,
            "service": "dombay-leads",
            "storage": "sqlite",
            "cards": c,
            "integrations": {"crm": False, "telegram": False},
            "delivery": "stored_only",
            "draft_retention_days": DRAFT_RETENTION_DAYS,
            "time": now_iso(),
        })

    def _read_json(self) -> dict:
        # text/plain принимает sendBeacon из браузера: простой запрос без preflight.
        if not self._origin_ok():
            raise ApiError(403, "origin_not_allowed", "Origin не разрешён")
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ctype not in ("application/json", "text/plain"):
            raise ApiError(415, "unsupported_media_type", "Нужен Content-Type: application/json")
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            raise ApiError(400, "bad_content_length", "Некорректная длина тела")
        if length <= 0:
            raise ApiError(400, "empty_body", "Пустое тело запроса")
        if length > MAX_BODY:
            raise ApiError(413, "payload_too_large", "Слишком большое тело запроса")
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ApiError(400, "invalid_json", "Некорректный JSON")
        if not isinstance(payload, dict):
            raise ApiError(400, "invalid_json", "JSON должен быть объектом")
        return payload

    def _client_ip(self) -> str:
        real = (self.headers.get("X-Real-IP") or "").strip()
        if real:
            return real[:64]
        fwd = (self.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
        if fwd:
            return fwd[:64]
        return (self.client_address[0] if self.client_address else "")[:64]

    def do_POST(self):
        route = self._route()
        if not route or route[0] not in ("snapshot", "submit"):
            self._send_json(404, {"ok": False, "error": "not_found"})
            return
        action = route[0]
        try:
            payload = self._read_json()
            if not self.limiter.allow(self._client_ip()):
                self.send_response(429)
                body = json.dumps({"ok": False, "error": "rate_limited"}, ensure_ascii=False).encode("utf-8")
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Retry-After", "60")
                self.send_header("Cache-Control", "no-store")
                self._cors_headers()
                self.end_headers()
                self.wfile.write(body)
                return
            # Honeypot: отвечаем как обычно, но ничего не сохраняем.
            if str(payload.get("website") or "").strip() or str(payload.get("company") or "").strip():
                self._send_json(200, {"ok": True, "ignored": True})
                return
            session_id = parse_session_id(payload.get("session_id"))
            if not session_id:
                raise ApiError(400, "invalid_session", "Некорректный идентификатор сессии")
            card = extract_card(payload)
            ip = self._client_ip()
            ua = (self.headers.get("User-Agent") or "")[:500]
            if action == "snapshot":
                if not card["name"] and not card["phone_raw"]:
                    self._send_json(200, {"ok": True, "ignored": True})
                    return
                existing = find_card(self.db_path, session_id)
                if existing is not None and existing["status"] == "submitted":
                    self._send_json(200, {"ok": True, "id": int(existing["id"]), "status": "submitted"})
                    return
                if existing is None:
                    card_id = insert_card(self.db_path, session_id, card, "draft", ip, ua)
                else:
                    update_snapshot(self.db_path, session_id, card, ip, ua)
                    card_id = int(existing["id"])
                self._send_json(200, {"ok": True, "id": card_id, "status": "draft"})
                return
            # submit
            if not card["phone_complete"] or not card["phone_normalized"]:
                raise ApiError(400, "invalid_phone", "Введите телефон полностью: код страны и номер — от 8 до 15 цифр")
            if not truthy(payload.get("consent")):
                raise ApiError(400, "consent_required", "Нужно согласие на обработку персональных данных")
            if not card["name"] and not card["phone_raw"]:
                raise ApiError(400, "empty_lead", "Нужен телефон")
            card["consent"] = 1
            card_id, already = upsert_submit(self.db_path, session_id, card, ip, ua)
            log(f"{action}: card #{card_id} saved (status=submitted, again={already})")
            self._send_json(200, {"ok": True, "id": card_id, "status": "submitted", "already_submitted": bool(already)})
        except ApiError as exc:
            self._send_json(exc.status, {"ok": False, "error": exc.code, "message": exc.message})
        except sqlite3.Error as exc:
            log(f"SQLite error on {action}: {exc}")
            self._send_json(500, {"ok": False, "error": "storage_error", "message": "Не удалось сохранить данные"})
        except Exception as exc:  # не отдаём клиенту детали внутренней ошибки
            log(f"Internal error on {action}: {type(exc).__name__}")
            self._send_json(500, {"ok": False, "error": "internal_error"})


class LeadServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, addr, handler, db_path: Path, allowed_origins: set[str]):
        super().__init__(addr, handler)
        self.db_path = db_path
        self.allowed_origins = allowed_origins
        self.limiter = RateLimiter()


def _purge_thread(db_path: Path) -> None:
    while True:
        time.sleep(6 * 60 * 60)
        removed = purge_expired(db_path, DRAFT_RETENTION_DAYS)
        if removed:
            log(f"retention: удалено старых черновиков: {removed}")


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Приём заявок сайта Домбайский вальс")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8099)
    parser.add_argument("--db", default=str(DEFAULT_DB))
    parser.add_argument("--allowed-origins", default=os.environ.get("DW_LEADS_ALLOWED_ORIGINS", DEFAULT_ALLOWED))
    args = parser.parse_args(argv)
    db_path = Path(args.db)
    allowed = {x.strip().rstrip("/") for x in args.allowed_origins.split(",") if x.strip()}
    init_db(db_path)
    removed = purge_expired(db_path, DRAFT_RETENTION_DAYS)
    if removed:
        log(f"retention: удалено старых черновиков: {removed}")
    threading.Thread(target=_purge_thread, args=(db_path,), daemon=True).start()
    server = LeadServer((args.host, args.port), LeadHandler, db_path, allowed)
    log(f"dombay-leads: слушаю {args.host}:{args.port}, БД {db_path}, CRM/Telegram не подключены")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
