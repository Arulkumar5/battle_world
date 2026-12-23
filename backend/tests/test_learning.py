"""Tests for Module D: Personalized Learning progress, weak areas & recommendations."""

from tests.sample_data import SAMPLE_STUDENT_RESULTS


def test_empty_student_progress_and_onboarding_recommendations(client):
    prog = client.get("/api/learning/progress", params={"student_id": "brand_new_student"})
    assert prog.status_code == 200
    data = prog.json()
    assert data["total_quizzes"] == 0
    assert data["overall_average_score"] == 0.0

    recs = client.get("/api/learning/recommendations", params={"student_id": "brand_new_student"})
    assert recs.status_code == 200
    assert recs.json()["total_recommendations"] >= 1


def test_save_results_tracks_weak_and_strong_areas(client):
    for item in SAMPLE_STUDENT_RESULTS:
        resp = client.post("/api/learning/save-result", json=item)
        assert resp.status_code == 200

    prog = client.get("/api/learning/progress", params={"student_id": "student_test_001"})
    assert prog.status_code == 200
    data = prog.json()
    assert data["total_quizzes"] == 2
    assert data["total_questions_answered"] == 10
    assert data["overall_average_score"] == 70.0
    assert len(data["weak_areas"]) == 1
    assert data["weak_areas"][0]["topic"] == "Upper Limb Muscles"
    assert len(data["strong_areas"]) == 1
    assert data["strong_areas"][0]["topic"] == "Lower Limb Bones"

    recs = client.get("/api/learning/recommendations", params={"student_id": "student_test_001"})
    assert recs.status_code == 200
    rec_data = recs.json()
    assert rec_data["recommendations"][0]["priority"] == "high"
    assert rec_data["recommendations"][0]["topic"] == "Upper Limb Muscles"
    assert rec_data["recommendations"][0]["viewer_action"]["action"] == "highlight"


def test_save_result_rejects_correct_greater_than_total(client):
    resp = client.post(
        "/api/learning/save-result",
        json={
            "student_id": "bad_student",
            "body_system": "Muscular System",
            "topic": "Upper Limb",
            "total_questions": 5,
            "correct_answers": 7,
        },
    )
    assert resp.status_code == 422
