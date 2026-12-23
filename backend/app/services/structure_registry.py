"""Authoritative shared 3D viewer structure_id registry service.

Member 4 NEVER invents structure_ids outside this registry.
"""

import json
import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.config import get_settings
from app.schemas import RelatedStructure, StructureSummary, ViewerAction

logger = logging.getLogger(__name__)


class StructureRegistryService:
    """Loads and validates the shared Anatomy360 3D structure mapping."""

    def __init__(self, registry_path: Path | None = None):
        settings = get_settings()
        self.registry_path = registry_path or settings.resolved_registry_path
        self.schema_version: str = "1.0.0"
        self._by_id: dict[str, dict[str, Any]] = {}
        self._alias_map: dict[str, str] = {}
        self._load()

    def _load(self) -> None:
        if not self.registry_path.exists():
            raise FileNotFoundError(f"Structure registry file not found: {self.registry_path}")
        payload = json.loads(self.registry_path.read_text(encoding="utf-8"))
        self.schema_version = payload.get("schema_version", "1.0.0")
        self._by_id.clear()
        self._alias_map.clear()

        for item in payload.get("structures", []):
            sid = item["structure_id"]
            self._by_id[sid] = item
            # Register canonical lookup aliases (lowercase)
            aliases = [
                sid,
                item["name"],
                item.get("scientific_name", ""),
                *item.get("common_names", []),
            ]
            for alias in aliases:
                norm = self.normalize(alias)
                if norm:
                    self._alias_map[norm] = sid

        logger.info(
            "Loaded %d structures from 3D registry v%s",
            len(self._by_id),
            self.schema_version,
        )

    @staticmethod
    def normalize(text: str) -> str:
        return " ".join("".join(ch.lower() if ch.isalnum() or ch == "_" else " " for ch in (text or "")).split())

    def all_structures(self) -> list[dict[str, Any]]:
        return list(self._by_id.values())

    def all_ids(self) -> set[str]:
        return set(self._by_id.keys())

    def count(self) -> int:
        return len(self._by_id)

    def get(self, structure_id: str | None) -> dict[str, Any] | None:
        if not structure_id:
            return None
        return self._by_id.get(structure_id)

    def is_valid_id(self, structure_id: str | None) -> bool:
        return bool(structure_id and structure_id in self._by_id)

    def resolve_alias(self, query: str) -> str | None:
        return self._alias_map.get(self.normalize(query))

    def list_systems(self) -> list[str]:
        return sorted({item["system"] for item in self._by_id.values()})

    def filter_structures(
        self,
        system: str | None = None,
        category: str | None = None,
    ) -> list[dict[str, Any]]:
        results = self.all_structures()
        if system:
            sys_norm = system.strip().lower()
            results = [s for s in results if sys_norm in s["system"].lower()]
        if category:
            cat_norm = category.strip().lower()
            results = [s for s in results if cat_norm in s["category"].lower()]
        return results

    def to_summary(self, structure_id: str | None) -> StructureSummary | None:
        item = self.get(structure_id)
        if not item:
            return None
        return StructureSummary(
            structure_id=item["structure_id"],
            name=item["name"],
            scientific_name=item.get("scientific_name"),
            common_names=item.get("common_names", []),
            category=item["category"],
            system=item["system"],
            region=item.get("region"),
            mesh_key=item.get("mesh_key"),
        )

    def to_related(self, related_ids: list[str]) -> list[RelatedStructure]:
        output: list[RelatedStructure] = []
        for rid in related_ids:
            item = self.get(rid)
            if item:
                output.append(
                    RelatedStructure(
                        structure_id=item["structure_id"],
                        name=item["name"],
                        category=item["category"],
                        system=item["system"],
                    )
                )
        return output

    def build_viewer_action(
        self,
        structure_id: str | None,
        related_ids: list[str] | None = None,
        action: str = "highlight",
    ) -> ViewerAction:
        item = self.get(structure_id)
        if not item:
            return ViewerAction(action="none")
        valid_related = [rid for rid in (related_ids or []) if self.is_valid_id(rid) and rid != structure_id]
        return ViewerAction(
            action=action,  # type: ignore[arg-type]
            structure_id=item["structure_id"],
            name=item["name"],
            category=item["category"],
            system=item["system"],
            mesh_key=item.get("mesh_key"),
            related_ids=valid_related,
        )


@lru_cache
def get_structure_registry() -> StructureRegistryService:
    return StructureRegistryService()
