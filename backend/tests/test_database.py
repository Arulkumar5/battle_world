"""Tests for database schema integrity, seeding idempotency, and PostgreSQL DDL parity."""

from pathlib import Path
from app.models import AnatomyKnowledgeReference, AnatomyStructure
from scripts.seed_db import seed_database


def test_seed_database_is_idempotent(test_db_session):
    initial_structs = test_db_session.query(AnatomyStructure).count()
    initial_docs = test_db_session.query(AnatomyKnowledgeReference).count()
    assert initial_structs >= 30
    assert initial_docs == initial_structs

    counts = seed_database(test_db_session)
    assert counts["structures"] == initial_structs
    assert test_db_session.query(AnatomyStructure).count() == initial_structs
    assert test_db_session.query(AnatomyKnowledgeReference).count() == initial_docs


def test_postgresql_schema_sql_contains_all_required_tables():
    schema_path = Path(__file__).resolve().parent.parent / "sql" / "schema.sql"
    ddl = schema_path.read_text(encoding="utf-8")
    required_tables = [
        "anatomy_structures",
        "anatomy_knowledge_references",
        "student_learning_records",
        "quiz_questions",
        "quiz_attempts",
        "student_progress",
        "learning_recommendations",
    ]
    for tbl in required_tables:
        assert f"CREATE TABLE IF NOT EXISTS {tbl}" in ddl
