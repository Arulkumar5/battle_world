"""Tests for vector storage, semantic retrieval, filtering, synonyms & evaluation dataset."""

import json
from pathlib import Path


def _ingest_kb(client, admin_headers):
    kb_root = Path(__file__).resolve().parent.parent / "knowledge_base"
    for folder in ("muscles", "bones", "organs", "body_systems"):
        for txt_file in sorted((kb_root / folder).glob("*.txt")):
            resp = client.post(
                "/api/rag/ingest",
                headers=admin_headers,
                files={"file": (txt_file.name, txt_file.read_bytes(), "text/plain")},
                data={"title": txt_file.stem.replace("_", " ").title(), "source_name": "OpenStax A&P 2e"},
            )
            assert resp.status_code == 201, resp.text


def test_semantic_search_filters_and_synonyms(client, admin_headers):
    _ingest_kb(client, admin_headers)

    # Synonym query ("collarbone" -> expands to "Clavicle" -> bone_clavicle)
    syn = client.post("/api/rag/search", json={"query": "collarbone strut sternum scapula", "top_k": 3})
    assert syn.status_code == 200
    data = syn.json()
    assert data["total_results"] >= 1
    assert any(s["structure_id"] == "bone_clavicle" for s in data["structures"])

    # Category filter
    filtered = client.post("/api/rag/search", json={"query": "arm", "category": "Muscle", "top_k": 5})
    assert filtered.status_code == 200
    for chunk in filtered.json()["chunks"]:
        assert chunk["category"] == "Muscle"


def test_sources_documents_and_health_endpoints(client, admin_headers):
    _ingest_kb(client, admin_headers)

    docs = client.get("/api/rag/documents")
    assert docs.status_code == 200
    assert len(docs.json()) == 4

    sources = client.get("/api/rag/sources")
    assert sources.status_code == 200
    assert sources.json()[0]["source_name"] == "OpenStax A&P 2e"
    assert sources.json()[0]["total_chunks"] >= 10

    health = client.get("/api/rag/health")
    assert health.status_code == 200
    h = health.json()
    assert h["status"] == "ok"
    assert h["database_connected"] is True
    assert h["embedding_dimension"] == 768
    assert h["documents_count"] == 4
    assert h["chunks_count"] >= 10
    assert h["structures_count"] >= 15


def test_evaluation_dataset_retrieval_accuracy(client, admin_headers):
    _ingest_kb(client, admin_headers)
    eval_path = Path(__file__).resolve().parent.parent / "knowledge_base" / "evaluation_dataset.json"
    eval_data = json.loads(eval_path.read_text(encoding="utf-8"))

    for case in eval_data["questions"]:
        if not case["expected_structure_ids"]:
            continue
        resp = client.post("/api/rag/search", json={"query": case["question"], "top_k": 4})
        assert resp.status_code == 200
        returned_ids = {s["structure_id"] for s in resp.json()["structures"]}
        expected_id = case["expected_structure_ids"][0]
        assert expected_id in returned_ids, f"{case['id']}: expected {expected_id} in {returned_ids}"


def test_pgvector_schema_sql_defines_all_required_tables_and_hnsw():
    schema_sql = (Path(__file__).resolve().parent.parent / "app" / "database" / "schema.sql").read_text(encoding="utf-8")
    for tbl in ("anatomy_documents", "anatomy_chunks", "anatomy_structures", "ingestion_jobs"):
        assert f"CREATE TABLE IF NOT EXISTS {tbl}" in schema_sql
    assert "CREATE EXTENSION IF NOT EXISTS vector" in schema_sql
    assert "VECTOR(768)" in schema_sql
    assert "USING hnsw" in schema_sql
    assert "ON DELETE CASCADE" in schema_sql
