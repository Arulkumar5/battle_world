"""Optional Supabase REST bridge for the main Anatomy360 backend (URL + API key).

Supports:
- Live pgvector semantic retrieval via POST /rest/v1/rpc/match_anatomy_chunks
- Optional mirroring of quiz attempts / student progress into Supabase tables
- Compatible with both 2026 sb_* keys and legacy JWT keys (never logs secrets!)
"""

import logging
from typing import Any
import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)


def _headers(api_key: str, extra: dict[str, str] | None = None) -> dict[str, str]:
    key = api_key.strip()
    h = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):
        h["Authorization"] = f"Bearer {key}"
    if extra:
        h.update(extra)
    return h


def _to_vector_literal(vec: list[float]) -> str:
    return "[" + ",".join(f"{float(v):.8f}" for v in vec) + "]"


class SupabaseBackendService:
    """Lightweight REST bridge to Supabase pgvector & learning tables."""

    def __init__(self, url: str | None = None, api_key: str | None = None):
        settings = get_settings()
        self.url = (url if url is not None else settings.supabase_url).rstrip("/")
        self._api_key = (api_key if api_key is not None else settings.supabase_backend_key).strip()

    @property
    def is_configured(self) -> bool:
        return bool(self.url and self._api_key)

    def check_connection(self) -> bool:
        if not self.is_configured:
            return False
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.get(
                    f"{self.url}/rest/v1/anatomy_structures",
                    params={"select": "structure_id", "limit": "1"},
                    headers=_headers(self._api_key),
                )
            return r.status_code < 400
        except Exception as exc:
            logger.warning("Supabase backend connectivity check failed: %s", type(exc).__name__)
            return False

    def search_chunks(
        self,
        query_embedding: list[float],
        match_count: int = 4,
        filter_category: str | None = None,
        filter_body_system: str | None = None,
        min_similarity: float = 0.35,
    ) -> list[dict[str, Any]]:
        """Query live Supabase pgvector RPC match_anatomy_chunks using 768-dim embedding."""
        if not self.is_configured or not query_embedding:
            return []
        try:
            with httpx.Client(timeout=10.0) as client:
                r = client.post(
                    f"{self.url}/rest/v1/rpc/match_anatomy_chunks",
                    json={
                        "query_embedding": _to_vector_literal(query_embedding),
                        "match_count": match_count,
                        "filter_category": filter_category,
                        "filter_body_system": filter_body_system,
                        "min_similarity": min_similarity,
                    },
                    headers=_headers(self._api_key),
                )
            if r.status_code >= 400:
                logger.warning("Supabase match_anatomy_chunks RPC returned HTTP %d", r.status_code)
                return []
            return r.json() or []
        except Exception as exc:
            logger.warning("Supabase pgvector RPC failed: %s", type(exc).__name__)
            return []

    def mirror_quiz_attempt(self, attempt_row: dict[str, Any]) -> bool:
        """Best-effort mirror of a scored quiz attempt into Supabase public.quiz_attempts."""
        if not self.is_configured:
            return False
        try:
            with httpx.Client(timeout=8.0) as client:
                r = client.post(
                    f"{self.url}/rest/v1/quiz_attempts",
                    json=attempt_row,
                    headers=_headers(self._api_key, {"Prefer": "resolution=merge-duplicates,return=minimal"}),
                )
            return r.status_code < 400
        except Exception as exc:
            logger.warning("Supabase quiz attempt mirror skipped: %s", type(exc).__name__)
            return False

    def fetch_structures(self) -> list[dict[str, Any]]:
        if not self.is_configured:
            return []
        with httpx.Client(timeout=10.0) as client:
            r = client.get(
                f"{self.url}/rest/v1/anatomy_structures",
                params={"select": "*"},
                headers=_headers(self._api_key),
            )
            r.raise_for_status()
            return r.json() or []
