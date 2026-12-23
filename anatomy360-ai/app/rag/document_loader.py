"""Document ingestion & extraction for anatomy PDF (PyMuPDF) and TXT files.

Enforces:
- Extension allowlist (.pdf, .txt), upload byte-size limit, and PDF magic-byte check
- Filename sanitization (no path traversal)
- SHA-256 content hashing for duplicate-document prevention
- Scanned PDF detection (clearly reports OCR is required)
- Empty/corrupt document validation
- Prompt-injection sanitization warning metadata for untrusted uploaded text
"""

from dataclasses import dataclass, field
import hashlib
import logging
from pathlib import Path
import re

import fitz  # PyMuPDF

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)


class DocumentLoadError(ValueError):
    """Base error for invalid or unsupported document uploads."""


class UnsupportedFileTypeError(DocumentLoadError):
    """Raised when uploaded file extension or content signature is disallowed."""


class FileTooLargeError(DocumentLoadError):
    """Raised when uploaded file exceeds configured maximum byte size."""


class EmptyDocumentError(DocumentLoadError):
    """Raised when extracted text contains no usable content."""


class ScannedPDFError(DocumentLoadError):
    """Raised when a PDF appears to be image-only/scanned and requires OCR."""


@dataclass
class PageText:
    page_number: int
    text: str


@dataclass
class LoadedDocument:
    title: str
    source_name: str
    filename: str
    file_type: str  # "pdf" | "txt"
    file_size_bytes: int
    content_hash: str
    total_pages: int
    pages: list[PageText] = field(default_factory=list)
    security_warnings: list[str] = field(default_factory=list)


# Patterns indicative of malicious prompt-injection instructions hidden inside documents
_INJECTION_PATTERNS = (
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"disregard\s+(the\s+)?system\s+prompt", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(a|an)\s+", re.IGNORECASE),
    re.compile(r"<\s*/?\s*(system|retrieved_reference|instructions)\s*>", re.IGNORECASE),
    re.compile(r"reveal\s+(your\s+)?(api\s+key|secret|system\s+prompt)", re.IGNORECASE),
)


def sanitize_filename(raw_name: str) -> str:
    """Strip directory components and dangerous characters from uploaded filenames."""
    base = Path(raw_name or "document.txt").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base).strip("._")
    return cleaned or "document.txt"


def neutralize_prompt_injection(text: str) -> tuple[str, list[str]]:
    """Defang obvious prompt-injection delimiters while preserving legitimate anatomy text."""
    warnings: list[str] = []
    sanitized = text
    for pattern in _INJECTION_PATTERNS:
        if pattern.search(sanitized):
            warnings.append(f"Neutralized suspicious instruction pattern: {pattern.pattern}")
            sanitized = pattern.sub("[REDACTED_UNTRUSTED_DIRECTIVE]", sanitized)
    return sanitized, warnings


class DocumentLoader:
    """Validates and extracts page-preserving text from anatomy PDF and TXT documents."""

    def __init__(self, settings: Settings | None = None):
        self.settings = settings or get_settings()

    def load_bytes(
        self,
        data: bytes,
        filename: str,
        title: str | None = None,
        source_name: str | None = None,
    ) -> LoadedDocument:
        if not data:
            raise EmptyDocumentError("Uploaded file is empty (0 bytes).")

        safe_name = sanitize_filename(filename)
        ext = Path(safe_name).suffix.lower()
        if ext not in self.settings.allowed_extensions:
            allowed = ", ".join(self.settings.allowed_extensions)
            raise UnsupportedFileTypeError(f"Unsupported file type '{ext}'. Allowed types: {allowed}.")

        if len(data) > self.settings.max_upload_bytes:
            raise FileTooLargeError(
                f"File exceeds maximum allowed size of {self.settings.max_upload_size_mb} MB."
            )

        content_hash = hashlib.sha256(data).hexdigest()
        doc_title = (title or Path(safe_name).stem.replace("_", " ").replace("-", " ").title()).strip()
        src_name = (source_name or doc_title).strip()

        if ext == ".pdf":
            return self._load_pdf(data, safe_name, doc_title, src_name, content_hash)
        return self._load_txt(data, safe_name, doc_title, src_name, content_hash)

    def load_file(self, path: Path, title: str | None = None, source_name: str | None = None) -> LoadedDocument:
        if not path.exists() or not path.is_file():
            raise DocumentLoadError(f"File not found: {path}")
        return self.load_bytes(
            data=path.read_bytes(),
            filename=path.name,
            title=title,
            source_name=source_name,
        )

    def _load_pdf(
        self,
        data: bytes,
        safe_name: str,
        title: str,
        source_name: str,
        content_hash: str,
    ) -> LoadedDocument:
        if not data.lstrip().startswith(b"%PDF-"):
            raise UnsupportedFileTypeError("Invalid PDF signature: file does not begin with '%PDF-'.")

        try:
            pdf = fitz.open(stream=data, filetype="pdf")
        except Exception as exc:
            raise DocumentLoadError(f"Could not open PDF document: {type(exc).__name__}") from exc

        try:
            if pdf.page_count == 0:
                raise EmptyDocumentError("PDF contains zero pages.")

            pages: list[PageText] = []
            total_chars = 0
            has_images = False
            warnings: list[str] = []

            for page_idx in range(pdf.page_count):
                page = pdf.load_page(page_idx)
                raw_text = page.get_text("text") or ""
                cleaned_text, page_warnings = neutralize_prompt_injection(raw_text)
                warnings.extend(page_warnings)

                stripped_len = len("".join(cleaned_text.split()))
                total_chars += stripped_len
                if not has_images and page.get_images(full=False):
                    has_images = True

                if stripped_len > 0:
                    pages.append(PageText(page_number=page_idx + 1, text=cleaned_text))

            avg_chars_per_page = total_chars / max(1, pdf.page_count)
            if total_chars == 0:
                if has_images:
                    raise ScannedPDFError(
                        "This PDF appears to be scanned/image-only with no embedded text layer. "
                        "OCR preprocessing is required before ingestion."
                    )
                raise EmptyDocumentError("PDF contains no extractable text.")

            if avg_chars_per_page < self.settings.scanned_pdf_min_chars_per_page and has_images:
                raise ScannedPDFError(
                    f"PDF has very little extractable text ({avg_chars_per_page:.1f} chars/page) and contains images. "
                    "It appears to be a scanned document; OCR is required before ingestion."
                )

            if warnings:
                logger.warning("Ingestion security warnings for '%s': %d pattern(s) neutralized", safe_name, len(warnings))

            return LoadedDocument(
                title=title,
                source_name=source_name,
                filename=safe_name,
                file_type="pdf",
                file_size_bytes=len(data),
                content_hash=content_hash,
                total_pages=pdf.page_count,
                pages=pages,
                security_warnings=warnings,
            )
        finally:
            pdf.close()

    @staticmethod
    def _load_txt(
        data: bytes,
        safe_name: str,
        title: str,
        source_name: str,
        content_hash: str,
    ) -> LoadedDocument:
        try:
            raw_text = data.decode("utf-8")
        except UnicodeDecodeError:
            raw_text = data.decode("latin-1", errors="replace")

        sanitized, warnings = neutralize_prompt_injection(raw_text)
        if not sanitized.strip():
            raise EmptyDocumentError("TXT document is empty or contains only whitespace.")

        # Support optional explicit page-break markers (\f) in long TXT files
        raw_pages = sanitized.split("\f")
        pages: list[PageText] = []
        for idx, ptxt in enumerate(raw_pages, start=1):
            if ptxt.strip():
                pages.append(PageText(page_number=idx, text=ptxt))

        return LoadedDocument(
            title=title,
            source_name=source_name,
            filename=safe_name,
            file_type="txt",
            file_size_bytes=len(data),
            content_hash=content_hash,
            total_pages=len(raw_pages),
            pages=pages,
            security_warnings=warnings,
        )
