"""Anatomy-aware text cleaning, chunking, heading preservation & structure_id mapping."""

from dataclasses import dataclass, field
import json
import re
from pathlib import Path
from typing import Any

from app.config import Settings, get_settings
from app.rag.document_loader import LoadedDocument


@dataclass
class TextChunk:
    chunk_id: str
    document_id: str
    chunk_index: int
    page_number: int
    heading: str | None
    content: str
    token_estimate: int
    structure_id: str | None = None
    category: str | None = None
    body_system: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


class StructureMatcher:
    """Matches chunk text strictly against the shared 3D structure_registry.json (never invents IDs)."""

    def __init__(self, registry_path: Path | None = None):
        self.registry_path = registry_path or get_settings().structure_registry_path
        self.structures: list[dict[str, Any]] = []
        self._by_id: dict[str, dict[str, Any]] = {}
        self._patterns: list[tuple[re.Pattern, str]] = []
        self._load()

    def _load(self) -> None:
        if not self.registry_path.exists():
            return
        payload = json.loads(self.registry_path.read_text(encoding="utf-8"))
        self.structures = payload.get("structures", [])
        self._by_id = {s["structure_id"]: s for s in self.structures}

        terms: list[tuple[int, re.Pattern, str]] = []
        for s in self.structures:
            sid = s["structure_id"]
            names = [sid, s["name"], s.get("scientific_name", ""), *s.get("synonyms", [])]
            for name in names:
                cleaned = name.strip()
                if len(cleaned) >= 4:
                    pat = re.compile(rf"\b{re.escape(cleaned)}\b", re.IGNORECASE)
                    terms.append((len(cleaned), pat, sid))
        # Longest match first (e.g., "biceps brachii" before "biceps")
        terms.sort(key=lambda t: t[0], reverse=True)
        self._patterns = [(pat, sid) for _, pat, sid in terms]

    def get(self, structure_id: str | None) -> dict[str, Any] | None:
        if not structure_id:
            return None
        return self._by_id.get(structure_id)

    def all_structures(self) -> list[dict[str, Any]]:
        return list(self.structures)

    def match_text(self, text: str, heading: str | None = None) -> str | None:
        # Prioritize explicit Structure ID or heading mention first
        if heading:
            for pat, sid in self._patterns:
                if pat.search(heading):
                    return sid
        sid_explicit = re.search(r"structure[_\s-]*id\s*:\s*([a-z0-9_]+)", text, re.IGNORECASE)
        if sid_explicit and sid_explicit.group(1).lower() in self._by_id:
            return sid_explicit.group(1).lower()
        for pat, sid in self._patterns:
            if pat.search(text):
                return sid
        return None

    def expand_synonyms(self, query: str) -> str:
        """Append canonical structure names when a student uses a registered synonym."""
        additions: list[str] = []
        lowered = query.lower()
        for s in self.structures:
            for syn in s.get("synonyms", []):
                if len(syn) >= 3 and re.search(rf"\b{re.escape(syn.lower())}\b", lowered):
                    additions.append(s["name"])
                    break
        if additions:
            return f"{query} ({', '.join(dict.fromkeys(additions))})"
        return query


def clean_text(raw: str) -> str:
    """Normalize line endings, hyphenated PDF wraps, and excessive whitespace."""
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    # Fix common PDF soft hyphen line breaks (e.g., "innerva-\ntion" -> "innervation")
    text = re.sub(r"([A-Za-z])-\n([a-z])", r"\1\2", text)
    # Collapse horizontal spaces per line
    lines = [re.sub(r"[ \t\u00a0]+", " ", line).strip() for line in text.split("\n")]
    # Collapse 3+ blank lines to 1 blank line (paragraph break)
    normalized = "\n".join(lines)
    normalized = re.sub(r"\n{3,}", "\n\n", normalized)
    return normalized.strip()


def _is_heading(line: str) -> bool:
    stripped = line.strip()
    if not stripped or len(stripped) > 100:
        return False
    if stripped.startswith("#"):
        return True
    if stripped.endswith(":") and len(stripped.split()) <= 6:
        return False  # Field labels like "Origin:" stay attached to their parent block!
    if re.match(r"^[A-Z][A-Z0-9\s\-()/]{4,}$", stripped):
        return True
    if re.match(r"^Structure\s*:\s*", stripped, re.IGNORECASE):
        return True
    return False


def _split_into_sections(text: str) -> list[tuple[str | None, str]]:
    """Group paragraphs under their nearest anatomical heading so O/I/A/I stay together."""
    sections: list[tuple[str | None, str]] = []
    current_heading: str | None = None
    buffer: list[str] = []

    for block in text.split("\n\n"):
        block = block.strip()
        if not block:
            continue
        lines = block.split("\n")
        first = lines[0].strip()
        if _is_heading(first):
            if buffer:
                sections.append((current_heading, "\n\n".join(buffer).strip()))
                buffer = []
            current_heading = first.lstrip("#").strip()
            rest = "\n".join(lines[1:]).strip()
            if rest:
                buffer.append(rest)
        else:
            buffer.append(block)

    if buffer:
        sections.append((current_heading, "\n\n".join(buffer).strip()))
    return sections


class AnatomyTextChunker:
    """Configurable overlap chunker preserving headings, pages, and anatomical context."""

    def __init__(
        self,
        chunk_size: int | None = None,
        chunk_overlap: int | None = None,
        matcher: StructureMatcher | None = None,
        settings: Settings | None = None,
    ):
        cfg = settings or get_settings()
        self.chunk_size = max(150, chunk_size if chunk_size is not None else cfg.chunk_size)
        self.chunk_overlap = max(0, chunk_overlap if chunk_overlap is not None else cfg.chunk_overlap)
        if self.chunk_overlap >= self.chunk_size:
            self.chunk_overlap = self.chunk_size // 4
        self.matcher = matcher or StructureMatcher(cfg.structure_registry_path)

    def _split_section_text(self, heading: str | None, body: str) -> list[str]:
        prefix = f"{heading}\n" if heading else ""
        full = f"{prefix}{body}".strip()
        if len(full) <= self.chunk_size:
            return [full]

        paragraphs = [p.strip() for p in re.split(r"\n\n+", body) if p.strip()]
        chunks: list[str] = []
        current = ""

        for para in paragraphs:
            candidate = f"{current}\n\n{para}".strip() if current else para
            if len(prefix) + len(candidate) <= self.chunk_size:
                current = candidate
            else:
                if current:
                    chunks.append(f"{prefix}{current}".strip())
                    # Carry tail overlap for context continuity
                    overlap_tail = current[-self.chunk_overlap :].strip() if self.chunk_overlap > 0 else ""
                    current = f"{overlap_tail}\n\n{para}".strip() if overlap_tail else para
                else:
                    # Single paragraph larger than chunk_size -> split cleanly on sentence boundaries
                    sentences = re.split(r"(?<=[.!?])\s+", para)
                    sub = ""
                    for sent in sentences:
                        cand_s = f"{sub} {sent}".strip() if sub else sent
                        if len(prefix) + len(cand_s) <= self.chunk_size:
                            sub = cand_s
                        else:
                            if sub:
                                chunks.append(f"{prefix}{sub}".strip())
                                tail = sub[-self.chunk_overlap :].strip() if self.chunk_overlap > 0 else ""
                                sub = f"{tail} {sent}".strip() if tail else sent
                            else:
                                # Hard wrap ultra-long unbroken line
                                step = max(80, self.chunk_size - len(prefix) - self.chunk_overlap)
                                for pos in range(0, len(sent), step):
                                    piece = sent[pos : pos + (self.chunk_size - len(prefix))]
                                    chunks.append(f"{prefix}{piece}".strip())
                                sub = ""
                    current = sub

        if current:
            chunks.append(f"{prefix}{current}".strip())
        return chunks

    def chunk_document(
        self,
        document: LoadedDocument,
        document_id: str,
        default_category: str | None = None,
        default_body_system: str | None = None,
    ) -> list[TextChunk]:
        chunks: list[TextChunk] = []
        chunk_idx = 0

        for page in document.pages:
            cleaned = clean_text(page.text)
            if not cleaned:
                continue
            sections = _split_into_sections(cleaned)
            for heading, body in sections:
                pieces = self._split_section_text(heading, body)
                for piece in pieces:
                    if not piece.strip():
                        continue
                    chunk_idx += 1
                    sid = self.matcher.match_text(piece, heading=heading)
                    struct = self.matcher.get(sid)
                    category = default_category or (struct["category"] if struct else None)
                    system = default_body_system or (struct["body_system"] if struct else None)
                    # Prefer registry category/system when a canonical structure matches directly
                    if struct:
                        category = struct["category"]
                        system = struct["body_system"]

                    chunks.append(
                        TextChunk(
                            chunk_id=f"{document_id}_c{chunk_idx:04d}",
                            document_id=document_id,
                            chunk_index=chunk_idx,
                            page_number=page.page_number,
                            heading=heading,
                            content=piece,
                            token_estimate=max(1, len(piece.split())),
                            structure_id=sid,
                            category=category,
                            body_system=system,
                            metadata={
                                "filename": document.filename,
                                "source_name": document.source_name,
                                "heading": heading,
                                "security_warnings_count": len(document.security_warnings),
                            },
                        )
                    )
        return chunks
