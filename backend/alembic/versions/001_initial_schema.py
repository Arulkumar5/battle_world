"""Initial Anatomy360 AI & Learning Module schema.

Revision ID: 001_initial_schema
Revises:
Create Date: 2026-12-23
"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "anatomy_structures",
        sa.Column("structure_id", sa.String(length=100), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("scientific_name", sa.String(length=180), nullable=False),
        sa.Column("common_names", sa.JSON(), nullable=False),
        sa.Column("category", sa.String(length=60), nullable=False),
        sa.Column("body_system", sa.String(length=100), nullable=False),
        sa.Column("region", sa.String(length=150), nullable=False),
        sa.Column("mesh_key", sa.String(length=150), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("structure_id"),
    )
    op.create_index("ix_anatomy_structures_category", "anatomy_structures", ["category"])
    op.create_index("ix_anatomy_structures_body_system", "anatomy_structures", ["body_system"])

    op.create_table(
        "anatomy_knowledge_references",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("structure_id", sa.String(length=100), nullable=False),
        sa.Column("title", sa.String(length=180), nullable=False),
        sa.Column("body_system", sa.String(length=100), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("location", sa.Text(), nullable=False),
        sa.Column("origin", sa.Text(), nullable=True),
        sa.Column("insertion", sa.Text(), nullable=True),
        sa.Column("action", sa.Text(), nullable=True),
        sa.Column("innervation", sa.Text(), nullable=True),
        sa.Column("blood_supply", sa.Text(), nullable=True),
        sa.Column("key_facts", sa.JSON(), nullable=False),
        sa.Column("clinical_note", sa.Text(), nullable=True),
        sa.Column("related_structure_ids", sa.JSON(), nullable=False),
        sa.Column("reference_sources", sa.JSON(), nullable=False),
        sa.Column("is_verified", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["structure_id"], ["anatomy_structures.structure_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("structure_id"),
    )
    op.create_index("ix_anatomy_knowledge_references_body_system", "anatomy_knowledge_references", ["body_system"])

    op.create_table(
        "student_learning_records",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("student_id", sa.String(length=100), nullable=False),
        sa.Column("body_system", sa.String(length=100), nullable=False),
        sa.Column("topic", sa.String(length=180), nullable=False),
        sa.Column("structure_id", sa.String(length=100), nullable=True),
        sa.Column("activity_type", sa.String(length=50), nullable=False),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("score_percentage", sa.Float(), nullable=True),
        sa.Column("details", sa.JSON(), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["structure_id"], ["anatomy_structures.structure_id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_student_learning_records_student_id", "student_learning_records", ["student_id"])
    op.create_index("ix_student_learning_records_body_system", "student_learning_records", ["body_system"])

    op.create_table(
        "quiz_questions",
        sa.Column("question_id", sa.String(length=100), nullable=False),
        sa.Column("quiz_session_id", sa.String(length=100), nullable=False),
        sa.Column("structure_id", sa.String(length=100), nullable=True),
        sa.Column("body_system", sa.String(length=100), nullable=False),
        sa.Column("topic", sa.String(length=180), nullable=False),
        sa.Column("question_type", sa.String(length=40), nullable=False),
        sa.Column("difficulty", sa.String(length=20), nullable=False),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("options", sa.JSON(), nullable=False),
        sa.Column("correct_answer", sa.Text(), nullable=False),
        sa.Column("explanation", sa.Text(), nullable=False),
        sa.Column("source_reference", sa.String(length=255), nullable=True),
        sa.Column("generated_by", sa.String(length=30), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("difficulty IN ('beginner', 'intermediate', 'advanced')", name="ck_quiz_questions_difficulty"),
        sa.ForeignKeyConstraint(["structure_id"], ["anatomy_structures.structure_id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("question_id"),
    )
    op.create_index("ix_quiz_questions_quiz_session_id", "quiz_questions", ["quiz_session_id"])
    op.create_index("ix_quiz_questions_body_system", "quiz_questions", ["body_system"])

    op.create_table(
        "quiz_attempts",
        sa.Column("attempt_id", sa.String(length=100), nullable=False),
        sa.Column("quiz_session_id", sa.String(length=100), nullable=False),
        sa.Column("student_id", sa.String(length=100), nullable=False),
        sa.Column("body_system", sa.String(length=100), nullable=False),
        sa.Column("topic", sa.String(length=180), nullable=False),
        sa.Column("difficulty", sa.String(length=20), nullable=False),
        sa.Column("total_questions", sa.Integer(), nullable=False),
        sa.Column("correct_answers", sa.Integer(), nullable=False),
        sa.Column("score_percentage", sa.Float(), nullable=False),
        sa.Column("question_results", sa.JSON(), nullable=False),
        sa.Column("summary_feedback", sa.Text(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("total_questions > 0", name="ck_quiz_attempts_total_positive"),
        sa.CheckConstraint("correct_answers >= 0", name="ck_quiz_attempts_correct_nonneg"),
        sa.CheckConstraint("score_percentage >= 0 AND score_percentage <= 100", name="ck_quiz_attempts_score_range"),
        sa.PrimaryKeyConstraint("attempt_id"),
    )
    op.create_index("ix_quiz_attempts_student_id", "quiz_attempts", ["student_id"])
    op.create_index("ix_quiz_attempts_body_system", "quiz_attempts", ["body_system"])

    op.create_table(
        "student_progress",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("student_id", sa.String(length=100), nullable=False),
        sa.Column("body_system", sa.String(length=100), nullable=False),
        sa.Column("topic", sa.String(length=180), nullable=False),
        sa.Column("attempts_count", sa.Integer(), nullable=False),
        sa.Column("total_questions", sa.Integer(), nullable=False),
        sa.Column("correct_answers", sa.Integer(), nullable=False),
        sa.Column("average_score", sa.Float(), nullable=False),
        sa.Column("best_score", sa.Float(), nullable=False),
        sa.Column("mastery_level", sa.String(length=30), nullable=False),
        sa.Column("is_weak_area", sa.Boolean(), nullable=False),
        sa.Column("last_studied_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("student_id", "body_system", "topic", name="uq_student_system_topic"),
    )
    op.create_index("ix_student_progress_student_id", "student_progress", ["student_id"])
    op.create_index("ix_student_progress_is_weak_area", "student_progress", ["is_weak_area"])

    op.create_table(
        "learning_recommendations",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("student_id", sa.String(length=100), nullable=False),
        sa.Column("body_system", sa.String(length=100), nullable=False),
        sa.Column("topic", sa.String(length=180), nullable=False),
        sa.Column("structure_id", sa.String(length=100), nullable=True),
        sa.Column("priority", sa.String(length=20), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("suggested_action", sa.Text(), nullable=False),
        sa.Column("source_engine", sa.String(length=30), nullable=False),
        sa.Column("is_dismissed", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("priority IN ('high', 'medium', 'low')", name="ck_recommendations_priority"),
        sa.ForeignKeyConstraint(["structure_id"], ["anatomy_structures.structure_id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_learning_recommendations_student_id", "learning_recommendations", ["student_id"])


def downgrade() -> None:
    op.drop_table("learning_recommendations")
    op.drop_table("student_progress")
    op.drop_table("quiz_attempts")
    op.drop_table("quiz_questions")
    op.drop_table("student_learning_records")
    op.drop_table("anatomy_knowledge_references")
    op.drop_table("anatomy_structures")
