-- Anatomy360 Learning & Quiz Tables — Supabase SQL Setup (RLS + service_role grants)
-- Run this in: Supabase Dashboard -> SQL Editor (project qtujpapwwjrpxpbzlxnq)
-- Prerequisite: public.anatomy_structures already created via supabase_schema.sql.

CREATE TABLE IF NOT EXISTS public.student_learning_records (
    id                  SERIAL PRIMARY KEY,
    student_id          VARCHAR(100) NOT NULL,
    body_system         VARCHAR(100) NOT NULL,
    topic               VARCHAR(180) NOT NULL,
    structure_id        VARCHAR(100) REFERENCES public.anatomy_structures(structure_id) ON DELETE SET NULL,
    activity_type       VARCHAR(50)  NOT NULL,
    status              VARCHAR(30)  NOT NULL DEFAULT 'completed',
    score_percentage    DOUBLE PRECISION,
    details             JSONB NOT NULL DEFAULT '{}'::jsonb,
    recorded_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_supa_learning_student ON public.student_learning_records (student_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS public.quiz_questions (
    question_id         VARCHAR(100) PRIMARY KEY,
    quiz_session_id     VARCHAR(100) NOT NULL,
    structure_id        VARCHAR(100) REFERENCES public.anatomy_structures(structure_id) ON DELETE SET NULL,
    body_system         VARCHAR(100) NOT NULL,
    topic               VARCHAR(180) NOT NULL,
    question_type       VARCHAR(40)  NOT NULL,
    difficulty          VARCHAR(20)  NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
    question_text       TEXT NOT NULL,
    options             JSONB NOT NULL DEFAULT '[]'::jsonb,
    correct_answer      TEXT NOT NULL,
    explanation         TEXT NOT NULL,
    source_reference    VARCHAR(255),
    generated_by        VARCHAR(30)  NOT NULL DEFAULT 'rag_fallback',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_supa_quiz_q_session ON public.quiz_questions (quiz_session_id);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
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
CREATE INDEX IF NOT EXISTS idx_supa_quiz_att_student ON public.quiz_attempts (student_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS public.student_progress (
    id                  SERIAL PRIMARY KEY,
    student_id          VARCHAR(100) NOT NULL,
    body_system         VARCHAR(100) NOT NULL,
    topic               VARCHAR(180) NOT NULL,
    attempts_count      INTEGER NOT NULL DEFAULT 0,
    total_questions     INTEGER NOT NULL DEFAULT 0,
    correct_answers     INTEGER NOT NULL DEFAULT 0,
    average_score       DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    best_score          DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    mastery_level       VARCHAR(30) NOT NULL DEFAULT 'developing',
    is_weak_area        BOOLEAN NOT NULL DEFAULT FALSE,
    last_studied_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_supa_student_system_topic UNIQUE (student_id, body_system, topic)
);
CREATE INDEX IF NOT EXISTS idx_supa_progress_student ON public.student_progress (student_id);

CREATE TABLE IF NOT EXISTS public.learning_recommendations (
    id                      SERIAL PRIMARY KEY,
    student_id              VARCHAR(100) NOT NULL,
    body_system             VARCHAR(100) NOT NULL,
    topic                   VARCHAR(180) NOT NULL,
    structure_id            VARCHAR(100) REFERENCES public.anatomy_structures(structure_id) ON DELETE SET NULL,
    priority                VARCHAR(20)  NOT NULL CHECK (priority IN ('high', 'medium', 'low')),
    reason                  TEXT NOT NULL,
    suggested_action        TEXT NOT NULL,
    source_engine           VARCHAR(30)  NOT NULL DEFAULT 'rule_based',
    is_dismissed            BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_supa_recs_student ON public.learning_recommendations (student_id, is_dismissed);

-- Enable RLS on every table (writes/reads performed by backend secret key until user auth is wired)
ALTER TABLE public.student_learning_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_recommendations ENABLE ROW LEVEL SECURITY;

-- Explicit grants for backend service_role
GRANT ALL ON TABLE public.student_learning_records TO service_role;
GRANT ALL ON TABLE public.quiz_questions TO service_role;
GRANT ALL ON TABLE public.quiz_attempts TO service_role;
GRANT ALL ON TABLE public.student_progress TO service_role;
GRANT ALL ON TABLE public.learning_recommendations TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

NOTIFY pgrst, 'reload schema';
