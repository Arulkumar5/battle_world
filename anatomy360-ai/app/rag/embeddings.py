"""Gemini Embedding API client (768-dim) using official google-genai SDK.

Supports:
- Consistent 768-dimensional output for both documents (RETRIEVAL_DOCUMENT) and queries (RETRIEVAL_QUERY)
- Configurable model & dimension via environment variables
- Batch embedding requests
- Exponential backoff retry on 429 rate limits and transient errors
- Strict dimension verification before vectors enter storage
"""

import logging
import math
import time
from typing import Any

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)


class EmbeddingError(RuntimeError):
    """Base exception for embedding failures."""


class EmbeddingNotConfiguredError(EmbeddingError):
    """Raised when GEMINI_API_KEY is unset."""


class EmbeddingRateLimitError(EmbeddingError):
    """Raised when embedding requests hit HTTP 429 / quota exhaustion."""


class EmbeddingDimensionMismatchError(EmbeddingError):
    """Raised when returned vector dimensionality does not match configured dimension."""


def _l2_normalize(vector: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in vector))
    if norm == 0.0:
        return vector
    return [v / norm for v in vector]


class GeminiEmbeddingService:
    """Wrapper around google-genai client.models.embed_content with batching & retries."""

    def __init__(self, settings: Settings | None = None, client: Any = None):
        self.settings = settings or get_settings()
        self._client = client

    @property
    def model_name(self) -> str:
        return self.settings.gemini_embedding_model

    @property
    def dimension(self) -> int:
        return self.settings.embedding_dimension

    @property
    def is_configured(self) -> bool:
        return self._client is not None or self.settings.gemini_configured

    def _get_client(self):
        if self._client is not None:
            return self._client
        if not self.settings.gemini_configured:
            raise EmbeddingNotConfiguredError("GEMINI_API_KEY is not configured for Gemini embeddings.")
        self._client = genai.Client(api_key=self.settings.gemini_api_key)
        return self._client

    @staticmethod
    def _is_rate_limit(exc: Exception) -> bool:
        code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
        msg = str(exc).lower()
        return code == 429 or "429" in msg or "rate limit" in msg or "resource_exhausted" in msg or "quota" in msg

    @staticmethod
    def _is_transient(exc: Exception) -> bool:
        code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
        if code in (500, 502, 503, 504):
            return True
        msg = str(exc).lower()
        return any(tok in msg for tok in ("timeout", "503", "504", "temporarily unavailable", "connection reset"))

    def _embed_batch(self, texts: list[str], task_type: str, title: str | None = None) -> list[list[float]]:
        client = self._get_client()
        cfg_kwargs: dict[str, Any] = {
            "task_type": task_type,
            "output_dimensionality": self.dimension,
        }
        if title and task_type == "RETRIEVAL_DOCUMENT":
            cfg_kwargs["title"] = title[:120]
        config = types.EmbedContentConfig(**cfg_kwargs)

        retries = max(0, self.settings.embedding_max_retries)
        for attempt in range(retries + 1):
            try:
                response = client.models.embed_content(
                    model=self.model_name,
                    contents=texts,
                    config=config,
                )
                raw_embeddings = getattr(response, "embeddings", None)
                if not raw_embeddings or len(raw_embeddings) != len(texts):
                    raise EmbeddingError(
                        f"Expected {len(texts)} embedding(s), received {len(raw_embeddings) if raw_embeddings else 0}."
                    )

                vectors: list[list[float]] = []
                for emb in raw_embeddings:
                    vals = [float(x) for x in emb.values]
                    if len(vals) != self.dimension:
                        raise EmbeddingDimensionMismatchError(
                            f"Expected {self.dimension}-dim embedding, received {len(vals)}-dim."
                        )
                    vectors.append(_l2_normalize(vals))
                return vectors
            except (EmbeddingDimensionMismatchError, EmbeddingNotConfiguredError):
                raise
            except (genai_errors.APIError, Exception) as exc:
                is_rl = self._is_rate_limit(exc)
                is_tr = self._is_transient(exc)
                if attempt < retries and (is_rl or is_tr):
                    delay = min(8.0, 0.5 * (2 ** attempt))
                    logger.warning("Embedding batch attempt %d failed (%s); retrying in %.1fs", attempt + 1, type(exc).__name__, delay)
                    time.sleep(delay)
                    continue
                if is_rl:
                    raise EmbeddingRateLimitError("Gemini Embedding API rate limit exceeded.") from exc
                raise EmbeddingError(f"Gemini Embedding API failed: {type(exc).__name__}") from exc

        raise EmbeddingError("Embedding request exhausted retries.")

    def embed_documents(self, texts: list[str], title: str | None = None) -> list[list[float]]:
        """Generate 768-dim document embeddings in configurable batches."""
        if not texts:
            return []
        batch_size = self.settings.embedding_batch_size
        all_vectors: list[list[float]] = []
        for start in range(0, len(texts), batch_size):
            batch = texts[start : start + batch_size]
            all_vectors.extend(self._embed_batch(batch, task_type="RETRIEVAL_DOCUMENT", title=title))
        return all_vectors

    def embed_query(self, query: str) -> list[float]:
        """Generate a single 768-dim query embedding matching document dimensionality."""
        cleaned = (query or "").strip()
        if not cleaned:
            raise EmbeddingError("Cannot embed an empty query.")
        return self._embed_batch([cleaned], task_type="RETRIEVAL_QUERY")[0]
