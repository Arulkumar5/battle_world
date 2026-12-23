"""Resumable, rate-limit-friendly CSV ingester for large textbooks (e.g., backend/data/document.csv).

Expected CSV columns: page_number, text

Examples:
    # Preview chunks without calling Gemini API:
    python scripts/ingest_csv.py --csv ../backend/data/document.csv --dry-run --start-page 1 --max-pages 50

    # Ingest pages 1-50 into live Supabase pgvector:
    python scripts/ingest_csv.py --csv ../backend/data/document.csv --start-page 1 --max-pages 50
"""

import argparse
import csv
import hashlib
from pathlib import Path
import sys
import time
import uuid

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.api.rag_routes import get_rag_deps
from app.rag.document_loader import LoadedDocument, PageText, neutralize_prompt_injection


def load_csv_window(csv_path: Path, start_page: int, max_pages: int | None, title: str, source_name: str) -> LoadedDocument:
    pages: list[PageText] = []
    warnings: list[str] = []
    with csv_path.open("r", encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f)
        for row in reader:
            try:
                pno = int((row.get("page_number") or "0").strip())
            except ValueError:
                continue
            if pno < start_page:
                continue
            if max_pages is not None and len(pages) >= max_pages:
                break
            raw_text = (row.get("text") or "").strip()
            if len(raw_text) < 40:
                continue
            clean, w = neutralize_prompt_injection(raw_text)
            warnings.extend(w)
            pages.append(PageText(page_number=pno, text=clean))

    payload = "\n".join(f"{p.page_number}:{p.text}" for p in pages).encode("utf-8")
    return LoadedDocument(
        title=title,
        source_name=source_name,
        filename=csv_path.name,
        file_type="txt",
        file_size_bytes=max(1, len(payload)),
        content_hash=hashlib.sha256(payload).hexdigest(),
        total_pages=len(pages),
        pages=pages,
        security_warnings=warnings,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest page_number,text CSV into Anatomy360 RAG.")
    parser.add_argument("--csv", required=True, help="Path to CSV file with page_number,text columns")
    parser.add_argument("--title", default="Human Anatomy & Physiology Reference", help="Document title")
    parser.add_argument("--source-name", default="Anatomy360 Textbook CSV", help="Source citation label")
    parser.add_argument("--start-page", type=int, default=1)
    parser.add_argument("--max-pages", type=int, default=40, help="Pages per run to respect API rate limits")
    parser.add_argument("--sleep-seconds", type=float, default=0.5, help="Pause between embedding batches")
    parser.add_argument("--dry-run", action="store_true", help="Chunk & preview without embedding or DB writes")
    args = parser.parse_args()

    csv_path = Path(args.csv).resolve()
    if not csv_path.exists():
        print(f"ERROR: CSV not found: {csv_path}")
        sys.exit(1)

    end_hint = args.start_page + args.max_pages - 1 if args.max_pages else "end"
    window_title = f"{args.title} (p.{args.start_page}-{end_hint})"
    loaded = load_csv_window(csv_path, args.start_page, args.max_pages, window_title, args.source_name)
    if not loaded.pages:
        print("No usable pages found in requested range.")
        return

    deps = get_rag_deps()
    doc_id = f"doc_{uuid.uuid4().hex[:12]}"
    chunks = deps.chunker.chunk_document(loaded, doc_id)
    print(f"Loaded {len(loaded.pages)} page(s) -> {len(chunks)} chunk(s) | warnings={len(loaded.security_warnings)}")

    if args.dry_run:
        linked = sum(1 for c in chunks if c.structure_id)
        print(f"[DRY RUN] {linked}/{len(chunks)} chunk(s) auto-matched to canonical 3D structure_ids.")
        return

    dup = deps.vector_store.find_document_by_hash(loaded.content_hash)
    if dup:
        print(f"[SKIP duplicate] Already ingested as {dup['document_id']}")
        return

    job_id = deps.vector_store.create_ingestion_job(loaded.filename, deps.embedder.model_name)
    batch_size = deps.settings.embedding_batch_size
    all_embeddings: list[list[float]] = []
    for start in range(0, len(chunks), batch_size):
        batch = chunks[start : start + batch_size]
        all_embeddings.extend(deps.embedder.embed_documents([c.content for c in batch], title=loaded.title))
        if args.sleep_seconds > 0 and start + batch_size < len(chunks):
            time.sleep(args.sleep_seconds)
        print(f"  embedded {min(start + batch_size, len(chunks))}/{len(chunks)}")

    deps.vector_store.insert_document_and_chunks(
        document_id=doc_id,
        title=loaded.title,
        source_name=loaded.source_name,
        filename=loaded.filename,
        file_type="txt",
        content_hash=loaded.content_hash,
        total_pages=loaded.total_pages,
        file_size_bytes=loaded.file_size_bytes,
        body_system=None,
        category=None,
        embedding_model=deps.embedder.model_name,
        embedding_dim=deps.embedder.dimension,
        chunks=chunks,
        embeddings=all_embeddings,
    )
    deps.vector_store.complete_ingestion_job(job_id, "completed", doc_id, loaded.total_pages, len(chunks))
    print(f"[INGESTED] {window_title} -> {doc_id} ({len(chunks)} chunks)")


if __name__ == "__main__":
    main()
