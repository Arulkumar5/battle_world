"""FastAPI endpoints for the Anatomy360 RAG pipeline (/api/rag/*)."""

from dataclasses import dataclass
import hmac
import logging
import uuid
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    UploadFile,
    status,
)

from app.config import Settings, get_settings
from app.database.connection import DatabaseError, DatabaseManager
from app.database.supabase_client import SupabaseRestClient, SupabaseVectorStore
from app.models.schemas import (
    DeleteDocumentResponse,
    DocumentRecord,
    IngestResponse,
    RagHealthResponse,
    RagQueryRequest,
    RagQueryResponse,
    RagSearchRequest,
    RagSearchResponse,
    SourceSummary,
)
from app.rag.document_loader import (
    DocumentLoader,
    DocumentLoadError,
    EmptyDocumentError,
    FileTooLargeError,
    ScannedPDFError,
    UnsupportedFileTypeError,
)
from app.rag.embeddings import (
    EmbeddingError,
    EmbeddingNotConfiguredError,
    EmbeddingRateLimitError,
    GeminiEmbeddingService,
)
from app.rag.generator import GroundedAnswerGenerator
from app.rag.retriever import AnatomyRetriever
from app.rag.text_chunker import AnatomyTextChunker, StructureMatcher
from app.rag.vector_store import VectorStore

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/rag", tags=["Anatomy360 RAG Pipeline"])


@dataclass
class RagDependencies:
    settings: Settings
    db: DatabaseManager
    loader: DocumentLoader
    matcher: StructureMatcher
    chunker: AnatomyTextChunker
    embedder: GeminiEmbeddingService
    vector_store: VectorStore
    retriever: AnatomyRetriever
    generator: GroundedAnswerGenerator


_cached_deps: RagDependencies | None = None


def get_rag_deps() -> RagDependencies:
    """Lazy singleton dependency container (easily overridden in pytest)."""
    global _cached_deps
    if _cached_deps is None:
        settings = get_settings()
        db = DatabaseManager(settings)
        matcher = StructureMatcher(settings.structure_registry_path)
        loader = DocumentLoader(settings)
        chunker = AnatomyTextChunker(matcher=matcher, settings=settings)
        embedder = GeminiEmbeddingService(settings=settings)
        if settings.use_supabase_rest:
            supa_client = SupabaseRestClient(
                project_url=settings.supabase_url,
                api_key=settings.supabase_backend_key,
            )
            vector_store = SupabaseVectorStore(client=supa_client)  # type: ignore[assignment]
            logger.info("Using Supabase REST pgvector store (%s)", settings.supabase_url)
        else:
            vector_store = VectorStore(db=db)
        retriever = AnatomyRetriever(vector_store=vector_store, embedder=embedder, matcher=matcher, settings=settings)
        generator = GroundedAnswerGenerator(settings=settings)
        _cached_deps = RagDependencies(
            settings=settings,
            db=db,
            loader=loader,
            matcher=matcher,
            chunker=chunker,
            embedder=embedder,
            vector_store=vector_store,
            retriever=retriever,
            generator=generator,
        )
    return _cached_deps


def verify_admin_api_key(
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
    deps: RagDependencies = Depends(get_rag_deps),
) -> None:
    """Protect mutating document upload/delete endpoints with constant-time API key check."""
    expected = deps.settings.rag_admin_api_key
    if not expected:
        if deps.settings.rag_allow_unauthenticated_uploads:
            logger.warning("Allowing unauthenticated upload/delete (RAG_ALLOW_UNAUTHENTICATED_UPLOADS=true).")
            return
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="RAG_ADMIN_API_KEY is not configured; mutating endpoints are disabled for security.",
        )
    if not x_api_key or not hmac.compare_digest(x_api_key.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-API-Key header.",
        )


@router.post(
    "/ingest",
    response_model=IngestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Ingest Anatomy PDF or TXT Document",
    dependencies=[Depends(verify_admin_api_key)],
)
async def ingest_document(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    source_name: str | None = Form(default=None),
    body_system: str | None = Form(default=None),
    category: str | None = Form(default=None),
    deps: RagDependencies = Depends(get_rag_deps),
) -> IngestResponse:
    """Extract text, chunk with heading context, embed (768-dim), and store in pgvector."""
    try:
        raw_bytes = await file.read()
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Failed to read uploaded file.") from exc

    job_id = deps.vector_store.create_ingestion_job(
        filename=file.filename or "upload",
        embedding_model=deps.embedder.model_name,
    )

    try:
        loaded = deps.loader.load_bytes(
            data=raw_bytes,
            filename=file.filename or "document.txt",
            title=title,
            source_name=source_name,
        )

        # Duplicate detection via SHA-256 hash
        dup = deps.vector_store.find_document_by_hash(loaded.content_hash)
        if dup:
            deps.vector_store.complete_ingestion_job(
                job_id=job_id,
                status="duplicate",
                document_id=dup["document_id"],
                error_message=f"Duplicate of existing document {dup['document_id']}",
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Duplicate document detected (matches existing document_id '{dup['document_id']}').",
            )

        doc_id = f"doc_{uuid.uuid4().hex[:12]}"
        chunks = deps.chunker.chunk_document(
            document=loaded,
            document_id=doc_id,
            default_category=category,
            default_body_system=body_system,
        )
        if not chunks:
            raise EmptyDocumentError("No usable text chunks could be created from the document.")

        embeddings = deps.embedder.embed_documents([c.content for c in chunks], title=loaded.title)

        deps.vector_store.insert_document_and_chunks(
            document_id=doc_id,
            title=loaded.title,
            source_name=loaded.source_name,
            filename=loaded.filename,
            file_type=loaded.file_type,
            content_hash=loaded.content_hash,
            total_pages=loaded.total_pages,
            file_size_bytes=loaded.file_size_bytes,
            body_system=body_system,
            category=category,
            embedding_model=deps.embedder.model_name,
            embedding_dim=deps.embedder.dimension,
            chunks=chunks,
            embeddings=embeddings,
        )

        deps.vector_store.complete_ingestion_job(
            job_id=job_id,
            status="completed",
            document_id=doc_id,
            pages_processed=loaded.total_pages,
            chunks_created=len(chunks),
        )

        msg = "Document ingested and indexed successfully."
        if loaded.security_warnings:
            msg += f" ({len(loaded.security_warnings)} suspicious instruction pattern(s) neutralized.)"

        return IngestResponse(
            job_id=job_id,
            document_id=doc_id,
            title=loaded.title,
            source_name=loaded.source_name,
            filename=loaded.filename,
            file_type=loaded.file_type,  # type: ignore[arg-type]
            total_pages=loaded.total_pages,
            chunks_created=len(chunks),
            embedding_model=deps.embedder.model_name,
            embedding_dimension=deps.embedder.dimension,
            status="completed",
            message=msg,
        )

    except HTTPException:
        raise
    except (ScannedPDFError, EmptyDocumentError, UnsupportedFileTypeError, FileTooLargeError, DocumentLoadError) as exc:
        deps.vector_store.complete_ingestion_job(job_id=job_id, status="failed", error_message=str(exc))
        code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE if isinstance(exc, FileTooLargeError) else status.HTTP_422_UNPROCESSABLE_CONTENT
        raise HTTPException(status_code=code, detail=str(exc)) from exc
    except EmbeddingNotConfiguredError as exc:
        deps.vector_store.complete_ingestion_job(job_id=job_id, status="failed", error_message=str(exc))
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except EmbeddingRateLimitError as exc:
        deps.vector_store.complete_ingestion_job(job_id=job_id, status="failed", error_message=str(exc))
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except (EmbeddingError, DatabaseError) as exc:
        deps.vector_store.complete_ingestion_job(job_id=job_id, status="failed", error_message=str(exc))
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.post("/query", response_model=RagQueryResponse, summary="Ask a Grounded Anatomy Question")
def query_rag(payload: RagQueryRequest, deps: RagDependencies = Depends(get_rag_deps)) -> RagQueryResponse:
    """Embed question, retrieve fresh supporting chunks, and generate a grounded Gemini answer."""
    try:
        retrieval = deps.retriever.retrieve(
            question=payload.question,
            top_k=payload.top_k,
            category=payload.category,
            body_system=payload.body_system,
            min_score=payload.min_score,
        )
    except EmbeddingNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except EmbeddingRateLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except (EmbeddingError, DatabaseError) as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return deps.generator.generate(
        question=payload.question,
        retrieval=retrieval,
        history=payload.history,
    )


@router.post("/search", response_model=RagSearchResponse, summary="Semantic Vector Search (No AI Generation)")
def search_rag(payload: RagSearchRequest, deps: RagDependencies = Depends(get_rag_deps)) -> RagSearchResponse:
    """Return top-k matching anatomy chunks and verified structure IDs without invoking Gemini generation."""
    try:
        retrieval = deps.retriever.retrieve(
            question=payload.query,
            top_k=payload.top_k,
            category=payload.category,
            body_system=payload.body_system,
            min_score=payload.min_score,
        )
    except EmbeddingNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except EmbeddingRateLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except (EmbeddingError, DatabaseError) as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return RagSearchResponse(
        query=payload.query,
        total_results=len(retrieval.chunks),
        structures=retrieval.structures,
        chunks=retrieval.chunks,
    )


@router.get("/sources", response_model=list[SourceSummary], summary="List Knowledge Base Sources")
def list_sources(deps: RagDependencies = Depends(get_rag_deps)) -> list[SourceSummary]:
    try:
        return [SourceSummary(**s) for s in deps.vector_store.list_sources()]
    except DatabaseError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc


@router.get("/documents", response_model=list[DocumentRecord], summary="List Ingested Documents")
def list_documents(deps: RagDependencies = Depends(get_rag_deps)) -> list[DocumentRecord]:
    try:
        return [DocumentRecord(**d) for d in deps.vector_store.list_documents()]
    except DatabaseError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc


@router.delete(
    "/documents/{document_id}",
    response_model=DeleteDocumentResponse,
    summary="Delete Document, Chunks & Embeddings",
    dependencies=[Depends(verify_admin_api_key)],
)
def delete_document(document_id: str, deps: RagDependencies = Depends(get_rag_deps)) -> DeleteDocumentResponse:
    try:
        deleted, chunks_removed = deps.vector_store.delete_document(document_id)
    except DatabaseError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc

    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document '{document_id}' was not found.",
        )
    return DeleteDocumentResponse(
        document_id=document_id,
        deleted=True,
        chunks_removed=chunks_removed,
        message=f"Deleted document '{document_id}' and {chunks_removed} associated chunk(s)/embedding(s).",
    )


@router.get("/health", response_model=RagHealthResponse, summary="RAG System Health Check")
def rag_health(deps: RagDependencies = Depends(get_rag_deps)) -> RagHealthResponse:
    if isinstance(deps.vector_store, SupabaseVectorStore):
        db_ok, dialect, has_pgvec = deps.vector_store.check_health()
    else:
        db_ok, dialect, has_pgvec = deps.db.check_health()
    counts = {"documents": 0, "chunks": 0, "structures": 0}
    if db_ok:
        try:
            counts = deps.vector_store.counts()
        except Exception:
            pass

    healthy = db_ok and (
        dialect == "supabase_rest" or not deps.db.is_postgres or has_pgvec
    )
    return RagHealthResponse(
        status="ok" if healthy else "degraded",
        database_connected=db_ok,
        database_dialect=dialect,
        pgvector_enabled=has_pgvec,
        gemini_configured=deps.embedder.is_configured,
        generation_model=deps.settings.gemini_generation_model,
        embedding_model=deps.embedder.model_name,
        embedding_dimension=deps.embedder.dimension,
        documents_count=counts["documents"],
        chunks_count=counts["chunks"],
        structures_count=counts["structures"],
        details={
            "admin_auth_configured": bool(deps.settings.rag_admin_api_key),
            "supabase_configured": deps.settings.supabase_configured,
            "chunk_size": deps.settings.chunk_size,
            "chunk_overlap": deps.settings.chunk_overlap,
        },
    )
