"""Module B: AI-Powered Quiz Generator and Evaluator.

Generates structured MCQ, True/False, and Anatomy Identification questions:
- Primary mode: Gemini API with strict JSON schema validation grounded in RAG docs.
- Fallback mode: Deterministic, textbook-accurate generator built directly from verified RAG entries.
Persists generated questions and evaluated attempts in PostgreSQL / SQLAlchemy.
"""

import logging
import random
from typing import Any, Literal
import uuid
from sqlalchemy.orm import Session

from app.models import QuizAttempt, QuizQuestion
from app.schemas import (
    EvaluateQuizRequest,
    EvaluateQuizResponse,
    GenerateQuizRequest,
    GenerateQuizResponse,
    QuestionEvaluationResult,
    QuizQuestionOut,
    SaveResultRequest,
    ViewerAction,
)
from app.services.gemini_service import GeminiService, GeminiServiceError, get_gemini_service
from app.services.learning_service import LearningService
from app.services.rag_service import AnatomyRAGService, get_rag_service
from app.services.structure_registry import StructureRegistryService, get_structure_registry

logger = logging.getLogger(__name__)

QUIZ_SYSTEM_PROMPT = """You are Anatomy360's medical education quiz author.
Return ONLY valid JSON matching the exact schema requested.
Base EVERY question, option, correct_answer, and explanation strictly on the VERIFIED REFERENCE CONTEXT provided.
Never invent anatomical facts or structure_ids. Only use structure_id values that appear verbatim in the context.
"""


class QuizService:
    """Handles quiz generation, structured validation, persistence, and answer grading."""

    def __init__(
        self,
        rag: AnatomyRAGService | None = None,
        registry: StructureRegistryService | None = None,
        gemini: GeminiService | None = None,
    ):
        self.rag = rag or get_rag_service()
        self.registry = registry or get_structure_registry()
        self.gemini = gemini or get_gemini_service()

    def generate_quiz(self, request: GenerateQuizRequest, db: Session) -> GenerateQuizResponse:
        entries = self.rag.entries_for_filter(body_system=request.body_system, topic=request.topic)
        if not entries:
            entries = self.rag.all_entries()

        body_system_label = request.body_system or (entries[0]["system"] if entries else "All Systems")
        topic_label = request.topic or f"{body_system_label} Overview"
        session_id = f"quiz_{uuid.uuid4().hex[:12]}"

        raw_questions: list[dict[str, Any]] = []
        ai_mode: Literal["gemini", "rag_fallback"] = "rag_fallback"

        if self.gemini.is_configured:
            try:
                raw_questions = self._generate_with_gemini(request, entries)
                ai_mode = "gemini"
            except GeminiServiceError as exc:
                logger.warning("Quiz falling back to deterministic RAG generator: %s", exc)
                raw_questions = []

        if not raw_questions:
            raw_questions = self._generate_from_rag(request, entries)
            ai_mode = "rag_fallback"

        # Persist validated questions in DB & construct public response (WITHOUT leaking answers!)
        question_outs: list[QuizQuestionOut] = []
        for idx, q in enumerate(raw_questions[: request.num_questions], start=1):
            qid = f"{session_id}_q{idx}"
            sid = q.get("structure_id")
            if sid and not self.registry.is_valid_id(sid):
                sid = None

            reg = self.registry.get(sid) if sid else None
            q_system = (reg["system"] if reg else None) or q.get("body_system") or body_system_label
            q_type = q["question_type"]
            options = q.get("options", [])

            db_q = QuizQuestion(
                question_id=qid,
                quiz_session_id=session_id,
                structure_id=sid,
                body_system=q_system,
                topic=topic_label,
                question_type=q_type,
                difficulty=request.difficulty,
                question_text=q["question_text"],
                options=options,
                correct_answer=q["correct_answer"],
                explanation=q["explanation"],
                source_reference=q.get("source_reference"),
                generated_by=ai_mode,
            )
            db.add(db_q)

            related_ids = (self.rag.get_by_id(sid) or {}).get("related_structure_ids", []) if sid else []
            viewer_action = self.registry.build_viewer_action(sid, related_ids=related_ids, action="highlight")

            question_outs.append(
                QuizQuestionOut(
                    question_id=qid,
                    structure_id=sid,
                    body_system=q_system,
                    topic=topic_label,
                    question_type=q_type,
                    difficulty=request.difficulty,
                    question_text=q["question_text"],
                    options=options,
                    source_reference=q.get("source_reference"),
                    viewer_action=viewer_action,
                )
            )

        db.commit()

        return GenerateQuizResponse(
            quiz_session_id=session_id,
            body_system=body_system_label,
            topic=topic_label,
            difficulty=request.difficulty,
            question_type=request.question_type,
            total_questions=len(question_outs),
            ai_mode=ai_mode,
            questions=question_outs,
            disclaimer=self.rag.disclaimer,
        )

    def _generate_with_gemini(
        self,
        request: GenerateQuizRequest,
        entries: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        subset = entries[:8]
        from app.services.rag_service import RetrievedDocument

        docs = [RetrievedDocument(structure_id=e["structure_id"], entry=e, score=1.0, match_reason="quiz") for e in subset]
        context = self.rag.format_context_for_prompt(docs)
        allowed_types = (
            ["mcq", "true_false", "identification"]
            if request.question_type == "mixed"
            else [request.question_type]
        )

        prompt = f"""Generate exactly {request.num_questions} anatomy quiz questions.
Difficulty: {request.difficulty}
Allowed question_type values: {allowed_types}
Body system focus: {request.body_system or "Mixed"}
Topic focus: {request.topic or "Core structures in context"}

VERIFIED REFERENCE CONTEXT:
{context}

Return a JSON object strictly in this shape:
{{
  "questions": [
    {{
      "structure_id": "<exact structure_id from context>",
      "question_type": "mcq" | "true_false" | "identification",
      "question_text": "...",
      "options": ["..."] (4 options for mcq, ["True", "False"] for true_false, [] for identification),
      "correct_answer": "<must match one option exactly for mcq/true_false, or exact structure name for identification>",
      "explanation": "<concise educational explanation grounded in context>",
      "source_reference": "<source title from context>"
    }}
  ]
}}"""

        payload = self.gemini.generate_json(prompt=prompt, system_instruction=QUIZ_SYSTEM_PROMPT)
        items = payload.get("questions") if isinstance(payload, dict) else None
        if not isinstance(items, list) or not items:
            raise GeminiServiceError("Gemini JSON did not contain a valid 'questions' list.")

        validated: list[dict[str, Any]] = []
        for item in items:
            if not isinstance(item, dict):
                continue
            q_type = str(item.get("question_type", "")).strip().lower()
            q_text = str(item.get("question_text", "")).strip()
            answer = str(item.get("correct_answer", "")).strip()
            explanation = str(item.get("explanation", "")).strip()
            options = item.get("options", [])
            if not isinstance(options, list):
                options = []
            options = [str(o).strip() for o in options if str(o).strip()]

            if q_type not in ("mcq", "true_false", "identification") or not q_text or not answer or not explanation:
                continue
            if q_type == "true_false":
                options = ["True", "False"]
                answer = "True" if answer.lower().startswith("t") else "False"
            elif q_type == "mcq" and (len(options) < 2 or answer not in options):
                continue
            elif q_type == "identification":
                options = []

            sid = item.get("structure_id")
            if sid not in self.registry.all_ids():
                sid = None

            validated.append(
                {
                    "structure_id": sid,
                    "question_type": q_type,
                    "question_text": q_text,
                    "options": options,
                    "correct_answer": answer,
                    "explanation": explanation,
                    "source_reference": str(item.get("source_reference") or "Verified Anatomy360 RAG Reference"),
                }
            )

        if not validated:
            raise GeminiServiceError("All generated quiz questions failed schema validation.")
        return validated

    def _generate_from_rag(
        self,
        request: GenerateQuizRequest,
        entries: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        """Deterministic, verified quiz builder ensuring zero fabricated facts."""
        all_pool = self.rag.all_entries()
        rng = random.Random()
        pool = list(entries)
        rng.shuffle(pool)

        type_cycle = (
            ["mcq", "true_false", "identification"]
            if request.question_type == "mixed"
            else [request.question_type]
        )

        questions: list[dict[str, Any]] = []
        for idx in range(request.num_questions):
            entry = pool[idx % len(pool)]
            q_type = type_cycle[idx % len(type_cycle)]
            ref_title = (entry.get("references") or [{}])[0].get("title", "OpenStax Anatomy & Physiology 2e")

            if q_type == "mcq":
                questions.append(self._make_mcq(entry, all_pool, request.difficulty, idx, ref_title, rng))
            elif q_type == "true_false":
                questions.append(self._make_true_false(entry, all_pool, request.difficulty, idx, ref_title))
            else:
                questions.append(self._make_identification(entry, request.difficulty, ref_title))

        return questions

    @staticmethod
    def _distractors(entry: dict[str, Any], all_pool: list[dict[str, Any]], field: str, rng: random.Random) -> list[str]:
        same_cat = [e for e in all_pool if e["structure_id"] != entry["structure_id"] and e.get("category") == entry.get("category") and e.get(field)]
        others = [e for e in all_pool if e["structure_id"] != entry["structure_id"] and e.get(field) and e not in same_cat]
        candidates = same_cat + others
        seen = {str(entry.get(field, "")).strip()}
        picked: list[str] = []
        rng.shuffle(same_cat)
        for cand in same_cat + others:
            val = str(cand.get(field, "")).strip()
            if val and val not in seen:
                seen.add(val)
                picked.append(val)
            if len(picked) == 3:
                break
        return picked

    def _make_mcq(
        self,
        entry: dict[str, Any],
        all_pool: list[dict[str, Any]],
        difficulty: str,
        idx: int,
        ref_title: str,
        rng: random.Random,
    ) -> dict[str, Any]:
        # Choose question attribute based on difficulty
        if difficulty == "advanced" and entry.get("innervation"):
            field = "innervation"
            q_text = f"Which nerve supply or innervation corresponds to the {entry['title']}?"
        elif difficulty == "intermediate" and entry.get("origin"):
            field = "origin"
            q_text = f"What is the primary origin of the {entry['title']}?"
        elif difficulty == "intermediate" and entry.get("blood_supply"):
            field = "blood_supply"
            q_text = f"Which vessel(s) provide the primary blood supply to the {entry['title']}?"
        else:
            field = "location"
            q_text = f"Which anatomical location best describes the {entry['title']} ({entry.get('scientific_name', '')})?"

        correct = str(entry[field]).strip()
        distractors = self._distractors(entry, all_pool, field, rng)
        options = [correct, *distractors]
        rng.shuffle(options)

        return {
            "structure_id": entry["structure_id"],
            "body_system": entry["system"],
            "question_type": "mcq",
            "question_text": q_text,
            "options": options,
            "correct_answer": correct,
            "explanation": f"Verified fact: The {field.replace('_', ' ')} of {entry['title']} is {correct}",
            "source_reference": ref_title,
        }

    @staticmethod
    def _make_true_false(
        entry: dict[str, Any],
        all_pool: list[dict[str, Any]],
        difficulty: str,
        idx: int,
        ref_title: str,
    ) -> dict[str, Any]:
        make_true = (idx % 2 == 0)
        if make_true:
            if difficulty == "advanced" and entry.get("innervation"):
                stmt = f"True or False: The {entry['title']} is associated with the following innervation: {entry['innervation']}"
                exp = f"True. Verified references confirm this innervation for {entry['title']}."
            elif entry.get("action"):
                stmt = f"True or False: A primary function/action of the {entry['title']} is: {entry['action']}"
                exp = f"True. {entry['title']} performs that documented function."
            else:
                stmt = f"True or False: The {entry['title']} belongs to the {entry['system']}."
                exp = f"True. {entry['title']} is classified under the {entry['system']}."
            answer = "True"
        else:
            other = next(
                (e for e in all_pool if e["structure_id"] != entry["structure_id"] and e.get("system") != entry.get("system")),
                None,
            )
            if other:
                stmt = f"True or False: The {entry['title']} belongs primarily to the {other['system']}."
                exp = f"False. The {entry['title']} belongs to the {entry['system']}, not the {other['system']}."
            else:
                stmt = f"True or False: The scientific name of the {entry['title']} is completely unrelated to {entry.get('scientific_name', '')}."
                exp = f"False. Its standard scientific name is {entry.get('scientific_name', '')}."
            answer = "False"

        return {
            "structure_id": entry["structure_id"],
            "body_system": entry["system"],
            "question_type": "true_false",
            "question_text": stmt,
            "options": ["True", "False"],
            "correct_answer": answer,
            "explanation": exp,
            "source_reference": ref_title,
        }

    @staticmethod
    def _make_identification(entry: dict[str, Any], difficulty: str, ref_title: str) -> dict[str, Any]:
        if difficulty == "advanced" and entry.get("origin") and entry.get("insertion"):
            clue = f"Origin: {entry['origin']} Insertion: {entry['insertion']}"
        elif difficulty == "intermediate" and entry.get("action"):
            clue = f"Located in: {entry.get('region', '')}. Function: {entry['action']}"
        else:
            clue = f"Scientific name: {entry.get('scientific_name', '')}. Location: {entry.get('location', '')}"

        return {
            "structure_id": entry["structure_id"],
            "body_system": entry["system"],
            "question_type": "identification",
            "question_text": f"Identify this anatomical structure from the description: {clue}",
            "options": [],
            "correct_answer": entry["title"],
            "explanation": f"This describes the {entry['title']} ({entry.get('scientific_name', '')}) in the {entry['system']}.",
            "source_reference": ref_title,
        }

    def _is_answer_correct(self, q: QuizQuestion, user_answer: str) -> bool:
        ua = " ".join(user_answer.strip().lower().split())
        ca = " ".join(q.correct_answer.strip().lower().split())
        if not ua:
            return False
        if q.question_type == "true_false":
            if ua in ("t", "true"):
                ua = "true"
            elif ua in ("f", "false"):
                ua = "false"
            return ua == ca
        if q.question_type == "identification":
            if ua == ca or ca in ua:
                return True
            # Accept canonical synonyms or structure_id from the shared 3D registry!
            resolved = self.registry.resolve_alias(user_answer)
            if resolved and resolved == q.structure_id:
                return True
            return False
        return ua == ca

    def evaluate_quiz(self, request: EvaluateQuizRequest, db: Session) -> EvaluateQuizResponse:
        db_questions = (
            db.query(QuizQuestion)
            .filter(QuizQuestion.quiz_session_id == request.quiz_session_id)
            .order_by(QuizQuestion.question_id.asc())
            .all()
        )
        if not db_questions:
            raise ValueError(f"Quiz session '{request.quiz_session_id}' was not found.")

        answers_map = {a.question_id: a.user_answer for a in request.answers}
        results: list[QuestionEvaluationResult] = []
        correct_count = 0

        for q in db_questions:
            user_ans = answers_map.get(q.question_id, "").strip()
            is_correct = self._is_answer_correct(q, user_ans)
            if is_correct:
                correct_count += 1
            related_ids = (self.rag.get_by_id(q.structure_id) or {}).get("related_structure_ids", []) if q.structure_id else []
            viewer_action = (
                self.registry.build_viewer_action(q.structure_id, related_ids=related_ids, action="highlight")
                if q.structure_id
                else ViewerAction(action="none")
            )
            results.append(
                QuestionEvaluationResult(
                    question_id=q.question_id,
                    structure_id=q.structure_id,
                    question_text=q.question_text,
                    question_type=q.question_type,
                    user_answer=user_ans,
                    correct_answer=q.correct_answer,
                    is_correct=is_correct,
                    explanation=q.explanation,
                    source_reference=q.source_reference,
                    viewer_action=viewer_action,
                )
            )

        total = len(db_questions)
        score_pct = round((correct_count / total) * 100.0, 2)
        if score_pct >= 85:
            band: Literal["excellent", "good", "developing", "needs_revision"] = "excellent"
            summary_fb = f"Excellent work! You scored {correct_count}/{total} ({score_pct}%). You have strong mastery of this topic."
        elif score_pct >= 70:
            band = "good"
            summary_fb = f"Good job! You scored {correct_count}/{total} ({score_pct}%). Review the missed explanations to solidify mastery."
        elif score_pct >= 50:
            band = "developing"
            summary_fb = f"Solid effort: {correct_count}/{total} ({score_pct}%). Revisit the highlighted structures in the 3D viewer and try again."
        else:
            band = "needs_revision"
            summary_fb = f"You scored {correct_count}/{total} ({score_pct}%). Focus on revising the core definitions and locations before re-quizzing."

        attempt_id = f"att_{uuid.uuid4().hex[:12]}"
        first_q = db_questions[0]
        saved = False

        if request.save_result:
            learning_svc = LearningService(rag=self.rag, registry=self.registry, gemini=self.gemini)
            save_req = SaveResultRequest(
                student_id=request.student_id,
                body_system=first_q.body_system,
                topic=first_q.topic,
                difficulty=first_q.difficulty,  # type: ignore[arg-type]
                total_questions=total,
                correct_answers=correct_count,
                quiz_session_id=request.quiz_session_id,
                structure_id=first_q.structure_id,
                question_results=[r.model_dump() for r in results],
            )
            saved_resp = learning_svc.save_result(save_req, db=db, attempt_id_override=attempt_id, summary_feedback=summary_fb)
            attempt_id = saved_resp.attempt_id
            saved = True

        return EvaluateQuizResponse(
            attempt_id=attempt_id,
            quiz_session_id=request.quiz_session_id,
            student_id=request.student_id,
            body_system=first_q.body_system,
            topic=first_q.topic,
            difficulty=first_q.difficulty,
            total_questions=total,
            correct_answers=correct_count,
            score_percentage=score_pct,
            performance_band=band,
            summary_feedback=summary_fb,
            results=results,
            saved_to_progress=saved,
        )
