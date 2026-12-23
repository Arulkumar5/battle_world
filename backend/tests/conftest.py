"""Shared pytest fixtures with isolated in-memory database and FastAPI TestClient."""

import json
import sys
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.auth import AuthenticatedUser, get_current_user
from app.database import Base, get_db
from app.main import create_app
from app.services.gemini_service import GeminiService
from scripts.seed_db import seed_database

TEST_USER_ID = "student_test_001"


@pytest.fixture()
def test_user() -> AuthenticatedUser:
    """Default authenticated test user for feature route tests."""
    return AuthenticatedUser(
        user_id=TEST_USER_ID,
        email="student@example.com",
        role="authenticated",
        session_id="test-session-001",
        aal="aal1",
        is_anonymous=False,
    )


@pytest.fixture(autouse=True)
def isolate_external_apis(monkeypatch):
    """Ensure automated unit tests never make live Gemini or Supabase HTTP calls."""
    from app.config import get_settings
    from app.services import gemini_service as gs_mod

    base = get_settings()
    isolated = base.model_copy(
        update={
            "gemini_api_key": "",
            "supabase_url": "",
            "supabase_publishable_key": "",
            "supabase_secret_key": "",
        }
    )
    monkeypatch.setattr("app.config.get_settings", lambda: isolated)
    monkeypatch.setattr("app.services.gemini_service.get_settings", lambda: isolated)
    monkeypatch.setattr("app.services.supabase_service.get_settings", lambda: isolated)
    monkeypatch.setattr("app.api.health.get_settings", lambda: isolated)
    gs_mod.get_gemini_service.cache_clear()
    yield
    gs_mod.get_gemini_service.cache_clear()


@pytest.fixture()
def test_db_session():
    """Isolated in-memory SQLAlchemy database seeded with shared registry & knowledge."""
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    seed_database(session)
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture()
def client(test_db_session, test_user):
    """FastAPI TestClient wired to the isolated test DB with an authenticated user."""
    app = create_app()

    def override_get_db():
        try:
            yield test_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: test_user
    with TestClient(app) as tc:
        yield tc


@pytest.fixture()
def unauthenticated_client(test_db_session):
    """FastAPI TestClient with real JWT auth dependency enabled (no user override)."""
    app = create_app()

    def override_get_db():
        try:
            yield test_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as tc:
        yield tc


@pytest.fixture()
def mock_gemini_client():
    """Mock google-genai client returning controlled text or JSON responses."""
    mock = MagicMock()

    def set_text(text: str):
        resp = MagicMock()
        resp.text = text
        mock.models.generate_content.return_value = resp

    def set_json(payload: dict):
        resp = MagicMock()
        resp.text = json.dumps(payload)
        mock.models.generate_content.return_value = resp

    mock.set_text = set_text
    mock.set_json = set_json
    return mock


@pytest.fixture()
def fake_gemini_service(mock_gemini_client):
    """GeminiService injected with a mock client so no external network call is made."""
    from app.config import Settings

    cfg = Settings(gemini_api_key="test-key-not-real", gemini_max_retries=1)
    return GeminiService(settings=cfg, client=mock_gemini_client)
