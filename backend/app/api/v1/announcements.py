"""
Announcements API Router.
=========================
Manages global and tournament-specific broadcast announcements.
Protected by require_admin for creation and deletion.
Publicly accessible for viewing in spectator mode.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import require_admin, require_executive
from app.models.user import User
from app.models.tournament import Tournament
from app.models.announcement import Announcement
from app.schemas.announcement import (
    AnnouncementCreate,
    AnnouncementResponse,
)

router = APIRouter(prefix="/announcements", tags=["Announcements"])


@router.get(
    "/",
    response_model=List[AnnouncementResponse],
    summary="Fetch announcements",
    description="Retrieve announcements feed. Optionally filtered by tournament_id (includes global notices).",
)
def list_announcements(
    tournament_id: Optional[int] = Query(
        None,
        description="Filter by tournament context ID. If omitted, returns all announcements.",
    ),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
) -> List[Announcement]:
    """
    Returns announcements ordered chronologically (newest first).
    Visible to all visitors in spectator mode.
    """
    query = db.query(Announcement)

    if tournament_id is not None:
        # Include notices specific to this tournament OR global platform announcements (tournament_id is None)
        query = query.filter(
            (Announcement.tournament_id == tournament_id)
            | (Announcement.tournament_id.is_(None))
        )

    announcements = (
        query.order_by(Announcement.timestamp.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return announcements


@router.post(
    "/",
    response_model=AnnouncementResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Post global or tournament announcement (Executive or Admin)",
    description="Requires staff privileges. Broadcasts a message to players and spectators.",
)
def create_announcement(
    payload: AnnouncementCreate,
    db: Session = Depends(get_db),
    staff_user: User = Depends(require_executive),
) -> Announcement:
    """
    Staff-accessible (Executive or Admin) endpoint to broadcast an announcement.
    """
    if payload.tournament_id is not None:
        tournament = db.query(Tournament).filter(Tournament.id == payload.tournament_id).first()
        if not tournament:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Tournament with ID {payload.tournament_id} does not exist.",
            )

    new_announcement = Announcement(
        message=payload.message,
        tournament_id=payload.tournament_id,
        admin_id=staff_user.id,
    )

    db.add(new_announcement)
    db.commit()
    db.refresh(new_announcement)

    return new_announcement


@router.delete(
    "/{announcement_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete announcement (Admin only)",
)
def delete_announcement(
    announcement_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> None:
    """
    Deletes an announcement. Restricted to administrators.
    """
    announcement = db.query(Announcement).filter(Announcement.id == announcement_id).first()
    if not announcement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Announcement not found.",
        )

    db.delete(announcement)
    db.commit()
