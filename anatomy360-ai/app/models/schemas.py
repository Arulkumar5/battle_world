"""Pydantic v2 request and response contracts for all /api/rag/* endpoints."""

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


class StructureRef(BaseModel):
    structure_id: str
    name: str
    category: str
    system: str | None = None
    mesh_key: str | None = None


class SourceCitation(BaseModel):
    document: str
    document_id: str | None = None
    source_name: str | None = None
    page: int
    chunk_id: str
    similarity_score: float | None = None


class RetrievedChunk(BaseModel):
    chunk_id: str
    document_id: str
    document_title: str
    source_name: str
    page_number: int
    heading: str | None = None
    structure_id: str | None = None
    category: str | None = None
    body_system: str | None = None
    content: str
    similarity_score: float


class ConversationTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)


# --- /api/rag/ingest ---

class IngestResponse(BaseModel):
    job_id: str
    document_id: str
    title: str
    source_name: str
    filename: str
    file_type: Literal["pdf", "txt"]
    total_pages: int
    chunks_created: int
    embedding_model: str
    embedding_dimension: int
    status: str
    message: str


# --- /api/rag/query ---

class RagQueryRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    top_k: int | None = Field(default=None, ge=1, le=20)
    category: str | None = Field(default=None, max_length=60)
    body_system: str | None = Field(default=None, max_length=100)
    history: list[ConversationTurn] = Field(default_factory=list, max_length=20)
    min_score: float | None = Field(default=None, ge=0.0, le=1.0)

    @field_validator("question")
    @classmethod
    def not_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("question must not be empty or whitespace only")
        return cleaned


class RagQueryResponse(BaseModel):
    question: str
    answer: str
    structures: list[StructureRef] = Field(default_factory=list)
    sources: list[SourceCitation] = Field(default_factory=list)
    grounded: bool
    ai_mode: Literal["gemini", "insufficient_context", "generation_fallback"]
    disclaimer: str = (
        "Educational information only. Anatomy360 AI does not replace professional medical advice or clinical judgment."
    )


# --- /api/rag/search ---

class RagSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=1000)
    top_k: int | None = Field(default=None, ge=1, le=20)
    category: str | None = Field(default=None, max_length=60)
    body_system: str | None = Field(default=None, max_length=100)
    min_score: float | None = Field(default=None, ge=0.0, le=1.0)

    @field_validator("query")
    @classmethod
    def not_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("query must not be empty or whitespace only")
        return cleaned


class RagSearchResponse(BaseModel):
    query: str
    total_results: int
    structures: list[StructureRef] = Field(default_factory=list)
    chunks: list[RetrievedChunk] = Field(default_factory=list)


# --- /api/rag/documents & /api/rag/sources ---

class DocumentRecord(BaseModel):
    document_id: str
    title: str
    source_name: str
    filename: str
    file_type: str
    total_pages: int
    total_chunks: int
    file_size_bytes: int
    body_system: str | None = None
    category: str | None = None
    embedding_model: str
    embedding_dim: int
    created_at: str | datetime


class SourceSummary(BaseModel):
    source_name: str
    document_count: int
    total_chunks: int
    body_systems: list[str] = Field(default_factory=list)


class DeleteDocumentResponse(BaseModel):
    document_id: str
    deleted: bool
    chunks_removed: int
    message: str


# --- /api/rag/health ---

class RagHealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    database_connected: bool
    database_dialect: str
    pgvector_enabled: bool
    gemini_configured: bool
    generation_model: str
    embedding_model: str
    embedding_dimension: int
    documents_count: int
    chunks_count: int
    structures_count: int
    details: dict[str, Any] = Field(default_factory=dict)
