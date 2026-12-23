# ANATOMY 3D — Interactive 3D Human Anatomy Learning Platform

> *"Explore the Human Body. Understand Every Structure."*

A modern, dark-navy medical education SaaS frontend prototype built with **React**, **Vite**, **Three.js**, **React Three Fiber**, **Drei**, **React Router DOM**, **Lucide React**, and **Chart.js**.

## Key Features

- **Landing Page (`/`)**: Premium SaaS hero with a live, rotatable WebGL 3D human body preview, system filter chips, feature cards, learning benefits, and prototype login modal.
- **Student Dashboard (`/dashboard`)**: Progress KPIs, Chart.js quiz performance trend & system mastery doughnut chart, recently viewed structures, bookmarks, and recommended study lessons (persisted in `localStorage`).
- **Interactive 3D Anatomy Viewer (`/viewer`)**: Full-screen viewport with 6 body systems, camera presets (`Front`, `Back`, `Left`, `Right`, `Reset`), pan/zoom/rotate, click-to-select highlighting, floating 3D pin labels, auto-rotate, structure details panel, and drop-in **custom `.GLB/.GLTF` model upload**.
- **Layer-by-Layer Exploration (`/layers`)**: Live visibility toggles, opacity sliders, `Solo` isolation, and one-click `Reveal Deeper` peeling across 5 real mesh layers: Skin, Superficial Muscles, Deep Muscles, Bones, and Internal Organs.
- **Body Systems Explorer (`/systems`)**: 6 body system cards featuring live rotating 3D previews, major structures, core functions, and one-click jump into the 3D viewer.
- **Muscle Library (`/muscles`)**: 12 muscles (including Biceps Brachii, Triceps Brachii, Deltoid, Pectoralis Major, Trapezius, Rectus Abdominis, Gluteus Maximus, Quadriceps Femoris, and Gastrocnemius) with origin, insertion, action, innervation, region filters, and live highlighted 3D preview.
- **Interactive Anatomy Quiz (`/quiz`)**: Category-based multiple-choice quizzes (Muscle, Bone, Organ, Function matching) with explanations, live scoring, final review, and dashboard history integration.
- **Anatomy Search (`/search`)**: Instant search across muscles, bones, organs, nerves, vessels, and body systems with category chips and details modal.
- **AI Anatomy Assistant (`/assistant`)**: Conversational chat UI with suggested prompts and clearly labeled offline prototype responses (`src/services/aiService.js` ready to connect to Gemini via FastAPI).
- **Bookmarks (`/bookmarks`)**: Save, search, remove, and open structures directly in 3D (`localStorage`).
- **Study Mode (`/study`)**: Guided lessons across 4 learning tracks with completion tracking and 3D checkpoints.
- **Settings (`/settings`)**: Profile editor, 3D rendering quality toggles, backend integration status, and demo data reset.

## 3D Model Architecture

By default, ANATOMY 3D renders a **modular procedural 3D human body** (`src/components/three/HumanAnatomyModel.jsx`) constructed from separate, individually named Three.js meshes grouped by both **body system** and **anatomical layer** — so raycast selection, hover highlighting, 3D labels, heartbeat/breathing animations, and layer peeling genuinely work out of the box with zero external asset dependency.

### Integrating Licensed `.GLB/.GLTF` Models
- Drop any licensed model (e.g., Z-Anatomy or BodyParts3D) into `public/models/`.
- Or click **Load Custom .GLB/.GLTF** inside the **Explore 3D Anatomy** viewer toolbar to preview a local asset immediately.
- `src/components/three/GLBModelLoader.jsx` automatically normalizes scale, enumerates sub-meshes, and transparently warns when an imported file is a single merged mesh.

## Getting Started

> **Prerequisite:** Install [Node.js LTS](https://nodejs.org/) (v18+ or v20+) so `node` and `npm` are available.

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Backend Integration (FastAPI + PostgreSQL + Gemini)

This repository intentionally isolates frontend concerns. When the backend is ready, add a `.env` file:

```env
VITE_API_BASE_URL=http://localhost:8000
```

- `src/services/apiClient.js` defines the expected REST endpoints (`/api/structures`, `/api/muscles`, `/api/bookmarks`, `/api/quiz/results`, `/api/progress`, `/api/auth/login`).
- `src/services/aiService.js` automatically switches from sample prototype responses to `POST /api/ai/ask` when `VITE_API_BASE_URL` is set.
