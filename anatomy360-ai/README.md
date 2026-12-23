# Anatomy360 RAG Architecture (`anatomy360-ai`)

Production-minded Retrieval-Augmented Generation (RAG) module for **Anatomy360 – Interactive 3D Human Anatomy Learning Platform**.

Implements the full end-to-end pipeline:
**PDF/TXT Ingestion (PyMuPDF)** → **Text Cleaning & Structure-Aware Chunking** → **768-dim Gemini Embeddings (`google-genai`)** → **PostgreSQL + `pgvector` (HNSW Cosine Index)** → **Semantic Retrieval with Synonyms & Filters** → **Grounded Gemini Generation with Source Citations & 3D `structure_id` Mapping**.

> This standalone service extends the existing workspace without modifying `backend/` or `frontend/`.

## Setup & Installation

```powershell
Set-Location anatomy360-ai
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `.env`:
- `GEMINI_API_KEY` — Google AI Studio API key (kept strictly server-side).
- `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` (`EMBEDDING_DIMENSION=768`).
- `GEMINI_GENERATION_MODEL=gemini-2.5-flash`.
- `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/anatomy360` (requires `pgvector` extension).
- `RAG_ADMIN_API_KEY` — secret required in `X-API-Key` header for `/api/rag/ingest` and `DELETE /api/rag/documents/{document_id}`.

## Database Initialization (PostgreSQL + pgvector)

```powershell
psql "$env:DATABASE_URL" -f app/database/schema.sql
```

Tables created:
1. `anatomy_structures` (shared 3D viewer `structure_id` registry)
2. `anatomy_documents` (SHA-256 hash enforces duplicate rejection)
3. `anatomy_chunks` (`VECTOR(768)` + HNSW cosine index + `ON DELETE CASCADE`)
4. `ingestion_jobs` (audit trail for `processing`, `completed`, `duplicate`, `failed`)

## Ingest Verified Sample Knowledge Base

```powershell
python scripts/ingest_knowledge_base.py
```

## Run FastAPI Server

```powershell
uvicorn app.main:app --reload --port 8001
```

Swagger UI: `http://localhost:8001/docs`

## Run Automated Tests (No Paid API Calls)

```powershell
pytest -v
```

## Security Controls Built In
- Constant-time `X-API-Key` upload/delete authentication (`hmac.compare_digest`).
- Extension allowlist (`.pdf`, `.txt`), PDF `%PDF-` signature verification, upload byte-size limit, filename sanitization.
- Scanned/image-only PDF detection clearly reports OCR is required.
- SHA-256 duplicate-document prevention (`409 Conflict`).
- Prompt-injection pattern redaction on untrusted uploads + `<retrieved_reference>` XML boundary isolation in Gemini prompts.
- Strictly parameterized SQL everywhere.
- Secret-redacted `Settings.__repr__()` logging.

## Documentation
- [docs/RAG_API_DOCUMENTATION.md](docs/RAG_API_DOCUMENTATION.md) — Request/response examples for all 7 `/api/rag/*` endpoints.
- [knowledge_base/evaluation_dataset.json](knowledge_base/evaluation_dataset.json) — Evaluation questions with expected `structure_id` and source files.
