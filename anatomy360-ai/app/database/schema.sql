-- Anatomy360 RAG Architecture — PostgreSQL + pgvector Schema
-- Requires PostgreSQL 15+ with the pgvector extension installed.

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Shared 3D viewer anatomy structure registry (never invent structure_ids)
CREATE TABLE IF NOT EXISTS anatomy_structures (
    structure_id      VARCHAR(100) PRIMARY KEY,
    name              VARCHAR(150) NOT NULL,
    scientific_name   VARCHAR(180) NOT NULL,
    category          VARCHAR(60)  NOT NULL,
    body_system       VARCHAR(100) NOT NULL,
    synonyms          JSONB        NOT NULL DEFAULT '[]'::jsonb,
    mesh_key          VARCHAR(150),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rag_structures_category ON anatomy_structures (category);
CREATE INDEX IF NOT EXISTS idx_rag_structures_system ON anatomy_structures (body_system);

-- 2. Ingested source documents (SHA-256 hash enforces duplicate protection)
CREATE TABLE IF NOT EXISTS anatomy_documents (
    document_id       VARCHAR(100) PRIMARY KEY,
    title             VARCHAR(255) NOT NULL,
    source_name       VARCHAR(255) NOT NULL,
    filename          VARCHAR(255) NOT NULL,
    file_type         VARCHAR(16)  NOT NULL CHECK (file_type IN ('pdf', 'txt')),
    content_hash      CHAR(64)     NOT NULL UNIQUE,
    total_pages       INTEGER      NOT NULL DEFAULT 1,
    total_chunks      INTEGER      NOT NULL DEFAULT 0,
    file_size_bytes   BIGINT       NOT NULL CHECK (file_size_bytes > 0),
    body_system       VARCHAR(100),
    category          VARCHAR(60),
    embedding_model   VARCHAR(120) NOT NULL,
    embedding_dim     INTEGER      NOT NULL CHECK (embedding_dim = 768),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rag_documents_source ON anatomy_documents (source_name);
CREATE INDEX IF NOT EXISTS idx_rag_documents_system ON anatomy_documents (body_system);

-- 3. Chunked anatomy passages + 768-dim pgvector embeddings
-- ON DELETE CASCADE guarantees deleting a document removes all chunks and vectors.
CREATE TABLE IF NOT EXISTS anatomy_chunks (
    chunk_id          VARCHAR(120) PRIMARY KEY,
    document_id       VARCHAR(100) NOT NULL
                        REFERENCES anatomy_documents(document_id)
                        ON DELETE CASCADE,
    structure_id      VARCHAR(100)
                        REFERENCES anatomy_structures(structure_id)
                        ON DELETE SET NULL,
    category          VARCHAR(60),
    body_system       VARCHAR(100),
    source_name       VARCHAR(255) NOT NULL,
    document_title    VARCHAR(255) NOT NULL,
    heading           VARCHAR(255),
    page_number       INTEGER      NOT NULL DEFAULT 1,
    chunk_index       INTEGER      NOT NULL,
    content           TEXT         NOT NULL,
    token_estimate    INTEGER      NOT NULL DEFAULT 0,
    embedding_model   VARCHAR(120) NOT NULL,
    embedding         VECTOR(768)  NOT NULL,
    metadata          JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_document ON anatomy_chunks (document_id);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_structure ON anatomy_chunks (structure_id);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_category_system ON anatomy_chunks (category, body_system);

-- HNSW cosine similarity index for fast approximate nearest-neighbor retrieval
CREATE INDEX IF NOT EXISTS idx_rag_chunks_embedding_hnsw
    ON anatomy_chunks USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- 4. Ingestion job audit log
CREATE TABLE IF NOT EXISTS ingestion_jobs (
    job_id            VARCHAR(100) PRIMARY KEY,
    document_id       VARCHAR(100)
                        REFERENCES anatomy_documents(document_id)
                        ON DELETE SET NULL,
    filename          VARCHAR(255) NOT NULL,
    status            VARCHAR(32)  NOT NULL
                        CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'duplicate')),
    pages_processed   INTEGER      NOT NULL DEFAULT 0,
    chunks_created    INTEGER      NOT NULL DEFAULT 0,
    embedding_model   VARCHAR(120),
    error_message     TEXT,
    started_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    completed_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_rag_jobs_status ON ingestion_jobs (status, started_at DESC);
