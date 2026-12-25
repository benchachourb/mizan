"""The server on Vercel. The database comes from DATABASE_URL.

Everywhere else, run `uvicorn --factory app.main:create_app` in backend/.
"""
import os
import sys
from pathlib import Path

if not os.getenv("DATABASE_URL"):  # a file on this host would disappear, and the shop's data with it
    raise RuntimeError("Connect a PostgreSQL database first: DATABASE_URL is missing")
os.environ.setdefault("COOKIE_SECURE", "1")
sys.path.insert(0, str(Path(__file__).parent / "backend"))

from app.main import create_app

app = create_app()
