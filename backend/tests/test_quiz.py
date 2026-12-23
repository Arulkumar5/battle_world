"""Tests for Module B: AI-Powered Quiz Generator & Evaluator."""

import pytest
from app.models import QuizQuestion
from app.schemas import GenerateQuizRequest
from app.services.quiz_service import QuizService
from tests.sample_data import SAMPLE_GEMINI_QUIZ_PAYLOAD


@pytest.mark.parametrize("q_type", ["mcq", "true_false", "identification", "mixed"])
@pytest.mark.parametrize("difficulty", ["beginner", "intermediate", "advanced"])
def test_generate_quiz_all_types_and_difficulties(client, q_type, difficulty):
    resp = client.post(
        "/api/ai/generate-quiz",
        json={
            "body_system": "Muscular System",
            "difficulty": difficulty,
            "question_type": q_type,
            "num_questions": 3,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_questions"] == 3
    assert len(data["questions"]) == 3
    for q in data["questions"]:
        assert q["difficulty"] == difficulty
        assert q["question_text"]
        assert "correct_answer" not in q  # Never leak answers before submission!
        if q["question_type"] == "mcq":
            assert len(q["options"]) == 4
        elif q["question_type"] == "true_false":
            assert q["options"] == ["True", "False"]
        else:
            assert q["options"] == []


def test_quiz_generation_with_mocked_gemini_structured_json(test_db_session, fake_gemini_service, mock_gemini_client):
    mock_gemini_client.set_json(SAMPLE_GEMINI_QUIZ_PAYLOAD)
    service = QuizService(gemini=fake_gemini_service)
    res = service.generate_quiz(
        GenerateQuizRequest(
            body_system="Muscular System",
            topic="Biceps Brachii",
            difficulty="intermediate",
            question_type="mixed",
            num_questions=2,
        ),
        db=test_db_session,
    )
    assert res.ai_mode == "gemini"
    assert res.total_questions == 2
    assert res.questions[0].structure_id == "muscle_biceps_brachii"


def test_evaluate_quiz_grades_and_saves_progress(client, test_db_session):
    gen_resp = client.post(
        "/api/ai/generate-quiz",
        json={
            "body_system": "Skeletal System",
            "difficulty": "beginner",
            "question_type": "mixed",
            "num_questions": 3,
        },
    )
    assert gen_resp.status_code == 200
    quiz = gen_resp.json()
    session_id = quiz["quiz_session_id"]

    # Fetch stored answers from test DB to simulate 2 right, 1 wrong
    db_qs = (
        test_db_session.query(QuizQuestion)
        .filter_by(quiz_session_id=session_id)
        .order_by(QuizQuestion.question_id.asc())
        .all()
    )
    assert len(db_qs) == 3

    answers = [
        {"question_id": db_qs[0].question_id, "user_answer": db_qs[0].correct_answer},
        {"question_id": db_qs[1].question_id, "user_answer": db_qs[1].correct_answer},
        {"question_id": db_qs[2].question_id, "user_answer": "definitely wrong answer"},
    ]

    eval_resp = client.post(
        "/api/ai/evaluate-quiz",
        json={
            "quiz_session_id": session_id,
            "student_id": "quiz_student_1",
            "answers": answers,
            "save_result": True,
        },
    )
    assert eval_resp.status_code == 200
    data = eval_resp.json()
    assert data["correct_answers"] == 2
    assert data["total_questions"] == 3
    assert data["score_percentage"] == pytest.approx(66.67, abs=0.02)
    assert data["saved_to_progress"] is True
    assert len(data["results"]) == 3
    assert all(r["explanation"] for r in data["results"])

    # Confirm progress updated
    prog_resp = client.get("/api/learning/progress", params={"student_id": "quiz_student_1"})
    assert prog_resp.status_code == 200
    assert prog_resp.json()["total_quizzes"] == 1


def test_evaluate_nonexistent_quiz_returns_404(client):
    resp = client.post(
        "/api/ai/evaluate-quiz",
        json={
            "quiz_session_id": "does_not_exist",
            "student_id": "s1",
            "answers": [{"question_id": "q1", "user_answer": "True"}],
        },
    )
    assert resp.status_code == 404
