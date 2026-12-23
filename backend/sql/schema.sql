-- Anatomy360 AI & Learning Module (Member 4)
-- Standalone PostgreSQL 15+ Schema Definition
-- Keeps all structure_id values synchronized with the 3D team registry.

CREATE TABLE IF NOT EXISTS anatomy_structures (
    structure_id      VARCHAR(100) PRIMARY KEY,
    name              VARCHAR(150) NOT NULL,
    scientific_name   VARCHAR(180) NOT NULL,
    common_names      JSONB NOT NULL DEFAULT '[]'::jsonb,
    category          VARCHAR(60)  NOT NULL,
    body_system       VARCHAR(100) NOT NULL,
    region            VARCHAR(150) NOT NULL,
    mesh_key          VARCHAR(150),
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_anatomy_structures_system ON anatomy_structures (body_system);
CREATE INDEX IF NOT EXISTS idx_anatomy_structures_category ON anatomy_structures (category);

CREATE TABLE IF NOT EXISTS anatomy_knowledge_references (
    id                      SERIAL PRIMARY KEY,
    structure_id            VARCHAR(100) NOT NULL UNIQUE
                                REFERENCES anatomy_structures(structure_id)
                                ON DELETE CASCADE,
    title                   VARCHAR(180) NOT NULL,
    body_system             VARCHAR(100) NOT NULL,
    summary                 TEXT NOT NULL,
    location                TEXT NOT NULL,
    origin                  TEXT,
    insertion               TEXT,
    action                  TEXT,
    innervation             TEXT,
    blood_supply            TEXT,
    key_facts               JSONB NOT NULL DEFAULT '[]'::jsonb,
    clinical_note           TEXT,
    related_structure_ids   JSONB NOT NULL DEFAULT '[]'::jsonb,
    reference_sources       JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_verified             BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_system ON anatomy_knowledge_references (body_system);

CREATE TABLE IF NOT EXISTS student_learning_records (
    id                  SERIAL PRIMARY KEY,
    student_id          VARCHAR(100) NOT NULL,
    body_system         VARCHAR(100) NOT NULL,
    topic               VARCHAR(180) NOT NULL,
    structure_id        VARCHAR(100) REFERENCES anatomy_structures(structure_id) ON DELETE SET NULL,
    activity_type       VARCHAR(50)  NOT NULL, -- 'chat', 'explain', 'search', 'quiz', 'review'
    status              VARCHAR(30)  NOT NULL DEFAULT 'completed',
    score_percentage    DOUBLE PRECISION,
    details             JSONB NOT NULL DEFAULT '{}'::jsonb,
    recorded_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_records_student ON student_learning_records (student_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_records_system ON student_learning_records (student_id, body_system);

CREATE TABLE IF NOT EXISTS quiz_questions (
    question_id         VARCHAR(100) PRIMARY KEY,
    quiz_session_id     VARCHAR(100) NOT NULL,
    structure_id        VARCHAR(100) REFERENCES anatomy_structures(structure_id) ON DELETE SET NULL,
    body_system         VARCHAR(100) NOT NULL,
    topic               VARCHAR(180) NOT NULL,
    question_type       VARCHAR(40)  NOT NULL, -- 'mcq', 'true_false', 'identification'
    difficulty          VARCHAR(20)  NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
    question_text       TEXT NOT NULL,
    options             JSONB NOT NULL DEFAULT '[]'::jsonb,
    correct_answer      TEXT NOT NULL,
    explanation         TEXT NOT NULL,
    source_reference    VARCHAR(255),
    generated_by        VARCHAR(30)  NOT NULL DEFAULT 'rag_fallback', -- 'gemini' or 'rag_fallback'
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_session ON quiz_questions (quiz_session_id);
CREATE INDEX IF NOT EXISTS idx_quiz_questions_system ON quiz_questions (body_system, difficulty);

CREATE TABLE IF NOT EXISTS quiz_attempts (
    attempt_id          VARCHAR(100) PRIMARY KEY,
    quiz_session_id     VARCHAR(100) NOT NULL,
    student_id          VARCHAR(100) NOT NULL,
    body_system         VARCHAR(100) NOT NULL,
    topic               VARCHAR(180) NOT NULL,
    difficulty          VARCHAR(20)  NOT NULL,
    total_questions     INTEGER NOT NULL CHECK (total_questions > 0),
    correct_answers     INTEGER NOT NULL CHECK (correct_answers >= 0),
    score_percentage    DOUBLE PRECISION NOT NULL CHECK (score_percentage >= 0 AND score_percentage <= 100),
    question_results    JSONB NOT NULL DEFAULT '[]'::jsonb,
    summary_feedback    TEXT,
    submitted_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_student ON quiz_attempts (student_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_system ON quiz_attempts (student_id, body_system);

CREATE TABLE IF NOT EXISTS student_progress (
    id                  SERIAL PRIMARY KEY,
    student_id          VARCHAR(100) NOT NULL,
    body_system         VARCHAR(100) NOT NULL,
    topic               VARCHAR(180) NOT NULL,
    attempts_count      INTEGER NOT NULL DEFAULT 0,
    total_questions     INTEGER NOT NULL DEFAULT 0,
    correct_answers     INTEGER NOT NULL DEFAULT 0,
    average_score       DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    best_score          DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    mastery_level       VARCHAR(30) NOT NULL DEFAULT 'beginner', -- 'needs_revision', 'developing', 'proficient', 'mastered'
    is_weak_area        BOOLEAN NOT NULL DEFAULT FALSE,
    last_studied_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_student_system_topic UNIQUE (student_id, body_system, topic)
);

CREATE INDEX IF NOT EXISTS idx_student_progress_student ON student_progress (student_id);
CREATE INDEX IF NOT EXISTS idx_student_progress_weak ON student_progress (student_id, is_weak_area);

CREATE TABLE IF NOT EXISTS learning_recommendations (
    id                      SERIAL PRIMARY KEY,
    student_id              VARCHAR(100) NOT NULL,
    body_system             VARCHAR(100) NOT NULL,
    topic                   VARCHAR(180) NOT NULL,
    structure_id            VARCHAR(100) REFERENCES anatomy_structures(structure_id) ON DELETE SET NULL,
    priority                VARCHAR(20)  NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
    reason                  TEXT NOT NULL,
    suggested_action        TEXT NOT NULL,
    source_engine           VARCHAR(30)  NOT NULL DEFAULT 'rule_based', -- 'rule_based' or 'rule_based+gemini'
    is_dismissed            BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recommendations_student ON learning_recommendations (student_id, is_dismissed);

COMMENT ON TABLE anatomy_structures IS 'Shared 3D viewer structure_id registry coordinated with Anatomy360 3D team.';
COMMENT ON TABLE anatomy_knowledge_references IS 'Verified RAG reference records used to ground AI answers and prevent hallucination.';
