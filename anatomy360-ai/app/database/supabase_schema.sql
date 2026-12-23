-- Anatomy360 RAG Architecture — Supabase SQL Setup (pgvector + RLS + RPC)
-- Run this in: Supabase Dashboard -> SQL Editor -> New Query
-- Enables vector search over Supabase REST API using SUPABASE_URL + API key (no DB password needed in app).

CREATE EXTENSION IF NOT EXISTS vector;
SET search_path TO public, extensions;

-- 1. Shared 3D anatomy structure registry
CREATE TABLE IF NOT EXISTS public.anatomy_structures (
    structure_id      VARCHAR(100) PRIMARY KEY,
    name              VARCHAR(150) NOT NULL,
    scientific_name   VARCHAR(180) NOT NULL,
    category          VARCHAR(60)  NOT NULL,
    body_system       VARCHAR(100) NOT NULL,
    synonyms          JSONB        NOT NULL DEFAULT '[]'::jsonb,
    mesh_key          VARCHAR(150),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rag_structures_category ON public.anatomy_structures (category);
CREATE INDEX IF NOT EXISTS idx_rag_structures_system ON public.anatomy_structures (body_system);

-- 2. Ingested documents (SHA-256 hash enforces duplicate rejection)
CREATE TABLE IF NOT EXISTS public.anatomy_documents (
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

CREATE INDEX IF NOT EXISTS idx_rag_documents_source ON public.anatomy_documents (source_name);
CREATE INDEX IF NOT EXISTS idx_rag_documents_system ON public.anatomy_documents (body_system);

-- 3. Chunked anatomy text + 768-dim pgvector embeddings
-- ON DELETE CASCADE removes all chunks and vectors when parent document is deleted.
CREATE TABLE IF NOT EXISTS public.anatomy_chunks (
    chunk_id          VARCHAR(120) PRIMARY KEY,
    document_id       VARCHAR(100) NOT NULL
                        REFERENCES public.anatomy_documents(document_id)
                        ON DELETE CASCADE,
    structure_id      VARCHAR(100)
                        REFERENCES public.anatomy_structures(structure_id)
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
    embedding         vector(768)  NOT NULL,
    metadata          JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_document ON public.anatomy_chunks (document_id);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_structure ON public.anatomy_chunks (structure_id);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_category_system ON public.anatomy_chunks (category, body_system);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_embedding_hnsw
    ON public.anatomy_chunks USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- 4. Ingestion job audit log
CREATE TABLE IF NOT EXISTS public.ingestion_jobs (
    job_id            VARCHAR(100) PRIMARY KEY,
    document_id       VARCHAR(100)
                        REFERENCES public.anatomy_documents(document_id)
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

CREATE INDEX IF NOT EXISTS idx_rag_jobs_status ON public.ingestion_jobs (status, started_at DESC);

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS) — Enabled on every table in public schema!
-- Backend/RAG uses SUPABASE_SECRET_KEY (bypasses RLS for writes & ingestion).
-- Public clients (anon/authenticated) get read-only access to reference data.
-- ---------------------------------------------------------------------------
ALTER TABLE public.anatomy_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anatomy_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anatomy_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingestion_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_anatomy_structures" ON public.anatomy_structures;
CREATE POLICY "public_read_anatomy_structures"
    ON public.anatomy_structures FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "public_read_anatomy_documents" ON public.anatomy_documents;
CREATE POLICY "public_read_anatomy_documents"
    ON public.anatomy_documents FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "public_read_anatomy_chunks" ON public.anatomy_chunks;
CREATE POLICY "public_read_anatomy_chunks"
    ON public.anatomy_chunks FOR SELECT
    TO anon, authenticated
    USING (true);

-- Explicit Data API grants:
-- - backend secret key (service_role) gets full CRUD for ingestion & management
-- - public roles (anon, authenticated) get read-only SELECT access (protected by RLS)
GRANT ALL ON TABLE public.anatomy_structures TO service_role;
GRANT ALL ON TABLE public.anatomy_documents TO service_role;
GRANT ALL ON TABLE public.anatomy_chunks TO service_role;
GRANT ALL ON TABLE public.ingestion_jobs TO service_role;
GRANT SELECT ON public.anatomy_structures TO anon, authenticated;
GRANT SELECT ON public.anatomy_documents TO anon, authenticated;
GRANT SELECT ON public.anatomy_chunks TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Vector Similarity Search RPC called via POST /rest/v1/rpc/match_anatomy_chunks
-- Uses SECURITY INVOKER so RLS is always respected.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.match_anatomy_chunks(
    query_embedding vector(768),
    match_count integer DEFAULT 5,
    filter_category text DEFAULT NULL,
    filter_body_system text DEFAULT NULL,
    min_similarity double precision DEFAULT 0.0
)
RETURNS TABLE (
    chunk_id varchar,
    document_id varchar,
    document_title varchar,
    source_name varchar,
    page_number integer,
    heading varchar,
    structure_id varchar,
    category varchar,
    body_system varchar,
    content text,
    similarity_score double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
    SELECT
        c.chunk_id,
        c.document_id,
        c.document_title,
        c.source_name,
        c.page_number,
        c.heading,
        c.structure_id,
        c.category,
        c.body_system,
        c.content,
        (1 - (c.embedding <=> query_embedding))::double precision AS similarity_score
    FROM public.anatomy_chunks c
    WHERE
        (filter_category IS NULL OR LOWER(COALESCE(c.category, '')) LIKE '%' || LOWER(filter_category) || '%')
        AND (filter_body_system IS NULL OR LOWER(COALESCE(c.body_system, '')) LIKE '%' || LOWER(filter_body_system) || '%')
        AND (1 - (c.embedding <=> query_embedding)) >= min_similarity
    ORDER BY c.embedding <=> query_embedding
    LIMIT GREATEST(1, LEAST(match_count, 50));
$$;

GRANT EXECUTE ON FUNCTION public.match_anatomy_chunks(vector, integer, text, text, double precision)
    TO anon, authenticated, service_role;

-- Immediately refresh PostgREST schema cache so REST API sees the new tables & RPC
NOTIFY pgrst, 'reload schema';
