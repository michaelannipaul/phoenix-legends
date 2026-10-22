"""
Platform Settings & Community Statistics Router.
================================================
Endpoints:
- GET /api/settings/stats (Public): Retrieves live platform statistics for the homepage.
- PUT /api/admin/settings/stats (Protected): Allows administrators to update platform statistics.
"""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import require_admin
from app.models.user import User
from app.models.settings import PlatformSettings
from app.schemas.settings import PlatformStatsResponse, PlatformStatsUpdate

router = APIRouter(tags=["Platform Settings"])


def get_or_create_settings(db: Session) -> PlatformSettings:
    """
    Retrieves the singleton platform settings record, or seeds the initial
    baseline statistics if the table is currently empty.
    """
    settings = db.query(PlatformSettings).first()
    if not settings:
        settings = PlatformSettings(
            id=1,
            total_prize_money=25000.0,
            active_competitors=12400,
            tournaments_hosted=180,
        )
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return settings


@router.get(
    "/settings/stats",
    response_model=PlatformStatsResponse,
    summary="Get platform community statistics",
    description="Public endpoint to fetch community statistics (prize money, active competitors, tournaments hosted).",
)
def get_platform_stats(db: Session = Depends(get_db)) -> PlatformSettings:
    """
    Fetch the community statistics row for display across marketing sections and hero banner.
    """
    return get_or_create_settings(db)


@router.put(
    "/admin/settings/stats",
    response_model=PlatformStatsResponse,
    summary="Update platform community statistics (Admin only)",
    description="Protected administrative endpoint to update total prize money, active competitors, and tournaments hosted.",
)
def update_platform_stats(
    payload: PlatformStatsUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> PlatformSettings:
    """
    Updates the platform community statistics baseline.
    Requires administrator authorization.
    """
    settings = get_or_create_settings(db)

    if payload.total_prize_money is not None:
        settings.total_prize_money = payload.total_prize_money
    if payload.active_competitors is not None:
        settings.active_competitors = payload.active_competitors
    if payload.tournaments_hosted is not None:
        settings.tournaments_hosted = payload.tournaments_hosted

    db.commit()
    db.refresh(settings)
    return settings
