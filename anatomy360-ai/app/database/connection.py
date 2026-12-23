"""Database connection manager supporting PostgreSQL + pgvector (primary) and SQLite (tests)."""

from contextlib import contextmanager
import logging
from pathlib import Path
import sqlite3
from typing import Iterator

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)


class DatabaseError(RuntimeError):
    """Raised when database connectivity or schema operations fail."""


SQLITE_SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS anatomy_structures (
    structure_id      TEXT PRIMARY KEY,
    name              TEXT NOT NULL,
    scientific_name   TEXT NOT NULL,
    category          TEXT NOT NULL,
    body_system       TEXT NOT NULL,
    synonyms          TEXT NOT NULL DEFAULT '[]',
    mesh_key          TEXT,
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS anatomy_documents (
    document_id       TEXT PRIMARY KEY,
    title             TEXT NOT NULL,
    source_name       TEXT NOT NULL,
    filename          TEXT NOT NULL,
    file_type         TEXT NOT NULL CHECK (file_type IN ('pdf', 'txt')),
    content_hash      TEXT NOT NULL UNIQUE,
    total_pages       INTEGER NOT NULL DEFAULT 1,
    total_chunks      INTEGER NOT NULL DEFAULT 0,
    file_size_bytes   INTEGER NOT NULL CHECK (file_size_bytes > 0),
    body_system       TEXT,
    category          TEXT,
    embedding_model   TEXT NOT NULL,
    embedding_dim     INTEGER NOT NULL,
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS anatomy_chunks (
    chunk_id          TEXT PRIMARY KEY,
    document_id       TEXT NOT NULL REFERENCES anatomy_documents(document_id) ON DELETE CASCADE,
    structure_id      TEXT REFERENCES anatomy_structures(structure_id) ON DELETE SET NULL,
    category          TEXT,
    body_system       TEXT,
    source_name       TEXT NOT NULL,
    document_title    TEXT NOT NULL,
    heading           TEXT,
    page_number       INTEGER NOT NULL DEFAULT 1,
    chunk_index       INTEGER NOT NULL,
    content           TEXT NOT NULL,
    token_estimate    INTEGER NOT NULL DEFAULT 0,
    embedding_model   TEXT NOT NULL,
    embedding         TEXT NOT NULL,
    metadata          TEXT NOT NULL DEFAULT '{}',
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_document ON anatomy_chunks (document_id);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_structure ON anatomy_chunks (structure_id);

CREATE TABLE IF NOT EXISTS ingestion_jobs (
    job_id            TEXT PRIMARY KEY,
    document_id       TEXT REFERENCES anatomy_documents(document_id) ON DELETE SET NULL,
    filename          TEXT NOT NULL,
    status            TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'duplicate')),
    pages_processed   INTEGER NOT NULL DEFAULT 0,
    chunks_created    INTEGER NOT NULL DEFAULT 0,
    embedding_model   TEXT,
    error_message     TEXT,
    started_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at      TEXT
);
"""


class DatabaseManager:
    """Thin connection & health helper abstracting PostgreSQL/pgvector and SQLite."""

    def __init__(self, settings: Settings | None = None):
        self.settings = settings or get_settings()
        self.database_url = self.settings.database_url
        self.is_postgres = self.database_url.lower().startswith(("postgres://", "postgresql://", "postgresql+"))

    @staticmethod
    def _clean_pg_dsn(url: str) -> str:
        return url.replace("postgresql+psycopg2://", "postgresql://").replace("postgresql+asyncpg://", "postgresql://")

    def _sqlite_path(self) -> str:
        if self.database_url.startswith("sqlite:///"):
            return self.database_url[len("sqlite:///") :]
        if self.database_url.startswith("sqlite://"):
            return self.database_url[len("sqlite://") :]
        return "./rag_dev.db"

    @contextmanager
    def connect(self) -> Iterator:
        if self.is_postgres:
            try:
                import psycopg2
                import psycopg2.extras

                conn = psycopg2.connect(self._clean_pg_dsn(self.database_url), connect_timeout=5)
                try:
                    yield conn
                    conn.commit()
                except Exception:
                    conn.rollback()
                    raise
                finally:
                    conn.close()
            except Exception as exc:
                logger.error("PostgreSQL connection error: %s", type(exc).__name__)
                raise DatabaseError(f"PostgreSQL connection failed: {type(exc).__name__}") from exc
        else:
            path = self._sqlite_path()
            conn = sqlite3.connect(path, check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON;")
            try:
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def initialize_schema(self) -> None:
        if self.is_postgres:
            schema_path = Path(__file__).resolve().parent / "schema.sql"
            sql = schema_path.read_text(encoding="utf-8")
            with self.connect() as conn:
                with conn.cursor() as cur:
                    cur.execute(sql)
        else:
            with self.connect() as conn:
                conn.executescript(SQLITE_SCHEMA_SQL)

    def check_health(self) -> tuple[bool, str, bool]:
        """Return (connected, dialect_label, pgvector_available)."""
        try:
            with self.connect() as conn:
                if self.is_postgres:
                    with conn.cursor() as cur:
                        cur.execute("SELECT 1;")
                        cur.execute("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname = 'vector');")
                        has_vec = bool(cur.fetchone()[0])
                    return True, "postgresql", has_vec
                conn.execute("SELECT 1;")
                return True, "sqlite", False
        except Exception as exc:
            logger.warning("Database health check failed: %s", type(exc).__name__)
            return False, "unavailable", False
