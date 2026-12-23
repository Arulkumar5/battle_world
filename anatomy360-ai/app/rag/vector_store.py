"""Vector storage & similarity search backed by PostgreSQL + pgvector (primary) or SQLite (tests).

Uses strictly parameterized SQL queries — zero string interpolation of user inputs.
"""

from datetime import datetime, timezone
import json
import logging
from typing import Any
import uuid

import numpy as np

from app.database.connection import DatabaseManager
from app.models.schemas import RetrievedChunk
from app.rag.text_chunker import TextChunk

logger = logging.getLogger(__name__)


def _to_pgvector_literal(vec: list[float]) -> str:
    return "[" + ",".join(f"{float(v):.8f}" for v in vec) + "]"


def _utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class VectorStore:
    """Stores documents, chunks, 768-dim vectors, structures, and ingestion jobs."""

    def __init__(self, db: DatabaseManager | None = None):
        self.db = db or DatabaseManager()

    def seed_structures(self, structures: list[dict[str, Any]]) -> int:
        if not structures:
            return 0
        with self.db.connect() as conn:
            if self.db.is_postgres:
                with conn.cursor() as cur:
                    for s in structures:
                        cur.execute(
                            """
                            INSERT INTO anatomy_structures
                                (structure_id, name, scientific_name, category, body_system, synonyms, mesh_key)
                            VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s)
                            ON CONFLICT (structure_id) DO UPDATE SET
                                name = EXCLUDED.name,
                                scientific_name = EXCLUDED.scientific_name,
                                category = EXCLUDED.category,
                                body_system = EXCLUDED.body_system,
                                synonyms = EXCLUDED.synonyms,
                                mesh_key = EXCLUDED.mesh_key;
                            """,
                            (
                                s["structure_id"],
                                s["name"],
                                s.get("scientific_name", s["name"]),
                                s["category"],
                                s["body_system"],
                                json.dumps(s.get("synonyms", [])),
                                s.get("mesh_key"),
                            ),
                        )
            else:
                for s in structures:
                    conn.execute(
                        """
                        INSERT INTO anatomy_structures
                            (structure_id, name, scientific_name, category, body_system, synonyms, mesh_key)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(structure_id) DO UPDATE SET
                            name = excluded.name,
                            scientific_name = excluded.scientific_name,
                            category = excluded.category,
                            body_system = excluded.body_system,
                            synonyms = excluded.synonyms,
                            mesh_key = excluded.mesh_key;
                        """,
                        (
                            s["structure_id"],
                            s["name"],
                            s.get("scientific_name", s["name"]),
                            s["category"],
                            s["body_system"],
                            json.dumps(s.get("synonyms", [])),
                            s.get("mesh_key"),
                        ),
                    )
        return len(structures)

    def find_document_by_hash(self, content_hash: str) -> dict[str, Any] | None:
        with self.db.connect() as conn:
            if self.db.is_postgres:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT document_id, title, filename FROM anatomy_documents WHERE content_hash = %s;",
                        (content_hash,),
                    )
                    row = cur.fetchone()
                    if not row:
                        return None
                    return {"document_id": row[0], "title": row[1], "filename": row[2]}
            row = conn.execute(
                "SELECT document_id, title, filename FROM anatomy_documents WHERE content_hash = ?;",
                (content_hash,),
            ).fetchone()
            return dict(row) if row else None

    def create_ingestion_job(self, filename: str, embedding_model: str) -> str:
        job_id = f"job_{uuid.uuid4().hex[:12]}"
        with self.db.connect() as conn:
            if self.db.is_postgres:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO ingestion_jobs (job_id, filename, status, embedding_model)
                        VALUES (%s, %s, 'processing', %s);
                        """,
                        (job_id, filename, embedding_model),
                    )
            else:
                conn.execute(
                    """
                    INSERT INTO ingestion_jobs (job_id, filename, status, embedding_model)
                    VALUES (?, ?, 'processing', ?);
                    """,
                    (job_id, filename, embedding_model),
                )
        return job_id

    def complete_ingestion_job(
        self,
        job_id: str,
        status: str,
        document_id: str | None = None,
        pages_processed: int = 0,
        chunks_created: int = 0,
        error_message: str | None = None,
    ) -> None:
        now = _utcnow_iso()
        with self.db.connect() as conn:
            if self.db.is_postgres:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        UPDATE ingestion_jobs
                        SET status = %s, document_id = %s, pages_processed = %s,
                            chunks_created = %s, error_message = %s, completed_at = %s
                        WHERE job_id = %s;
                        """,
                        (status, document_id, pages_processed, chunks_created, error_message, now, job_id),
                    )
            else:
                conn.execute(
                    """
                    UPDATE ingestion_jobs
                    SET status = ?, document_id = ?, pages_processed = ?,
                        chunks_created = ?, error_message = ?, completed_at = ?
                    WHERE job_id = ?;
                    """,
                    (status, document_id, pages_processed, chunks_created, error_message, now, job_id),
                )

    def insert_document_and_chunks(
        self,
        document_id: str,
        title: str,
        source_name: str,
        filename: str,
        file_type: str,
        content_hash: str,
        total_pages: int,
        file_size_bytes: int,
        body_system: str | None,
        category: str | None,
        embedding_model: str,
        embedding_dim: int,
        chunks: list[TextChunk],
        embeddings: list[list[float]],
    ) -> None:
        if len(chunks) != len(embeddings):
            raise ValueError("chunks count and embeddings count must match.")

        with self.db.connect() as conn:
            if self.db.is_postgres:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO anatomy_documents
                            (document_id, title, source_name, filename, file_type, content_hash,
                             total_pages, total_chunks, file_size_bytes, body_system, category,
                             embedding_model, embedding_dim)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s);
                        """,
                        (
                            document_id, title, source_name, filename, file_type, content_hash,
                            total_pages, len(chunks), file_size_bytes, body_system, category,
                            embedding_model, embedding_dim,
                        ),
                    )
                    for chunk, vec in zip(chunks, embeddings):
                        cur.execute(
                            """
                            INSERT INTO anatomy_chunks
                                (chunk_id, document_id, structure_id, category, body_system,
                                 source_name, document_title, heading, page_number, chunk_index,
                                 content, token_estimate, embedding_model, embedding, metadata)
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::vector, %s::jsonb);
                            """,
                            (
                                chunk.chunk_id, document_id, chunk.structure_id, chunk.category, chunk.body_system,
                                source_name, title, chunk.heading, chunk.page_number, chunk.chunk_index,
                                chunk.content, chunk.token_estimate, embedding_model,
                                _to_pgvector_literal(vec), json.dumps(chunk.metadata),
                            ),
                        )
            else:
                conn.execute(
                    """
                    INSERT INTO anatomy_documents
                        (document_id, title, source_name, filename, file_type, content_hash,
                         total_pages, total_chunks, file_size_bytes, body_system, category,
                         embedding_model, embedding_dim)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        document_id, title, source_name, filename, file_type, content_hash,
                        total_pages, len(chunks), file_size_bytes, body_system, category,
                        embedding_model, embedding_dim,
                    ),
                )
                for chunk, vec in zip(chunks, embeddings):
                    conn.execute(
                        """
                        INSERT INTO anatomy_chunks
                            (chunk_id, document_id, structure_id, category, body_system,
                             source_name, document_title, heading, page_number, chunk_index,
                             content, token_estimate, embedding_model, embedding, metadata)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                        """,
                        (
                            chunk.chunk_id, document_id, chunk.structure_id, chunk.category, chunk.body_system,
                            source_name, title, chunk.heading, chunk.page_number, chunk.chunk_index,
                            chunk.content, chunk.token_estimate, embedding_model,
                            json.dumps(vec), json.dumps(chunk.metadata),
                        ),
                    )

    def similarity_search(
        self,
        query_embedding: list[float],
        top_k: int = 5,
        category: str | None = None,
        body_system: str | None = None,
        min_score: float = 0.0,
    ) -> list[RetrievedChunk]:
        with self.db.connect() as conn:
            if self.db.is_postgres:
                conditions = []
                params: list[Any] = []
                vec_lit = _to_pgvector_literal(query_embedding)
                if category:
                    conditions.append("LOWER(category) LIKE %s")
                    params.append(f"%{category.strip().lower()}%")
                if body_system:
                    conditions.append("LOWER(body_system) LIKE %s")
                    params.append(f"%{body_system.strip().lower()}%")
                where_sql = f"WHERE {' AND '.join(conditions)}" if conditions else ""

                sql = f"""
                    SELECT chunk_id, document_id, document_title, source_name, page_number,
                           heading, structure_id, category, body_system, content,
                           1 - (embedding <=> %s::vector) AS similarity
                    FROM anatomy_chunks
                    {where_sql}
                    ORDER BY embedding <=> %s::vector
                    LIMIT %s;
                """
                with conn.cursor() as cur:
                    cur.execute(sql, [vec_lit, *params, vec_lit, top_k])
                    rows = cur.fetchall()

                hits: list[RetrievedChunk] = []
                for r in rows:
                    sim = float(r[10])
                    if sim >= min_score:
                        hits.append(
                            RetrievedChunk(
                                chunk_id=r[0],
                                document_id=r[1],
                                document_title=r[2],
                                source_name=r[3],
                                page_number=int(r[4]),
                                heading=r[5],
                                structure_id=r[6],
                                category=r[7],
                                body_system=r[8],
                                content=r[9],
                                similarity_score=round(sim, 4),
                            )
                        )
                return hits

            # SQLite exact cosine similarity fallback (used in isolated unit tests / dev)
            conditions = []
            params = []
            if category:
                conditions.append("LOWER(COALESCE(category, '')) LIKE ?")
                params.append(f"%{category.strip().lower()}%")
            if body_system:
                conditions.append("LOWER(COALESCE(body_system, '')) LIKE ?")
                params.append(f"%{body_system.strip().lower()}%")
            where_sql = f"WHERE {' AND '.join(conditions)}" if conditions else ""
            rows = conn.execute(
                f"""
                SELECT chunk_id, document_id, document_title, source_name, page_number,
                       heading, structure_id, category, body_system, content, embedding
                FROM anatomy_chunks
                {where_sql};
                """,
                params,
            ).fetchall()

        q = np.array(query_embedding, dtype=np.float32)
        q_norm = np.linalg.norm(q)
        if q_norm == 0:
            return []

        scored: list[RetrievedChunk] = []
        for r in rows:
            emb = np.array(json.loads(r["embedding"]), dtype=np.float32)
            denom = float(q_norm * np.linalg.norm(emb))
            sim = float(np.dot(q, emb) / denom) if denom > 0 else 0.0
            if sim >= min_score:
                scored.append(
                    RetrievedChunk(
                        chunk_id=r["chunk_id"],
                        document_id=r["document_id"],
                        document_title=r["document_title"],
                        source_name=r["source_name"],
                        page_number=int(r["page_number"]),
                        heading=r["heading"],
                        structure_id=r["structure_id"],
                        category=r["category"],
                        body_system=r["body_system"],
                        content=r["content"],
                        similarity_score=round(sim, 4),
                    )
                )

        scored.sort(key=lambda c: c.similarity_score, reverse=True)
        return scored[:top_k]

    def list_documents(self) -> list[dict[str, Any]]:
        with self.db.connect() as conn:
            sql = """
                SELECT document_id, title, source_name, filename, file_type, total_pages,
                       total_chunks, file_size_bytes, body_system, category, embedding_model,
                       embedding_dim, created_at
                FROM anatomy_documents
                ORDER BY created_at DESC;
            """
            if self.db.is_postgres:
                with conn.cursor() as cur:
                    cur.execute(sql)
                    cols = [d[0] for d in cur.description]
                    return [dict(zip(cols, row)) for row in cur.fetchall()]
            rows = conn.execute(sql).fetchall()
            return [dict(r) for r in rows]

    def list_sources(self) -> list[dict[str, Any]]:
        docs = self.list_documents()
        grouped: dict[str, dict[str, Any]] = {}
        for d in docs:
            src = d["source_name"]
            if src not in grouped:
                grouped[src] = {
                    "source_name": src,
                    "document_count": 0,
                    "total_chunks": 0,
                    "body_systems": set(),
                }
            grouped[src]["document_count"] += 1
            grouped[src]["total_chunks"] += int(d["total_chunks"])
            if d.get("body_system"):
                grouped[src]["body_systems"].add(d["body_system"])
        return [
            {
                "source_name": v["source_name"],
                "document_count": v["document_count"],
                "total_chunks": v["total_chunks"],
                "body_systems": sorted(v["body_systems"]),
            }
            for v in sorted(grouped.values(), key=lambda x: x["source_name"])
        ]

    def delete_document(self, document_id: str) -> tuple[bool, int]:
        with self.db.connect() as conn:
            if self.db.is_postgres:
                with conn.cursor() as cur:
                    cur.execute("SELECT COUNT(*) FROM anatomy_chunks WHERE document_id = %s;", (document_id,))
                    chunk_count = int(cur.fetchone()[0])
                    cur.execute("DELETE FROM anatomy_documents WHERE document_id = %s;", (document_id,))
                    deleted = cur.rowcount > 0
                    return deleted, chunk_count if deleted else 0
            chunk_count = int(
                conn.execute("SELECT COUNT(*) FROM anatomy_chunks WHERE document_id = ?;", (document_id,)).fetchone()[0]
            )
            cur = conn.execute("DELETE FROM anatomy_documents WHERE document_id = ?;", (document_id,))
            deleted = cur.rowcount > 0
            return deleted, chunk_count if deleted else 0

    def counts(self) -> dict[str, int]:
        with self.db.connect() as conn:
            if self.db.is_postgres:
                with conn.cursor() as cur:
                    cur.execute("SELECT COUNT(*) FROM anatomy_documents;")
                    docs = int(cur.fetchone()[0])
                    cur.execute("SELECT COUNT(*) FROM anatomy_chunks;")
                    chunks = int(cur.fetchone()[0])
                    cur.execute("SELECT COUNT(*) FROM anatomy_structures;")
                    structs = int(cur.fetchone()[0])
                    return {"documents": docs, "chunks": chunks, "structures": structs}
            docs = int(conn.execute("SELECT COUNT(*) FROM anatomy_documents;").fetchone()[0])
            chunks = int(conn.execute("SELECT COUNT(*) FROM anatomy_chunks;").fetchone()[0])
            structs = int(conn.execute("SELECT COUNT(*) FROM anatomy_structures;").fetchone()[0])
            return {"documents": docs, "chunks": chunks, "structures": structs}
