"""SQLAlchemy 2.0 database engine, session management, and health checks."""

from collections.abc import Generator
import logging
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import get_settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    """Base declarative class for all ORM models."""


def _build_engine(database_url: str):
    connect_args = {}
    engine_kwargs = {"future": True, "pool_pre_ping": True}

    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        if ":memory:" in database_url:
            engine_kwargs["poolclass"] = StaticPool

    return create_engine(database_url, connect_args=connect_args, **engine_kwargs)


settings = get_settings()
engine = _build_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create tables if they do not yet exist (safe for dev/tests; use Alembic in prod)."""
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=engine)


def check_db_connection(db: Session | None = None) -> tuple[bool, str]:
    """Verify database connectivity and report dialect cleanly without leaking credentials."""
    try:
        if db is not None:
            db.execute(text("SELECT 1"))
            dialect = db.bind.dialect.name if db.bind else "unknown"
        else:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
                dialect = engine.dialect.name
        return True, dialect
    except Exception as exc:  # pragma: no cover - defensive logging
        logger.warning("Database connectivity check failed: %s", exc)
        return False, f"unavailable ({type(exc).__name__})"
