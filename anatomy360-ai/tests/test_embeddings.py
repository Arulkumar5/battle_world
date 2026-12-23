"""Tests for 768-dim Gemini embeddings, batching, dimension checks & rate-limit retries."""

from unittest.mock import MagicMock
import pytest

from app.rag.embeddings import (
    EmbeddingDimensionMismatchError,
    EmbeddingError,
    EmbeddingNotConfiguredError,
    EmbeddingRateLimitError,
    GeminiEmbeddingService,
)


def test_document_and_query_embeddings_are_768_dim(test_settings, mock_embed_client):
    svc = GeminiEmbeddingService(settings=test_settings, client=mock_embed_client)
    doc_vecs = svc.embed_documents(["Biceps brachii flexes elbow.", "Femur is the thigh bone."], title="Anatomy")
    query_vec = svc.embed_query("What does biceps brachii do?")
    assert len(doc_vecs) == 2
    assert len(doc_vecs[0]) == 768
    assert len(doc_vecs[1]) == 768
    assert len(query_vec) == 768

    # Verify SDK received task_type and output_dimensionality=768
    calls = mock_embed_client.models.embed_content.call_args_list
    assert calls[0].kwargs["config"].task_type == "RETRIEVAL_DOCUMENT"
    assert calls[0].kwargs["config"].output_dimensionality == 768
    assert calls[1].kwargs["config"].task_type == "RETRIEVAL_QUERY"
    assert calls[1].kwargs["config"].output_dimensionality == 768


def test_batch_embedding_splits_according_to_batch_size(test_settings, mock_embed_client):
    # test_settings has embedding_batch_size=4
    svc = GeminiEmbeddingService(settings=test_settings, client=mock_embed_client)
    texts = [f"Anatomy chunk {i}" for i in range(9)]
    vecs = svc.embed_documents(texts)
    assert len(vecs) == 9
    assert mock_embed_client.models.embed_content.call_count == 3  # 4 + 4 + 1


def test_dimension_mismatch_raises_explicit_error(test_settings):
    bad_client = MagicMock()
    resp = MagicMock()
    emb = MagicMock()
    emb.values = [0.1] * 512  # Wrong dim!
    resp.embeddings = [emb]
    bad_client.models.embed_content.return_value = resp

    svc = GeminiEmbeddingService(settings=test_settings, client=bad_client)
    with pytest.raises(EmbeddingDimensionMismatchError, match="768"):
        svc.embed_query("biceps")


def test_rate_limit_retries_and_raises_typed_error(test_settings):
    rl_client = MagicMock()
    rl_client.models.embed_content.side_effect = RuntimeError("429 RESOURCE_EXHAUSTED rate limit")
    svc = GeminiEmbeddingService(settings=test_settings, client=rl_client)
    with pytest.raises(EmbeddingRateLimitError):
        svc.embed_query("heart")
    assert rl_client.models.embed_content.call_count == 2  # initial + 1 retry


def test_unconfigured_api_key_raises_not_configured(test_settings):
    from dataclasses import replace

    no_key_settings = replace(test_settings, gemini_api_key="")
    svc = GeminiEmbeddingService(settings=no_key_settings)
    with pytest.raises(EmbeddingNotConfiguredError):
        svc.embed_query("femur")


def test_empty_query_rejected(test_settings, mock_embed_client):
    svc = GeminiEmbeddingService(settings=test_settings, client=mock_embed_client)
    with pytest.raises(EmbeddingError):
        svc.embed_query("   ")
