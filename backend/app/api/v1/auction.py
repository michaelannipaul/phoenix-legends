"""
Auction Tournaments API and Real-Time WebSocket Router.
========================================================
Supports:
- Franchise creation, updates, and purse balance management.
- Player categorization (COMMON, EPIC, LEGENDARY, SURPRISE) and base price assignment.
- Real-time bidding floor WebSocket at /api/ws/auction/{tournament_id}
  with asyncio.Lock race condition prevention and instant state broadcasts.
"""

from datetime import datetime, timezone, timedelta
import asyncio
import json
from typing import List, Optional, Dict, Any, Generator
from contextlib import contextmanager
import logging

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
    WebSocket,
    WebSocketDisconnect,
    Query,
)
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.db.session import get_db, SessionLocal
from app.api.deps import get_current_user, require_admin, require_boss_admin
from app.core.config import settings
from app.models.user import User, UserRole
from app.models.tournament import Tournament
from app.models.registration import Registration, AuctionTier, AuctionStatus
from app.models.auction_franchise import AuctionFranchise
from app.core.security import decode_access_token
from app.core.auction_engine import (
    auction_manager,
    calculate_next_bid,
    get_bid_increment,
)
from app.schemas.auction import (
    AuctionFranchiseCreate,
    AuctionFranchiseUpdate,
    AuctionFranchiseResponse,
    AuctionSettingsUpdate,
    AuctionSettingsResponse,
    FranchiseCaptainAssignment,
    UserCaptainAssignment,
    UserSearchItem,
    FranchiseCreate,
    FranchiseResponse,
    PlayerAuctionTierUpdate,
    BatchPlayerAuctionTierUpdate,
    AuctionPlayerResponse,
    AuctionRoomState,
    SoldPlayerItem,
    StartLotPayload,
    StrikeGavelPayload,
)

logger = logging.getLogger("auction_api")

router = APIRouter(prefix="", tags=["Auction Tournaments"])


def get_db_session() -> Session:
    from app.main import app
    if get_db in app.dependency_overrides:
        override = app.dependency_overrides[get_db]
        return next(override())
    return SessionLocal()


@contextmanager
def short_lived_db() -> Generator[Session, None, None]:
    """
    Provides a safe, short-lived transactional database session for WebSocket routines and tasks.
    Guarantees rollback on ANY unhandled error and reliably closes the connection in finally,
    preventing PostgreSQL connections from being left in InFailedSqlTransaction state.
    """
    db = get_db_session()
    try:
        yield db
    except BaseException:
        try:
            db.rollback()
        except Exception:
            pass
        raise
    finally:
        try:
            db.close()
        except Exception:
            pass


# --------------------------------------------------------------------------
# Helper: Format player response
# --------------------------------------------------------------------------
def _format_auction_player(reg: Registration) -> AuctionPlayerResponse:
    franchise_name = reg.sold_to_franchise.team_name if reg.sold_to_franchise else None
    franchise_code = reg.sold_to_franchise.team_short_code if reg.sold_to_franchise else None
    return AuctionPlayerResponse(
        id=reg.id,
        user_id=reg.user_id,
        tournament_id=reg.tournament_id,
        player_name=reg.display_player_name,
        name=reg.display_player_name,
        full_name=reg.display_player_name,
        game_id=reg.display_game_id,
        game_name=reg.display_game_name,
        contact_number=reg.display_contact_number,
        auction_tier=reg.auction_tier,
        base_price=reg.base_price or 0.20,
        sold_to_franchise_id=reg.sold_to_franchise_id,
        sold_to_franchise_name=franchise_name,
        sold_to_franchise_code=franchise_code,
        sold_price=reg.sold_price,
        auction_status=reg.auction_status or AuctionStatus.PENDING,
        ovr_rating=getattr(reg, "ovr_rating", None) or 75,
        team_name=getattr(reg, "team_name", None),
        teammates=getattr(reg, "teammates", None) or [],
        custom_responses=getattr(reg, "custom_responses", None) or {},
    )


def _get_sold_players(tournament_id: int, db: Session) -> List[SoldPlayerItem]:
    regs = (
        db.query(Registration)
        .filter(
            Registration.tournament_id == tournament_id,
            Registration.auction_status == AuctionStatus.SOLD,
            Registration.sold_to_franchise_id.isnot(None),
        )
        .order_by(
            Registration.sold_at.desc() if hasattr(Registration, "sold_at") else Registration.id.desc(),
            Registration.id.desc(),
        )
        .all()
    )
    items = []
    for r in regs:
        franchise_name = r.sold_to_franchise.team_name if r.sold_to_franchise else "Unknown"
        franchise_code = r.sold_to_franchise.team_short_code if r.sold_to_franchise else "TEAM"
        franchise_logo = r.sold_to_franchise.team_logo_url if r.sold_to_franchise else None
        tier_val = (r.auction_tier.value if hasattr(r.auction_tier, "value") else str(r.auction_tier)) if r.auction_tier else "COMMON"
        sold_at_val = r.sold_at.isoformat() if getattr(r, "sold_at", None) else (r.registration_date.isoformat() if r.registration_date else None)
        items.append(
            SoldPlayerItem(
                player_id=r.id,
                player_name=r.display_player_name,
                tier=tier_val,
                ign=r.display_game_id or r.game_name,
                ovr_rating=getattr(r, "ovr_rating", 75) or 75,
                franchise_id=r.sold_to_franchise_id,
                franchise_name=franchise_name,
                franchise_short_code=franchise_code,
                franchise_logo_url=franchise_logo,
                sold_price=float(r.sold_price or 0.0),
                sold_at=sold_at_val,
            )
        )
    return items


# ==========================================================================
# 1. Franchise Management Endpoints
# ==========================================================================
@router.post(
    "/franchises",
    response_model=FranchiseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add Franchise to Auction",
    tags=["Auction"],
)
@router.post(
    "/auction/franchises",
    response_model=FranchiseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add Franchise to Auction (alias)",
    tags=["Auction"],
)
def create_franchise(
    payload: FranchiseCreate,
    db: Session = Depends(get_db),
):
    tournament = db.query(Tournament).filter(Tournament.id == payload.tournament_id).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {payload.tournament_id} not found",
        )

    franchise_name = payload.effective_name
    if not franchise_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Franchise team name is required",
        )

    short_code = payload.effective_short_code
    purse = payload.effective_purse
    logo = payload.effective_logo_url

    if payload.owner_id:
        owner = db.query(User).filter(User.id == payload.owner_id).first()
        if not owner:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Franchise owner user with ID {payload.owner_id} not found",
            )

    franchise = AuctionFranchise(
        tournament_id=payload.tournament_id,
        name=franchise_name,
        team_name=franchise_name,
        short_code=short_code,
        team_short_code=short_code,
        purse_balance=round(purse, 2),
        initial_purse=round(purse, 2),
        logo_url=logo,
        team_logo_url=logo,
        owner_id=payload.owner_id,
    )
    db.add(franchise)
    db.commit()
    db.refresh(franchise)

    return FranchiseResponse(
        id=franchise.id,
        tournament_id=franchise.tournament_id,
        name=franchise.name or franchise.team_name or franchise_name,
        short_code=franchise.short_code or franchise.team_short_code or short_code,
        purse_balance=franchise.purse_balance,
        logo_url=franchise.logo_url or franchise.team_logo_url,
        owner_id=franchise.owner_id,
        team_name=franchise.team_name or franchise.name,
        team_short_code=franchise.team_short_code or franchise.short_code,
        team_logo_url=franchise.team_logo_url or franchise.logo_url,
        initial_purse=getattr(franchise, "initial_purse", franchise.purse_balance),
        created_at=getattr(franchise, "created_at", None),
    )


@router.get(
    "/franchises",
    response_model=List[FranchiseResponse],
    summary="List auction franchises",
    tags=["Auction"],
)
@router.get(
    "/auction/franchises",
    response_model=List[FranchiseResponse],
    summary="List auction franchises (alias)",
    tags=["Auction"],
)
def get_franchises(
    tournament_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    query = db.query(AuctionFranchise)
    if tournament_id is not None:
        query = query.filter(AuctionFranchise.tournament_id == tournament_id)
    franchises = query.all()

    return [
        FranchiseResponse(
            id=f.id,
            tournament_id=f.tournament_id,
            name=f.name or f.team_name or "Unknown",
            short_code=f.short_code or f.team_short_code or "TEAM",
            purse_balance=f.purse_balance,
            logo_url=f.logo_url or f.team_logo_url,
            owner_id=f.owner_id,
            team_name=f.team_name or f.name,
            team_short_code=f.team_short_code or f.short_code,
            team_logo_url=f.team_logo_url or f.logo_url,
            initial_purse=getattr(f, "initial_purse", f.purse_balance),
            created_at=getattr(f, "created_at", None),
        )
        for f in franchises
    ]


@router.get(
    "/tournaments/{tournament_id}/auction/franchises",
    response_model=List[AuctionFranchiseResponse],
    summary="Get all franchises for an auction tournament",
)
@router.get(
    "/admin/tournaments/{tournament_id}/auction/franchises",
    response_model=List[AuctionFranchiseResponse],
    summary="Get all franchises for an auction tournament (alias)",
)
def get_auction_franchises(tournament_id: int, db: Session = Depends(get_db)):
    tourney = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tourney:
        raise HTTPException(status_code=404, detail="Tournament not found")

    franchises = (
        db.query(AuctionFranchise)
        .filter(AuctionFranchise.tournament_id == tournament_id)
        .all()
    )

    results = []
    for f in franchises:
        players_count = (
            db.query(func.count(Registration.id))
            .filter(Registration.sold_to_franchise_id == f.id)
            .scalar()
            or 0
        )
        owner_name = f.owner.name if f.owner else None
        owner_username = f.owner.username if f.owner else None
        owner_email = f.owner.email if f.owner else None
        owner_role = (f.owner.role.value if hasattr(f.owner.role, "value") else str(f.owner.role)) if f.owner else None
        is_boss_owner = f.owner.email == "aniruddhap626@gmail.com" if f.owner else False
        is_captain_active = bool(f.owner and (is_boss_owner or f.owner.role in [UserRole.EXECUTIVE, UserRole.ADMIN]))
        is_captain_demoted = bool(f.owner_id and f.owner and not is_captain_active)

        results.append(
            AuctionFranchiseResponse(
                id=f.id,
                tournament_id=f.tournament_id,
                team_name=f.team_name,
                team_short_code=f.team_short_code,
                team_logo_url=f.team_logo_url,
                purse_balance=round(f.purse_balance, 2),
                initial_purse=round(f.initial_purse, 2),
                owner_id=f.owner_id,
                created_at=f.created_at,
                players_count=players_count,
                owner_name=owner_name,
                owner_username=owner_username,
                owner_email=owner_email,
                owner_role=owner_role,
                is_captain_demoted=is_captain_demoted,
            )
        )
    return results


@router.post(
    "/tournaments/{tournament_id}/auction/franchises",
    response_model=AuctionFranchiseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an auction franchise (Admin only)",
)
def create_auction_franchise(
    tournament_id: int,
    payload: AuctionFranchiseCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    tourney = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tourney:
        raise HTTPException(status_code=404, detail="Tournament not found")

    # If owner_id is specified, verify user exists
    if payload.owner_id:
        owner = db.query(User).filter(User.id == payload.owner_id).first()
        if not owner:
            raise HTTPException(status_code=404, detail="Franchise owner user not found")

    purse = payload.purse_balance if payload.purse_balance is not None else tourney.default_purse or 100.0

    franchise = AuctionFranchise(
        tournament_id=tournament_id,
        team_name=payload.team_name.strip(),
        team_short_code=payload.team_short_code.strip().upper(),
        team_logo_url=payload.team_logo_url,
        purse_balance=round(purse, 2),
        initial_purse=round(purse, 2),
        owner_id=payload.owner_id,
    )
    db.add(franchise)
    db.commit()
    db.refresh(franchise)

    owner_name = franchise.owner.name if franchise.owner else None
    owner_username = franchise.owner.username if franchise.owner else None
    owner_email = franchise.owner.email if franchise.owner else None
    owner_role = (franchise.owner.role.value if hasattr(franchise.owner.role, "value") else str(franchise.owner.role)) if franchise.owner else None
    is_boss_owner = franchise.owner.email == "aniruddhap626@gmail.com" if franchise.owner else False
    is_captain_active = bool(franchise.owner and (is_boss_owner or franchise.owner.role in [UserRole.EXECUTIVE, UserRole.ADMIN]))
    is_captain_demoted = bool(franchise.owner_id and franchise.owner and not is_captain_active)

    return AuctionFranchiseResponse(
        id=franchise.id,
        tournament_id=franchise.tournament_id,
        team_name=franchise.team_name,
        team_short_code=franchise.team_short_code,
        team_logo_url=franchise.team_logo_url,
        purse_balance=franchise.purse_balance,
        initial_purse=franchise.initial_purse,
        owner_id=franchise.owner_id,
        created_at=franchise.created_at,
        players_count=0,
        owner_name=owner_name,
        owner_username=owner_username,
        owner_email=owner_email,
        owner_role=owner_role,
        is_captain_demoted=is_captain_demoted,
    )


@router.put(
    "/tournaments/{tournament_id}/auction/franchises/{franchise_id}",
    response_model=AuctionFranchiseResponse,
    summary="Update an auction franchise (Admin only)",
)
@router.put(
    "/admin/tournaments/{tournament_id}/auction/franchises/{franchise_id}",
    response_model=AuctionFranchiseResponse,
    summary="Update an auction franchise (Admin route alias)",
)
def update_auction_franchise(
    tournament_id: int,
    franchise_id: int,
    payload: AuctionFranchiseUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    franchise = (
        db.query(AuctionFranchise)
        .filter(
            AuctionFranchise.id == franchise_id,
            AuctionFranchise.tournament_id == tournament_id,
        )
        .first()
    )
    if not franchise:
        raise HTTPException(status_code=404, detail="Franchise not found")

    if payload.team_name is not None:
        franchise.team_name = payload.team_name.strip()
    if payload.team_short_code is not None:
        franchise.team_short_code = payload.team_short_code.strip().upper()
    if payload.team_logo_url is not None:
        franchise.team_logo_url = payload.team_logo_url
    if payload.purse_balance is not None:
        franchise.purse_balance = round(payload.purse_balance, 2)
    if payload.owner_id is not None:
        if payload.owner_id > 0:
            owner = db.query(User).filter(User.id == payload.owner_id).first()
            if not owner:
                raise HTTPException(status_code=404, detail="Owner user not found")
            franchise.owner_id = owner.id
        else:
            franchise.owner_id = None

    db.commit()
    db.refresh(franchise)

    players_count = (
        db.query(func.count(Registration.id))
        .filter(Registration.sold_to_franchise_id == franchise.id)
        .scalar()
        or 0
    )

    owner_role = (franchise.owner.role.value if hasattr(franchise.owner.role, "value") else str(franchise.owner.role)) if franchise.owner else None
    is_boss_owner = franchise.owner.email == "aniruddhap626@gmail.com" if franchise.owner else False
    is_captain_active = bool(franchise.owner and (is_boss_owner or franchise.owner.role in [UserRole.EXECUTIVE, UserRole.ADMIN]))
    is_captain_demoted = bool(franchise.owner_id and franchise.owner and not is_captain_active)

    return AuctionFranchiseResponse(
        id=franchise.id,
        tournament_id=franchise.tournament_id,
        team_name=franchise.team_name,
        team_short_code=franchise.team_short_code,
        team_logo_url=franchise.team_logo_url,
        purse_balance=franchise.purse_balance,
        initial_purse=franchise.initial_purse,
        owner_id=franchise.owner_id,
        created_at=franchise.created_at,
        players_count=players_count,
        owner_name=franchise.owner.name if franchise.owner else None,
        owner_username=franchise.owner.username if franchise.owner else None,
        owner_email=franchise.owner.email if franchise.owner else None,
        owner_role=owner_role,
        is_captain_demoted=is_captain_demoted,
    )


@router.patch(
    "/admin/tournaments/{tournament_id}/auction/franchises/{franchise_id}/captain",
    response_model=AuctionFranchiseResponse,
    summary="Assign, change, or unassign Captain of a franchise (Admin only)",
)
@router.patch(
    "/tournaments/{tournament_id}/auction/franchises/{franchise_id}/captain",
    response_model=AuctionFranchiseResponse,
    summary="Assign, change, or unassign Captain of a franchise (alias)",
)
def assign_franchise_captain(
    tournament_id: int,
    franchise_id: int,
    payload: FranchiseCaptainAssignment,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    franchise = (
        db.query(AuctionFranchise)
        .filter(
            AuctionFranchise.id == franchise_id,
            AuctionFranchise.tournament_id == tournament_id,
        )
        .first()
    )
    if not franchise:
        raise HTTPException(status_code=404, detail="Franchise not found")

    new_owner_id = payload.owner_id
    if new_owner_id is not None and new_owner_id > 0:
        # Validate target user exists
        captain_user = db.query(User).filter(User.id == new_owner_id).first()
        if not captain_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"User with ID {new_owner_id} does not exist",
            )

        # Check if already Captain of another franchise in the same tournament
        already_assigned = (
            db.query(AuctionFranchise)
            .filter(
                AuctionFranchise.tournament_id == tournament_id,
                AuctionFranchise.owner_id == new_owner_id,
                AuctionFranchise.id != franchise_id,
            )
            .first()
        )
        if already_assigned:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"User {captain_user.name or captain_user.username} is already assigned as Captain of {already_assigned.team_name} in this tournament.",
            )

        franchise.owner_id = captain_user.id
    else:
        franchise.owner_id = None

    db.commit()
    db.refresh(franchise)

    players_count = (
        db.query(func.count(Registration.id))
        .filter(Registration.sold_to_franchise_id == franchise.id)
        .scalar()
        or 0
    )

    owner_role = (franchise.owner.role.value if hasattr(franchise.owner.role, "value") else str(franchise.owner.role)) if franchise.owner else None
    is_boss_owner = franchise.owner.email == "aniruddhap626@gmail.com" if franchise.owner else False
    is_captain_active = bool(franchise.owner and (is_boss_owner or franchise.owner.role in [UserRole.EXECUTIVE, UserRole.ADMIN]))
    is_captain_demoted = bool(franchise.owner_id and franchise.owner and not is_captain_active)

    return AuctionFranchiseResponse(
        id=franchise.id,
        tournament_id=franchise.tournament_id,
        team_name=franchise.team_name,
        team_short_code=franchise.team_short_code,
        team_logo_url=franchise.team_logo_url,
        purse_balance=round(franchise.purse_balance, 2),
        initial_purse=round(franchise.initial_purse, 2),
        owner_id=franchise.owner_id,
        created_at=franchise.created_at,
        players_count=players_count,
        owner_name=franchise.owner.name if franchise.owner else None,
        owner_username=franchise.owner.username if franchise.owner else None,
        owner_email=franchise.owner.email if franchise.owner else None,
        owner_role=owner_role,
        is_captain_demoted=is_captain_demoted,
    )


@router.delete(
    "/tournaments/{tournament_id}/auction/franchises/{franchise_id}",
    summary="Delete an auction franchise (Admin only)",
)
@router.delete(
    "/admin/tournaments/{tournament_id}/auction/franchises/{franchise_id}",
    summary="Delete an auction franchise (Admin route alias)",
)
def delete_auction_franchise(
    tournament_id: int,
    franchise_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    franchise = (
        db.query(AuctionFranchise)
        .filter(
            AuctionFranchise.id == franchise_id,
            AuctionFranchise.tournament_id == tournament_id,
        )
        .first()
    )
    if not franchise:
        raise HTTPException(status_code=404, detail="Franchise not found")

    # Safely handle foreign key dependencies:
    # 1. Reset any players drafted or sold to this franchise
    db.query(Registration).filter(
        Registration.tournament_id == tournament_id,
        Registration.sold_to_franchise_id == franchise_id,
    ).update({
        Registration.sold_to_franchise_id: None,
        Registration.sold_price: None,
        Registration.auction_status: AuctionStatus.PENDING,
    }, synchronize_session="fetch")

    # 2. Clear any active bids or room references held by this franchise in live memory
    room = auction_manager.rooms.get(tournament_id)
    if room:
        if room.highest_bidder_franchise and room.highest_bidder_franchise.get("id") == franchise_id:
            room.highest_bidder_franchise = None
            room.current_bid = 0.0
            if room.current_player:
                room.next_bid = float(room.current_player.get("base_price", 0.20))
        # Filter bid history to clear records if needed
        room.bid_history = [
            b for b in room.bid_history
            if b.get("franchise_id") != franchise_id and (
                not b.get("highest_bidder") or b["highest_bidder"].get("id") != franchise_id
            )
        ]

    db.delete(franchise)
    db.commit()
    return {
        "status": "success",
        "message": f"Franchise '{franchise.team_name or franchise.name}' deleted successfully",
        "franchise_id": franchise_id,
        "tournament_id": tournament_id,
    }


# ==========================================================================
# 1B. Captain Assignments & User Search Endpoints
# ==========================================================================
@router.get(
    "/users/me/captain-assignments",
    response_model=List[UserCaptainAssignment],
    summary="Get active franchise captain assignments for currently logged in user",
)
def get_my_captain_assignments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.refresh(current_user)
    is_boss = current_user.email == "aniruddhap626@gmail.com"
    # User must hold active executive or admin privileges to have live captain rights
    if current_user.role not in [UserRole.EXECUTIVE, UserRole.ADMIN] and not is_boss:
        return []

    franchises = (
        db.query(AuctionFranchise)
        .join(Tournament, AuctionFranchise.tournament_id == Tournament.id)
        .filter(
            AuctionFranchise.owner_id == current_user.id,
            Tournament.is_deleted == False,
        )
        .order_by(Tournament.start_date.desc())
        .all()
    )

    results = []
    for f in franchises:
        results.append(
            UserCaptainAssignment(
                tournament_id=f.tournament_id,
                tournament_name=f.tournament.title if f.tournament else f"Tournament #{f.tournament_id}",
                franchise_id=f.id,
                team_name=f.team_name,
                short_code=f.team_short_code,
                logo_url=f.team_logo_url,
                purse_balance=round(f.purse_balance, 2),
            )
        )
    return results


@router.get(
    "/admin/users/search",
    response_model=List[UserSearchItem],
    summary="Search registered users by name, IGN/username, email, or ID (Admin only)",
)
def search_users_admin(
    q: Optional[str] = Query(None, description="Search query string"),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    query = db.query(User).filter(User.is_active == True)
    if q and q.strip():
        term = f"%{q.strip()}%"
        from sqlalchemy import or_
        query = query.filter(
            or_(
                User.name.ilike(term),
                User.username.ilike(term),
                User.email.ilike(term),
                User.game_id.ilike(term),
                User.id == int(q.strip()) if q.strip().isdigit() else False,
            )
        )
    users = query.order_by(User.name.asc()).limit(limit).all()

    return [
        UserSearchItem(
            id=u.id,
            name=u.name,
            username=u.username,
            email=u.email,
            game_id=u.game_id,
            role=u.role.value if hasattr(u.role, "value") else str(u.role),
        )
        for u in users
    ]


# ==========================================================================
# 2. Player Categorization & Base Price Endpoints (Phase 1)
# ==========================================================================
@router.get(
    "/tournaments/{tournament_id}/auction/players",
    response_model=List[AuctionPlayerResponse],
    summary="List all registered players for auction drafting with tiers",
)
@router.get(
    "/admin/tournaments/{tournament_id}/auction/players",
    response_model=List[AuctionPlayerResponse],
    summary="List all registered players for auction drafting with tiers (alias)",
)
def get_auction_players(
    tournament_id: int,
    tier: Optional[AuctionTier] = None,
    status: Optional[AuctionStatus] = None,
    db: Session = Depends(get_db),
):
    query = (
        db.query(Registration)
        .filter(Registration.tournament_id == tournament_id)
        .order_by(Registration.id.asc())
    )
    if tier:
        query = query.filter(Registration.auction_tier == tier)
    if status:
        query = query.filter(Registration.auction_status == status)

    registrations = query.all()
    return [_format_auction_player(r) for r in registrations]


@router.put(
    "/admin/tournaments/{tournament_id}/auction/players/batch",
    response_model=List[AuctionPlayerResponse],
    summary="Batch categorize players into auction tiers and set base prices (Admin only)",
)
def batch_update_player_auction_tiers(
    tournament_id: int,
    payload: BatchPlayerAuctionTierUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    updated = []
    for item in payload.players:
        reg = (
            db.query(Registration)
            .filter(
                Registration.id == item.registration_id,
                Registration.tournament_id == tournament_id,
            )
            .first()
        )
        if reg:
            reg.auction_tier = item.auction_tier
            reg.base_price = round(item.base_price, 2)
            updated.append(reg)

    db.commit()
    for r in updated:
        db.refresh(r)
    return [_format_auction_player(r) for r in updated]


@router.put(
    "/admin/tournaments/{tournament_id}/auction/players/{registration_id}",
    response_model=AuctionPlayerResponse,
    summary="Update tier and base price for a single player (Admin only)",
)
def update_player_auction_tier(
    tournament_id: int,
    registration_id: int,
    payload: PlayerAuctionTierUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    reg = (
        db.query(Registration)
        .filter(
            Registration.id == registration_id,
            Registration.tournament_id == tournament_id,
        )
        .first()
    )
    if not reg:
        raise HTTPException(status_code=404, detail="Player registration not found")

    reg.auction_tier = payload.auction_tier
    reg.base_price = round(payload.base_price, 2)
    db.commit()
    db.refresh(reg)
    return _format_auction_player(reg)


# ==========================================================================
# 3. Auction Room Live State (REST Initial Load)
# ==========================================================================
@router.get(
    "/tournaments/{tournament_id}/auction/state",
    response_model=AuctionRoomState,
    summary="Fetch current live auction floor state",
)
@router.get(
    "/admin/tournaments/{tournament_id}/auction/state",
    response_model=AuctionRoomState,
    summary="Fetch current live auction floor state (alias)",
)
def get_auction_state(tournament_id: int, db: Session = Depends(get_db)):
    tourney = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tourney:
        raise HTTPException(status_code=404, detail="Tournament not found")

    room = auction_manager.get_room(tournament_id)
    # Sync timer settings from DB record
    room.auto_timer_enabled = getattr(tourney, "auto_timer_enabled", True)
    room.no_bid_unsold_seconds = getattr(tourney, "no_bid_unsold_seconds", 30) or 30
    room.bid_gap_seconds = getattr(tourney, "bid_gap_seconds", 60) or 60

    franchises = get_auction_franchises(tournament_id, db)
    sold_players = _get_sold_players(tournament_id, db)

    curr_player_resp = None
    if room.current_player:
        reg = db.query(Registration).filter_by(id=room.current_player["id"]).first()
        if reg:
            curr_player_resp = _format_auction_player(reg)

    return AuctionRoomState(
        tournament_id=tourney.id,
        tournament_title=tourney.title,
        is_auction=tourney.is_auction,
        status=room.status,
        current_player=curr_player_resp,
        current_bid=round(room.current_bid, 2),
        next_bid=round(room.next_bid, 2),
        highest_bidder_franchise=room.highest_bidder_franchise,
        active_warning=room.active_warning,
        spectator_count=room.get_spectator_count(),
        franchises=franchises,
        bid_history=room.bid_history[-20:],
        sold_players=sold_players,
        auto_timer_enabled=room.auto_timer_enabled,
        no_bid_unsold_seconds=room.no_bid_unsold_seconds,
        bid_gap_seconds=room.bid_gap_seconds,
        timer_phase=room.timer_phase,
        timer_expires_at=room.timer_expires_at,
        timer_remaining_paused_sec=room.timer_remaining_paused_sec,
        server_time=datetime.now(timezone.utc).isoformat(),
    )


@router.get(
    "/tournaments/{tournament_id}/auction/sold-players",
    response_model=List[SoldPlayerItem],
    summary="Get all sold players for an auction tournament (newest first)",
)
@router.get(
    "/admin/tournaments/{tournament_id}/auction/sold-players",
    response_model=List[SoldPlayerItem],
    summary="Get all sold players for an auction tournament (alias)",
)
def get_sold_players_endpoint(tournament_id: int, db: Session = Depends(get_db)):
    tourney = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tourney:
        raise HTTPException(status_code=404, detail="Tournament not found")
    return _get_sold_players(tournament_id, db)


# --------------------------------------------------------------------------
# Configurable Timer Settings & Control Endpoints (STRICTLY BOSS ADMIN)
# --------------------------------------------------------------------------
@router.patch(
    "/admin/tournaments/{tournament_id}/auction/settings",
    response_model=AuctionSettingsResponse,
    summary="Update auction timer settings (Boss Admin only)",
)
@router.patch(
    "/tournaments/{tournament_id}/auction/settings",
    response_model=AuctionSettingsResponse,
    summary="Update auction timer settings (Boss Admin only - alias)",
)
async def update_auction_settings(
    tournament_id: int,
    payload: AuctionSettingsUpdate,
    db: Session = Depends(get_db),
    boss: User = Depends(require_boss_admin),
):
    tourney = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tourney:
        raise HTTPException(status_code=404, detail="Tournament not found")

    room = auction_manager.get_room(tournament_id)

    if payload.auto_timer_enabled is not None:
        tourney.auto_timer_enabled = payload.auto_timer_enabled
        room.auto_timer_enabled = payload.auto_timer_enabled
        if not payload.auto_timer_enabled:
            room.cancel_timer()
            room.timer_phase = "idle"
            room.timer_expires_at = None

    if payload.no_bid_unsold_seconds is not None:
        tourney.no_bid_unsold_seconds = payload.no_bid_unsold_seconds
        room.no_bid_unsold_seconds = payload.no_bid_unsold_seconds

    if payload.bid_gap_seconds is not None:
        tourney.bid_gap_seconds = payload.bid_gap_seconds
        room.bid_gap_seconds = payload.bid_gap_seconds

    db.commit()
    db.refresh(tourney)

    # Broadcast updated settings to WebSocket room
    await auction_manager.broadcast(
        tournament_id,
        {
            "type": "TIMER_SETTINGS_UPDATED",
            "auto_timer_enabled": room.auto_timer_enabled,
            "no_bid_unsold_seconds": room.no_bid_unsold_seconds,
            "bid_gap_seconds": room.bid_gap_seconds,
            "timer_phase": room.timer_phase,
            "timer_expires_at": room.timer_expires_at,
            "server_time": datetime.now(timezone.utc).isoformat(),
        },
    )

    return AuctionSettingsResponse(
        auto_timer_enabled=tourney.auto_timer_enabled,
        no_bid_unsold_seconds=tourney.no_bid_unsold_seconds,
        bid_gap_seconds=tourney.bid_gap_seconds,
    )


@router.get(
    "/admin/tournaments/{tournament_id}/auction/settings",
    response_model=AuctionSettingsResponse,
    summary="Get auction timer settings",
)
@router.get(
    "/tournaments/{tournament_id}/auction/settings",
    response_model=AuctionSettingsResponse,
    summary="Get auction timer settings (alias)",
)
def get_auction_settings(
    tournament_id: int,
    db: Session = Depends(get_db),
):
    tourney = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tourney:
        raise HTTPException(status_code=404, detail="Tournament not found")

    return AuctionSettingsResponse(
        auto_timer_enabled=getattr(tourney, "auto_timer_enabled", True),
        no_bid_unsold_seconds=getattr(tourney, "no_bid_unsold_seconds", 30) or 30,
        bid_gap_seconds=getattr(tourney, "bid_gap_seconds", 60) or 60,
    )


@router.post(
    "/admin/tournaments/{tournament_id}/auction/timer/pause",
    summary="Pause active countdown timer (Boss Admin only)",
)
@router.post(
    "/tournaments/{tournament_id}/auction/timer/pause",
    summary="Pause active countdown timer (Boss Admin only - alias)",
)
async def pause_timer_endpoint(
    tournament_id: int,
    boss: User = Depends(require_boss_admin),
):
    room = auction_manager.get_room(tournament_id)
    async with room.lock:
        if room.pause_timer():
            await auction_manager.broadcast(
                tournament_id,
                {
                    "type": "TIMER_PAUSED",
                    "timer_phase": room.timer_phase,
                    "timer_remaining_paused_sec": room.timer_remaining_paused_sec,
                    "server_time": datetime.now(timezone.utc).isoformat(),
                },
            )
            return {"status": "paused", "remaining_seconds": room.timer_remaining_paused_sec}
    return {"status": "ignored", "reason": "Timer was not running or not in active phase"}


@router.post(
    "/admin/tournaments/{tournament_id}/auction/timer/resume",
    summary="Resume paused countdown timer (Boss Admin only)",
)
@router.post(
    "/tournaments/{tournament_id}/auction/timer/resume",
    summary="Resume paused countdown timer (Boss Admin only - alias)",
)
async def resume_timer_endpoint(
    tournament_id: int,
    boss: User = Depends(require_boss_admin),
):
    room = auction_manager.get_room(tournament_id)
    async with room.lock:
        if room.resume_timer(handle_timer_expiration):
            await auction_manager.broadcast(
                tournament_id,
                {
                    "type": "TIMER_RESUMED",
                    "timer_phase": room.timer_phase,
                    "timer_expires_at": room.timer_expires_at,
                    "server_time": datetime.now(timezone.utc).isoformat(),
                },
            )
            return {"status": "resumed", "timer_expires_at": room.timer_expires_at}
    return {"status": "ignored", "reason": "Timer was not paused"}


@router.post(
    "/admin/tournaments/{tournament_id}/auction/timer/reset",
    summary="Reset auction countdown timer (Boss Admin only)",
)
@router.post(
    "/tournaments/{tournament_id}/auction/timer/reset",
    summary="Reset auction countdown timer (Boss Admin only - alias)",
)
async def reset_timer_endpoint(
    tournament_id: int,
    boss: User = Depends(require_boss_admin),
):
    res = await execute_reset_timer(tournament_id)
    return res


# --------------------------------------------------------------------------
# Host Stage Action Endpoints (STRICTLY BOSS ADMIN)
# --------------------------------------------------------------------------
@router.post(
    "/admin/tournaments/{tournament_id}/auction/start-lot",
    summary="Start lot on auction block (Boss Admin only)",
)
@router.post(
    "/tournaments/{tournament_id}/auction/start-lot",
    summary="Start lot on auction block (Boss Admin only - alias)",
)
async def start_lot_endpoint(
    tournament_id: int,
    payload: StartLotPayload,
    boss: User = Depends(require_boss_admin),
):
    res = await execute_start_player(tournament_id, payload.registration_id)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("reason", "Failed to start player on block"))
    return res


@router.post(
    "/admin/tournaments/{tournament_id}/auction/strike-gavel",
    summary="Strike gavel (Boss Admin only)",
)
@router.post(
    "/tournaments/{tournament_id}/auction/strike-gavel",
    summary="Strike gavel (Boss Admin only - alias)",
)
async def strike_gavel_endpoint(
    tournament_id: int,
    payload: Optional[StrikeGavelPayload] = None,
    boss: User = Depends(require_boss_admin),
):
    count = payload.count if payload and payload.count else 1
    res = await execute_strike_gavel(tournament_id, count)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("reason", "Failed to strike gavel"))
    return res


@router.post(
    "/admin/tournaments/{tournament_id}/auction/mark-sold",
    summary="Mark lot SOLD (Boss Admin only)",
)
@router.post(
    "/tournaments/{tournament_id}/auction/mark-sold",
    summary="Mark lot SOLD (Boss Admin only - alias)",
)
async def mark_sold_endpoint(
    tournament_id: int,
    boss: User = Depends(require_boss_admin),
):
    success = await execute_mark_sold(tournament_id)
    if not success:
        raise HTTPException(status_code=400, detail="Cannot sell: No active lot or no bids placed.")
    return {"status": "success", "message": "Player marked as SOLD successfully"}


@router.post(
    "/admin/tournaments/{tournament_id}/auction/mark-unsold",
    summary="Mark lot UNSOLD (Boss Admin only)",
)
@router.post(
    "/tournaments/{tournament_id}/auction/mark-unsold",
    summary="Mark lot UNSOLD (Boss Admin only - alias)",
)
async def mark_unsold_endpoint(
    tournament_id: int,
    boss: User = Depends(require_boss_admin),
):
    success = await execute_mark_unsold(tournament_id)
    if not success:
        raise HTTPException(status_code=400, detail="No active player on block to mark unsold.")
    return {"status": "success", "message": "Player marked as UNSOLD successfully"}


# --------------------------------------------------------------------------
# Auto-Resolution & Execution Helpers
# --------------------------------------------------------------------------
async def execute_start_player(tournament_id: int, registration_id: int) -> dict:
    with short_lived_db() as db:
        reg = (
            db.query(Registration)
            .filter(
                Registration.id == registration_id,
                Registration.tournament_id == tournament_id,
            )
            .first()
        )
        if not reg:
            return {"success": False, "reason": "Player registration record not found."}

        room = auction_manager.get_room(tournament_id)
        async with room.lock:
            base = reg.base_price or 0.20
            room.current_player = {
                "id": reg.id,
                "user_id": reg.user_id,
                "player_name": reg.display_player_name,
                "name": reg.display_player_name,
                "full_name": reg.display_player_name,
                "game_id": reg.display_game_id,
                "game_name": reg.display_game_name,
                "auction_tier": reg.auction_tier.value if hasattr(reg.auction_tier, "value") else str(reg.auction_tier or "COMMON"),
                "base_price": round(base, 2),
                "ovr_rating": getattr(reg, "ovr_rating", None) or 75,
            }
            room.current_bid = 0.0
            room.next_bid = calculate_next_bid(0.0, base)
            room.highest_bidder_franchise = None
            room.status = "IN_AUCTION"
            room.active_warning = None
            room.bid_history = []

            reg.auction_status = AuctionStatus.IN_AUCTION
            db.commit()

            # Start server-authoritative opening timer (default 30s)
            room.start_opening_timer(handle_timer_expiration)

        await auction_manager.broadcast(
            tournament_id,
            {
                "type": "PLAYER_ON_BLOCK",
                "player": room.current_player,
                "base_price": base,
                "next_bid": room.next_bid,
                "timer_phase": room.timer_phase,
                "timer_expires_at": room.timer_expires_at,
                "server_time": datetime.now(timezone.utc).isoformat(),
            },
        )
        return {"success": True, "player": room.current_player}


async def execute_strike_gavel(tournament_id: int, count: int = 1) -> dict:
    room = auction_manager.get_room(tournament_id)
    if not room.current_player:
        return {"success": False, "reason": "No active player on the auction block."}

    if count == 1:
        status_str = "GOING_1"
        warning_key = "WARNING_1"
        message_text = "Going Once..."
    else:
        status_str = "GOING_2"
        warning_key = "WARNING_2"
        message_text = "Going Twice..."

    async with room.lock:
        room.status = status_str
        room.active_warning = warning_key

    await auction_manager.broadcast(
        tournament_id,
        {
            "type": "AUCTION_WARNING",
            "warning": warning_key,
            "action": warning_key,
            "message": message_text,
            "count": count,
            "strike": count,
            "status": status_str,
        },
    )
    await auction_manager.broadcast(
        tournament_id,
        {
            "type": "GAVEL_STRIKE",
            "count": count,
            "strike": count,
            "status": status_str,
            "message": message_text,
        },
    )
    return {"success": True, "strike": count, "status": status_str}


async def execute_reset_timer(tournament_id: int) -> dict:
    room = auction_manager.get_room(tournament_id)
    async with room.lock:
        if room.current_bid > 0 and room.highest_bidder_franchise:
            room.start_bid_gap_timer(handle_timer_expiration)
        elif room.current_player:
            room.start_opening_timer(handle_timer_expiration)
        else:
            room.reset_timer_state()
        await auction_manager.broadcast(
            tournament_id,
            {
                "type": "TIMER_RESUMED",
                "timer_phase": room.timer_phase,
                "timer_expires_at": room.timer_expires_at,
                "server_time": datetime.now(timezone.utc).isoformat(),
            },
        )
    return {"status": "success", "timer_phase": room.timer_phase, "timer_expires_at": room.timer_expires_at}


async def handle_timer_expiration(tournament_id: int, phase: str):
    logger.info(f"Auction timer expired for tournament {tournament_id} in phase '{phase}'")
    if phase == "opening_bid":
        await execute_mark_unsold(tournament_id, auto_reason="Opening 30s bid window expired with no bids.")
    elif phase == "bid_gap":
        await execute_mark_sold(tournament_id, auto_reason="Max 60s thinking time expired.")


async def execute_mark_sold(tournament_id: int, auto_reason: Optional[str] = None) -> bool:
    room = auction_manager.get_room(tournament_id)
    async with room.lock:
        room.reset_timer_state()
        if not room.current_player:
            return False

        if not room.highest_bidder_franchise or room.current_bid <= 0.0:
            return False

        winning_franchise_id = room.highest_bidder_franchise["id"]
        winning_price = room.current_bid

        with short_lived_db() as db:
            franchise = (
                db.query(AuctionFranchise)
                .filter(AuctionFranchise.id == winning_franchise_id)
                .first()
            )
            reg = (
                db.query(Registration)
                .filter(Registration.id == room.current_player["id"])
                .first()
            )

            if franchise and reg:
                # Deduct winning bid from purse
                franchise.purse_balance = round(
                    franchise.purse_balance - winning_price, 2
                )
                reg.sold_to_franchise_id = franchise.id
                reg.sold_price = winning_price
                reg.auction_status = AuctionStatus.SOLD
                now_utc = datetime.now(timezone.utc)
                if hasattr(reg, "sold_at"):
                    reg.sold_at = now_utc
                db.commit()

                sold_player = room.current_player
                # Lock current lot and clear stage for next lot
                room.current_player = None
                room.highest_bidder_franchise = None
                room.current_bid = 0.0
                room.next_bid = 0.20
                room.status = "SOLD"
                room.active_warning = None
                room.bid_history = []

                new_sold_item = {
                    "player_id": reg.id,
                    "player_name": reg.display_player_name,
                    "tier": reg.auction_tier.value if hasattr(reg.auction_tier, "value") else str(reg.auction_tier or "COMMON"),
                    "ign": reg.display_game_id or reg.game_name,
                    "ovr_rating": getattr(reg, "ovr_rating", 75) or 75,
                    "franchise_id": franchise.id,
                    "franchise_name": franchise.team_name,
                    "franchise_short_code": franchise.team_short_code,
                    "franchise_logo_url": franchise.team_logo_url,
                    "sold_price": winning_price,
                    "sold_at": now_utc.isoformat(),
                }

                sold_payload = {
                    "player": sold_player,
                    "franchise": {
                        "id": franchise.id,
                        "team_name": franchise.team_name,
                        "team_short_code": franchise.team_short_code,
                        "team_logo_url": franchise.team_logo_url,
                        "new_purse_balance": franchise.purse_balance,
                    },
                    "winning_bid": winning_price,
                    "auto_resolved": bool(auto_reason),
                    "reason": auto_reason or "Player sold by host.",
                    "sold_item": new_sold_item,
                }

                all_franchises = get_auction_franchises(tournament_id, db)
                franchises_dump = [
                    f.model_dump() if hasattr(f, "model_dump") else f.dict()
                    for f in all_franchises
                ]

                all_sold_players = _get_sold_players(tournament_id, db)
                sold_players_dump = [
                    sp.model_dump() if hasattr(sp, "model_dump") else sp.dict()
                    for sp in all_sold_players
                ]

                await auction_manager.broadcast(
                    tournament_id,
                    {
                        "type": "PLAYER_SOLD",
                        "data": sold_payload,
                        "player": sold_player,
                        "franchise": sold_payload["franchise"],
                        "sold_price": winning_price,
                        "franchises": franchises_dump,
                        "sold_item": new_sold_item,
                        "sold_players": sold_players_dump,
                        "auto_resolved": bool(auto_reason),
                        "reason": auto_reason,
                        "timer_phase": "idle",
                        "timer_expires_at": None,
                        "server_time": now_utc.isoformat(),
                    },
                )
                return True
    return False


async def execute_mark_unsold(tournament_id: int, auto_reason: Optional[str] = None) -> bool:
    room = auction_manager.get_room(tournament_id)
    async with room.lock:
        room.reset_timer_state()
        if not room.current_player:
            return False

        with short_lived_db() as db:
            reg = (
                db.query(Registration)
                .filter(Registration.id == room.current_player["id"])
                .first()
            )
            if reg:
                reg.auction_status = AuctionStatus.UNSOLD
                db.commit()

            unsold_player = room.current_player
            room.current_player = None
            room.status = "UNSOLD"
            room.highest_bidder_franchise = None
            room.current_bid = 0.0
            room.next_bid = 0.20
            room.active_warning = None
            room.bid_history = []

            await auction_manager.broadcast(
                tournament_id,
                {
                    "type": "PLAYER_UNSOLD",
                    "player": unsold_player,
                    "auto_resolved": bool(auto_reason),
                    "reason": auto_reason or "Player marked unsold.",
                    "timer_phase": "idle",
                    "timer_expires_at": None,
                    "server_time": datetime.now(timezone.utc).isoformat(),
                },
            )
            return True
    return False
    return False


# ==========================================================================
# 4. Real-Time WebSocket Engine (Phases 2 & 3)
# ==========================================================================
@router.websocket("/ws/auction/{tournament_id}")
async def auction_websocket_endpoint(
    websocket: WebSocket,
    tournament_id: int,
    token: Optional[str] = Query(None),
    username: Optional[str] = Query(None),
):
    """
    Real-Time WebSocket Engine for Live IPL-Style Player Auction.
    URL: /api/ws/auction/{tournament_id}?token=<jwt_token>&username=<optional_ign>
    """
    clean_token = token if isinstance(token, str) else None
    clean_username = username.strip() if isinstance(username, str) and username.strip() else None

    default_spectator_name = (
        clean_username
        if clean_username
        else f"Spectator #{abs(hash(str(id(websocket)))) % 1000:03d}"
    )

    user_info = {
        "user_id": None,
        "username": default_spectator_name,
        "role": "SPECTATOR",
        "franchise_id": None,
        "franchise_name": None,
        "franchise_code": None,
    }

    # Resolve token from query string or headers
    if clean_token:
        payload = decode_access_token(clean_token)
        if payload and "sub" in payload:
            user_id = payload["sub"]
            with short_lived_db() as db:
                user = db.query(User).filter(User.id == int(user_id)).first()
                if user:
                    user_info["user_id"] = user.id
                    user_info["username"] = user.username or user.game_id or user.name or f"User #{user.id}"

                    # Check if user owns a franchise in this tournament
                    franchise = (
                        db.query(AuctionFranchise)
                        .filter(
                            AuctionFranchise.tournament_id == tournament_id,
                            AuctionFranchise.owner_id == user.id,
                        )
                        .first()
                    )

                    # Determine Role: HOST (Boss Admin only!), BUILDER (Executive/Admin Franchise Captain), or SPECTATOR
                    is_boss = user.email == settings.BOSS_ADMIN_EMAIL
                    is_admin = user.role == UserRole.ADMIN or is_boss
                    is_executive = user.role == UserRole.EXECUTIVE
                    user_info["is_boss"] = is_boss

                    if is_boss:
                        user_info["role"] = "HOST"
                        if franchise:
                            user_info["franchise_id"] = franchise.id
                            user_info["franchise_name"] = franchise.team_name
                            user_info["franchise_code"] = franchise.team_short_code
                    elif (is_executive or is_admin) and franchise and franchise.owner_id == user.id:
                        # User must BOTH be the assigned Captain AND hold an active executive or admin role
                        user_info["role"] = "BUILDER"
                        user_info["franchise_id"] = franchise.id
                        user_info["franchise_name"] = franchise.team_name
                        user_info["franchise_code"] = franchise.team_short_code
                    else:
                        user_info["role"] = "SPECTATOR"

    with short_lived_db() as db:
        all_franchises = get_auction_franchises(tournament_id, db)
        franchises_dump = [
            f.model_dump() if hasattr(f, "model_dump") else f.dict()
            for f in all_franchises
        ]
        all_sold_players = _get_sold_players(tournament_id, db)
        sold_players_dump = [
            sp.model_dump() if hasattr(sp, "model_dump") else sp.dict()
            for sp in all_sold_players
        ]
        tourney = db.query(Tournament).filter(Tournament.id == tournament_id).first()
        if tourney:
            room = auction_manager.get_room(tournament_id)
            room.auto_timer_enabled = getattr(tourney, "auto_timer_enabled", True)
            room.no_bid_unsold_seconds = getattr(tourney, "no_bid_unsold_seconds", 30) or 30
            room.bid_gap_seconds = getattr(tourney, "bid_gap_seconds", 60) or 60

    await auction_manager.connect(
        websocket,
        tournament_id,
        user_info,
        franchises=franchises_dump,
        sold_players=sold_players_dump,
    )
    room = auction_manager.get_room(tournament_id)

    try:
        while True:
            try:
                raw_text = await websocket.receive_text()
            except WebSocketDisconnect:
                break
            except Exception as e:
                logger.debug(f"Auction WS receive ended: {e}")
                break

            if not raw_text or not raw_text.strip():
                continue

            cleaned_text = raw_text.strip()
            # Fast-path plain string "ping"
            if cleaned_text.lower() in ("ping", '"ping"'):
                await websocket.send_json({
                    "type": "pong",
                    "action": "PONG",
                    "server_time": datetime.now(timezone.utc).isoformat(),
                })
                continue

            try:
                data = json.loads(cleaned_text)
            except Exception:
                logger.debug(f"Non-JSON message ignored on auction WS: {cleaned_text[:50]}")
                continue

            if not isinstance(data, dict):
                continue

            action = data.get("action") or data.get("type")
            user_role = user_info["role"]

            # -------------------------------------------------------------
            # ACTION: PING / HEARTBEAT
            # -------------------------------------------------------------
            if action in ("ping", "PING"):
                await websocket.send_json({
                    "type": "pong",
                    "action": "PONG",
                    "server_time": datetime.now(timezone.utc).isoformat(),
                })
                continue

            # -------------------------------------------------------------
            # ACTION: PLACE_BID (Builder / Boss Host proxy only)
            # -------------------------------------------------------------
            if action == "PLACE_BID":
                if user_role not in ("BUILDER", "HOST"):
                    await websocket.send_json({
                        "type": "BID_REJECTED",
                        "reason": "Only designated Franchise Builders can place bids in this auction.",
                    })
                    continue

                franchise_id = user_info.get("franchise_id")
                # Host can bid on behalf of a specified franchise if passed in payload (strictly Boss Admin)
                if user_info.get("is_boss") and data.get("franchise_id"):
                    franchise_id = data.get("franchise_id")

                if not franchise_id and user_info.get("is_boss"):
                    # Fallback to the first franchise of the tournament for boss host participation
                    with short_lived_db() as fallback_db:
                        f_first = fallback_db.query(AuctionFranchise).filter(AuctionFranchise.tournament_id == tournament_id).first()
                        if f_first:
                            franchise_id = f_first.id

                if not franchise_id:
                    await websocket.send_json({
                        "type": "BID_REJECTED",
                        "reason": "No active franchise linked to your account for this tournament.",
                    })
                    continue

                # Acquire atomic room lock to prevent race conditions
                async with room.lock:
                    if room.status not in ("IN_AUCTION", "GOING_1", "GOING_2"):
                        await websocket.send_json({
                            "type": "BID_REJECTED",
                            "reason": f"Bidding is closed. Current stage: {room.status}",
                        })
                        continue

                    if not room.current_player:
                        await websocket.send_json({
                            "type": "BID_REJECTED",
                            "reason": "No player is currently on the auction block.",
                        })
                        continue

                    # Check for self-bidding
                    if (
                        room.highest_bidder_franchise
                        and room.highest_bidder_franchise.get("id") == franchise_id
                    ):
                        await websocket.send_json({
                            "type": "BID_REJECTED",
                            "reason": "Your franchise is already holding the highest bid!",
                        })
                        continue

                    with short_lived_db() as db:
                        franchise = (
                            db.query(AuctionFranchise)
                            .filter(AuctionFranchise.id == franchise_id)
                            .first()
                        )
                        if not franchise:
                            await websocket.send_json({
                                "type": "BID_REJECTED",
                                "reason": "Franchise not found.",
                            })
                            continue

                        # Live DB role and active status check for the bidder
                        current_bidder = (
                            db.query(User).filter(User.id == user_info.get("user_id")).first()
                            if user_info.get("user_id")
                            else None
                        )
                        if not current_bidder or not current_bidder.is_active:
                            await websocket.send_json({
                                "type": "BID_REJECTED",
                                "reason": "Account is inactive or invalid.",
                            })
                            continue

                        is_bidder_boss = current_bidder.email == settings.BOSS_ADMIN_EMAIL
                        is_bidder_admin = current_bidder.role == UserRole.ADMIN or is_bidder_boss
                        is_bidder_exec = current_bidder.role == UserRole.EXECUTIVE

                        if not (is_bidder_admin or is_bidder_exec):
                            await websocket.send_json({
                                "type": "BID_REJECTED",
                                "reason": "Executive/Captain privileges revoked. You are no longer authorized to place bids.",
                            })
                            continue

                        # Authorization check: non-boss must BOTH be assigned Captain AND active Executive/Admin
                        if not is_bidder_boss and franchise.owner_id != current_bidder.id:
                            await websocket.send_json({
                                "type": "BID_REJECTED",
                                "reason": f"You are not authorized as Captain of {franchise.team_name} to place bids.",
                            })
                            continue

                        bid_amount = room.next_bid

                        # Loophole Prevention: Check purse balance
                        if franchise.purse_balance < bid_amount:
                            await websocket.send_json({
                                "type": "BID_REJECTED",
                                "reason": (
                                    f"Insufficient purse balance! Available: ₹{franchise.purse_balance:.2f} Cr, "
                                    f"Required: ₹{bid_amount:.2f} Cr"
                                ),
                            })
                            continue

                        # Bid Accepted! Update room state
                        room.current_bid = round(bid_amount, 2)
                        room.highest_bidder_franchise = {
                            "id": franchise.id,
                            "team_name": franchise.team_name,
                            "team_short_code": franchise.team_short_code,
                            "team_logo_url": franchise.team_logo_url,
                            "owner_id": franchise.owner_id,
                            "purse_balance": franchise.purse_balance,
                        }
                        base_price = (
                            room.current_player.get("base_price") or 0.20
                            if room.current_player
                            else 0.20
                        )
                        room.next_bid = calculate_next_bid(room.current_bid, base_price)
                        room.status = "IN_AUCTION"  # Resets any GOING_1/GOING_2
                        room.active_warning = None

                        bid_log = {
                            "amount": room.current_bid,
                            "franchise_id": franchise.id,
                            "team_name": franchise.team_name,
                            "team_short_code": franchise.team_short_code,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        }
                        room.bid_history.append(bid_log)

                        # Start / Reset server-authoritative bid gap timer (default 60s)
                        room.start_bid_gap_timer(handle_timer_expiration)

                        # Broadcast instant real-time bid event with all redundant keys and timer fields
                        await auction_manager.broadcast(
                            tournament_id,
                            {
                                "type": "NEW_BID",
                                "bid": bid_log,
                                "amount": room.current_bid,
                                "current_bid": room.current_bid,
                                "next_bid": room.next_bid,
                                "highest_bidder": room.highest_bidder_franchise,
                                "franchise": room.highest_bidder_franchise,
                                "bid_history": room.bid_history[-20:],
                                "timer_phase": room.timer_phase,
                                "timer_expires_at": room.timer_expires_at,
                                "server_time": datetime.now(timezone.utc).isoformat(),
                            },
                        )

            # -------------------------------------------------------------
            # ACTION: START_PLAYER (Boss Admin strictly)
            # -------------------------------------------------------------
            elif action == "START_PLAYER":
                if user_role != "HOST" or not user_info.get("is_boss"):
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": "Forbidden: Host stage controls are strictly reserved for the Super Admin (Boss).",
                    })
                    continue

                reg_id = data.get("registration_id")
                res = await execute_start_player(tournament_id, reg_id)
                if not res.get("success"):
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": res.get("reason", "Failed to start player on block."),
                    })

            # -------------------------------------------------------------
            # ACTION: WARNING_1 / WARNING_2 / GAVEL_STRIKE (Boss Admin strictly)
            # -------------------------------------------------------------
            elif action in ("WARNING_1", "WARNING_2", "GAVEL_STRIKE"):
                if user_role != "HOST" or not user_info.get("is_boss"):
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": "Forbidden: Host stage controls are strictly reserved for the Super Admin (Boss).",
                    })
                    continue

                count = 1 if (action == "WARNING_1" or data.get("count", 1) == 1) else 2
                res = await execute_strike_gavel(tournament_id, count)
                if not res.get("success"):
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": res.get("reason", "Failed to strike gavel."),
                    })

            # -------------------------------------------------------------
            # ACTION: MARK_SOLD (Hammer Gavel - Boss Admin strictly)
            # -------------------------------------------------------------
            elif action == "MARK_SOLD":
                if user_role != "HOST" or not user_info.get("is_boss"):
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": "Forbidden: Host stage controls are strictly reserved for the Super Admin (Boss).",
                    })
                    continue
                success = await execute_mark_sold(tournament_id)
                if not success:
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": "Cannot sell: No active lot or no bids placed.",
                    })

            # -------------------------------------------------------------
            # ACTION: MARK_UNSOLD (Pass player - Boss Admin strictly)
            # -------------------------------------------------------------
            elif action == "MARK_UNSOLD":
                if user_role != "HOST" or not user_info.get("is_boss"):
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": "Forbidden: Host stage controls are strictly reserved for the Super Admin (Boss).",
                    })
                    continue
                success = await execute_mark_unsold(tournament_id)
                if not success:
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": "No active player on block to mark unsold.",
                    })

            # -------------------------------------------------------------
            # ACTION: PAUSE_TIMER (Boss Admin strictly)
            # -------------------------------------------------------------
            elif action == "PAUSE_TIMER":
                if user_role != "HOST" or not user_info.get("is_boss"):
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": "Forbidden: Host stage controls are strictly reserved for the Super Admin (Boss).",
                    })
                    continue
                async with room.lock:
                    if room.pause_timer():
                        await auction_manager.broadcast(
                            tournament_id,
                            {
                                "type": "TIMER_PAUSED",
                                "timer_phase": room.timer_phase,
                                "timer_remaining_paused_sec": room.timer_remaining_paused_sec,
                                "server_time": datetime.now(timezone.utc).isoformat(),
                            },
                        )

            # -------------------------------------------------------------
            # ACTION: RESUME_TIMER (Boss Admin strictly)
            # -------------------------------------------------------------
            elif action == "RESUME_TIMER":
                if user_role != "HOST" or not user_info.get("is_boss"):
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": "Forbidden: Host stage controls are strictly reserved for the Super Admin (Boss).",
                    })
                    continue
                async with room.lock:
                    if room.resume_timer(handle_timer_expiration):
                        await auction_manager.broadcast(
                            tournament_id,
                            {
                                "type": "TIMER_RESUMED",
                                "timer_phase": room.timer_phase,
                                "timer_expires_at": room.timer_expires_at,
                                "server_time": datetime.now(timezone.utc).isoformat(),
                            },
                        )

            # -------------------------------------------------------------
            # ACTION: RESET_TIMER (Boss Admin strictly)
            # -------------------------------------------------------------
            elif action == "RESET_TIMER":
                if user_role != "HOST" or not user_info.get("is_boss"):
                    await websocket.send_json({
                        "type": "COMMAND_REJECTED",
                        "reason": "Forbidden: Host stage controls are strictly reserved for the Super Admin (Boss).",
                    })
                    continue
                await execute_reset_timer(tournament_id)

            # -------------------------------------------------------------
            # ACTION: FAN_REACTION (Any connected client)
            # -------------------------------------------------------------
            elif action == "FAN_REACTION":
                emoji = data.get("emoji", "🔥")
                await auction_manager.broadcast(
                    tournament_id,
                    {
                        "type": "FAN_REACTION",
                        "emoji": emoji,
                        "sender": user_info.get("username", "Spectator"),
                    },
                )

    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.error(f"Auction WebSocket error: {e}")
    finally:
        auction_manager.disconnect(websocket, tournament_id)
        try:
            await auction_manager.broadcast(
                tournament_id,
                {
                    "type": "SPECTATOR_COUNT",
                    "count": room.get_spectator_count(),
                },
            )
            await auction_manager.broadcast(
                tournament_id,
                {
                    "type": "VIEWER_UPDATE",
                    "viewers": room.get_viewers(),
                },
            )
        except Exception:
            pass
