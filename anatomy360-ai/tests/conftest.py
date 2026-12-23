"""Shared pytest fixtures: isolated DB, deterministic 768-dim mock embeddings & TestClient."""

import hashlib
import io
import math
from pathlib import Path
import re
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
import pytest
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

from app.api.rag_routes import RagDependencies, get_rag_deps
from app.config import Settings
from app.database.connection import DatabaseManager
from app.main import create_app
from app.rag.document_loader import DocumentLoader
from app.rag.embeddings import GeminiEmbeddingService
from app.rag.generator import GroundedAnswerGenerator
from app.rag.retriever import AnatomyRetriever
from app.rag.text_chunker import AnatomyTextChunker, StructureMatcher
from app.rag.vector_store import VectorStore

ROOT = Path(__file__).resolve().parent.parent
ADMIN_KEY = "test-admin-secret-key"


def deterministic_768_embed(text: str) -> list[float]:
    """Bag-of-words hashed 768-dim unit vector for realistic cosine retrieval in unit tests."""
    vec = [0.0] * 768
    tokens = re.findall(r"[a-z0-9]+", (text or "").lower())
    for tok in tokens:
        if len(tok) < 2:
            continue
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % 768
        sign = 1.0 if digest[4] % 2 == 0 else -1.0
        vec[idx] += sign
        # Also hash bigram/prefix lightly so morphological variants match well
        if len(tok) >= 5:
            p_digest = hashlib.sha256(tok[:5].encode("utf-8")).digest()
            p_idx = int.from_bytes(p_digest[:4], "big") % 768
            vec[p_idx] += 0.5
    norm = math.sqrt(sum(v * v for v in vec))
    return [v / norm for v in vec] if norm > 0 else vec


def make_text_pdf_bytes(pages: list[str]) -> bytes:
    """Create a real valid multi-page text PDF in memory using reportlab."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    for page_text in pages:
        y = 740
        for line in page_text.splitlines():
            c.drawString(50, y, line[:95])
            y -= 16
            if y < 60:
                c.showPage()
                y = 740
        c.showPage()
    c.save()
    return buf.getvalue()


def make_scanned_image_pdf_bytes() -> bytes:
    """Create a real PDF containing ONLY an embedded raster image and ZERO text layer."""
    import fitz

    doc = fitz.open()
    page = doc.new_page(width=400, height=400)
    # Build a tiny 2x2 RGB pixmap (no text layer!)
    pix = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 2, 2), False)
    pix.set_rect(pix.irect, (200, 200, 200))
    page.insert_image(fitz.Rect(20, 20, 380, 380), pixmap=pix)
    data = doc.tobytes()
    doc.close()
    return data


@pytest.fixture()
def test_settings(tmp_path) -> Settings:
    db_file = tmp_path / "test_rag.db"
    return Settings(
        gemini_api_key="mock-gemini-key",
        gemini_generation_model="gemini-2.5-flash",
        gemini_temperature=0.1,
        gemini_max_output_tokens=600,
        gemini_embedding_model="text-embedding-004",
        embedding_dimension=768,
        embedding_batch_size=4,
        embedding_max_retries=1,
        database_url=f"sqlite:///{db_file}",
        chunk_size=650,
        chunk_overlap=100,
        default_top_k=4,
        min_similarity_score=0.15,
        max_upload_size_mb=5,
        allowed_extensions=(".pdf", ".txt"),
        scanned_pdf_min_chars_per_page=25,
        rag_admin_api_key=ADMIN_KEY,
        rag_allow_unauthenticated_uploads=False,
        app_env="testing",
        log_level="WARNING",
        cors_origins=("http://localhost:5173",),
        structure_registry_path=ROOT / "knowledge_base" / "structure_registry.json",
    )


@pytest.fixture()
def mock_embed_client():
    mock = MagicMock()

    def fake_embed_content(*, model, contents, config=None):
        resp = MagicMock()
        embs = []
        for text in contents:
            e = MagicMock()
            e.values = deterministic_768_embed(text)
            embs.append(e)
        resp.embeddings = embs
        return resp

    mock.models.embed_content.side_effect = fake_embed_content
    return mock


@pytest.fixture()
def mock_gen_client():
    mock = MagicMock()
    resp = MagicMock()
    resp.text = "Grounded answer based on retrieved Anatomy360 references."
    mock.models.generate_content.return_value = resp
    return mock


@pytest.fixture()
def rag_deps(test_settings, mock_embed_client, mock_gen_client) -> RagDependencies:
    db = DatabaseManager(test_settings)
    db.initialize_schema()
    matcher = StructureMatcher(test_settings.structure_registry_path)
    vector_store = VectorStore(db=db)
    vector_store.seed_structures(matcher.all_structures())
    loader = DocumentLoader(test_settings)
    chunker = AnatomyTextChunker(matcher=matcher, settings=test_settings)
    embedder = GeminiEmbeddingService(settings=test_settings, client=mock_embed_client)
    retriever = AnatomyRetriever(vector_store=vector_store, embedder=embedder, matcher=matcher, settings=test_settings)
    generator = GroundedAnswerGenerator(settings=test_settings, client=mock_gen_client)
    return RagDependencies(
        settings=test_settings,
        db=db,
        loader=loader,
        matcher=matcher,
        chunker=chunker,
        embedder=embedder,
        vector_store=vector_store,
        retriever=retriever,
        generator=generator,
    )


@pytest.fixture()
def client(rag_deps):
    app = create_app()
    app.dependency_overrides[get_rag_deps] = lambda: rag_deps
    with TestClient(app) as tc:
        yield tc


@pytest.fixture()
def admin_headers():
    return {"X-API-Key": ADMIN_KEY}
