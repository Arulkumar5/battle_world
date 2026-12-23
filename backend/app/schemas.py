"""Pydantic v2 request and response schemas for consistent REST API contracts."""

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


# ---------------------------------------------------------------------------
# Shared Models (3D Viewer Event, References, Metadata)
# ---------------------------------------------------------------------------

class ReferenceSource(BaseModel):
    title: str
    url: str | None = None
    license: str | None = None


class ViewerAction(BaseModel):
    """Consistent event contract consumed by Member 1-3's 3D anatomy viewer."""

    action: Literal["highlight", "isolate", "focus", "none"] = "highlight"
    structure_id: str | None = None
    name: str | None = None
    category: str | None = None
    system: str | None = None
    mesh_key: str | None = None
    related_ids: list[str] = Field(default_factory=list)


class StructureSummary(BaseModel):
    structure_id: str
    name: str
    scientific_name: str | None = None
    common_names: list[str] = Field(default_factory=list)
    category: str
    system: str
    region: str | None = None
    mesh_key: str | None = None


class RelatedStructure(BaseModel):
    structure_id: str
    name: str
    category: str
    system: str


# ---------------------------------------------------------------------------
# Module A: AI Anatomy Assistant (Chat & Explain)
# ---------------------------------------------------------------------------

class ConversationMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000, description="Student's anatomy question")
    student_id: str | None = Field(default=None, max_length=100)
    history: list[ConversationMessage] = Field(default_factory=list, max_length=20)
    difficulty_level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    active_structure_id: str | None = Field(
        default=None, description="Optional currently selected structure_id from the 3D viewer"
    )

    @field_validator("message")
    @classmethod
    def strip_and_reject_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("message must not be empty or whitespace only")
        return cleaned


class ChatResponse(BaseModel):
    answer: str
    identified_structure: StructureSummary | None = None
    structure_id: str | None = None
    related_structures: list[RelatedStructure] = Field(default_factory=list)
    viewer_action: ViewerAction
    verified_confidence: Literal["high", "medium", "low", "none"]
    is_verified_grounding: bool
    ai_mode: Literal["gemini", "rag_fallback", "no_match_fallback"]
    sources: list[ReferenceSource] = Field(default_factory=list)
    follow_up_suggestions: list[str] = Field(default_factory=list)
    disclaimer: str
    model_used: str | None = None


class ExplainRequest(BaseModel):
    structure_or_query: str = Field(..., min_length=1, max_length=200)
    detail_level: Literal["simple", "standard", "detailed"] = "standard"
    student_id: str | None = Field(default=None, max_length=100)

    @field_validator("structure_or_query")
    @classmethod
    def strip_query(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("structure_or_query must not be empty or whitespace only")
        return cleaned


class ExplainResponse(BaseModel):
    structure_id: str | None = None
    name: str
    scientific_name: str | None = None
    category: str | None = None
    system: str | None = None
    region: str | None = None
    summary: str
    location: str | None = None
    origin: str | None = None
    insertion: str | None = None
    action: str | None = None
    innervation: str | None = None
    blood_supply: str | None = None
    key_facts: list[str] = Field(default_factory=list)
    clinical_note: str | None = None
    related_structures: list[RelatedStructure] = Field(default_factory=list)
    viewer_action: ViewerAction
    is_verified_grounding: bool
    ai_mode: Literal["gemini", "rag_fallback", "no_match_fallback"]
    sources: list[ReferenceSource] = Field(default_factory=list)
    disclaimer: str


# ---------------------------------------------------------------------------
# Module C: Smart Anatomy Search
# ---------------------------------------------------------------------------

class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=200)
    system: str | None = Field(default=None, max_length=100)
    category: str | None = Field(default=None, max_length=60)
    limit: int = Field(default=5, ge=1, le=20)

    @field_validator("query")
    @classmethod
    def strip_search_query(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("query must not be empty or whitespace only")
        return cleaned


class SearchResultItem(BaseModel):
    structure_id: str
    name: str
    scientific_name: str
    category: str
    system: str
    region: str
    mesh_key: str | None = None
    common_names: list[str] = Field(default_factory=list)
    summary: str
    match_score: float
    match_reason: str
    related_structures: list[RelatedStructure] = Field(default_factory=list)
    sources: list[ReferenceSource] = Field(default_factory=list)


class SearchResponse(BaseModel):
    query: str
    total_results: int
    results: list[SearchResultItem]
    viewer_action: ViewerAction
    suggestion: str | None = None


# ---------------------------------------------------------------------------
# Module B: AI-Powered Quiz Generator & Evaluator
# ---------------------------------------------------------------------------

QuizType = Literal["mcq", "true_false", "identification", "mixed"]
DifficultyLevel = Literal["beginner", "intermediate", "advanced"]


class GenerateQuizRequest(BaseModel):
    body_system: str | None = Field(default=None, max_length=100)
    topic: str | None = Field(default=None, max_length=180)
    difficulty: DifficultyLevel = "beginner"
    question_type: QuizType = "mixed"
    num_questions: int = Field(default=5, ge=1, le=15)
    student_id: str | None = Field(default=None, max_length=100)


class QuizQuestionOut(BaseModel):
    question_id: str
    structure_id: str | None = None
    body_system: str
    topic: str
    question_type: Literal["mcq", "true_false", "identification"]
    difficulty: DifficultyLevel
    question_text: str
    options: list[str] = Field(default_factory=list)
    source_reference: str | None = None
    viewer_action: ViewerAction


class GenerateQuizResponse(BaseModel):
    quiz_session_id: str
    body_system: str
    topic: str
    difficulty: DifficultyLevel
    question_type: QuizType
    total_questions: int
    ai_mode: Literal["gemini", "rag_fallback"]
    questions: list[QuizQuestionOut]
    disclaimer: str


class SubmittedAnswer(BaseModel):
    question_id: str = Field(..., min_length=1, max_length=100)
    user_answer: str = Field(..., min_length=1, max_length=500)


class EvaluateQuizRequest(BaseModel):
    quiz_session_id: str = Field(..., min_length=1, max_length=100)
    student_id: str | None = Field(default=None, min_length=1, max_length=100)
    answers: list[SubmittedAnswer] = Field(..., min_length=1)
    save_result: bool = True


class QuestionEvaluationResult(BaseModel):
    question_id: str
    structure_id: str | None = None
    question_text: str
    question_type: str
    user_answer: str
    correct_answer: str
    is_correct: bool
    explanation: str
    source_reference: str | None = None
    viewer_action: ViewerAction


class EvaluateQuizResponse(BaseModel):
    attempt_id: str
    quiz_session_id: str
    student_id: str
    body_system: str
    topic: str
    difficulty: str
    total_questions: int
    correct_answers: int
    score_percentage: float
    performance_band: Literal["excellent", "good", "developing", "needs_revision"]
    summary_feedback: str
    results: list[QuestionEvaluationResult]
    saved_to_progress: bool


# ---------------------------------------------------------------------------
# Module D: Personalized Learning
# ---------------------------------------------------------------------------

class SaveResultRequest(BaseModel):
    student_id: str | None = Field(default=None, min_length=1, max_length=100)
    body_system: str = Field(..., min_length=1, max_length=100)
    topic: str = Field(..., min_length=1, max_length=180)
    difficulty: DifficultyLevel = "beginner"
    total_questions: int = Field(..., ge=1, le=100)
    correct_answers: int = Field(..., ge=0, le=100)
    quiz_session_id: str | None = Field(default=None, max_length=100)
    structure_id: str | None = Field(default=None, max_length=100)
    question_results: list[dict[str, Any]] = Field(default_factory=list)

    @field_validator("correct_answers")
    @classmethod
    def check_correct_lte_total(cls, value: int, info) -> int:
        total = info.data.get("total_questions")
        if total is not None and value > total:
            raise ValueError("correct_answers cannot exceed total_questions")
        return value


class SaveResultResponse(BaseModel):
    attempt_id: str
    student_id: str
    body_system: str
    topic: str
    score_percentage: float
    mastery_level: str
    is_weak_area: bool
    recommendations_generated: int
    message: str


class TopicProgressItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    body_system: str
    topic: str
    attempts_count: int
    total_questions: int
    correct_answers: int
    average_score: float
    best_score: float
    mastery_level: str
    is_weak_area: bool
    last_studied_at: datetime


class LearningHistoryItem(BaseModel):
    attempt_id: str
    body_system: str
    topic: str
    difficulty: str
    score_percentage: float
    correct_answers: int
    total_questions: int
    submitted_at: datetime


class ProgressSummaryResponse(BaseModel):
    student_id: str
    total_quizzes: int
    overall_average_score: float
    total_questions_answered: int
    completed_topics: list[str]
    weak_areas: list[TopicProgressItem]
    strong_areas: list[TopicProgressItem]
    by_system: dict[str, dict[str, Any]]
    topic_progress: list[TopicProgressItem]
    recent_history: list[LearningHistoryItem]
    summary_text: str


class RecommendationItem(BaseModel):
    body_system: str
    topic: str
    structure_id: str | None = None
    priority: Literal["high", "medium", "low"]
    reason: str
    suggested_action: str
    source_engine: str
    viewer_action: ViewerAction


class RecommendationsResponse(BaseModel):
    student_id: str
    total_recommendations: int
    engine_mode: Literal["rule_based", "rule_based+gemini"]
    recommendations: list[RecommendationItem]
    study_plan_summary: str


# ---------------------------------------------------------------------------
# Health & Registry
# ---------------------------------------------------------------------------

class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    version: str
    database_connected: bool
    database_dialect: str
    gemini_configured: bool
    gemini_model: str
    supabase_configured: bool = False
    supabase_connected: bool = False
    registry_structures_count: int
    rag_documents_count: int
