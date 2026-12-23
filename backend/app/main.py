"""FastAPI application factory for the Anatomy360 Member 4 AI & Learning Module."""

from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import ai, health, learning
from app.config import get_settings
from app.database import SessionLocal, init_db
from app.services.rag_service import get_rag_service
from app.services.structure_registry import get_structure_registry

settings = get_settings()
logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize DB tables, seed reference registry, and warm RAG index at startup."""
    init_db()
    # Warm in-memory registry & RAG index
    registry = get_structure_registry()
    rag = get_rag_service()

    # Best-effort idempotent seed of shared registry & knowledge tables
    try:
        import sys
        from pathlib import Path

        scripts_dir = Path(__file__).resolve().parent.parent / "scripts"
        if str(scripts_dir) not in sys.path:
            sys.path.insert(0, str(scripts_dir))
        from seed_db import seed_database

        with SessionLocal() as db:
            counts = seed_database(db)
            logger.info("Database reference tables synchronized: %s", counts)
    except Exception as exc:  # pragma: no cover - defensive startup guard
        logger.warning("Skipping automatic DB seeding on startup: %s", exc)

    logger.info(
        "%s v%s ready | structures=%d | rag_docs=%d | gemini_configured=%s",
        settings.app_name,
        settings.app_version,
        registry.count(),
        rag.count(),
        settings.gemini_configured,
    )
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Independent AI & Learning Module (Member 4) for Anatomy360 — "
            "Interactive 3D Human Anatomy Learning Platform. Provides RAG-grounded "
            "Gemini chat, structured explanations, smart anatomy search with canonical "
            "3D structure_ids, quiz generation/evaluation, and personalized progress tracking."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_request: Request, exc: RequestValidationError):
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={
                "error": "validation_error",
                "message": "Invalid or missing request parameters.",
                "details": [
                    {
                        "field": ".".join(str(loc) for loc in err.get("loc", [])),
                        "message": err.get("msg", "Invalid value"),
                    }
                    for err in exc.errors()
                ],
            },
        )

    @app.get("/", tags=["Root"])
    def root():
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "docs_url": "/docs",
            "health_url": "/api/health",
        }

    app.include_router(health.router)
    app.include_router(ai.router)
    app.include_router(learning.router)

    return app


app = create_app()
