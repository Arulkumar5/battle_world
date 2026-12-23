# Anatomy360 AI & Learning Module — Architecture

## Overview

The Member 4 module is engineered as a standalone, loosely coupled service (FastAPI + PostgreSQL + RAG + Gemini API + embeddable React components) so it can be developed, tested, and deployed independently before integrating with the rest of Anatomy360.

## Core Data Flow

```mermaid
flowchart TD
    UI["React UI / Main Anatomy360 App"] -->|"REST JSON (/api/*)"| API["FastAPI Routers"]
    API --> Search["SmartSearchService"]
    API --> Chat["AnatomyChatService"]
    API --> Quiz["QuizService"]
    API --> Learn["LearningService"]

    Search --> RAG["AnatomyRAGService (TF-IDF + Synonyms + Fuzzy)"]
    Chat --> RAG
    Quiz --> RAG
    RAG --> Reg["StructureRegistryService (structure_registry.json)"]

    Chat --> Gemini["GeminiService (google-genai SDK)"]
    Quiz --> Gemini
    Learn --> Gemini

    Quiz --> DB[("PostgreSQL / SQLAlchemy 2.0")]
    Learn --> DB
    API --> Reg
```

## RAG Retrieval Pipeline

1. **Query Normalization & Synonym Expansion**: Maps lay/common terms (`collarbone`, `front arm muscle`, `windpipe`) to canonical anatomical names.
2. **Exact Alias Lookup**: Direct hit against the shared 3D `structure_registry.json`.
3. **Fuzzy Name Matching**: Handles student typos (`biseps`, `femure`, `deltoyd`) via `difflib.SequenceMatcher`.
4. **Hybrid TF-IDF Cosine Similarity**: Combines word n-grams `(1, 2)` and character n-grams `(3, 5)` over enriched document blobs (scientific names, O/I/A/I, location, key facts).
5. **Honest Grounding Gate**: Queries below the confidence threshold return `ai_mode: "no_match_fallback"` with `is_verified_grounding: false` rather than fabricating facts.

## Gemini API Safety & Resilience

- API key read strictly from `GEMINI_API_KEY` environment variable (never returned in API responses or bundled in frontend).
- Exponential backoff retry on transient `5xx` errors and `429` rate limits.
- Strict JSON parsing and schema validation for AI-generated quizzes.
- Graceful degradation to `rag_fallback` when `GEMINI_API_KEY` is missing or upstream fails — explicitly labeled in `ai_mode`.

## Database Schema

Defined identically in `backend/sql/schema.sql`, `backend/alembic/versions/001_initial_schema.py`, and `backend/app/models.py`:
- `anatomy_structures`
- `anatomy_knowledge_references`
- `student_learning_records`
- `quiz_questions`
- `quiz_attempts`
- `student_progress`
- `learning_recommendations`
