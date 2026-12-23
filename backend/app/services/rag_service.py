"""Hybrid RAG retrieval engine over verified anatomy educational references.

Combines:
1. Exact canonical/synonym/scientific-name matching
2. Fuzzy spelling tolerance (SequenceMatcher) for student typos (e.g., "biseps", "femure")
3. Word + character n-gram TF-IDF cosine similarity via scikit-learn
"""

from dataclasses import dataclass
from difflib import SequenceMatcher
from functools import lru_cache
import json
import logging
from pathlib import Path
import re
from typing import Any

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.config import get_settings
from app.services.structure_registry import StructureRegistryService, get_structure_registry

logger = logging.getLogger(__name__)

# Domain-specific query normalization / common student phrasing & misspellings
COMMON_SYNONYM_MAP: dict[str, str] = {
    "collar bone": "clavicle",
    "collarbone": "clavicle",
    "shin bone": "tibia",
    "shinbone": "tibia",
    "thigh bone": "femur",
    "thighbone": "femur",
    "shoulder blade": "scapula",
    "upper arm bone": "humerus",
    "front arm muscle": "biceps brachii",
    "back arm muscle": "triceps brachii",
    "shoulder muscle": "deltoid",
    "chest muscle": "pectoralis major",
    "abs": "rectus abdominis",
    "six pack": "rectus abdominis",
    "calf muscle": "gastrocnemius",
    "calves": "gastrocnemius",
    "quads": "quadriceps femoris",
    "lats": "latissimus dorsi",
    "pecs": "pectoralis major",
    "windpipe": "trachea",
    "breathing muscle": "diaphragm",
    "little brain": "cerebellum",
    "braincase": "cranium",
    "skull": "cranium",
    "funny bone": "humerus",
    "main artery": "aorta",
    "largest artery": "aorta",
    "renal organ": "kidney",
    "hepato": "liver",
    "hepatic": "liver",
    "cardiac": "heart",
    "pulmonary": "lungs",
    "gastric": "stomach",
}

STOPWORDS = {
    "what", "is", "are", "the", "a", "an", "of", "in", "on", "to", "for", "and", "or",
    "tell", "me", "about", "explain", "describe", "where", "how", "does", "do", "can",
    "you", "give", "origin", "insertion", "action", "innervation", "function", "location",
    "nerve", "supply", "blood", "muscle", "bone", "organ", "structure", "anatomy", "please",
    "which", "why", "its", "this", "that", "it", "my", "main", "human", "body",
}


@dataclass
class RetrievedDocument:
    """Single RAG hit with score breakdown and provenance."""

    structure_id: str
    entry: dict[str, Any]
    score: float
    match_reason: str


def _clean_text(text: str) -> str:
    return re.sub(r"[^a-z0-9\s]", " ", (text or "").lower()).strip()


def _tokenize_content(text: str) -> list[str]:
    return [tok for tok in _clean_text(text).split() if tok and tok not in STOPWORDS and len(tok) > 1]


class AnatomyRAGService:
    """Local hybrid RAG index backed by verified JSON knowledge & shared 3D registry."""

    def __init__(
        self,
        knowledge_path: Path | None = None,
        registry: StructureRegistryService | None = None,
        min_score: float | None = None,
    ):
        settings = get_settings()
        self.knowledge_path = knowledge_path or settings.resolved_knowledge_path
        self.registry = registry or get_structure_registry()
        self.min_score = settings.rag_min_score if min_score is None else min_score
        self.disclaimer: str = (
            "Educational information only. This content is not professional medical advice, diagnosis, or treatment."
        )
        self._entries: list[dict[str, Any]] = []
        self._by_id: dict[str, dict[str, Any]] = {}
        self._doc_texts: list[str] = []
        self._word_vectorizer: TfidfVectorizer | None = None
        self._char_vectorizer: TfidfVectorizer | None = None
        self._word_matrix = None
        self._char_matrix = None
        self._load_and_index()

    def _load_and_index(self) -> None:
        if not self.knowledge_path.exists():
            raise FileNotFoundError(f"Anatomy knowledge file not found: {self.knowledge_path}")

        payload = json.loads(self.knowledge_path.read_text(encoding="utf-8"))
        self.disclaimer = payload.get("disclaimer", self.disclaimer)
        raw_entries = payload.get("entries", [])

        self._entries.clear()
        self._by_id.clear()
        self._doc_texts.clear()

        for entry in raw_entries:
            sid = entry["structure_id"]
            if not self.registry.is_valid_id(sid):
                logger.warning("Skipping knowledge entry with unregistered structure_id: %s", sid)
                continue
            reg = self.registry.get(sid) or {}
            # Enrich search blob with registry aliases & common names
            common_names = " ".join(reg.get("common_names", []))
            key_facts = " ".join(entry.get("key_facts", []))
            blob = " ".join(
                filter(
                    None,
                    [
                        entry.get("title", ""),
                        entry.get("scientific_name", ""),
                        common_names,
                        entry.get("category", ""),
                        entry.get("system", ""),
                        entry.get("region", ""),
                        entry.get("summary", ""),
                        entry.get("location", ""),
                        entry.get("origin", ""),
                        entry.get("insertion", ""),
                        entry.get("action", ""),
                        entry.get("innervation", ""),
                        entry.get("blood_supply", ""),
                        key_facts,
                    ],
                )
            )
            self._entries.append(entry)
            self._by_id[sid] = entry
            self._doc_texts.append(blob)

        if self._doc_texts:
            self._word_vectorizer = TfidfVectorizer(
                lowercase=True,
                ngram_range=(1, 2),
                stop_words="english",
                sublinear_tf=True,
            )
            self._word_matrix = self._word_vectorizer.fit_transform(self._doc_texts)

            self._char_vectorizer = TfidfVectorizer(
                lowercase=True,
                analyzer="char_wb",
                ngram_range=(3, 5),
                sublinear_tf=True,
            )
            self._char_matrix = self._char_vectorizer.fit_transform(self._doc_texts)

        logger.info("RAG index ready with %d verified anatomy documents", len(self._entries))

    def count(self) -> int:
        return len(self._entries)

    def get_by_id(self, structure_id: str | None) -> dict[str, Any] | None:
        if not structure_id:
            return None
        return self._by_id.get(structure_id)

    def all_entries(self) -> list[dict[str, Any]]:
        return list(self._entries)

    def _expand_query(self, query: str) -> str:
        lowered = _clean_text(query)
        expansions = [lowered]
        for phrase, canonical in COMMON_SYNONYM_MAP.items():
            if phrase in lowered:
                expansions.append(canonical)
        # Also check registry common names appearing inside multi-word sentences
        for item in self.registry.all_structures():
            for cname in item.get("common_names", []):
                cn = _clean_text(cname)
                if len(cn) >= 3 and re.search(rf"\b{re.escape(cn)}\b", lowered):
                    expansions.append(item["name"].lower())
        return " ".join(expansions)

    def _fuzzy_name_score(self, query_tokens: list[str], entry: dict[str, Any]) -> tuple[float, str]:
        reg = self.registry.get(entry["structure_id"]) or {}
        candidates = [
            ("exact_name", entry.get("title", "")),
            ("scientific_name", entry.get("scientific_name", "")),
            ("structure_id", entry["structure_id"].replace("_", " ")),
        ]
        for cn in reg.get("common_names", []):
            candidates.append(("synonym", cn))

        best = 0.0
        best_reason = ""

        joined = " ".join(query_tokens)
        if not joined:
            return 0.0, ""

        for label, cand in candidates:
            cnorm = _clean_text(cand)
            if not cnorm:
                continue
            if joined == cnorm:
                return 1.0, label
            if len(cnorm) >= 4 and re.search(rf"\b{re.escape(cnorm)}\b", joined):
                if 0.90 > best:
                    best = 0.90
                    best_reason = label
                continue
            # Check individual token similarity (handles spelling mistakes like "biseps", "femure", "tracheya")
            cand_words = [w for w in cnorm.split() if w not in STOPWORDS]
            if not cand_words:
                cand_words = cnorm.split()
            for qtok in query_tokens:
                if len(qtok) < 3 or qtok in STOPWORDS:
                    continue
                for cword in cand_words:
                    if len(cword) < 3:
                        continue
                    ratio = SequenceMatcher(None, qtok, cword).ratio()
                    if ratio >= 0.78:
                        score = ratio * (0.85 if label == "synonym" else 0.88)
                        if score > best:
                            best = score
                            best_reason = f"fuzzy_{label}" if ratio < 1.0 else f"token_{label}"
            # Full phrase ratio for multi-word typos
            phrase_ratio = SequenceMatcher(None, joined, cnorm).ratio()
            if phrase_ratio >= 0.72:
                score = phrase_ratio * 0.85
                if score > best:
                    best = score
                    best_reason = f"fuzzy_{label}"

        return best, best_reason

    def retrieve(
        self,
        query: str,
        top_k: int | None = None,
        system: str | None = None,
        category: str | None = None,
        min_score: float | None = None,
    ) -> list[RetrievedDocument]:
        """Retrieve top verified anatomy documents ranked by hybrid score."""
        if not query or not query.strip() or not self._entries:
            return []

        settings = get_settings()
        limit = top_k or settings.rag_top_k
        threshold = self.min_score if min_score is None else min_score

        expanded = self._expand_query(query)
        q_tokens = _tokenize_content(expanded)

        # If user typed a single word that was in STOPWORDS (rare), fall back to raw clean tokens
        if not q_tokens:
            q_tokens = _clean_text(expanded).split()

        word_sims = np.zeros(len(self._entries))
        char_sims = np.zeros(len(self._entries))
        if self._word_vectorizer is not None and self._word_matrix is not None:
            qw = self._word_vectorizer.transform([expanded])
            word_sims = cosine_similarity(qw, self._word_matrix).flatten()
        if self._char_vectorizer is not None and self._char_matrix is not None:
            qc = self._char_vectorizer.transform([expanded])
            char_sims = cosine_similarity(qc, self._char_matrix).flatten()

        # Check direct exact alias match in registry
        exact_alias_sid = self.registry.resolve_alias(query)

        results: list[RetrievedDocument] = []
        sys_filter = system.strip().lower() if system else None
        cat_filter = category.strip().lower() if category else None

        for idx, entry in enumerate(self._entries):
            if sys_filter and sys_filter not in entry.get("system", "").lower():
                continue
            if cat_filter and cat_filter not in entry.get("category", "").lower():
                continue

            name_score, name_reason = self._fuzzy_name_score(q_tokens, entry)
            semantic_score = float(0.65 * word_sims[idx] + 0.35 * char_sims[idx])

            # Combine with exact registry alias boost
            if exact_alias_sid and entry["structure_id"] == exact_alias_sid:
                final_score = 1.0
                reason = "exact_alias"
            else:
                final_score = max(name_score, semantic_score * 0.95)
                if name_score > 0 and semantic_score > 0:
                    final_score = min(1.0, max(name_score, semantic_score) + 0.12 * min(name_score, semantic_score))
                reason = name_reason if name_score >= semantic_score else "semantic_rag"

            # Guard against pure random gibberish matching character n-grams weakly
            if name_score == 0 and word_sims[idx] < 0.08 and char_sims[idx] < 0.28:
                continue

            if final_score >= threshold:
                results.append(
                    RetrievedDocument(
                        structure_id=entry["structure_id"],
                        entry=entry,
                        score=round(float(min(1.0, final_score)), 4),
                        match_reason=reason or "semantic_rag",
                    )
                )

        results.sort(key=lambda r: r.score, reverse=True)
        return results[:limit]

    def format_context_for_prompt(self, docs: list[RetrievedDocument]) -> str:
        """Build a concise, strictly grounded context block for Gemini."""
        if not docs:
            return "NO VERIFIED REFERENCE DOCUMENTS FOUND."

        blocks: list[str] = []
        for idx, doc in enumerate(docs, start=1):
            e = doc.entry
            lines = [
                f"[DOC {idx}] structure_id={e['structure_id']} | title={e['title']} | "
                f"scientific_name={e.get('scientific_name', '')} | category={e.get('category', '')} | "
                f"system={e.get('system', '')} | region={e.get('region', '')} | score={doc.score}",
                f"Summary: {e.get('summary', '')}",
                f"Location: {e.get('location', '')}",
            ]
            for field in ("origin", "insertion", "action", "innervation", "blood_supply", "clinical_note"):
                val = e.get(field)
                if val:
                    lines.append(f"{field.replace('_', ' ').title()}: {val}")
            if e.get("key_facts"):
                lines.append("Key Facts: " + " | ".join(e["key_facts"]))
            refs = [r.get("title", "") for r in e.get("references", []) if r.get("title")]
            if refs:
                lines.append("Sources: " + "; ".join(refs))
            blocks.append("\n".join(lines))
        return "\n\n".join(blocks)

    def collect_sources(self, docs: list[RetrievedDocument]) -> list[dict[str, Any]]:
        seen: set[str] = set()
        sources: list[dict[str, Any]] = []
        for doc in docs:
            for ref in doc.entry.get("references", []):
                key = ref.get("title", "")
                if key and key not in seen:
                    seen.add(key)
                    sources.append(ref)
        return sources

    def entries_for_filter(self, body_system: str | None = None, topic: str | None = None) -> list[dict[str, Any]]:
        """Return verified entries matching optional body_system and/or topic."""
        entries = self.all_entries()
        if body_system:
            sys_norm = body_system.strip().lower()
            if sys_norm not in ("all", "any", "mixed"):
                filtered = [e for e in entries if sys_norm in e.get("system", "").lower()]
                if filtered:
                    entries = filtered
        if topic:
            hits = self.retrieve(topic, top_k=10, system=body_system if body_system and body_system.lower() not in ("all", "any", "mixed") else None, min_score=0.14)
            if hits:
                return [h.entry for h in hits]
            topic_norm = topic.strip().lower()
            filtered_t = [
                e for e in entries
                if topic_norm in e.get("title", "").lower()
                or topic_norm in e.get("summary", "").lower()
                or topic_norm in e.get("region", "").lower()
                or topic_norm in e.get("category", "").lower()
            ]
            if filtered_t:
                entries = filtered_t
        return entries


@lru_cache
def get_rag_service() -> AnatomyRAGService:
    return AnatomyRAGService()
