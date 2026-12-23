"""Tests for end-to-end grounded RAG query, follow-up retrieval, missing knowledge & Gemini errors."""

from pathlib import Path
from app.rag.generator import ANATOMY360_SYSTEM_PROMPT
from tests.conftest import make_text_pdf_bytes


def test_end_to_end_pdf_ingest_to_grounded_answer(client, admin_headers, rag_deps, mock_gen_client):
    pdf_bytes = make_text_pdf_bytes(
        [
            "Biceps Brachii\n"
            "Structure ID: muscle_biceps_brachii\n"
            "Category: Muscle\n"
            "Action: The biceps brachii primarily flexes the elbow and supinates the forearm.\n"
            "Innervation: Musculocutaneous nerve (C5-C6)."
        ]
    )
    ing = client.post(
        "/api/rag/ingest",
        headers=admin_headers,
        files={"file": ("biceps_guide.pdf", pdf_bytes, "application/pdf")},
        data={"title": "Anatomy Reference", "source_name": "OpenStax A&P 2e"},
    )
    assert ing.status_code == 201

    mock_gen_client.models.generate_content.return_value.text = (
        "The biceps brachii primarily flexes the elbow and supinates the forearm (Anatomy Reference, p.1)."
    )

    resp = client.post(
        "/api/rag/query",
        json={"question": "What is the function of biceps brachii?"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["grounded"] is True
    assert data["ai_mode"] == "gemini"
    assert data["structures"][0]["structure_id"] == "muscle_biceps_brachii"
    assert data["sources"][0]["document"] == "Anatomy Reference"
    assert data["sources"][0]["page"] == 1
    assert data["sources"][0]["chunk_id"]

    # Confirm exact system prompt & untrusted reference boundary tags were sent to Gemini
    call_kwargs = mock_gen_client.models.generate_content.call_args.kwargs
    assert call_kwargs["config"].system_instruction == ANATOMY360_SYSTEM_PROMPT
    assert "<retrieved_reference" in call_kwargs["contents"]


def test_missing_knowledge_returns_honest_ungrounded_response(client):
    # Empty knowledge base -> no chunks retrieved -> grounded must be False
    resp = client.post("/api/rag/query", json={"question": "Explain the mythical chronosplen organ"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["grounded"] is False
    assert data["ai_mode"] == "insufficient_context"
    assert data["structures"] == []
    assert data["sources"] == []
    assert "does not contain sufficient verified information" in data["answer"].lower()


def test_gemini_generation_failure_falls_back_to_verified_excerpts(client, admin_headers, mock_gen_client):
    kb_file = Path(__file__).resolve().parent.parent / "knowledge_base" / "muscles" / "upper_and_lower_limb_muscles.txt"
    ing = client.post(
        "/api/rag/ingest",
        headers=admin_headers,
        files={"file": (kb_file.name, kb_file.read_bytes(), "text/plain")},
    )
    assert ing.status_code == 201

    mock_gen_client.models.generate_content.side_effect = RuntimeError("503 service unavailable")
    resp = client.post("/api/rag/query", json={"question": "What is the action of the biceps brachii?"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["grounded"] is True
    assert data["ai_mode"] == "generation_fallback"
    assert len(data["sources"]) >= 1
    assert "flexes" in data["answer"].lower() or "supinates" in data["answer"].lower()


def test_invalid_blank_question_returns_422(client):
    resp = client.post("/api/rag/query", json={"question": "   "})
    assert resp.status_code == 422
    resp2 = client.post("/api/rag/search", json={"query": ""})
    assert resp2.status_code == 422


def test_follow_up_history_passed_with_fresh_retrieval(client, admin_headers, mock_gen_client):
    kb_file = Path(__file__).resolve().parent.parent / "knowledge_base" / "bones" / "major_bones.txt"
    client.post(
        "/api/rag/ingest",
        headers=admin_headers,
        files={"file": (kb_file.name, kb_file.read_bytes(), "text/plain")},
    )
    resp = client.post(
        "/api/rag/query",
        json={
            "question": "Where is the femur located?",
            "history": [
                {"role": "user", "content": "What is the humerus?"},
                {"role": "assistant", "content": "The humerus is the upper arm bone."},
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["grounded"] is True
    assert any(s["structure_id"] == "bone_femur" for s in data["structures"])
    prompt_sent = mock_gen_client.models.generate_content.call_args.kwargs["contents"]
    assert "What is the humerus?" in prompt_sent
