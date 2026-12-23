"""Module A: AI Anatomy Assistant (conversational chat + structured explanation)."""

import logging
from typing import Literal

from app.schemas import (
    ChatRequest,
    ChatResponse,
    ExplainRequest,
    ExplainResponse,
    ReferenceSource,
    ViewerAction,
)
from app.services.gemini_service import (
    GeminiNotConfiguredError,
    GeminiService,
    GeminiServiceError,
    get_gemini_service,
)
from app.services.rag_service import AnatomyRAGService, RetrievedDocument, get_rag_service
from app.services.structure_registry import StructureRegistryService, get_structure_registry
from app.services.supabase_service import SupabaseBackendService

logger = logging.getLogger(__name__)

CHAT_SYSTEM_PROMPT = """You are the Anatomy360 AI Anatomy Assistant, helping medical and anatomy students learn human anatomy accurately.

STRICT GROUNDING & SAFETY RULES:
1. Base all factual anatomical statements strictly on the VERIFIED REFERENCE CONTEXT provided below.
2. Distinguish clearly between verified facts from the references and any detail that is not covered in the references. Never invent anatomical facts, measurements, or structure IDs.
3. For muscles, structure the explanation clearly with: Full anatomical name, Location, Origin, Insertion, Main functions/action, Nerve supply (innervation), and Related anatomical structures.
4. Explain complex concepts in clear, student-friendly language appropriate for the requested difficulty level.
5. Maintain continuity with the conversation history for follow-up questions (e.g., "what nerve supplies it?" refers to the previously discussed structure).
6. Educational use only: do not diagnose conditions or replace professional medical advice.
"""

EXPLAIN_SYSTEM_PROMPT = """You are Anatomy360's educational anatomy explainer.
Rewrite the VERIFIED REFERENCE CONTEXT clearly for the student's requested detail level (simple, standard, or detailed).
Do NOT fabricate or add facts unsupported by the reference context. Do NOT provide medical diagnosis or advice.
"""


class AnatomyChatService:
    """Orchestrates RAG retrieval, Gemini synthesis, honest fallback, and 3D viewer linkage."""

    def __init__(
        self,
        rag: AnatomyRAGService | None = None,
        registry: StructureRegistryService | None = None,
        gemini: GeminiService | None = None,
    ):
        self.rag = rag or get_rag_service()
        self.registry = registry or get_structure_registry()
        self.gemini = gemini or get_gemini_service()

    def _resolve_context_docs(
        self,
        message: str,
        active_structure_id: str | None,
        history: list,
    ) -> list[RetrievedDocument]:
        docs = self.rag.retrieve(message, top_k=4, min_score=0.14)

        # Follow-up awareness: pronoun/attribute questions refer back to active/recent structure
        pronoun_cues = (" it ", " its ", " that ", " this ", " they ", " them ", " tell me more ", " what about it ")
        attr_cues = (
            "nerve supply", "origin", "insertion", "action", "blood supply",
            "innervation", "function", "where is it",
        )
        lowered = f" {message.lower().replace('?', ' ').replace('.', ' ').replace(',', ' ')} "
        has_pronoun = any(cue in lowered for cue in pronoun_cues)
        has_attr = any(cue in lowered for cue in attr_cues)
        explicit_match = any(d.match_reason in ("exact_alias", "exact_name", "scientific_name") for d in docs)

        if not docs or ((has_pronoun or has_attr) and not explicit_match):
            context_sid = None
            if active_structure_id and self.registry.is_valid_id(active_structure_id):
                context_sid = active_structure_id
            elif history:
                for msg in reversed(history[-6:]):
                    hist_hits = self.rag.retrieve(msg.content, top_k=1, min_score=0.45)
                    if hist_hits:
                        context_sid = hist_hits[0].structure_id
                        break

            if context_sid:
                entry = self.rag.get_by_id(context_sid)
                if entry:
                    docs = [d for d in docs if d.structure_id != context_sid]
                    docs.insert(
                        0,
                        RetrievedDocument(
                            structure_id=context_sid,
                            entry=entry,
                            score=0.92,
                            match_reason="conversation_context",
                        ),
                    )
        return docs[:4]

    @staticmethod
    def _confidence_from_docs(docs: list[RetrievedDocument]) -> Literal["high", "medium", "low", "none"]:
        if not docs:
            return "none"
        top = docs[0].score
        if top >= 0.72:
            return "high"
        if top >= 0.35:
            return "medium"
        return "low"

    def _build_rag_fallback_answer(
        self,
        doc: RetrievedDocument,
        question: str,
        difficulty: str,
        vec_hits: list[dict] | None = None,
    ) -> str:
        e = doc.entry
        q_low = (question or "").lower()
        wants_elaborate = any(
            cue in q_low
            for cue in (
                "full", "detail", "detailed", "elaborate", "more", "deep", "complete",
                "in depth", "how does", "role", "function", "explain more", "everything",
            )
        )
        related = self.registry.to_related(e.get("related_structure_ids", []))
        related_names = ", ".join(r.name for r in related) if related else "None listed in current registry"

        if wants_elaborate:
            lines = [
                f"**{e['title']}** (*{e.get('scientific_name', '')}*) — Detailed Educational Breakdown",
                f"- **Classification:** {e.get('system', '')} · {e.get('category', '')} · {e.get('region', '')}",
            ]
            if e.get("action"):
                heading = "Full Functions & Biomechanical Actions" if e.get("category") == "Muscle" else "Full Functions & Physiological Roles"
                lines.append(f"\n**{heading}:**\n{e['action']}")
            if e.get("summary"):
                lines.append(f"\n**Anatomical Overview:**\n{e['summary']}")
            if e.get("location"):
                lines.append(f"\n**Location & Spatial Orientation:**\n{e['location']}")
            if e.get("origin") or e.get("insertion"):
                lines.append("\n**Attachments:**")
                if e.get("origin"):
                    lines.append(f"- **Origin:** {e['origin']}")
                if e.get("insertion"):
                    lines.append(f"- **Insertion:** {e['insertion']}")
            if e.get("innervation") or e.get("blood_supply"):
                lines.append("\n**Neurovascular Supply:**")
                if e.get("innervation"):
                    lines.append(f"- **Nerve Supply (Innervation):** {e['innervation']}")
                if e.get("blood_supply"):
                    lines.append(f"- **Blood Supply:** {e['blood_supply']}")
            if e.get("key_facts"):
                lines.append("\n**Key Study Facts:**")
                for fact in e["key_facts"]:
                    lines.append(f"- {fact}")
            if e.get("clinical_note"):
                lines.append(f"\n**Clinical Anatomy Context (Educational Only):**\n{e['clinical_note']}")
            if related:
                lines.append("\n**Connected & Related Structures (clickable in 3D Viewer):**")
                for r in related:
                    lines.append(f"- **{r.name}** ({r.category}, {r.system})")
            if vec_hits:
                lines.append("\n**Additional Verified Textbook Context (Supabase pgvector):**")
                for h in vec_hits[:2]:
                    snippet = (h.get("content") or "").strip()
                    if snippet:
                        lines.append(f"- *{h.get('document_title')} (p.{h.get('page_number')}):* {snippet[:420]}")
            return "\n".join(lines)

        lines = [
            f"**{e['title']}** (*{e.get('scientific_name', '')}*)",
            f"- **System / Category:** {e.get('system', '')} ({e.get('category', '')})",
            f"- **Summary:** {e.get('summary', '')}",
            f"- **Location:** {e.get('location', '')}",
        ]
        if e.get("category") == "Muscle" or e.get("origin") or e.get("insertion"):
            if e.get("origin"):
                lines.append(f"- **Origin:** {e['origin']}")
            if e.get("insertion"):
                lines.append(f"- **Insertion:** {e['insertion']}")
        if e.get("action"):
            label = "Main Functions / Action" if e.get("category") == "Muscle" else "Primary Function"
            lines.append(f"- **{label}:** {e['action']}")
        if e.get("innervation"):
            lines.append(f"- **Nerve Supply (Innervation):** {e['innervation']}")
        if e.get("blood_supply"):
            lines.append(f"- **Blood Supply:** {e['blood_supply']}")
        lines.append(f"- **Related Structures:** {related_names}")

        if difficulty in ("intermediate", "advanced") and e.get("key_facts"):
            lines.append("\n**Key Study Facts:**")
            for fact in e["key_facts"]:
                lines.append(f"- {fact}")
        if difficulty == "advanced" and e.get("clinical_note"):
            lines.append(f"\n**Clinical Anatomy Note (Educational):** {e['clinical_note']}")

        return "\n".join(lines)

    def _follow_ups(self, entry: dict | None) -> list[str]:
        if not entry:
            return [
                "What is the biceps brachii?",
                "Explain the anatomy of the heart.",
                "How does the diaphragm help with breathing?",
            ]
        name = entry["title"]
        if entry.get("category") == "Muscle":
            return [
                f"What is the nerve supply of the {name}?",
                f"Which bones does the {name} attach to?",
                f"Give me a beginner quiz on the {entry.get('system', 'Muscular System')}.",
            ]
        return [
            f"What is the blood supply of the {name}?",
            f"Which structures are closely related to the {name}?",
            f"Quiz me on the {entry.get('system', 'Human Anatomy')}.",
        ]

    def chat(self, request: ChatRequest) -> ChatResponse:
        docs = self._resolve_context_docs(
            message=request.message,
            active_structure_id=request.active_structure_id,
            history=request.history,
        )
        confidence = self._confidence_from_docs(docs)

        # No verified match -> honest fallback without fabricating anatomy!
        if not docs:
            return ChatResponse(
                answer=(
                    "I could not find verified anatomical information for that question in the current "
                    "Anatomy360 knowledge base. To avoid inventing facts, I cannot provide an unverified answer. "
                    "Try asking about a supported structure such as the biceps brachii, triceps brachii, deltoid, "
                    "femur, humerus, heart, lungs, diaphragm, cerebrum, liver, stomach, pancreas, kidney, or sciatic nerve."
                ),
                identified_structure=None,
                structure_id=None,
                related_structures=[],
                viewer_action=ViewerAction(action="none"),
                verified_confidence="none",
                is_verified_grounding=False,
                ai_mode="no_match_fallback",
                sources=[],
                follow_up_suggestions=self._follow_ups(None),
                disclaimer=self.rag.disclaimer,
                model_used=None,
            )

        primary = docs[0]
        entry = primary.entry
        sid = primary.structure_id
        related_ids = entry.get("related_structure_ids", [])
        summary = self.registry.to_summary(sid)
        related = self.registry.to_related(related_ids)
        viewer_action = self.registry.build_viewer_action(sid, related_ids=related_ids, action="highlight")
        sources = [ReferenceSource(**s) for s in self.rag.collect_sources(docs)]

        # Attempt live Gemini synthesis grounded strictly in retrieved RAG + Supabase pgvector docs
        ai_mode: Literal["gemini", "rag_fallback", "no_match_fallback"] = "rag_fallback"
        model_used: str | None = None
        answer = ""
        vec_hits: list[dict] = []

        if self.gemini.is_configured:
            history_block = "\n".join(
                f"{m.role.upper()}: {m.content}" for m in request.history[-8:]
            ) or "None"
            context_block = self.rag.format_context_for_prompt(docs)

            # Augment with live Supabase pgvector chunks when configured (graceful fallback if unavailable)
            supa = SupabaseBackendService()
            if supa.is_configured:
                try:
                    search_query = f"{entry['title']}: {request.message}" if request.history else request.message
                    q_vec = self.gemini.embed_query_768(search_query)
                    vec_hits = supa.search_chunks(q_vec, match_count=3, min_similarity=0.35)
                    if vec_hits:
                        extra_lines = [
                            f"[PGVECTOR {i}] doc={h.get('document_title')} p.{h.get('page_number')} "
                            f"chunk={h.get('chunk_id')} sim={float(h.get('similarity_score', 0)):.3f}\n{h.get('content', '')}"
                            for i, h in enumerate(vec_hits, start=1)
                        ]
                        context_block += "\n\nLIVE SUPABASE PGVECTOR CHUNKS:\n" + "\n\n".join(extra_lines)
                        existing_titles = {s.title for s in sources}
                        for h in vec_hits:
                            title = f"{h.get('document_title')} (p.{h.get('page_number')})"
                            if h.get("document_title") and title not in existing_titles:
                                existing_titles.add(title)
                                sources.append(ReferenceSource(title=title, license="Verified Supabase Vector Store"))
                except Exception as exc:
                    logger.warning("Skipping Supabase pgvector augmentation: %s", type(exc).__name__)
            prompt = (
                f"STUDENT DIFFICULTY LEVEL: {request.difficulty_level}\n\n"
                f"CONVERSATION HISTORY:\n{history_block}\n\n"
                f"VERIFIED REFERENCE CONTEXT:\n{context_block}\n\n"
                f"STUDENT QUESTION:\n{request.message}\n\n"
                "Provide a clear, accurate, educational response grounded strictly in the verified context. "
                "IMPORTANT: If the student asks for 'full function', 'more detail', 'elaborate', or follows up on a "
                "previously explained structure, DO NOT repeat the same short summary. Give a thorough, structured, "
                "elaborated breakdown covering every verified functional point, biomechanical/physiological role, "
                "anatomical relationships, key study facts, and educational clinical relevance. "
                "If a specific detail requested is not present in the context, state that clearly instead of guessing."
            )
            try:
                answer = self.gemini.generate_text(
                    prompt=prompt,
                    system_instruction=CHAT_SYSTEM_PROMPT,
                )
                ai_mode = "gemini"
                model_used = self.gemini.last_model_used or self.gemini.model_name
            except GeminiNotConfiguredError:
                ai_mode = "rag_fallback"
            except GeminiServiceError as exc:
                logger.warning("Falling back to verified RAG answer due to Gemini error: %s", exc)
                ai_mode = "rag_fallback"

        if not answer:
            answer = self._build_rag_fallback_answer(
                primary,
                request.message,
                request.difficulty_level,
                vec_hits=vec_hits,
            )
            if not self.gemini.is_configured:
                answer += (
                    "\n\n*Note: Generated directly from Anatomy360's verified RAG references "
                    "(live Gemini synthesis is inactive because `GEMINI_API_KEY` is not set).*"
                )
            else:
                answer += (
                    "\n\n*Note: Live AI service was temporarily unavailable; showing verified "
                    "RAG reference information directly.*"
                )

        return ChatResponse(
            answer=answer,
            identified_structure=summary,
            structure_id=sid,
            related_structures=related,
            viewer_action=viewer_action,
            verified_confidence=confidence,
            is_verified_grounding=True,
            ai_mode=ai_mode,
            sources=sources,
            follow_up_suggestions=self._follow_ups(entry),
            disclaimer=self.rag.disclaimer,
            model_used=model_used,
        )

    def explain(self, request: ExplainRequest) -> ExplainResponse:
        # Check exact structure_id first, then RAG retrieve
        entry = self.rag.get_by_id(request.structure_or_query)
        docs: list[RetrievedDocument] = []
        if entry:
            docs = [RetrievedDocument(structure_id=entry["structure_id"], entry=entry, score=1.0, match_reason="exact_id")]
        else:
            docs = self.rag.retrieve(request.structure_or_query, top_k=3, min_score=0.14)

        if not docs:
            return ExplainResponse(
                structure_id=None,
                name=request.structure_or_query,
                summary=(
                    f"No verified reference entry was found for '{request.structure_or_query}'. "
                    "Try a canonical structure ID (e.g., muscle_biceps_brachii) or standard anatomical name."
                ),
                viewer_action=ViewerAction(action="none"),
                is_verified_grounding=False,
                ai_mode="no_match_fallback",
                sources=[],
                disclaimer=self.rag.disclaimer,
            )

        primary = docs[0]
        e = primary.entry
        sid = primary.structure_id
        related_ids = e.get("related_structure_ids", [])
        summary_text = e.get("summary", "")
        ai_mode: Literal["gemini", "rag_fallback", "no_match_fallback"] = "rag_fallback"

        if self.gemini.is_configured:
            prompt = (
                f"DETAIL LEVEL: {request.detail_level}\n"
                f"VERIFIED REFERENCE:\n{self.rag.format_context_for_prompt([primary])}\n\n"
                "Write a concise educational summary tailored to the requested detail level (2-4 sentences). "
                "Do not add unverified facts."
            )
            try:
                summary_text = self.gemini.generate_text(
                    prompt=prompt,
                    system_instruction=EXPLAIN_SYSTEM_PROMPT,
                    max_output_tokens=450,
                )
                ai_mode = "gemini"
            except GeminiServiceError:
                ai_mode = "rag_fallback"

        return ExplainResponse(
            structure_id=sid,
            name=e["title"],
            scientific_name=e.get("scientific_name"),
            category=e.get("category"),
            system=e.get("system"),
            region=e.get("region"),
            summary=summary_text,
            location=e.get("location"),
            origin=e.get("origin"),
            insertion=e.get("insertion"),
            action=e.get("action"),
            innervation=e.get("innervation"),
            blood_supply=e.get("blood_supply"),
            key_facts=e.get("key_facts", []),
            clinical_note=e.get("clinical_note") if request.detail_level != "simple" else None,
            related_structures=self.registry.to_related(related_ids),
            viewer_action=self.registry.build_viewer_action(sid, related_ids=related_ids, action="focus"),
            is_verified_grounding=True,
            ai_mode=ai_mode,
            sources=[ReferenceSource(**s) for s in e.get("references", []) if s.get("title")],
            disclaimer=self.rag.disclaimer,
        )
