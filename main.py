from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pathlib import Path
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import api_v1_router
from app.core.config import settings
from app.db.engine import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: initialise DB tables. Shutdown: nothing to clean up (engine pooling handles it)."""
    await init_db()
    yield


app = FastAPI(
    title="Automated Policy-as-Code Framework for Continuous Governance, Risk, and Compliance (GRC) Monitoring",
    description=(
        "Automated compliance auditing platform for PECA, FBR, and ISO frameworks. "
        "Runs Ansible-based checks against target machines and streams real-time results."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_v1_router)

_frontend = Path(__file__).parent / "frontend" / "dist"
if _frontend.exists():
    app.mount("/assets", StaticFiles(directory=_frontend / "assets"), name="frontend-assets")

@app.get("/", include_in_schema=False)
async def dashboard():
    index = _frontend / "index.html"
    return FileResponse(index) if index.is_file() else RedirectResponse("/docs")


@app.get("/favicon.svg", include_in_schema=False)
async def favicon():
    icon = _frontend / "favicon.svg"
    return FileResponse(icon, media_type="image/svg+xml") if icon.is_file() else Response(status_code=204)


@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "ok", "env": settings.APP_ENV}
