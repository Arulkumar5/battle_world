"""Tests for Module C (Smart Anatomy Search) and shared 3D structure_id contract."""

import pytest
from app.services.rag_service import get_rag_service
from app.services.structure_registry import get_structure_registry
from tests.sample_data import SAMPLE_SYNONYM_SEARCHES, SAMPLE_TYPO_SEARCHES


def test_registry_and_knowledge_ids_are_consistent():
    registry = get_structure_registry()
    rag = get_rag_service()
    valid_ids = registry.all_ids()

    assert len(valid_ids) >= 30
    assert "muscle_biceps_brachii" in valid_ids

    for entry in rag.all_entries():
        assert entry["structure_id"] in valid_ids
        for rel_id in entry.get("related_structure_ids", []):
            assert rel_id in valid_ids, f"Dangling related_structure_id {rel_id} in {entry['structure_id']}"


@pytest.mark.parametrize("query,expected_id", SAMPLE_SYNONYM_SEARCHES)
def test_search_synonyms_and_scientific_names(client, query, expected_id):
    resp = client.post("/api/ai/search", json={"query": query, "limit": 5})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_results"] >= 1
    assert data["results"][0]["structure_id"] == expected_id
    assert data["viewer_action"]["action"] == "highlight"
    assert data["viewer_action"]["structure_id"] == expected_id


@pytest.mark.parametrize("query,expected_id", SAMPLE_TYPO_SEARCHES)
def test_search_spelling_variations(client, query, expected_id):
    resp = client.post("/api/ai/search", json={"query": query, "limit": 3})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_results"] >= 1
    assert data["results"][0]["structure_id"] == expected_id


def test_search_filters_by_system_and_category(client):
    resp = client.post("/api/ai/search", json={"query": "arm", "system": "Muscular", "category": "Muscle"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_results"] >= 1
    for item in data["results"]:
        assert "muscular" in item["system"].lower()
        assert item["category"] == "Muscle"


def test_search_returns_related_structures_and_no_fabricated_ids(client):
    registry_ids = get_structure_registry().all_ids()
    resp = client.post("/api/ai/search", json={"query": "biceps brachii"})
    assert resp.status_code == 200
    top = resp.json()["results"][0]
    assert top["structure_id"] == "muscle_biceps_brachii"
    assert len(top["related_structures"]) >= 3
    for rel in top["related_structures"]:
        assert rel["structure_id"] in registry_ids


def test_search_unknown_query_graceful_empty(client):
    resp = client.post("/api/ai/search", json={"query": "zxqjvklmnop non-existent organ"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_results"] == 0
    assert data["viewer_action"]["action"] == "none"
    assert data["suggestion"] is not None
