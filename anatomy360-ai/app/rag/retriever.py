"""Semantic retriever converting questions to 768-dim embeddings & querying pgvector."""

from dataclasses import dataclass

from app.config import Settings, get_settings
from app.models.schemas import RetrievedChunk, SourceCitation, StructureRef
from app.rag.embeddings import GeminiEmbeddingService
from app.rag.text_chunker import StructureMatcher
from app.rag.vector_store import VectorStore


@dataclass
class RetrievalResult:
    query: str
    expanded_query: str
    chunks: list[RetrievedChunk]
    structures: list[StructureRef]
    sources: list[SourceCitation]


class AnatomyRetriever:
    """Retrieves top-k relevant anatomy chunks with verified source metadata & structure_ids."""

    def __init__(
        self,
        vector_store: VectorStore,
        embedder: GeminiEmbeddingService,
        matcher: StructureMatcher | None = None,
        settings: Settings | None = None,
    ):
        self.settings = settings or get_settings()
        self.vector_store = vector_store
        self.embedder = embedder
        self.matcher = matcher or StructureMatcher(self.settings.structure_registry_path)

    def retrieve(
        self,
        question: str,
        top_k: int | None = None,
        category: str | None = None,
        body_system: str | None = None,
        min_score: float | None = None,
    ) -> RetrievalResult:
        k = top_k if top_k is not None else self.settings.default_top_k
        threshold = min_score if min_score is not None else self.settings.min_similarity_score

        expanded = self.matcher.expand_synonyms(question)
        query_vec = self.embedder.embed_query(expanded)

        chunks = self.vector_store.similarity_search(
            query_embedding=query_vec,
            top_k=k,
            category=category,
            body_system=body_system,
            min_score=threshold,
        )

        # Build deduplicated list of verified 3D structures (never invent IDs)
        seen_sids: set[str] = set()
        structures: list[StructureRef] = []
        for chunk in chunks:
            sid = chunk.structure_id
            if not sid or sid in seen_sids:
                continue
            struct = self.matcher.get(sid)
            if struct:
                seen_sids.add(sid)
                structures.append(
                    StructureRef(
                        structure_id=struct["structure_id"],
                        name=struct["name"],
                        category=struct["category"],
                        system=struct.get("body_system"),
                        mesh_key=struct.get("mesh_key"),
                    )
                )

        # Build verified source citations matching retrieved chunks exactly
        sources = [
            SourceCitation(
                document=c.document_title,
                document_id=c.document_id,
                source_name=c.source_name,
                page=c.page_number,
                chunk_id=c.chunk_id,
                similarity_score=c.similarity_score,
            )
            for c in chunks
        ]

        return RetrievalResult(
            query=question,
            expanded_query=expanded,
            chunks=chunks,
            structures=structures,
            sources=sources,
        )
