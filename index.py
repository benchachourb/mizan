"""The server on Vercel. The database comes from DATABASE_URL.

Everywhere else, run `uvicorn --factory app.main:create_app` in backend/.
"""
import os
import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from sqlalchemy.exc import SQLAlchemyError

sys.path.insert(0, str(Path(__file__).parent / "backend"))
os.environ.setdefault("COOKIE_SECURE", "1")
os.environ.setdefault("SAMPLE_VISITS", "1")


def find_database() -> str:
    """Vercel lets people put a word of their own before the name, as in STORAGE_DATABASE_URL."""
    for name in ("DATABASE_URL", "POSTGRES_URL"):
        for key in sorted(os.environ, key=len):
            if (key == name or key.endswith(f"_{name}")) and os.environ[key].startswith("postgres"):
                return os.environ[key]
    return ""


def explain(title: str, steps: str) -> FastAPI:
    """Say what is missing. Without a database nothing is saved, so the shop must not open."""
    page = FastAPI(openapi_url=None)

    @page.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE"])
    def missing(path: str):
        return HTMLResponse(
            '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width"><title>Mizan</title>'
            f"<body><h1>{title}</h1><p>{steps}</p></body></html>", 503)
    return page


def start() -> FastAPI:
    address = find_database()
    if not address:
        return explain("ميزان ينتظر قاعدة البيانات",
                       "في مشروعك على Vercel افتح Storage، واربط قاعدة Neon بالمشروع، ثم افتح Deployments واختر Redeploy.")
    os.environ["DATABASE_URL"] = address
    from app.main import create_app

    try:
        return create_app()
    except SQLAlchemyError as error:
        print("database:", type(error).__name__, str(getattr(error, "orig", ""))[:300])  # in the host's log only
        return explain("قاعدة البيانات لا تجيب",
                       "أعد تحميل الصفحة بعد دقيقة. إن بقيت الرسالة، افتح Logs في مشروعك على Vercel.")


app = start()
