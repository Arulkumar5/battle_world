# Anatomy360 RAG Architecture — API Documentation

Base URL: `http://localhost:8001` (or mount `/api/rag` on the main Anatomy360 FastAPI gateway)  
Interactive Swagger UI: `/docs`

Mutating endpoints (`POST /api/rag/ingest`, `DELETE /api/rag/documents/{document_id}`) require header:
`X-API-Key: <RAG_ADMIN_API_KEY>`

---

## 1. `POST /api/rag/ingest`
Multipart form upload:
- `file` (required): `.pdf` or `.txt` (max `MAX_UPLOAD_SIZE_MB`, magic-byte verified, scanned PDFs rejected with OCR notice)
- `title`, `source_name`, `body_system`, `category` (optional metadata)

Response (`201 Created`):
```json
{
  "job_id": "job_a1b2c3d4e5f6",
  "document_id": "doc_987654fedcba",
  "title": "Anatomy Reference",
  "source_name": "OpenStax A&P 2e",
  "filename": "upper_limb.pdf",
  "file_type": "pdf",
  "total_pages": 12,
  "chunks_created": 24,
  "embedding_model": "text-embedding-004",
  "embedding_dimension": 768,
  "status": "completed",
  "message": "Document ingested and indexed successfully."
}
```
Error codes: `401` (missing/invalid `X-API-Key`), `409` (duplicate SHA-256 hash), `413` (oversized), `422` (scanned PDF requiring OCR / empty / unsupported type), `429` (Gemini rate limit).

---

## 2. `POST /api/rag/query`
Request:
```json
{
  "question": "What is the function of biceps brachii?",
  "top_k": 5,
  "category": "Muscle",
  "body_system": "Muscular System",
  "history": []
}
```
Response (`200 OK`):
```json
{
  "question": "What is the function of biceps brachii?",
  "answer": "The biceps brachii primarily flexes the elbow and supinates the forearm (Anatomy Reference, p.1, doc_987654fedcba_c0001).",
  "structures": [
    {
      "structure_id": "muscle_biceps_brachii",
      "name": "Biceps Brachii",
      "category": "Muscle",
      "system": "Muscular System",
      "mesh_key": "SM_Muscle_BicepsBrachii"
    }
  ],
  "sources": [
    {
      "document": "Anatomy Reference",
      "document_id": "doc_987654fedcba",
      "source_name": "OpenStax A&P 2e",
      "page": 1,
      "chunk_id": "doc_987654fedcba_c0001",
      "similarity_score": 0.8742
    }
  ],
  "grounded": true,
  "ai_mode": "gemini",
  "disclaimer": "Educational information only. Anatomy360 AI does not replace professional medical advice or clinical judgment."
}
```

---

## 3. `POST /api/rag/search`
Retrieval-only vector similarity search (no Gemini answer generation).
```json
{
  "query": "collarbone",
  "top_k": 5,
  "category": "Bone",
  "body_system": "Skeletal System"
}
```

---

## 4. `GET /api/rag/sources`
Lists ingested sources grouped by `source_name`, document count, chunk count, and body systems.

---

## 5. `GET /api/rag/documents`
Lists all ingested documents with page/chunk counts, SHA-256 uniqueness, and embedding metadata.

---

## 6. `DELETE /api/rag/documents/{document_id}`
Protected by `X-API-Key`. Deletes the document row and cascades removal of all associated chunks and `pgvector` embeddings.

---

## 7. `GET /api/rag/health`
Reports DB connectivity, dialect (`postgresql` / `sqlite`), `pgvector_enabled`, Gemini config status, generation & embedding model names, vector dimension (`768`), and document/chunk/structure counts.
