"""Runs the real backend inside a web page (Pyodide). Used by the public demo only.

Two things a browser does not have are replaced before the app is imported: threads, and OpenSSL's scrypt.
"""
import hashlib
import os
import sqlite3
import sys
from contextlib import closing
from pathlib import Path

import anyio.to_thread

ROOT = Path("/srv/backend")
SAVED = Path("/srv/saved.db")
os.environ["DEMO"] = "1"
sys.path.insert(0, str(ROOT))


async def _direct(function, *args, **_):
    return function(*args)


def _scrypt(password, *, salt, **_):
    """The data never leaves the visitor's own browser, so this only has to be repeatable."""
    digest = salt + password
    for _ in range(5000):
        digest = hashlib.sha256(digest).digest()
    return digest


anyio.to_thread.run_sync = _direct
hashlib.scrypt = _scrypt

app = None


def start():
    """Open the visitor's saved copy when there is one, otherwise the sample shop."""
    global app
    from app import demo
    from app.main import create_app

    app = create_app(demo.prepare(SAVED if SAVED.exists() else demo.BUNDLED))


def save() -> bytes:
    """A complete copy of the database in one file."""
    path = Path("/tmp/copy.db")
    path.unlink(missing_ok=True)
    source = app.state.sessions.kw["bind"].url.database
    with closing(sqlite3.connect(source)) as live, closing(sqlite3.connect(path)) as copy:
        live.backup(copy)
        copy.execute("PRAGMA journal_mode=DELETE")
    return path.read_bytes()


async def call(method: str, path: str, query: str, headers, body: str):
    """One request, spoken directly to the FastAPI app."""
    sent = []

    async def receive():
        return {"type": "http.request", "body": body.encode(), "more_body": False}

    async def send(message):
        sent.append(message)

    await app({
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "scheme": "https", "root_path": "",
        "method": method, "path": path, "raw_path": path.encode(), "query_string": query.encode(),
        "headers": [(k.lower().encode(), v.encode()) for k, v in headers], "client": ("browser", 0), "server": ("mizan", 443),
    }, receive, send)
    answer = [(k.decode(), v.decode()) for k, v in sent[0]["headers"]]
    return sent[0]["status"], answer, b"".join(m.get("body", b"") for m in sent[1:])
