"""Supabase REST (PostgREST) vector store client using Project URL + API key.

Works with BOTH:
- New 2026 Supabase keys: sb_secret_... (backend) and sb_publishable_... (read-only/public)
- Legacy JWT keys: service_role / anon (eyJ...)

NEVER logs or exposes API keys in exceptions.
"""

from datetime import datetime, timezone
import json
import logging
from typing import Any
import uuid

import httpx

from app.database.connection import DatabaseError
from app.models.schemas import RetrievedChunk
from app.rag.text_chunker import TextChunk

logger = logging.getLogger(__name__)


def _to_vector_literal(vec: list[float]) -> str:
    return "[" + ",".join(f"{float(v):.8f}" for v in vec) + "]"


def _utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def build_supabase_headers(api_key: str, extra: dict[str, str] | None = None) -> dict[str, str]:
    """Build correct Supabase REST headers for both opaque sb_* keys and legacy JWT keys."""
    key = api_key.strip()
    headers = {
        "apikey": key,
        "Content-Type": "application/json",
    }
    # Legacy JWT keys (eyJ...) require Authorization: Bearer; new sb_* keys use apikey directly.
    if key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {key}"
    if extra:
        headers.update(extra)
    return headers


class SupabaseRestClient:
    """Thin httpx wrapper around Supabase /rest/v1/* endpoints."""

    def __init__(self, project_url: str, api_key: str, timeout: float = 15.0, http_client: httpx.Client | None = None):
        self.project_url = project_url.rstrip("/")
        self._api_key = api_key.strip()
        self.timeout = timeout
        self._http = http_client

    @property
    def rest_url(self) -> str:
        return f"{self.project_url}/rest/v1"

    def request(
        self,
        method: str,
        path: str,
        params: dict[str, Any] | None = None,
        json_body: Any = None,
        extra_headers: dict[str, str] | None = None,
    ) -> httpx.Response:
        url = f"{self.rest_url}/{path.lstrip('/')}"
        headers = build_supabase_headers(self._api_key, extra_headers)
        try:
            if self._http is not None:
                resp = self._http.request(method, url, params=params, json=json_body, headers=headers)
            else:
                with httpx.Client(timeout=self.timeout) as client:
                    resp = client.request(method, url, params=params, json=json_body, headers=headers)
        except Exception as exc:
            logger.error("Supabase HTTP error on %s %s: %s", method, path, type(exc).__name__)
            raise DatabaseError(f"Supabase connection failed: {type(exc).__name__}") from exc

        if resp.status_code >= 400:
            # Avoid echoing secrets or full raw payloads containing tokens
            err_hint = f"HTTP {resp.status_code}"
            try:
                body = resp.json()
                if isinstance(body, dict) and body.get("message"):
                    err_hint = f"HTTP {resp.status_code}: {str(body['message'])[:180]}"
            except Exception:
                pass
            raise DatabaseError(f"Supabase REST request failed ({err_hint}).")
        return resp

    def __repr__(self) -> str:
        return f"SupabaseRestClient(project_url={self.project_url!r}, key_configured={bool(self._api_key)})"


class SupabaseVectorStore:
    """Drop-in replacement for VectorStore using Supabase URL + API key."""

    def __init__(self, client: SupabaseRestClient):
        self.client = client

    def seed_structures(self, structures: list[dict[str, Any]]) -> int:
        if not structures:
            return 0
        rows = [
            {
                "structure_id": s["structure_id"],
                "name": s["name"],
                "scientific_name": s.get("scientific_name", s["name"]),
                "category": s["category"],
                "body_system": s["body_system"],
                "synonyms": s.get("synonyms", []),
                "mesh_key": s.get("mesh_key"),
            }
            for s in structures
        ]
        self.client.request(
            "POST",
            "anatomy_structures",
            params={"on_conflict": "structure_id"},
            json_body=rows,
            extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
        )
        return len(rows)

    def find_document_by_hash(self, content_hash: str) -> dict[str, Any] | None:
        resp = self.client.request(
            "GET",
            "anatomy_documents",
            params={"select": "document_id,title,filename", "content_hash": f"eq.{content_hash}", "limit": "1"},
        )
        rows = resp.json()
        return rows[0] if rows else None

    def create_ingestion_job(self, filename: str, embedding_model: str) -> str:
        job_id = f"job_{uuid.uuid4().hex[:12]}"
        self.client.request(
            "POST",
            "ingestion_jobs",
            json_body={
                "job_id": job_id,
                "filename": filename,
                "status": "processing",
                "embedding_model": embedding_model,
            },
            extra_headers={"Prefer": "return=minimal"},
        )
        return job_id

    def complete_ingestion_job(
        self,
        job_id: str,
        status: str,
        document_id: str | None = None,
        pages_processed: int = 0,
        chunks_created: int = 0,
        error_message: str | None = None,
    ) -> None:
        self.client.request(
            "PATCH",
            "ingestion_jobs",
            params={"job_id": f"eq.{job_id}"},
            json_body={
                "status": status,
                "document_id": document_id,
                "pages_processed": pages_processed,
                "chunks_created": chunks_created,
                "error_message": error_message,
                "completed_at": _utcnow_iso(),
            },
            extra_headers={"Prefer": "return=minimal"},
        )

    def insert_document_and_chunks(
        self,
        document_id: str,
        title: str,
        source_name: str,
        filename: str,
        file_type: str,
        content_hash: str,
        total_pages: int,
        file_size_bytes: int,
        body_system: str | None,
        category: str | None,
        embedding_model: str,
        embedding_dim: int,
        chunks: list[TextChunk],
        embeddings: list[list[float]],
    ) -> None:
        if len(chunks) != len(embeddings):
            raise ValueError("chunks count and embeddings count must match.")

        # Insert parent document
        self.client.request(
            "POST",
            "anatomy_documents",
            json_body={
                "document_id": document_id,
                "title": title,
                "source_name": source_name,
                "filename": filename,
                "file_type": file_type,
                "content_hash": content_hash,
                "total_pages": total_pages,
                "total_chunks": len(chunks),
                "file_size_bytes": file_size_bytes,
                "body_system": body_system,
                "category": category,
                "embedding_model": embedding_model,
                "embedding_dim": embedding_dim,
            },
            extra_headers={"Prefer": "return=minimal"},
        )

        # Insert chunks + 768-dim pgvector literals in safe batches
        chunk_rows = [
            {
                "chunk_id": chunk.chunk_id,
                "document_id": document_id,
                "structure_id": chunk.structure_id,
                "category": chunk.category,
                "body_system": chunk.body_system,
                "source_name": source_name,
                "document_title": title,
                "heading": chunk.heading,
                "page_number": chunk.page_number,
                "chunk_index": chunk.chunk_index,
                "content": chunk.content,
                "token_estimate": chunk.token_estimate,
                "embedding_model": embedding_model,
                "embedding": _to_vector_literal(vec),
                "metadata": chunk.metadata,
            }
            for chunk, vec in zip(chunks, embeddings)
        ]

        try:
            for i in range(0, len(chunk_rows), 50):
                self.client.request(
                    "POST",
                    "anatomy_chunks",
                    json_body=chunk_rows[i : i + 50],
                    extra_headers={"Prefer": "return=minimal"},
                )
        except Exception:
            # Clean up orphan parent document if chunk batch fails
            try:
                self.delete_document(document_id)
            except Exception:
                pass
            raise

    def similarity_search(
        self,
        query_embedding: list[float],
        top_k: int = 5,
        category: str | None = None,
        body_system: str | None = None,
        min_score: float = 0.0,
    ) -> list[RetrievedChunk]:
        resp = self.client.request(
            "POST",
            "rpc/match_anatomy_chunks",
            json_body={
                "query_embedding": _to_vector_literal(query_embedding),
                "match_count": top_k,
                "filter_category": category,
                "filter_body_system": body_system,
                "min_similarity": min_score,
            },
        )
        rows = resp.json() or []
        return [
            RetrievedChunk(
                chunk_id=r["chunk_id"],
                document_id=r["document_id"],
                document_title=r["document_title"],
                source_name=r["source_name"],
                page_number=int(r["page_number"]),
                heading=r.get("heading"),
                structure_id=r.get("structure_id"),
                category=r.get("category"),
                body_system=r.get("body_system"),
                content=r["content"],
                similarity_score=round(float(r["similarity_score"]), 4),
            )
            for r in rows
        ]

    def list_documents(self) -> list[dict[str, Any]]:
        resp = self.client.request(
            "GET",
            "anatomy_documents",
            params={
                "select": (
                    "document_id,title,source_name,filename,file_type,total_pages,"
                    "total_chunks,file_size_bytes,body_system,category,embedding_model,"
                    "embedding_dim,created_at"
                ),
                "order": "created_at.desc",
            },
        )
        return resp.json() or []

    def list_sources(self) -> list[dict[str, Any]]:
        docs = self.list_documents()
        grouped: dict[str, dict[str, Any]] = {}
        for d in docs:
            src = d["source_name"]
            if src not in grouped:
                grouped[src] = {
                    "source_name": src,
                    "document_count": 0,
                    "total_chunks": 0,
                    "body_systems": set(),
                }
            grouped[src]["document_count"] += 1
            grouped[src]["total_chunks"] += int(d["total_chunks"])
            if d.get("body_system"):
                grouped[src]["body_systems"].add(d["body_system"])
        return [
            {
                "source_name": v["source_name"],
                "document_count": v["document_count"],
                "total_chunks": v["total_chunks"],
                "body_systems": sorted(v["body_systems"]),
            }
            for v in sorted(grouped.values(), key=lambda x: x["source_name"])
        ]

    def delete_document(self, document_id: str) -> tuple[bool, int]:
        cnt_resp = self.client.request(
            "GET",
            "anatomy_chunks",
            params={"select": "chunk_id", "document_id": f"eq.{document_id}"},
            extra_headers={"Prefer": "count=exact"},
        )
        chunk_count = _parse_content_range_count(cnt_resp.headers.get("content-range"), len(cnt_resp.json() or []))

        del_resp = self.client.request(
            "DELETE",
            "anatomy_documents",
            params={"document_id": f"eq.{document_id}"},
            extra_headers={"Prefer": "return=representation"},
        )
        deleted_rows = del_resp.json() or []
        deleted = len(deleted_rows) > 0
        return deleted, (chunk_count if deleted else 0)

    def _table_count(self, table: str) -> int:
        resp = self.client.request(
            "HEAD",
            table,
            params={"select": "*"},
            extra_headers={"Prefer": "count=exact"},
        )
        return _parse_content_range_count(resp.headers.get("content-range"), 0)

    def counts(self) -> dict[str, int]:
        return {
            "documents": self._table_count("anatomy_documents"),
            "chunks": self._table_count("anatomy_chunks"),
            "structures": self._table_count("anatomy_structures"),
        }

    def check_health(self) -> tuple[bool, str, bool]:
        try:
            self.client.request("GET", "anatomy_structures", params={"select": "structure_id", "limit": "1"})
            return True, "supabase_rest", True
        except Exception as exc:
            logger.warning("Supabase REST health check failed: %s", type(exc).__name__)
            return False, "supabase_rest_unavailable", False


def _parse_content_range_count(header: str | None, fallback: int) -> int:
    if header and "/" in header:
        tail = header.rsplit("/", 1)[-1].strip()
        if tail.isdigit():
            return int(tail)
    return fallback
