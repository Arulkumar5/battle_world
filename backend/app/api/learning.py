"""Personalized Learning endpoints: progress, recommendations, and saving quiz results."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.auth import AuthenticatedUser, get_current_user, resolve_student_id
from app.database import get_db
from app.schemas import (
    ProgressSummaryResponse,
    RecommendationsResponse,
    SaveResultRequest,
    SaveResultResponse,
)
from app.services.learning_service import LearningService

router = APIRouter(
    prefix="/api/learning",
    tags=["Personalized Learning"],
    dependencies=[Depends(get_current_user)],
)


@router.get("/progress", response_model=ProgressSummaryResponse, summary="Get Student Learning Progress")
def get_learning_progress(
    student_id: str | None = Query(
        default=None,
        min_length=1,
        max_length=100,
        description="Optional student identifier; defaults to the authenticated user's ID",
    ),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProgressSummaryResponse:
    """Return scores, completed topics, weak areas, per-system stats, and learning history."""
    resolved_id = resolve_student_id(current_user, student_id)
    service = LearningService()
    return service.get_progress(student_id=resolved_id, db=db)


@router.get("/recommendations", response_model=RecommendationsResponse, summary="Get Revision Recommendations")
def get_learning_recommendations(
    student_id: str | None = Query(
        default=None,
        min_length=1,
        max_length=100,
        description="Optional student identifier; defaults to the authenticated user's ID",
    ),
    include_ai_tips: bool = Query(default=True, description="Enhance summary using Gemini when configured"),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RecommendationsResponse:
    """Return rule-based weak-area recommendations with optional Gemini study coaching."""
    resolved_id = resolve_student_id(current_user, student_id)
    service = LearningService()
    return service.get_recommendations(
        student_id=resolved_id,
        db=db,
        include_ai_tips=include_ai_tips,
    )


@router.post("/save-result", response_model=SaveResultResponse, summary="Save Quiz Result")
def save_quiz_result(
    payload: SaveResultRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SaveResultResponse:
    """Persist a quiz result and automatically update mastery metrics & recommendations."""
    scoped_payload = payload.model_copy(
        update={"student_id": resolve_student_id(current_user, payload.student_id)}
    )
    service = LearningService()
    return service.save_result(scoped_payload, db=db)
