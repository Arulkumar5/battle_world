# Anatomy360 — AI & Learning Module (Member 4)

Independent, production-structured AI, RAG, Quiz, Smart Search, and Personalized Learning module for **Anatomy360 – Interactive 3D Human Anatomy Learning Platform**.

## Features Included

1. **Module A – AI Anatomy Assistant (`POST /api/ai/chat`, `POST /api/ai/explain`)**
   - Grounded in verified educational anatomy references (OpenStax *Anatomy & Physiology 2e* CC BY 4.0, NIH MedlinePlus, *Gray's Anatomy* 20th ed.).
   - Returns structured Origin, Insertion, Action, Innervation, Location, Blood Supply, Key Facts, and Related Structures for muscles and organs.
   - Multi-turn follow-up awareness (e.g., asking *"What is its nerve supply?"* resolves to the previously discussed or currently selected 3D structure).
   - Powered by the official `google-genai` SDK with honest `rag_fallback` mode when `GEMINI_API_KEY` is unset or rate-limited (`429`).
2. **Module B – AI-Powered Quiz Generator (`POST /api/ai/generate-quiz`, `POST /api/ai/evaluate-quiz`)**
   - Generates `mcq`, `true_false`, `identification`, and `mixed` quizzes across `beginner`, `intermediate`, and `advanced` difficulties.
   - Strict structured JSON validation; never leaks `correct_answer` before submission.
   - Grades answers, provides verified explanations, and persists attempts/progress to PostgreSQL.
3. **Module C – Smart Anatomy Search (`POST /api/ai/search`)**
   - Hybrid search: exact aliases, synonyms (`collarbone` → `bone_clavicle`, `front arm muscle` → `muscle_biceps_brachii`), scientific names, fuzzy typo tolerance (`biseps`, `femure`, `humerous`), and word/char n-gram TF-IDF.
   - Always emits canonical `structure_id` values from the shared 3D registry.
4. **Module D – Personalized Learning (`GET /api/learning/progress`, `GET /api/learning/recommendations`, `POST /api/learning/save-result`)**
   - Stores quiz attempts, tracks topic mastery (`needs_revision`, `developing`, `proficient`, `mastered`), flags weak areas, and generates rule-based revision plans with optional Gemini coaching.
5. **Module E – 3D Viewer Integration (`GET /api/structures`, `viewer_action`)**
   - Every chat, explain, search, quiz, and recommendation response carries a consistent `viewer_action` JSON event for Member 1–3's 3D anatomy viewer.
6. **Embeddable React UI (`frontend/src/components/`)**
   - Clean modular components: `AnatomyChatbot`, `AnatomySearch`, `QuizGenerator`, `LearningDashboard`, `StructureBridgePanel`.

## Quick Start

### 1. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your credentials (never commit `.env`):

```powershell
Copy-Item .env.example .env
```

Key variables:
- `GEMINI_API_KEY` — Google AI Studio key for live Gemini synthesis. If left empty, the service runs transparently in `rag_fallback` mode using verified local RAG references.
- `DATABASE_URL` — PostgreSQL connection string (e.g., `postgresql+psycopg2://postgres:postgres@localhost:5432/anatomy360`).

### 2. Start PostgreSQL (Optional Docker Compose)

If you want a pre-configured PostgreSQL 17 instance with the schema pre-loaded:

```powershell
docker compose up -d postgres
```

Or apply `backend/sql/schema.sql` / Alembic migrations to your existing PostgreSQL server:

```powershell
Set-Location backend
alembic upgrade head
python scripts/seed_db.py
```

### 3. Install & Run FastAPI Backend

```powershell
pip install -r backend/requirements.txt
Set-Location backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Interactive OpenAPI docs: `http://localhost:8000/docs`

### 4. Install & Run React UI Module

```powershell
Set-Location frontend
npm install
npm run dev
```

Frontend demo shell runs at `http://localhost:5173` (proxying `/api` to `http://127.0.0.1:8000`).

### 5. Run Automated Tests

```powershell
pytest -v
```

## Integrating Into the Main Anatomy360 App

### Backend
- Mount this FastAPI service behind your API gateway (e.g., `/api/ai/*`, `/api/learning/*`, `/api/structures`), or import the routers (`app.api.ai`, `app.api.learning`, `app.api.health`).
- Set `CORS_ORIGINS` to include the main frontend origin.

### Frontend React Components
Import directly from `frontend/src/components/index.js`:

```jsx
import { AnatomyChatbot, AnatomySearch, QuizGenerator, LearningDashboard } from "./anatomy360-ai/frontend/src/components";

<AnatomyChatbot
  studentId={currentUser.id}
  activeStructureId={selectedMeshStructureId}
  onSelectStructure={(viewerAction) => threeDViewer.highlight(viewerAction.structure_id)}
/>
```

## Git Branch Workflow

All Member 4 development is kept cleanly on branch `feature/ai-learning-module`.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, RAG pipeline, and module boundaries.
- [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) — Full request/response examples for all endpoints.
- [docs/STRUCTURE_ID_CONTRACT.md](docs/STRUCTURE_ID_CONTRACT.md) — Shared 3D `structure_id` coordination contract.

## Educational Disclaimer

Anatomy360 AI provides educational information derived from verified anatomy references (OpenStax *Anatomy & Physiology 2e* CC BY 4.0, NIH MedlinePlus, *Gray's Anatomy* 20th ed.) and does **not** replace professional medical advice, diagnosis, or treatment.
