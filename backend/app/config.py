"""Application configuration loaded exclusively from environment variables."""

from functools import lru_cache
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent  # .../backend
REPO_ROOT = BASE_DIR.parent


class Settings(BaseSettings):
    """Centralized settings; API keys are never exposed to frontend clients."""

    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), str(BASE_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # App metadata
    app_name: str = "Anatomy360 AI & Learning Module"
    app_version: str = "1.0.0"
    app_env: str = "development"
    debug: bool = False
    log_level: str = "INFO"

    # Gemini API (read strictly from env)
    gemini_api_key: str = Field(default="", repr=False)
    gemini_model: str = "gemini-3.5-flash"
    gemini_temperature: float = 0.2
    gemini_timeout_seconds: int = 30
    gemini_max_retries: int = 2

    # Database (PostgreSQL primary; SQLite allowed for local dev/testing)
    database_url: str = "sqlite:///./anatomy360_dev.db"

    # Optional Supabase Project URL + API Keys (secret key strictly server-side!)
    supabase_url: str = ""
    supabase_publishable_key: str = Field(default="", repr=False)
    supabase_secret_key: str = Field(default="", repr=False)

    @property
    def supabase_backend_key(self) -> str:
        return (self.supabase_secret_key or self.supabase_publishable_key).strip()

    # CORS origins (comma-separated string)
    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"

    # Supabase Auth (backend verifies Bearer JWTs via JWKS; no secret/service_role key required)
    supabase_url: str = ""
    supabase_jwt_audience: str = "authenticated"
    supabase_jwks_url: str = ""
    supabase_jwt_secret: str = Field(default="", repr=False)
    supabase_allow_anonymous: bool = False

    # RAG Settings
    rag_min_score: float = 0.14
    rag_top_k: int = 5
    structure_registry_path: str = "data/structure_registry.json"
    anatomy_knowledge_path: str = "data/anatomy_knowledge.json"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_supabase_issuer(self) -> str:
        base = self.supabase_url.strip().rstrip("/")
        return f"{base}/auth/v1" if base else ""

    @property
    def resolved_supabase_jwks_url(self) -> str:
        if self.supabase_jwks_url.strip():
            return self.supabase_jwks_url.strip()
        issuer = self.resolved_supabase_issuer
        return f"{issuer}/.well-known/jwks.json" if issuer else ""

    @property
    def supabase_auth_configured(self) -> bool:
        return bool(self.supabase_url.strip() or self.supabase_jwks_url.strip())

    @property
    def resolved_registry_path(self) -> Path:
        p = Path(self.structure_registry_path)
        return p if p.is_absolute() else BASE_DIR / p

    @property
    def resolved_knowledge_path(self) -> Path:
        p = Path(self.anatomy_knowledge_path)
        return p if p.is_absolute() else BASE_DIR / p

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key and self.gemini_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
