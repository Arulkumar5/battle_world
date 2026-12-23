"""Module C: Smart Anatomy Search service with synonym & spelling tolerance."""

from app.schemas import ReferenceSource, SearchRequest, SearchResultItem, SearchResponse, ViewerAction
from app.services.rag_service import AnatomyRAGService, get_rag_service
from app.services.structure_registry import StructureRegistryService, get_structure_registry


class SmartSearchService:
    """Searches anatomy structures while guaranteeing canonical 3D structure_ids."""

    def __init__(
        self,
        rag: AnatomyRAGService | None = None,
        registry: StructureRegistryService | None = None,
    ):
        self.rag = rag or get_rag_service()
        self.registry = registry or get_structure_registry()

    def search(self, request: SearchRequest) -> SearchResponse:
        hits = self.rag.retrieve(
            query=request.query,
            top_k=request.limit,
            system=request.system,
            category=request.category,
            min_score=0.14,
        )

        items: list[SearchResultItem] = []
        for hit in hits:
            reg = self.registry.get(hit.structure_id)
            if not reg:
                continue
            entry = hit.entry
            related = self.registry.to_related(entry.get("related_structure_ids", []))
            sources = [ReferenceSource(**src) for src in entry.get("references", []) if src.get("title")]
            items.append(
                SearchResultItem(
                    structure_id=reg["structure_id"],
                    name=reg["name"],
                    scientific_name=reg["scientific_name"],
                    category=reg["category"],
                    system=reg["system"],
                    region=reg["region"],
                    mesh_key=reg.get("mesh_key"),
                    common_names=reg.get("common_names", []),
                    summary=entry.get("summary", ""),
                    match_score=hit.score,
                    match_reason=hit.match_reason,
                    related_structures=related,
                    sources=sources,
                )
            )

        if items:
            top = items[0]
            viewer_action = self.registry.build_viewer_action(
                top.structure_id,
                related_ids=[r.structure_id for r in top.related_structures],
                action="highlight",
            )
            suggestion = None
        else:
            viewer_action = ViewerAction(action="none")
            available_systems = ", ".join(self.registry.list_systems())
            suggestion = (
                f"No verified structure matched '{request.query}'. Try common or scientific names "
                f"(e.g., 'biceps brachii', 'collarbone', 'femur', 'heart') across: {available_systems}."
            )

        return SearchResponse(
            query=request.query,
            total_results=len(items),
            results=items,
            viewer_action=viewer_action,
            suggestion=suggestion,
        )
