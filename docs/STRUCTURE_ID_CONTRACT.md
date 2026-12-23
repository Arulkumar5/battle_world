# Anatomy360 — Shared 3D `structure_id` Contract

## Purpose

To guarantee seamless integration between **Member 4 (AI & Learning)** and the **3D Anatomy Viewer Team (Members 1–3)**, `backend/data/structure_registry.json` acts as the authoritative mapping contract.

## Strict Rules
1. **No Invented IDs**: AI prompts, search responses, quizzes, and recommendations only emit `structure_id` values present in `structure_registry.json`.
2. **Automated Validation**: `backend/tests/test_search.py::test_registry_and_knowledge_ids_are_consistent` fails CI if any knowledge entry or `related_structure_ids` link references an unregistered ID.
3. **Database Sync**: `backend/scripts/seed_db.py` upserts the registry into the PostgreSQL `anatomy_structures` table with foreign-key enforcement.
4. **Viewer Action Contract**: Every interactive API response includes:
   ```json
   {
     "action": "highlight",
     "structure_id": "muscle_biceps_brachii",
     "name": "Biceps Brachii",
     "category": "Muscle",
     "system": "Muscular System",
     "mesh_key": "SM_Muscle_BicepsBrachii",
     "related_ids": ["muscle_triceps_brachii", "bone_scapula", "bone_humerus", "bone_radius"]
   }
   ```

## Adding a New 3D Structure
1. Coordinate the canonical `structure_id` and `mesh_key` with the 3D modeling team.
2. Add the entry to `backend/data/structure_registry.json`.
3. Add a verified educational reference entry with citations to `backend/data/anatomy_knowledge.json`.
4. Run `python backend/scripts/seed_db.py` and `pytest -v`.
