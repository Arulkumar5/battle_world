"""FastAPI application entrypoint for the standalone Anatomy360 RAG service."""

from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.rag_routes import get_rag_deps, router as rag_router
from app.config import get_settings

settings = get_settings()
logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    deps = get_rag_deps()
    try:
        if not deps.settings.use_supabase_rest:
            deps.db.initialize_schema()
        synced = deps.vector_store.seed_structures(deps.matcher.all_structures())
        logger.info("RAG startup ready | shared structures synced=%d | %s", synced, deps.settings)
    except Exception as exc:
        logger.warning("Startup initialization skipped: %s", type(exc).__name__)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Anatomy360 RAG Architecture Service",
        version="1.0.0",
        description=(
            "Production-minded Retrieval-Augmented Generation (RAG) pipeline for Anatomy360: "
            "PyMuPDF PDF/TXT ingestion, structure-aware chunking, 768-dim Gemini embeddings, "
            "PostgreSQL + pgvector cosine retrieval, and grounded Gemini answer generation."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_handler(_request: Request, exc: RequestValidationError):
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={
                "error": "validation_error",
                "message": "Invalid or missing request parameters.",
                "details": [
                    {
                        "field": ".".join(str(x) for x in err.get("loc", [])),
                        "message": err.get("msg", "Invalid value"),
                    }
                    for err in exc.errors()
                ],
            },
        )

    @app.get("/", tags=["Root"])
    def root():
        return {
            "service": "Anatomy360 RAG Architecture Service",
            "docs_url": "/docs",
            "health_url": "/api/rag/health",
        }

    app.include_router(rag_router)
    return app


app = create_app()
