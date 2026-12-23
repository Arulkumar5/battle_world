# Anatomy360 AI & Learning Module — API Documentation

Base URL (local dev): `http://localhost:8000`  
Interactive Swagger UI: `http://localhost:8000/docs`

All endpoints return consistent JSON envelopes. Validation errors return HTTP `422` with:
```json
{
  "error": "validation_error",
  "message": "Invalid or missing request parameters.",
  "details": [{ "field": "body.message", "message": "Value error, message must not be empty or whitespace only" }]
}
```

---

## 1. `POST /api/ai/chat`

**Request:**
```json
{
  "message": "What is the biceps brachii?",
  "student_id": "student_01",
  "difficulty_level": "beginner",
  "history": [],
  "active_structure_id": null
}
```

**Response (`200 OK`):**
```json
{
  "answer": "**Biceps Brachii** (*Musculus biceps brachii*)\n- **Location:** Anterior compartment of the upper arm...\n- **Origin:** Short head: tip of the coracoid process...\n- **Insertion:** Radial tuberosity...\n- **Main Functions / Action:** Supinates the forearm...\n- **Nerve Supply (Innervation):** Musculocutaneous nerve (C5-C6)...",
  "identified_structure": {
    "structure_id": "muscle_biceps_brachii",
    "name": "Biceps Brachii",
    "scientific_name": "Musculus biceps brachii",
    "common_names": ["biceps", "bicep", "front arm muscle", "two-headed arm muscle"],
    "category": "Muscle",
    "system": "Muscular System",
    "region": "Upper Limb - Anterior Arm",
    "mesh_key": "SM_Muscle_BicepsBrachii"
  },
  "structure_id": "muscle_biceps_brachii",
  "related_structures": [
    { "structure_id": "muscle_triceps_brachii", "name": "Triceps Brachii", "category": "Muscle", "system": "Muscular System" }
  ],
  "viewer_action": {
    "action": "highlight",
    "structure_id": "muscle_biceps_brachii",
    "name": "Biceps Brachii",
    "category": "Muscle",
    "system": "Muscular System",
    "mesh_key": "SM_Muscle_BicepsBrachii",
    "related_ids": ["muscle_triceps_brachii", "bone_scapula", "bone_humerus", "bone_radius", "nerve_musculocutaneous", "vessel_brachial_artery"]
  },
  "verified_confidence": "high",
  "is_verified_grounding": true,
  "ai_mode": "gemini",
  "sources": [
    {
      "title": "OpenStax Anatomy and Physiology 2e — Section 11.5 Muscles of the Pectoral Girdle and Upper Limbs",
      "url": "https://openstax.org/books/anatomy-and-physiology-2e/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs",
      "license": "CC BY 4.0"
    }
  ],
  "follow_up_suggestions": [
    "What is the nerve supply of the Biceps Brachii?",
    "Which bones does the Biceps Brachii attach to?",
    "Give me a beginner quiz on the Muscular System."
  ],
  "disclaimer": "Educational information only. This content is not professional medical advice, diagnosis, or treatment.",
  "model_used": "gemini-2.5-flash"
}
```

---

## 2. `POST /api/ai/explain`

**Request:**
```json
{
  "structure_or_query": "muscle_biceps_brachii",
  "detail_level": "detailed",
  "student_id": "student_01"
}
```

**Response (`200 OK`):**
```json
{
  "structure_id": "muscle_biceps_brachii",
  "name": "Biceps Brachii",
  "scientific_name": "Musculus biceps brachii",
  "category": "Muscle",
  "system": "Muscular System",
  "region": "Upper Limb - Anterior Arm",
  "summary": "The biceps brachii is a large, two-headed fusiform muscle on the anterior compartment of the upper arm...",
  "location": "Anterior compartment of the upper arm...",
  "origin": "Short head: tip of the coracoid process of the scapula...",
  "insertion": "Radial tuberosity of the radius...",
  "action": "Supinates the forearm...",
  "innervation": "Musculocutaneous nerve (C5-C6)...",
  "blood_supply": "Muscular branches of the brachial artery.",
  "key_facts": ["..."],
  "clinical_note": "...",
  "related_structures": [],
  "viewer_action": { "action": "focus", "structure_id": "muscle_biceps_brachii", "mesh_key": "SM_Muscle_BicepsBrachii" },
  "is_verified_grounding": true,
  "ai_mode": "rag_fallback",
  "sources": [],
  "disclaimer": "Educational information only..."
}
```

---

## 3. `POST /api/ai/search`

**Request:**
```json
{
  "query": "collarbone",
  "system": null,
  "category": null,
  "limit": 5
}
```

**Response (`200 OK`):**
```json
{
  "query": "collarbone",
  "total_results": 1,
  "results": [
    {
      "structure_id": "bone_clavicle",
      "name": "Clavicle",
      "scientific_name": "Clavicula",
      "category": "Bone",
      "system": "Skeletal System",
      "region": "Upper Limb - Pectoral Girdle",
      "mesh_key": "SM_Bone_Clavicle",
      "common_names": ["collarbone", "collar bone"],
      "summary": "The clavicle (collarbone) is an S-shaped long bone...",
      "match_score": 1.0,
      "match_reason": "exact_alias",
      "related_structures": [
        { "structure_id": "bone_scapula", "name": "Scapula", "category": "Bone", "system": "Skeletal System" }
      ],
      "sources": []
    }
  ],
  "viewer_action": {
    "action": "highlight",
    "structure_id": "bone_clavicle",
    "name": "Clavicle",
    "category": "Bone",
    "system": "Skeletal System",
    "mesh_key": "SM_Bone_Clavicle",
    "related_ids": ["bone_scapula", "muscle_deltoid", "muscle_pectoralis_major"]
  },
  "suggestion": null
}
```

---

## 4. `POST /api/ai/generate-quiz`

**Request:**
```json
{
  "body_system": "Muscular System",
  "topic": "Upper Limb Muscles",
  "difficulty": "intermediate",
  "question_type": "mixed",
  "num_questions": 3,
  "student_id": "student_01"
}
```

**Response (`200 OK`):**
```json
{
  "quiz_session_id": "quiz_a1b2c3d4e5f6",
  "body_system": "Muscular System",
  "topic": "Upper Limb Muscles",
  "difficulty": "intermediate",
  "question_type": "mixed",
  "total_questions": 3,
  "ai_mode": "rag_fallback",
  "questions": [
    {
      "question_id": "quiz_a1b2c3d4e5f6_q1",
      "structure_id": "muscle_biceps_brachii",
      "body_system": "Muscular System",
      "topic": "Upper Limb Muscles",
      "question_type": "mcq",
      "difficulty": "intermediate",
      "question_text": "What is the primary origin of the Biceps Brachii?",
      "options": ["...", "...", "...", "..."],
      "source_reference": "OpenStax Anatomy and Physiology 2e — Section 11.5...",
      "viewer_action": { "action": "highlight", "structure_id": "muscle_biceps_brachii" }
    }
  ],
  "disclaimer": "Educational information only..."
}
```

---

## 5. `POST /api/ai/evaluate-quiz`

**Request:**
```json
{
  "quiz_session_id": "quiz_a1b2c3d4e5f6",
  "student_id": "student_01",
  "save_result": true,
  "answers": [
    { "question_id": "quiz_a1b2c3d4e5f6_q1", "user_answer": "Short head: tip of the coracoid process..." }
  ]
}
```

**Response (`200 OK`):**
```json
{
  "attempt_id": "att_123456abcdef",
  "quiz_session_id": "quiz_a1b2c3d4e5f6",
  "student_id": "student_01",
  "body_system": "Muscular System",
  "topic": "Upper Limb Muscles",
  "difficulty": "intermediate",
  "total_questions": 3,
  "correct_answers": 2,
  "score_percentage": 66.67,
  "performance_band": "developing",
  "summary_feedback": "Solid effort: 2/3 (66.67%). Revisit the highlighted structures in the 3D viewer and try again.",
  "results": [
    {
      "question_id": "quiz_a1b2c3d4e5f6_q1",
      "structure_id": "muscle_biceps_brachii",
      "question_text": "...",
      "question_type": "mcq",
      "user_answer": "...",
      "correct_answer": "...",
      "is_correct": true,
      "explanation": "Verified fact: ...",
      "source_reference": "OpenStax...",
      "viewer_action": { "action": "highlight", "structure_id": "muscle_biceps_brachii" }
    }
  ],
  "saved_to_progress": true
}
```

---

## 6. `GET /api/learning/progress?student_id=student_01`

**Response (`200 OK`):**
```json
{
  "student_id": "student_01",
  "total_quizzes": 2,
  "overall_average_score": 70.0,
  "total_questions_answered": 10,
  "completed_topics": ["Muscular System: Upper Limb Muscles", "Skeletal System: Lower Limb Bones"],
  "weak_areas": [{ "body_system": "Muscular System", "topic": "Upper Limb Muscles", "average_score": 40.0, "mastery_level": "needs_revision", "is_weak_area": true }],
  "strong_areas": [{ "body_system": "Skeletal System", "topic": "Lower Limb Bones", "average_score": 100.0, "mastery_level": "mastered", "is_weak_area": false }],
  "by_system": { "Muscular System": { "attempts": 1, "total_questions": 5, "average_score": 40.0 } },
  "topic_progress": [],
  "recent_history": [],
  "summary_text": "You have completed 2 quiz(zes) with an overall average of 70.0%. Priority areas to revise next: Upper Limb Muscles."
}
```

---

## 7. `GET /api/learning/recommendations?student_id=student_01&include_ai_tips=true`

**Response (`200 OK`):**
```json
{
  "student_id": "student_01",
  "total_recommendations": 6,
  "engine_mode": "rule_based",
  "recommendations": [
    {
      "body_system": "Muscular System",
      "topic": "Upper Limb Muscles",
      "structure_id": "muscle_biceps_brachii",
      "priority": "high",
      "reason": "Your average score is 40.0% (needs revision).",
      "suggested_action": "Open Upper Limb Muscles in the 3D viewer, ask the AI assistant for key relationships, and complete a targeted 5-question quiz.",
      "source_engine": "rule_based",
      "viewer_action": { "action": "highlight", "structure_id": "muscle_biceps_brachii" }
    }
  ],
  "study_plan_summary": "Recommended next steps: focus on Upper Limb Muscles (high)..."
}
```

---

## 8. `POST /api/learning/save-result`

**Request:**
```json
{
  "student_id": "student_01",
  "body_system": "Muscular System",
  "topic": "Upper Limb Muscles",
  "difficulty": "beginner",
  "total_questions": 5,
  "correct_answers": 2,
  "structure_id": "muscle_biceps_brachii"
}
```

**Response (`200 OK`):**
```json
{
  "attempt_id": "att_987654fedcba",
  "student_id": "student_01",
  "body_system": "Muscular System",
  "topic": "Upper Limb Muscles",
  "score_percentage": 40.0,
  "mastery_level": "needs_revision",
  "is_weak_area": true,
  "recommendations_generated": 1,
  "message": "Quiz result saved and learning progress updated."
}
```

---

## 9. Integration Helper Endpoints
- `GET /api/health` — Returns service status, DB connectivity & dialect, Gemini configuration status, registry count, and RAG count.
- `GET /api/structures?system=&category=` — Lists all shared canonical 3D `structure_id` mappings.
- `GET /api/structures/{structure_id}` — Fetches a single canonical structure record (`404` if unregistered).
