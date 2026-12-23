"""Idempotent database seed script for Anatomy360 structure registry & RAG knowledge."""

import json
import sys
from pathlib import Path
from sqlalchemy.orm import Session

# Allow running directly as: python backend/scripts/seed_db.py
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings
from app.database import SessionLocal, init_db
from app.models import AnatomyKnowledgeReference, AnatomyStructure


def seed_database(db: Session) -> dict[str, int]:
    """Upsert shared 3D structure registry and verified RAG references."""
    settings = get_settings()

    registry_data = json.loads(settings.resolved_registry_path.read_text(encoding="utf-8"))
    knowledge_data = json.loads(settings.resolved_knowledge_path.read_text(encoding="utf-8"))

    valid_ids = set()
    structures_upserted = 0
    for item in registry_data["structures"]:
        sid = item["structure_id"]
        valid_ids.add(sid)
        existing = db.get(AnatomyStructure, sid)
        if existing:
            existing.name = item["name"]
            existing.scientific_name = item["scientific_name"]
            existing.common_names = item.get("common_names", [])
            existing.category = item["category"]
            existing.body_system = item["system"]
            existing.region = item["region"]
            existing.mesh_key = item.get("mesh_key")
            existing.is_active = True
        else:
            db.add(
                AnatomyStructure(
                    structure_id=sid,
                    name=item["name"],
                    scientific_name=item["scientific_name"],
                    common_names=item.get("common_names", []),
                    category=item["category"],
                    body_system=item["system"],
                    region=item["region"],
                    mesh_key=item.get("mesh_key"),
                    is_active=True,
                )
            )
        structures_upserted += 1

    db.flush()

    knowledge_upserted = 0
    for entry in knowledge_data["entries"]:
        sid = entry["structure_id"]
        if sid not in valid_ids:
            raise ValueError(f"Knowledge entry references unknown structure_id: {sid}")
        for rel_id in entry.get("related_structure_ids", []):
            if rel_id not in valid_ids:
                raise ValueError(f"Entry '{sid}' links unknown related_structure_id: {rel_id}")

        existing = db.query(AnatomyKnowledgeReference).filter_by(structure_id=sid).first()
        if existing:
            existing.title = entry["title"]
            existing.body_system = entry["system"]
            existing.summary = entry["summary"]
            existing.location = entry["location"]
            existing.origin = entry.get("origin")
            existing.insertion = entry.get("insertion")
            existing.action = entry.get("action")
            existing.innervation = entry.get("innervation")
            existing.blood_supply = entry.get("blood_supply")
            existing.key_facts = entry.get("key_facts", [])
            existing.clinical_note = entry.get("clinical_note")
            existing.related_structure_ids = entry.get("related_structure_ids", [])
            existing.reference_sources = entry.get("references", [])
            existing.is_verified = True
        else:
            db.add(
                AnatomyKnowledgeReference(
                    structure_id=sid,
                    title=entry["title"],
                    body_system=entry["system"],
                    summary=entry["summary"],
                    location=entry["location"],
                    origin=entry.get("origin"),
                    insertion=entry.get("insertion"),
                    action=entry.get("action"),
                    innervation=entry.get("innervation"),
                    blood_supply=entry.get("blood_supply"),
                    key_facts=entry.get("key_facts", []),
                    clinical_note=entry.get("clinical_note"),
                    related_structure_ids=entry.get("related_structure_ids", []),
                    reference_sources=entry.get("references", []),
                    is_verified=True,
                )
            )
        knowledge_upserted += 1

    db.commit()
    return {"structures": structures_upserted, "knowledge_references": knowledge_upserted}


def main() -> None:
    init_db()
    with SessionLocal() as db:
        counts = seed_database(db)
    print(f"Seed complete: {counts}")


if __name__ == "__main__":
    main()
