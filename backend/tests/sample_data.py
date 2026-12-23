"""Reusable sample test data for Anatomy360 AI & Learning automated tests."""

SAMPLE_CHAT_QUESTIONS = [
    ("What is the biceps brachii?", "muscle_biceps_brachii"),
    ("Tell me about the collarbone", "bone_clavicle"),
    ("Where is the heart located?", "organ_heart"),
    ("What does the diaphragm do?", "muscle_diaphragm"),
    ("Explain the sciatic nerve", "nerve_sciatic"),
]

SAMPLE_SYNONYM_SEARCHES = [
    ("biceps", "muscle_biceps_brachii"),
    ("front arm muscle", "muscle_biceps_brachii"),
    ("Musculus biceps brachii", "muscle_biceps_brachii"),
    ("shoulder blade", "bone_scapula"),
    ("thigh bone", "bone_femur"),
    ("shinbone", "bone_tibia"),
    ("windpipe", "organ_trachea"),
    ("calf muscle", "muscle_gastrocnemius"),
    ("six pack", "muscle_rectus_abdominis"),
    ("little brain", "organ_cerebellum"),
]

SAMPLE_TYPO_SEARCHES = [
    ("biseps", "muscle_biceps_brachii"),
    ("femure", "bone_femur"),
    ("deltoyd", "muscle_deltoid"),
    ("humerous", "bone_humerus"),
    ("stomac", "organ_stomach"),
]

SAMPLE_GEMINI_QUIZ_PAYLOAD = {
    "questions": [
        {
            "structure_id": "muscle_biceps_brachii",
            "question_type": "mcq",
            "question_text": "Which nerve innervates the biceps brachii?",
            "options": [
                "Musculocutaneous nerve",
                "Radial nerve",
                "Sciatic nerve",
                "Phrenic nerve",
            ],
            "correct_answer": "Musculocutaneous nerve",
            "explanation": "The musculocutaneous nerve (C5-C6) supplies the anterior compartment of the arm.",
            "source_reference": "OpenStax Anatomy and Physiology 2e — Section 11.5",
        },
        {
            "structure_id": "muscle_biceps_brachii",
            "question_type": "true_false",
            "question_text": "True or False: The biceps brachii inserts onto the radial tuberosity.",
            "options": ["True", "False"],
            "correct_answer": "True",
            "explanation": "Its tendon attaches to the radial tuberosity and bicipital aponeurosis.",
            "source_reference": "OpenStax Anatomy and Physiology 2e — Section 11.5",
        },
    ]
}

SAMPLE_STUDENT_RESULTS = [
    {
        "student_id": "student_test_001",
        "body_system": "Muscular System",
        "topic": "Upper Limb Muscles",
        "difficulty": "beginner",
        "total_questions": 5,
        "correct_answers": 2,
    },
    {
        "student_id": "student_test_001",
        "body_system": "Skeletal System",
        "topic": "Lower Limb Bones",
        "difficulty": "beginner",
        "total_questions": 5,
        "correct_answers": 5,
    },
]
