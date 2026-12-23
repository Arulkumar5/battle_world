"""Optional Supabase REST client for the main Anatomy360 backend (URL + API key).

Uses SUPABASE_URL and SUPABASE_SECRET_KEY (server-side only; never exposed to frontend).
Supports both opaque 2026 sb_* keys and legacy JWT keys.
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


class SupabaseBackendService:
    """Lightweight REST bridge to Supabase tables using Project URL + API key."""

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
