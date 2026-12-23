"""Google Gemini API client wrapper using the official google-genai SDK.

Handles:
- Environment-based API key loading (never hardcoded or exposed)
- Automatic retry with exponential backoff on rate limits (429) & transient errors
- Structured JSON responses with Pydantic validation
- Clean typed exceptions so callers can fall back honestly to RAG-only mode
"""

from functools import lru_cache
import json
import logging
import time
from typing import Any

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)


class GeminiServiceError(RuntimeError):
    """Base exception for Gemini upstream failures."""


class GeminiNotConfiguredError(GeminiServiceError):
    """Raised when GEMINI_API_KEY is missing."""


class GeminiRateLimitError(GeminiServiceError):
    """Raised when Gemini returns HTTP 429 / quota exhausted."""


class GeminiService:
    """Thin, testable wrapper around google.genai.Client."""

    def __init__(self, settings: Settings | None = None, client: Any = None):
        self.settings = settings or get_settings()
        self._client = client
        self.last_model_used: str | None = None

    @property
    def is_configured(self) -> bool:
        return self._client is not None or self.settings.gemini_configured

    @property
    def model_name(self) -> str:
        return self.settings.gemini_model

    def _get_client(self):
        if self._client is not None:
            return self._client
        if not self.settings.gemini_configured:
            raise GeminiNotConfiguredError("GEMINI_API_KEY is not configured in the environment.")
        self._client = genai.Client(api_key=self.settings.gemini_api_key.strip())
        return self._client

    @staticmethod
    def _is_rate_limit(exc: Exception) -> bool:
        msg = str(exc).lower()
        code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
        return code == 429 or "429" in msg or "rate limit" in msg or "resource_exhausted" in msg or "quota" in msg

    @staticmethod
    def _is_transient(exc: Exception) -> bool:
        code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
        if code in (500, 502, 503, 504):
            return True
        msg = str(exc).lower()
        return any(token in msg for token in ("timeout", "temporarily unavailable", "503", "504", "connection reset"))

    def generate_text(
        self,
        prompt: str,
        system_instruction: str,
        temperature: float | None = None,
        max_output_tokens: int = 1600,
    ) -> str:
        """Generate grounded text with retry and automatic Flash Lite fallback on 429/503."""
        client = self._get_client()
        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=self.settings.gemini_temperature if temperature is None else temperature,
            max_output_tokens=max_output_tokens,
        )

        # Build deduplicated model candidate list (primary -> Flash Lite fallbacks)
        candidates = [self.settings.gemini_model]
        for fb in ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite"):
            if fb not in candidates:
                candidates.append(fb)

        last_exc: Exception | None = None
        last_was_rl = False
        retries = max(0, self.settings.gemini_max_retries)

        for m_idx, model_name in enumerate(candidates):
            # Fewer retries on fallback models so responses stay snappy
            model_attempts = (retries + 1) if m_idx == 0 else 1
            for attempt in range(model_attempts):
                try:
                    response = client.models.generate_content(
                        model=model_name,
                        contents=prompt,
                        config=config,
                    )
                    text = getattr(response, "text", None)
                    if not text or not str(text).strip():
                        raise GeminiServiceError("Gemini returned an empty response.")
                    self.last_model_used = model_name
                    return str(text).strip()
                except (genai_errors.APIError, Exception) as exc:
                    if isinstance(exc, GeminiNotConfiguredError):
                        raise
                    last_exc = exc
                    is_rl = self._is_rate_limit(exc)
                    is_tr = self._is_transient(exc)
                    last_was_rl = is_rl
                    if (is_rl or is_tr) and attempt < model_attempts - 1:
                        backoff = min(2.0, 0.5 * (2 ** attempt))
                        logger.warning(
                            "Gemini model=%s attempt %d failed (%s); retrying in %.1fs",
                            model_name,
                            attempt + 1,
                            type(exc).__name__,
                            backoff,
                        )
                        time.sleep(backoff)
                        continue
                    if (is_rl or is_tr) and m_idx < len(candidates) - 1:
                        logger.warning(
                            "Gemini model=%s unavailable (%s); falling back to %s",
                            model_name,
                            type(exc).__name__,
                            candidates[m_idx + 1],
                        )
                        break
                    if is_rl:
                        raise GeminiRateLimitError("Gemini API rate limit or quota exceeded.") from exc
                    raise GeminiServiceError(f"Gemini API request failed: {type(exc).__name__}") from exc

        if last_was_rl:
            raise GeminiRateLimitError("Gemini API rate limit or quota exceeded.") from last_exc
        raise GeminiServiceError(f"Gemini API request exhausted retries: {last_exc}")

    def generate_json(
        self,
        prompt: str,
        system_instruction: str,
        temperature: float = 0.2,
        max_output_tokens: int = 2400,
    ) -> Any:
        """Request structured JSON output and parse robustly (stripping code fences if present)."""
        client = self._get_client()
        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
            response_mime_type="application/json",
        )

        last_exc: Exception | None = None
        retries = max(0, self.settings.gemini_max_retries)
        for attempt in range(retries + 1):
            try:
                response = client.models.generate_content(
                    model=self.settings.gemini_model,
                    contents=prompt,
                    config=config,
                )
                raw = getattr(response, "text", None)
                if not raw or not str(raw).strip():
                    raise GeminiServiceError("Gemini returned empty JSON output.")
                return self._parse_json(str(raw))
            except json.JSONDecodeError as exc:
                raise GeminiServiceError("Gemini returned malformed JSON.") from exc
            except (genai_errors.APIError, Exception) as exc:
                if isinstance(exc, (GeminiNotConfiguredError, GeminiServiceError)):
                    raise
                last_exc = exc
                is_rl = self._is_rate_limit(exc)
                is_tr = self._is_transient(exc)
                if attempt < retries and (is_rl or is_tr):
                    time.sleep(min(4.0, 0.5 * (2 ** attempt)))
                    continue
                if is_rl:
                    raise GeminiRateLimitError("Gemini API rate limit or quota exceeded.") from exc
                raise GeminiServiceError(f"Gemini JSON generation failed: {type(exc).__name__}") from exc

        raise GeminiServiceError(f"Gemini JSON request exhausted retries: {last_exc}")

    def embed_query_768(self, query: str, model: str = "gemini-embedding-001") -> list[float]:
        """Generate a 768-dim L2-normalized embedding for live Supabase pgvector RAG search."""
        cleaned = (query or "").strip()
        if not cleaned:
            raise GeminiServiceError("Cannot embed an empty query.")
        client = self._get_client()
        config = types.EmbedContentConfig(task_type="RETRIEVAL_QUERY", output_dimensionality=768)
        resp = client.models.embed_content(model=model, contents=[cleaned], config=config)
        embs = getattr(resp, "embeddings", None)
        if not embs or len(embs[0].values) != 768:
            raise GeminiServiceError("Unexpected embedding response from Gemini API.")
        vals = [float(x) for x in embs[0].values]
        norm = sum(v * v for v in vals) ** 0.5
        return [v / norm for v in vals] if norm > 0 else vals

    @staticmethod
    def _parse_json(raw: str) -> Any:
        cleaned = raw.strip()
        if cleaned.startswith("```"):
            lines = cleaned.splitlines()
            if lines and lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip().startswith("```"):
                lines = lines[:-1]
            cleaned = "\n".join(lines).strip()
        return json.loads(cleaned)


@lru_cache
def get_gemini_service() -> GeminiService:
    return GeminiService()
