"""Environment-driven configuration using python-dotenv (never exposes secrets)."""

from dataclasses import dataclass
from functools import lru_cache
import logging
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent  # .../anatomy360-ai
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return int(raw.strip())


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return float(raw.strip())


@dataclass(frozen=True)
class Settings:
    # Gemini API
    gemini_api_key: str
    gemini_generation_model: str
    gemini_temperature: float
    gemini_max_output_tokens: int

    # Gemini Embeddings (consistent 768-dim for docs & queries)
    gemini_embedding_model: str
    embedding_dimension: int
    embedding_batch_size: int
    embedding_max_retries: int

    # Database (PostgreSQL + pgvector primary, OR Supabase URL + API key)
    database_url: str

    # Chunking & retrieval
    chunk_size: int
    chunk_overlap: int
    default_top_k: int
    min_similarity_score: float

    # Upload limits & security
    max_upload_size_mb: int
    allowed_extensions: tuple[str, ...]
    scanned_pdf_min_chars_per_page: int
    rag_admin_api_key: str
    rag_allow_unauthenticated_uploads: bool

    # App & CORS
    app_env: str
    log_level: str
    cors_origins: tuple[str, ...]
    structure_registry_path: Path

    # Optional Supabase Project URL + API Keys (secret key strictly server-side)
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_secret_key: str = ""

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key and self.gemini_api_key.strip())

    @property
    def is_postgres(self) -> bool:
        url = self.database_url.lower()
        return url.startswith("postgres://") or url.startswith("postgresql://") or url.startswith("postgresql+")

    @property
    def supabase_backend_key(self) -> str:
        return (self.supabase_secret_key or self.supabase_publishable_key).strip()

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_backend_key)

    @property
    def use_supabase_rest(self) -> bool:
        return self.supabase_configured and not self.is_postgres

    def __repr__(self) -> str:
        """Redact sensitive values from accidental logs."""
        return (
            f"Settings(app_env={self.app_env!r}, gen_model={self.gemini_generation_model!r}, "
            f"embed_model={self.gemini_embedding_model!r}, dim={self.embedding_dimension}, "
            f"gemini_configured={self.gemini_configured}, supabase_configured={self.supabase_configured}, "
            f"admin_key_set={bool(self.rag_admin_api_key)})"
        )


@lru_cache
def get_settings() -> Settings:
    reg_raw = os.getenv("RAG_STRUCTURE_REGISTRY_PATH") or os.getenv(
        "STRUCTURE_REGISTRY_PATH", "knowledge_base/structure_registry.json"
    )
    reg_path = Path(reg_raw)
    if not reg_path.is_absolute():
        reg_path = BASE_DIR / reg_path
    if not reg_path.exists():
        reg_path = BASE_DIR / "knowledge_base" / "structure_registry.json"

    exts = tuple(
        e.strip().lower() if e.strip().startswith(".") else f".{e.strip().lower()}"
        for e in os.getenv("ALLOWED_EXTENSIONS", ".pdf,.txt").split(",")
        if e.strip()
    )
    origins = tuple(
        o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",") if o.strip()
    )

    dim = _env_int("EMBEDDING_DIMENSION", 768)
    if dim != 768:
        logging.getLogger(__name__).warning(
            "EMBEDDING_DIMENSION=%d differs from default 768-dim schema; ensure pgvector column matches.", dim
        )

    return Settings(
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_generation_model=os.getenv("GEMINI_GENERATION_MODEL", "gemini-3.5-flash").strip(),
        gemini_temperature=_env_float("GEMINI_TEMPERATURE", 0.2),
        gemini_max_output_tokens=_env_int("GEMINI_MAX_OUTPUT_TOKENS", 1200),
        gemini_embedding_model=os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001").strip(),
        embedding_dimension=dim,
        embedding_batch_size=max(1, _env_int("EMBEDDING_BATCH_SIZE", 16)),
        embedding_max_retries=max(0, _env_int("EMBEDDING_MAX_RETRIES", 3)),
        database_url=os.getenv("DATABASE_URL", "sqlite:///./rag_dev.db").strip(),
        supabase_url=os.getenv("SUPABASE_URL", "").strip(),
        supabase_publishable_key=(
            os.getenv("SUPABASE_PUBLISHABLE_KEY") or os.getenv("SUPABASE_ANON_KEY") or ""
        ).strip(),
        supabase_secret_key=(
            os.getenv("SUPABASE_SECRET_KEY") or os.getenv("SUPABASE_SERVICE_ROLE_KEY") or ""
        ).strip(),
        chunk_size=max(150, _env_int("CHUNK_SIZE", 900)),
        chunk_overlap=max(0, _env_int("CHUNK_OVERLAP", 150)),
        default_top_k=max(1, _env_int("DEFAULT_TOP_K", 5)),
        min_similarity_score=_env_float("MIN_SIMILARITY_SCORE", 0.35),
        max_upload_size_mb=max(1, _env_int("MAX_UPLOAD_SIZE_MB", 15)),
        allowed_extensions=exts or (".pdf", ".txt"),
        scanned_pdf_min_chars_per_page=max(5, _env_int("SCANNED_PDF_MIN_CHARS_PER_PAGE", 25)),
        rag_admin_api_key=os.getenv("RAG_ADMIN_API_KEY", "").strip(),
        rag_allow_unauthenticated_uploads=_env_bool("RAG_ALLOW_UNAUTHENTICATED_UPLOADS", False),
        app_env=os.getenv("APP_ENV", "development").strip(),
        log_level=os.getenv("LOG_LEVEL", "INFO").strip(),
        cors_origins=origins,
        structure_registry_path=reg_path,
    )
