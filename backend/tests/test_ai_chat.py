"""Tests for Module A: AI Anatomy Assistant, Explain endpoint & Gemini error handling."""

import pytest
from app.schemas import ChatRequest, ConversationMessage, ExplainRequest
from app.services.chat_service import AnatomyChatService
from app.services.gemini_service import GeminiRateLimitError, GeminiServiceError
from tests.sample_data import SAMPLE_CHAT_QUESTIONS


@pytest.mark.parametrize("question,expected_sid", SAMPLE_CHAT_QUESTIONS)
def test_chat_identifies_structures_and_returns_viewer_action(client, question, expected_sid):
    resp = client.post("/api/ai/chat", json={"message": question, "difficulty_level": "beginner"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["structure_id"] == expected_sid
    assert data["viewer_action"]["structure_id"] == expected_sid
    assert data["viewer_action"]["action"] == "highlight"
    assert data["is_verified_grounding"] is True
    assert len(data["sources"]) >= 1
    assert "medical advice" in data["disclaimer"].lower()


def test_chat_muscle_answer_contains_full_details(client):
    resp = client.post("/api/ai/chat", json={"message": "What is the biceps brachii?", "difficulty_level": "advanced"})
    assert resp.status_code == 200
    answer = resp.json()["answer"]
    for label in ("Origin", "Insertion", "Location", "Nerve Supply", "Related Structures"):
        assert label.lower() in answer.lower()


def test_chat_follow_up_uses_conversation_history(client):
    resp = client.post(
        "/api/ai/chat",
        json={
            "message": "What is its nerve supply?",
            "history": [
                {"role": "user", "content": "What is the biceps brachii?"},
                {"role": "assistant", "content": "The biceps brachii is a muscle of the anterior arm."},
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["structure_id"] == "muscle_biceps_brachii"
    assert "musculocutaneous" in data["answer"].lower()


def test_chat_unknown_question_uses_honest_no_match_fallback(client):
    resp = client.post("/api/ai/chat", json={"message": "Explain the mythical quantum spleen of Atlantis"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["ai_mode"] == "no_match_fallback"
    assert data["is_verified_grounding"] is False
    assert data["structure_id"] is None
    assert data["viewer_action"]["action"] == "none"


def test_chat_uses_mocked_gemini_when_configured(fake_gemini_service, mock_gemini_client):
    mock_gemini_client.set_text("The biceps brachii flexes the elbow and supinates the forearm (C5-C6).")
    service = AnatomyChatService(gemini=fake_gemini_service)
    res = service.chat(ChatRequest(message="Explain the biceps brachii"))
    assert res.ai_mode == "gemini"
    assert res.structure_id == "muscle_biceps_brachii"
    assert "supinates the forearm" in res.answer
    assert mock_gemini_client.models.generate_content.called


def test_chat_gracefully_handles_gemini_rate_limit_429(fake_gemini_service, mock_gemini_client):
    mock_gemini_client.models.generate_content.side_effect = RuntimeError("429 RESOURCE_EXHAUSTED quota exceeded")
    service = AnatomyChatService(gemini=fake_gemini_service)
    res = service.chat(ChatRequest(message="What is the biceps brachii?"))
    # Should fall back cleanly to verified RAG answer instead of crashing with 500
    assert res.ai_mode == "rag_fallback"
    assert res.is_verified_grounding is True
    assert res.structure_id == "muscle_biceps_brachii"
    assert "musculocutaneous" in res.answer.lower()


def test_gemini_service_raises_rate_limit_error(fake_gemini_service, mock_gemini_client):
    mock_gemini_client.models.generate_content.side_effect = RuntimeError("HTTP 429 rate limit exceeded")
    with pytest.raises(GeminiRateLimitError):
        fake_gemini_service.generate_text("hello", "system")


def test_gemini_service_handles_malformed_json(fake_gemini_service, mock_gemini_client):
    mock_gemini_client.set_text("{not valid json")
    with pytest.raises(GeminiServiceError):
        fake_gemini_service.generate_json("hello", "system")


def test_explain_endpoint_muscle_structured_fields(client):
    resp = client.post("/api/ai/explain", json={"structure_or_query": "muscle_biceps_brachii", "detail_level": "detailed"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["structure_id"] == "muscle_biceps_brachii"
    assert data["origin"] is not None
    assert data["insertion"] is not None
    assert data["action"] is not None
    assert data["innervation"] is not None
    assert data["viewer_action"]["action"] == "focus"
    assert len(data["related_structures"]) >= 3
