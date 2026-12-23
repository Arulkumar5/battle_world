"""Tests for API input validation, error envelopes, health & 3D structure endpoints."""

import pytest


@pytest.mark.parametrize(
    "endpoint,payload",
    [
        ("/api/ai/chat", {"message": "   "}),
        ("/api/ai/chat", {"message": ""}),
        ("/api/ai/explain", {"structure_or_query": "   "}),
        ("/api/ai/search", {"query": ""}),
        ("/api/ai/generate-quiz", {"num_questions": 0}),
        ("/api/ai/generate-quiz", {"num_questions": 50}),
        ("/api/ai/generate-quiz", {"difficulty": "impossible"}),
        ("/api/ai/evaluate-quiz", {"quiz_session_id": "x", "answers": []}),
    ],
)
def test_invalid_and_empty_inputs_return_422_envelope(client, endpoint, payload):
    resp = client.post(endpoint, json=payload)
    assert resp.status_code == 422
    body = resp.json()
    assert body["error"] == "validation_error"
    assert "details" in body


def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database_connected"] is True
    assert data["registry_structures_count"] >= 30
    assert data["rag_documents_count"] >= 30


def test_structures_registry_endpoints(client):
    all_resp = client.get("/api/structures")
    assert all_resp.status_code == 200
    assert len(all_resp.json()) >= 30

    one_resp = client.get("/api/structures/muscle_biceps_brachii")
    assert one_resp.status_code == 200
    assert one_resp.json()["mesh_key"] == "SM_Muscle_BicepsBrachii"

    missing = client.get("/api/structures/fake_invented_muscle")
    assert missing.status_code == 404
