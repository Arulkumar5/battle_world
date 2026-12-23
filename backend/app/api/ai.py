"""AI endpoints: chat, explain, smart search, quiz generation, and quiz evaluation."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import AuthenticatedUser, get_current_user, resolve_student_id
from app.database import get_db
from app.schemas import (
    ChatRequest,
    ChatResponse,
    EvaluateQuizRequest,
    EvaluateQuizResponse,
    ExplainRequest,
    ExplainResponse,
    GenerateQuizRequest,
    GenerateQuizResponse,
    SearchRequest,
    SearchResponse,
)
from app.services.chat_service import AnatomyChatService
from app.services.quiz_service import QuizService
from app.services.search_service import SmartSearchService

router = APIRouter(
    prefix="/api/ai",
    tags=["AI Anatomy & Quiz"],
    dependencies=[Depends(get_current_user)],
)


@router.post("/chat", response_model=ChatResponse, summary="AI Anatomy Assistant Chat")
def chat_with_assistant(
    payload: ChatRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatResponse:
    """Answer anatomy questions grounded in verified RAG references with 3D structure_id linkage."""
    scoped_payload = payload.model_copy(
        update={"student_id": resolve_student_id(current_user, payload.student_id)}
    )
    service = AnatomyChatService()
    return service.chat(scoped_payload)


@router.post("/explain", response_model=ExplainResponse, summary="Structured Structure Explanation")
def explain_structure(
    payload: ExplainRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ExplainResponse:
    """Return structured educational details (including origin/insertion/action/innervation for muscles)."""
    scoped_payload = payload.model_copy(
        update={"student_id": resolve_student_id(current_user, payload.student_id)}
    )
    service = AnatomyChatService()
    return service.explain(scoped_payload)


@router.post("/search", response_model=SearchResponse, summary="Smart Anatomy Search")
def search_structures(payload: SearchRequest) -> SearchResponse:
    """Fuzzy/synonym search returning canonical 3D structure_ids and related structures."""
    service = SmartSearchService()
    return service.search(payload)


@router.post("/generate-quiz", response_model=GenerateQuizResponse, summary="Generate Anatomy Quiz")
def generate_quiz(
    payload: GenerateQuizRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GenerateQuizResponse:
    """Generate MCQ, True/False, Identification, or mixed quizzes in structured JSON."""
    scoped_payload = payload.model_copy(
        update={"student_id": resolve_student_id(current_user, payload.student_id)}
    )
    service = QuizService()
    return service.generate_quiz(scoped_payload, db=db)


@router.post("/evaluate-quiz", response_model=EvaluateQuizResponse, summary="Evaluate Quiz Submission")
def evaluate_quiz(
    payload: EvaluateQuizRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EvaluateQuizResponse:
    """Grade submitted answers, explain correct/incorrect responses, and optionally save to progress."""
    scoped_payload = payload.model_copy(
        update={"student_id": resolve_student_id(current_user, payload.student_id)}
    )
    service = QuizService()
    try:
        return service.evaluate_quiz(scoped_payload, db=db)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
