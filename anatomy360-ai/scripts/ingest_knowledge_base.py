"""CLI script to ingest all anatomy documents under knowledge_base/ into PostgreSQL + pgvector."""

import sys
from pathlib import Path
import uuid

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.api.rag_routes import get_rag_deps

FOLDER_DEFAULTS = {
    "muscles": ("Muscle", "Muscular System"),
    "bones": ("Bone", "Skeletal System"),
    "organs": ("Organ", None),
    "body_systems": (None, None),
}


def main() -> None:
    deps = get_rag_deps()
    if not deps.settings.use_supabase_rest:
        deps.db.initialize_schema()
    synced = deps.vector_store.seed_structures(deps.matcher.all_structures())
    print(f"Synced {synced} shared 3D structures.")

    if not deps.embedder.is_configured:
        print("ERROR: GEMINI_API_KEY is not set in environment or .env; cannot generate 768-dim embeddings.")
        sys.exit(1)

    kb_dir = ROOT / "knowledge_base"
    files = sorted(p for p in kb_dir.rglob("*") if p.is_file() and p.suffix.lower() in deps.settings.allowed_extensions)
    print(f"Found {len(files)} knowledge base document(s).")

    for path in files:
        parent = path.parent.name.lower()
        default_cat, default_sys = FOLDER_DEFAULTS.get(parent, (None, None))
        loaded = deps.loader.load_file(path, source_name="Anatomy360 Verified Knowledge Base")
        dup = deps.vector_store.find_document_by_hash(loaded.content_hash)
        if dup:
            print(f"  [SKIP duplicate] {path.name} -> {dup['document_id']}")
            continue

        doc_id = f"doc_{uuid.uuid4().hex[:12]}"
        job_id = deps.vector_store.create_ingestion_job(loaded.filename, deps.embedder.model_name)
        chunks = deps.chunker.chunk_document(loaded, doc_id, default_category=default_cat, default_body_system=default_sys)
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
            body_system=default_sys,
            category=default_cat,
            embedding_model=deps.embedder.model_name,
            embedding_dim=deps.embedder.dimension,
            chunks=chunks,
            embeddings=embeddings,
        )
        deps.vector_store.complete_ingestion_job(job_id, "completed", doc_id, loaded.total_pages, len(chunks))
        print(f"  [INGESTED] {path.name} -> {doc_id} ({len(chunks)} chunks)")


if __name__ == "__main__":
    main()
