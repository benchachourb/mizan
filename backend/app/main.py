from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from . import config
from .models import Base
from .routers import account, reports, sales, stock
from .security import LoginLimiter

FRONTEND = Path(__file__).parents[2] / "frontend" / "dist"


def make_sessions(url: str) -> sessionmaker:
    engine = create_engine(url, connect_args={"timeout": 15} if url.startswith("sqlite") else {})
    if engine.dialect.name == "sqlite":
        @event.listens_for(engine, "connect")
        def setup(connection, _):
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute("PRAGMA foreign_keys=ON")
    Base.metadata.create_all(engine)
    return sessionmaker(engine, expire_on_commit=False)


def create_app(database_url: str | None = None) -> FastAPI:
    if database_url is None and config.DEMO:
        from .demo import prepare
        database_url = prepare()
    app = FastAPI(title="Mizan API", version="1.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json")
    app.state.sessions = make_sessions(database_url or config.DATABASE_URL)
    app.state.limiter = LoginLimiter()
    app.state.signups = LoginLimiter(most=200, seconds=3600)  # for the whole server

    @app.middleware("http")
    async def protect(request: Request, call_next):
        # Other websites cannot set this header without CORS permission, which we never give.
        if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("x-mizan") != "1":
            return JSONResponse({"detail": "forbidden"}, 403)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "same-origin"
        if request.url.path != "/api/docs":  # the docs page loads its scripts from a CDN
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; font-src 'self' data:; object-src 'none'; frame-ancestors 'none'"
            )
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid(_, error: RequestValidationError):
        fields = [".".join(str(part) for part in e["loc"][1:]) for e in error.errors()]
        return JSONResponse({"detail": "invalid_input", "fields": fields}, 422)

    @app.get("/api/health")
    def health():
        return {"ok": True}

    for module in (account, stock, sales, reports):
        app.include_router(module.router)
    if FRONTEND.exists():
        app.mount("/", StaticFiles(directory=FRONTEND, html=True))
    return app
