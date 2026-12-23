"""Personalized Learning endpoints: progress, recommendations, and saving quiz results."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    ProgressSummaryResponse,
    RecommendationsResponse,
    SaveResultRequest,
    SaveResultResponse,
)
from app.services.learning_service import LearningService

router = APIRouter(prefix="/api/learning", tags=["Personalized Learning"])


@router.get("/progress", response_model=ProgressSummaryResponse, summary="Get Student Learning Progress")
def get_learning_progress(
    student_id: str = Query(..., min_length=1, max_length=100, description="Unique student identifier"),
    db: Session = Depends(get_db),
) -> ProgressSummaryResponse:
    """Return scores, completed topics, weak areas, per-system stats, and learning history."""
    service = LearningService()
    return service.get_progress(student_id=student_id.strip(), db=db)


@router.get("/recommendations", response_model=RecommendationsResponse, summary="Get Revision Recommendations")
def get_learning_recommendations(
    student_id: str = Query(..., min_length=1, max_length=100, description="Unique student identifier"),
    include_ai_tips: bool = Query(default=True, description="Enhance summary using Gemini when configured"),
    db: Session = Depends(get_db),
) -> RecommendationsResponse:
    """Return rule-based weak-area recommendations with optional Gemini study coaching."""
    service = LearningService()
    return service.get_recommendations(
        student_id=student_id.strip(),
        db=db,
        include_ai_tips=include_ai_tips,
    )


@router.post("/save-result", response_model=SaveResultResponse, summary="Save Quiz Result")
def save_quiz_result(payload: SaveResultRequest, db: Session = Depends(get_db)) -> SaveResultResponse:
    """Persist a quiz result and automatically update mastery metrics & recommendations."""
    service = LearningService()
    return service.save_result(payload, db=db)
