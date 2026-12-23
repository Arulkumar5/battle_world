"""Module D: Personalized Learning progress, weak-area detection & recommendations."""

from collections import defaultdict
import logging
from typing import Literal
import uuid
from sqlalchemy.orm import Session

from app.models import (
    LearningRecommendation,
    QuizAttempt,
    StudentLearningRecord,
    StudentProgress,
    utcnow,
)
from app.schemas import (
    LearningHistoryItem,
    ProgressSummaryResponse,
    RecommendationItem,
    RecommendationsResponse,
    SaveResultRequest,
    SaveResultResponse,
    TopicProgressItem,
    ViewerAction,
)
from app.services.gemini_service import GeminiService, GeminiServiceError, get_gemini_service
from app.services.rag_service import AnatomyRAGService, get_rag_service
from app.services.structure_registry import StructureRegistryService, get_structure_registry
from app.services.supabase_service import SupabaseBackendService

logger = logging.getLogger(__name__)


def classify_mastery(avg_score: float) -> tuple[str, bool]:
    """Rule-based mastery classifier returning (mastery_level, is_weak_area)."""
    if avg_score >= 85.0:
        return "mastered", False
    if avg_score >= 70.0:
        return "proficient", False
    if avg_score >= 55.0:
        return "developing", True
    return "needs_revision", True


class LearningService:
    """Stores quiz results, updates aggregated progress, and generates revision recommendations."""

    def __init__(
        self,
        rag: AnatomyRAGService | None = None,
        registry: StructureRegistryService | None = None,
        gemini: GeminiService | None = None,
    ):
        self.rag = rag or get_rag_service()
        self.registry = registry or get_structure_registry()
        self.gemini = gemini or get_gemini_service()

    def _infer_structure_id(self, body_system: str, topic: str, explicit_id: str | None) -> str | None:
        if explicit_id and self.registry.is_valid_id(explicit_id):
            return explicit_id
        hits = self.rag.retrieve(f"{topic} {body_system}", top_k=1, system=body_system, min_score=0.14)
        if hits:
            return hits[0].structure_id
        fallback = self.registry.filter_structures(system=body_system)
        return fallback[0]["structure_id"] if fallback else None

    def save_result(
        self,
        request: SaveResultRequest,
        db: Session,
        attempt_id_override: str | None = None,
        summary_feedback: str | None = None,
    ) -> SaveResultResponse:
        attempt_id = attempt_id_override or f"att_{uuid.uuid4().hex[:12]}"
        score_pct = round((request.correct_answers / request.total_questions) * 100.0, 2)
        now = utcnow()
        valid_sid = request.structure_id if self.registry.is_valid_id(request.structure_id) else None

        # 1. Insert quiz attempt
        attempt = QuizAttempt(
            attempt_id=attempt_id,
            quiz_session_id=request.quiz_session_id or f"manual_{uuid.uuid4().hex[:8]}",
            student_id=request.student_id,
            body_system=request.body_system,
            topic=request.topic,
            difficulty=request.difficulty,
            total_questions=request.total_questions,
            correct_answers=request.correct_answers,
            score_percentage=score_pct,
            question_results=request.question_results,
            summary_feedback=summary_feedback or f"Recorded score: {score_pct}% ({request.correct_answers}/{request.total_questions}).",
            submitted_at=now,
        )
        db.add(attempt)

        # 2. Insert granular learning record
        db.add(
            StudentLearningRecord(
                student_id=request.student_id,
                body_system=request.body_system,
                topic=request.topic,
                structure_id=valid_sid,
                activity_type="quiz",
                status="completed",
                score_percentage=score_pct,
                details={"attempt_id": attempt_id, "difficulty": request.difficulty},
                recorded_at=now,
            )
        )

        # 3. Upsert aggregated student_progress row
        prog = (
            db.query(StudentProgress)
            .filter_by(
                student_id=request.student_id,
                body_system=request.body_system,
                topic=request.topic,
            )
            .first()
        )
        if prog:
            prog.attempts_count += 1
            prog.total_questions += request.total_questions
            prog.correct_answers += request.correct_answers
            prog.average_score = round((prog.correct_answers / prog.total_questions) * 100.0, 2)
            prog.best_score = max(prog.best_score, score_pct)
            prog.last_studied_at = now
        else:
            prog = StudentProgress(
                student_id=request.student_id,
                body_system=request.body_system,
                topic=request.topic,
                attempts_count=1,
                total_questions=request.total_questions,
                correct_answers=request.correct_answers,
                average_score=score_pct,
                best_score=score_pct,
                last_studied_at=now,
            )
            db.add(prog)

        mastery, is_weak = classify_mastery(prog.average_score)
        prog.mastery_level = mastery
        prog.is_weak_area = is_weak

        # 4. Regenerate rule-based recommendation row for this topic
        db.query(LearningRecommendation).filter_by(
            student_id=request.student_id,
            body_system=request.body_system,
            topic=request.topic,
            is_dismissed=False,
        ).delete()

        recs_created = 0
        rec_sid = self._infer_structure_id(request.body_system, request.topic, valid_sid)
        if is_weak:
            priority = "high" if prog.average_score < 55 else "medium"
            reason = (
                f"Average score on '{request.topic}' ({request.body_system}) is {prog.average_score:.1f}% "
                f"across {prog.attempts_count} attempt(s)."
            )
            action = (
                f"Review key structures in the 3D viewer, read verified explanations for {request.topic}, "
                f"then retake a beginner or intermediate quiz."
            )
            db.add(
                LearningRecommendation(
                    student_id=request.student_id,
                    body_system=request.body_system,
                    topic=request.topic,
                    structure_id=rec_sid,
                    priority=priority,
                    reason=reason,
                    suggested_action=action,
                    source_engine="rule_based",
                    is_dismissed=False,
                    created_at=now,
                )
            )
            recs_created = 1

        db.commit()

        # Best-effort mirror to Supabase quiz_attempts table (non-blocking if schema not applied yet)
        supa = SupabaseBackendService()
        if supa.is_configured:
            supa.mirror_quiz_attempt(
                {
                    "attempt_id": attempt_id,
                    "quiz_session_id": attempt.quiz_session_id,
                    "student_id": request.student_id,
                    "body_system": request.body_system,
                    "topic": request.topic,
                    "difficulty": request.difficulty,
                    "total_questions": request.total_questions,
                    "correct_answers": request.correct_answers,
                    "score_percentage": score_pct,
                    "question_results": request.question_results,
                    "summary_feedback": attempt.summary_feedback,
                    "submitted_at": now.isoformat(),
                }
            )

        return SaveResultResponse(
            attempt_id=attempt_id,
            student_id=request.student_id,
            body_system=request.body_system,
            topic=request.topic,
            score_percentage=score_pct,
            mastery_level=mastery,
            is_weak_area=is_weak,
            recommendations_generated=recs_created,
            message="Quiz result saved and learning progress updated.",
        )

    def get_progress(self, student_id: str, db: Session) -> ProgressSummaryResponse:
        attempts = (
            db.query(QuizAttempt)
            .filter(QuizAttempt.student_id == student_id)
            .order_by(QuizAttempt.submitted_at.desc())
            .all()
        )
        progress_rows = (
            db.query(StudentProgress)
            .filter(StudentProgress.student_id == student_id)
            .order_by(StudentProgress.average_score.asc())
            .all()
        )

        total_quizzes = len(attempts)
        total_q = sum(a.total_questions for a in attempts)
        total_correct = sum(a.correct_answers for a in attempts)
        overall_avg = round((total_correct / total_q) * 100.0, 2) if total_q else 0.0

        topic_items = [TopicProgressItem.model_validate(r) for r in progress_rows]
        weak_areas = [t for t in topic_items if t.is_weak_area]
        strong_areas = [t for t in topic_items if not t.is_weak_area and t.average_score >= 70.0]
        completed_topics = sorted({f"{t.body_system}: {t.topic}" for t in topic_items})

        by_system_raw: dict[str, dict[str, float]] = defaultdict(lambda: {"attempts": 0, "correct": 0, "total": 0})
        for a in attempts:
            bucket = by_system_raw[a.body_system]
            bucket["attempts"] += 1
            bucket["correct"] += a.correct_answers
            bucket["total"] += a.total_questions

        by_system = {
            sys_name: {
                "attempts": int(vals["attempts"]),
                "total_questions": int(vals["total"]),
                "average_score": round((vals["correct"] / vals["total"]) * 100.0, 2) if vals["total"] else 0.0,
            }
            for sys_name, vals in sorted(by_system_raw.items())
        }

        recent_history = [
            LearningHistoryItem(
                attempt_id=a.attempt_id,
                body_system=a.body_system,
                topic=a.topic,
                difficulty=a.difficulty,
                score_percentage=a.score_percentage,
                correct_answers=a.correct_answers,
                total_questions=a.total_questions,
                submitted_at=a.submitted_at,
            )
            for a in attempts[:15]
        ]

        if total_quizzes == 0:
            summary_text = (
                "No quiz attempts recorded yet. Start by searching a structure, asking the AI Anatomy Assistant, "
                "or taking a beginner quiz on the Muscular or Skeletal System."
            )
        elif weak_areas:
            weak_names = ", ".join(w.topic for w in weak_areas[:3])
            summary_text = (
                f"You have completed {total_quizzes} quiz(zes) with an overall average of {overall_avg}%. "
                f"Priority areas to revise next: {weak_names}."
            )
        else:
            summary_text = (
                f"Great progress! Across {total_quizzes} quiz(zes), your overall average is {overall_avg}% "
                f"with no weak areas flagged. Consider advancing to intermediate or advanced quizzes."
            )

        return ProgressSummaryResponse(
            student_id=student_id,
            total_quizzes=total_quizzes,
            overall_average_score=overall_avg,
            total_questions_answered=total_q,
            completed_topics=completed_topics,
            weak_areas=weak_areas,
            strong_areas=strong_areas,
            by_system=by_system,
            topic_progress=topic_items,
            recent_history=recent_history,
            summary_text=summary_text,
        )

    def get_recommendations(self, student_id: str, db: Session, include_ai_tips: bool = True) -> RecommendationsResponse:
        progress_rows = (
            db.query(StudentProgress)
            .filter(StudentProgress.student_id == student_id)
            .order_by(StudentProgress.average_score.asc())
            .all()
        )
        studied_systems = {r.body_system for r in progress_rows}

        recs: list[RecommendationItem] = []

        # Rule 1: High/medium priority for weak studied topics
        for row in progress_rows:
            if row.is_weak_area:
                priority: Literal["high", "medium", "low"] = "high" if row.average_score < 55 else "medium"
                sid = self._infer_structure_id(row.body_system, row.topic, None)
                recs.append(
                    RecommendationItem(
                        body_system=row.body_system,
                        topic=row.topic,
                        structure_id=sid,
                        priority=priority,
                        reason=f"Your average score is {row.average_score:.1f}% ({row.mastery_level.replace('_', ' ')}).",
                        suggested_action=(
                            f"Open {row.topic} in the 3D viewer, ask the AI assistant for key relationships, "
                            f"and complete a targeted 5-question quiz."
                        ),
                        source_engine="rule_based",
                        viewer_action=self.registry.build_viewer_action(sid, action="highlight") if sid else ViewerAction(action="none"),
                    )
                )

        # Rule 2: Suggest unexplored core body systems
        for sys_name in self.registry.list_systems():
            if sys_name not in studied_systems:
                sid = self._infer_structure_id(sys_name, sys_name, None)
                recs.append(
                    RecommendationItem(
                        body_system=sys_name,
                        topic=f"{sys_name} Foundations",
                        structure_id=sid,
                        priority="low",
                        reason="You have not completed a quiz in this body system yet.",
                        suggested_action=f"Explore a core structure in the {sys_name} and take a beginner quiz.",
                        source_engine="rule_based",
                        viewer_action=self.registry.build_viewer_action(sid, action="highlight") if sid else ViewerAction(action="none"),
                    )
                )
            if len(recs) >= 6:
                break

        engine_mode: Literal["rule_based", "rule_based+gemini"] = "rule_based"
        if recs:
            top_topics = ", ".join(f"{r.topic} ({r.priority})" for r in recs[:3])
            study_plan = f"Recommended next steps: focus on {top_topics}."
        else:
            study_plan = "All tracked body systems look strong! Challenge yourself with advanced mixed quizzes."

        # Optional AI-assisted study plan summary (never replaces deterministic rules)
        if include_ai_tips and self.gemini.is_configured and recs:
            rec_lines = "\n".join(f"- {r.body_system} | {r.topic} | priority={r.priority} | {r.reason}" for r in recs[:5])
            prompt = (
                "Write a concise, encouraging 2-3 sentence study plan summary for an anatomy student "
                "based strictly on these rule-based learning recommendations:\n"
                f"{rec_lines}\nDo not invent grades or facts."
            )
            try:
                study_plan = self.gemini.generate_text(
                    prompt=prompt,
                    system_instruction="You are an encouraging Anatomy360 study coach. Be brief and factual.",
                    max_output_tokens=220,
                )
                engine_mode = "rule_based+gemini"
            except GeminiServiceError as exc:
                logger.warning("Keeping rule-based study plan due to Gemini error: %s", exc)

        return RecommendationsResponse(
            student_id=student_id,
            total_recommendations=len(recs),
            engine_mode=engine_mode,
            recommendations=recs,
            study_plan_summary=study_plan,
        )
