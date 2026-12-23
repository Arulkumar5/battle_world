"""Tests for the RAG knowledge retrieval layer and citation provenance."""

from app.services.rag_service import get_rag_service


def test_rag_retrieves_biceps_with_verified_citations():
    rag = get_rag_service()
    docs = rag.retrieve("What is the origin and insertion of biceps brachii?")
    assert len(docs) >= 1
    assert docs[0].structure_id == "muscle_biceps_brachii"
    assert docs[0].entry["origin"]
    assert docs[0].entry["insertion"]
    assert docs[0].entry["innervation"]
    sources = rag.collect_sources(docs)
    assert len(sources) >= 1
    assert any("OpenStax" in s["title"] for s in sources)


def test_rag_returns_empty_for_irrelevant_gibberish():
    rag = get_rag_service()
    docs = rag.retrieve("qwertyuiop xyzzy photon warp engine")
    assert docs == []


def test_rag_formats_prompt_context_with_structure_ids():
    rag = get_rag_service()
    docs = rag.retrieve("heart", top_k=2)
    ctx = rag.format_context_for_prompt(docs)
    assert "structure_id=organ_heart" in ctx
    assert "Sources:" in ctx
