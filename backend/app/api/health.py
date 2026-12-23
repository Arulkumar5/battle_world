"""Health check and shared 3D structure registry endpoints for team integration."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import check_db_connection, get_db
from app.schemas import HealthResponse, StructureSummary
from app.services.gemini_service import get_gemini_service
from app.services.rag_service import get_rag_service
from app.services.structure_registry import get_structure_registry
from app.services.supabase_service import SupabaseBackendService

router = APIRouter(prefix="/api", tags=["Health & 3D Registry"])


@router.get("/health", response_model=HealthResponse, summary="Service Health Check")
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    settings = get_settings()
    db_ok, dialect = check_db_connection(db)
    gemini = get_gemini_service()
    registry = get_structure_registry()
    rag = get_rag_service()
    supa = SupabaseBackendService()
    supa_ok = supa.check_connection() if supa.is_configured else False

    return HealthResponse(
        status="ok" if db_ok else "degraded",
        service=settings.app_name,
        version=settings.app_version,
        database_connected=db_ok,
        database_dialect=dialect,
        gemini_configured=gemini.is_configured,
        gemini_model=gemini.model_name,
        supabase_configured=supa.is_configured,
        supabase_connected=supa_ok,
        registry_structures_count=registry.count(),
        rag_documents_count=rag.count(),
    )


@router.get("/structures", response_model=list[StructureSummary], summary="List Shared 3D Structure IDs")
def list_structures(
    system: str | None = Query(default=None),
    category: str | None = Query(default=None),
) -> list[StructureSummary]:
    """Expose the canonical 3D structure_id mapping table to frontend & 3D team members."""
    registry = get_structure_registry()
    items = registry.filter_structures(system=system, category=category)
    return [
        StructureSummary(
            structure_id=i["structure_id"],
            name=i["name"],
            scientific_name=i.get("scientific_name"),
            common_names=i.get("common_names", []),
            category=i["category"],
            system=i["system"],
            region=i.get("region"),
            mesh_key=i.get("mesh_key"),
        )
        for i in items
    ]


@router.get("/structures/{structure_id}", response_model=StructureSummary, summary="Get Single Structure Metadata")
def get_structure(structure_id: str) -> StructureSummary:
    registry = get_structure_registry()
    summary = registry.to_summary(structure_id)
    if not summary:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"structure_id '{structure_id}' is not in the shared Anatomy360 3D registry.",
        )
    return summary
