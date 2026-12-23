"""Tests for Supabase REST (Project URL + API key) vector store integration."""

import json
import httpx
import pytest

from app.database.connection import DatabaseError
from app.database.supabase_client import (
    SupabaseRestClient,
    SupabaseVectorStore,
    build_supabase_headers,
)
from app.rag.text_chunker import TextChunk


def test_headers_support_opaque_sb_secret_and_legacy_jwt():
    h_new = build_supabase_headers("sb_secret_example123")
    assert h_new["apikey"] == "sb_secret_example123"
    assert "Authorization" not in h_new

    jwt = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig"
    h_old = build_supabase_headers(jwt)
    assert h_old["apikey"] == jwt
    assert h_old["Authorization"] == f"Bearer {jwt}"


def test_supabase_vector_store_insert_search_delete_and_health():
    calls: list[tuple[str, str, dict]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8")) if request.content else None
        calls.append((request.method, str(request.url), {"headers": dict(request.headers), "body": body}))

        if request.url.path.endswith("/rpc/match_anatomy_chunks"):
            return httpx.Response(
                200,
                json=[
                    {
                        "chunk_id": "doc_1_c0001",
                        "document_id": "doc_1",
                        "document_title": "Upper Arm",
                        "source_name": "OpenStax A&P 2e",
                        "page_number": 1,
                        "heading": "Biceps Brachii",
                        "structure_id": "muscle_biceps_brachii",
                        "category": "Muscle",
                        "body_system": "Muscular System",
                        "content": "Flexes elbow and supinates forearm.",
                        "similarity_score": 0.8812,
                    }
                ],
            )
        if request.method == "GET" and request.url.path.endswith("/anatomy_chunks"):
            return httpx.Response(200, json=[{"chunk_id": "doc_1_c0001"}], headers={"content-range": "0-0/1"})
        if request.method == "DELETE" and request.url.path.endswith("/anatomy_documents"):
            return httpx.Response(200, json=[{"document_id": "doc_1"}])
        if request.method == "HEAD":
            return httpx.Response(200, headers={"content-range": "0-0/3"})
        if request.method == "GET" and request.url.path.endswith("/anatomy_structures"):
            return httpx.Response(200, json=[{"structure_id": "muscle_biceps_brachii"}])
        return httpx.Response(201, json={})

    http_client = httpx.Client(transport=httpx.MockTransport(handler))
    client = SupabaseRestClient(
        project_url="https://example.supabase.co",
        api_key="sb_secret_test_key",
        http_client=http_client,
    )
    store = SupabaseVectorStore(client)

    # Health check
    ok, dialect, has_vec = store.check_health()
    assert (ok, dialect, has_vec) == (True, "supabase_rest", True)

    # Insert document + chunk
    chunk = TextChunk(
        chunk_id="doc_1_c0001",
        document_id="doc_1",
        chunk_index=1,
        page_number=1,
        heading="Biceps Brachii",
        content="Flexes elbow and supinates forearm.",
        token_estimate=5,
        structure_id="muscle_biceps_brachii",
        category="Muscle",
        body_system="Muscular System",
    )
    store.insert_document_and_chunks(
        document_id="doc_1",
        title="Upper Arm",
        source_name="OpenStax A&P 2e",
        filename="arm.txt",
        file_type="txt",
        content_hash="a" * 64,
        total_pages=1,
        file_size_bytes=120,
        body_system="Muscular System",
        category="Muscle",
        embedding_model="gemini-embedding-001",
        embedding_dim=768,
        chunks=[chunk],
        embeddings=[[0.01] * 768],
    )

    # Vector similarity search via RPC
    hits = store.similarity_search([0.01] * 768, top_k=3, category="Muscle")
    assert len(hits) == 1
    assert hits[0].structure_id == "muscle_biceps_brachii"
    assert hits[0].similarity_score == 0.8812

    # Confirm apikey header was sent and secret is NOT leaked in repr
    assert all(c[2]["headers"]["apikey"] == "sb_secret_test_key" for c in calls)
    assert "sb_secret_test_key" not in repr(client)

    # Cascade delete
    deleted, removed = store.delete_document("doc_1")
    assert deleted is True
    assert removed == 1

    # Counts
    assert store.counts() == {"documents": 3, "chunks": 3, "structures": 3}


def test_supabase_error_raises_database_error_without_secret_leak():
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"message": "Invalid API key"})

    client = SupabaseRestClient(
        project_url="https://example.supabase.co",
        api_key="sb_secret_super_sensitive",
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )
    with pytest.raises(DatabaseError, match="HTTP 401") as exc_info:
        client.request("GET", "anatomy_structures")
    assert "sb_secret_super_sensitive" not in str(exc_info.value)
