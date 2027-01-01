"""
Tournaments and Registration Router.
====================================
Endpoints:
  - GET  /api/tournaments/              : List all tournaments (filtered by game_type & status).
  - POST /api/tournaments/              : Create a new tournament (Admin only).
  - POST /api/tournaments/{id}/register : Register authenticated player for a tournament.

DATA FLOW & ARCHITECTURE:
--------------------------
1. Tournament Querying:
   - Evaluates optional query parameters (game_type, status).
   - Efficiently computes the registered competitors count using subqueries/joins.
   - Paginates results to prevent database memory pressure.

2. Tournament Creation:
   - Intercepted by `require_admin` dependency; checks JWT claims and DB user role.
   - Validates tournament dates, entry fees, and game designations.
   - Saves record and returns serialized representation.

3. Tournament Registration:
   - Intercepted by `get_current_user` dependency (ensures valid player session).
   - Locks in business rules:
     * Tournament must exist and be in 'upcoming' status.
     * Player cannot register multiple times (enforced at both application and DB UniqueConstraint levels).
     * If entry_fee == 0 -> automatically marks payment_status as 'free'.
     * If entry_fee > 0  -> marks payment_status as 'pending' for payment gateway processing.
"""

import csv
import io
import re
import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status, Request, Body, UploadFile, File, Form
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from sqlalchemy import func

from app.db.session import get_db
from app.core.config import settings
from app.api.deps import get_current_user, require_admin, require_boss_admin
from app.models.user import User, UserRole
from app.models.tournament import (
    Tournament,
    GameType,
    TournamentStatus,
    TournamentFormat,
    KnockoutFormat,
)
from app.models.registration import Registration, PaymentStatus
from app.models.squad import TournamentSquad, SquadPlayer
from app.models.match import MatchFixture
from app.schemas.tournament import (
    TournamentCreate,
    TournamentUpdate,
    TournamentResponse,
    TournamentStatusUpdate,
)
from app.schemas.registration import RegistrationResponse
from app.schemas.squad import TournamentSquadResponse, SquadPlayerResponse
from app.schemas.match import MatchFixtureResponse

router = APIRouter(prefix="/tournaments", tags=["Tournaments"])
admin_router = APIRouter(prefix="/admin/tournaments", tags=["Admin Tournaments"])

MAX_RULEBOOK_PDF_BYTES = 10 * 1024 * 1024  # 10 MB


def _serialize_tournament(t: Tournament, reg_count: int, taken_clubs: Optional[List[str]] = None) -> TournamentResponse:
    """Serialize a Tournament ORM row into a TournamentResponse."""
    is_auc = bool(getattr(t, "is_auction", False))
    default_fmt = "auction" if is_auc else "individual"
    return TournamentResponse(
        id=t.id,
        title=t.title,
        game_type=t.game_type,
        format_type=t.format_type,
        requires_squad_registration=bool(getattr(t, "requires_squad_registration", False)),
        knockout_format=getattr(t, "knockout_format", KnockoutFormat.SINGLE_MATCH),
        is_auction=is_auc,
        match_format=getattr(t, "match_format", default_fmt) or default_fmt,
        team_size=int(getattr(t, "team_size", 1) or 1),
        registration_config=getattr(t, "registration_config", None) or {},
        default_purse=float(getattr(t, "default_purse", 100.0) or 100.0),
        description=getattr(t, "description", None),
        rules=getattr(t, "rules", None),
        rulebook_pdf_url=getattr(t, "rulebook_pdf_url", None),
        rulebook_pdf_filename=getattr(t, "rulebook_pdf_filename", None),
        entry_fee=t.entry_fee,
        prize_pool=t.prize_pool,
        start_date=t.start_date,
        status=t.status,
        is_deleted=bool(getattr(t, "is_deleted", False)),
        created_at=t.created_at,
        registered_players_count=reg_count,
        taken_clubs=taken_clubs or [],
    )


@router.get(
    "/",
    response_model=List[TournamentResponse],
    summary="Fetch all tournaments",
    description="Retrieve a list of tournaments, optionally filtered by game type, format type, and status.",
)
def list_tournaments(
    game_type: Optional[GameType] = Query(
        None,
        description="Filter by esports title: 'FC' or 'PES'",
    ),
    format_type: Optional[TournamentFormat] = Query(
        None,
        description="Filter by format: 'Round Robin', 'Group Stage', or 'Knockout'",
    ),
    status: Optional[TournamentStatus] = Query(
        None,
        description="Filter by status: 'upcoming', 'ongoing', or 'completed'",
    ),
    skip: int = Query(0, ge=0, description="Pagination offset"),
    limit: int = Query(50, ge=1, le=100, description="Items per page limit"),
    db: Session = Depends(get_db),
) -> List[TournamentResponse]:
    """
    List tournaments with optional filters and registration count aggregation.
    """
    # Base query for tournaments (exclude soft-deleted records and hidden states: ARCHIVED, DRAFT)
    query = db.query(Tournament).filter(
        Tournament.is_deleted == False,
        ~Tournament.status.in_(["ARCHIVED", "DRAFT", "archived", "draft"])
    )

    # Apply optional filter: Game Type (FC or PES)
    if game_type is not None:
        query = query.filter(Tournament.game_type == game_type)

    # Apply optional filter: Format Type (Round Robin, Group Stage, Knockout)
    if format_type is not None:
        query = query.filter(Tournament.format_type == format_type)

    # Apply optional filter: Status (upcoming, ongoing, completed)
    if status is not None:
        query = query.filter(Tournament.status == status)

    # Order by start date ascending (upcoming matches first)
    tournaments = (
        query.order_by(Tournament.start_date.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    # Aggregate registration counts for each tournament
    results = []
    for t in tournaments:
        reg_count = (
            db.query(func.count(Registration.id))
            .filter(Registration.tournament_id == t.id, Registration.is_deleted == False)
            .scalar()
            or 0
        )

        results.append(_serialize_tournament(t, reg_count))

    return results


@router.get(
    "/my-registrations",
    response_model=List[RegistrationResponse],
    summary="Fetch authenticated player's registered tournaments",
    description="Retrieves all tournament registrations for the currently logged-in player.",
)
def list_my_registrations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[Registration]:
    """
    Returns all registrations belonging to the current player, with tournament relationships.
    """
    registrations = (
        db.query(Registration)
        .join(Tournament, Registration.tournament_id == Tournament.id)
        .filter(
            Registration.user_id == current_user.id,
            Registration.is_deleted == False,
            Tournament.is_deleted == False,
        )
        .order_by(Registration.registration_date.desc())
        .all()
    )
    return registrations




@router.get(
    "/registrations/{registration_id}/payment-screenshot",
    summary="View uploaded payment screenshot (Owner or Admin)",
)
def get_registration_payment_screenshot(
    registration_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reg = db.query(Registration).filter(Registration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registration not found.")

    is_admin_user = current_user.role == UserRole.ADMIN or current_user.email == settings.BOSS_ADMIN_EMAIL
    if reg.user_id != current_user.id and not is_admin_user:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this payment screenshot.")

    img_bytes = getattr(reg, "payment_screenshot_data", None)
    img_mime = getattr(reg, "payment_screenshot_mime", None)
    if not img_bytes or not img_mime:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No payment screenshot uploaded for this registration.")

    return Response(
        content=img_bytes,
        media_type=img_mime,
        headers={"Cache-Control": "private, max-age=120"},
    )


class VerifyQRPaymentPayload(BaseModel):
    action: str = Field(..., description="'approve' or 'reject'")
    note: Optional[str] = Field(None, max_length=300)


@router.patch(
    "/registrations/{registration_id}/verify-payment",
    response_model=RegistrationResponse,
    summary="Approve or reject a player's QR payment screenshot (Admin only)",
)
def verify_registration_payment(
    registration_id: int,
    payload: VerifyQRPaymentPayload,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    reg = db.query(Registration).filter(Registration.id == registration_id, Registration.is_deleted == False).first()
    if not reg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registration not found.")

    act = payload.action.strip().lower()
    if act not in ("approve", "reject"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Action must be 'approve' or 'reject'.")

    if act == "approve":
        reg.payment_status = PaymentStatus.COMPLETED
        reg.payment_verified_at = datetime.now(timezone.utc)
        reg.payment_admin_note = (payload.note or "").strip() or None
        reg.is_confirmed = True
    else:
        reg.payment_status = PaymentStatus.FAILED
        reg.payment_admin_note = (payload.note or "").strip() or "Payment screenshot could not be verified. Please re-upload a valid screenshot."

    db.commit()
    db.refresh(reg)
    return reg


@router.post(
    "/",
    response_model=TournamentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new tournament (Admin only)",
    description="Restricted to administrators. Creates an official FC or PES competition.",
)
def create_tournament(
    payload: TournamentCreate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> TournamentResponse:
    """
    Admin-only tournament creation.
    Ensures start_date is saved as absolute UTC and stores squad registration & knockout format settings.
    """
    start_dt = payload.start_date
    if start_dt.tzinfo is None:
        start_dt = start_dt.replace(tzinfo=timezone.utc)
    else:
        start_dt = start_dt.astimezone(timezone.utc)

    match_fmt = (getattr(payload, "match_format", None) or ("auction" if getattr(payload, "is_auction", False) else "individual")).lower()
    is_auc = (match_fmt == "auction") or bool(getattr(payload, "is_auction", False))
    t_size = int(getattr(payload, "team_size", 1) or (1 if match_fmt in ["individual", "auction"] else 2))

    new_tournament = Tournament(
        title=payload.title,
        game_type=payload.game_type,
        format_type=payload.format_type or TournamentFormat.KNOCKOUT,
        requires_squad_registration=bool(payload.requires_squad_registration),
        knockout_format=payload.knockout_format or KnockoutFormat.SINGLE_MATCH,
        is_auction=is_auc,
        match_format=match_fmt,
        team_size=t_size,
        registration_config=getattr(payload, "registration_config", None) or {},
        default_purse=float(payload.default_purse or 100.0),
        description=payload.description.strip() if payload.description else None,
        rules=payload.rules.strip() if payload.rules else None,
        rulebook_pdf_url=payload.rulebook_pdf_url.strip() if payload.rulebook_pdf_url else None,
        rulebook_pdf_filename=payload.rulebook_pdf_filename.strip() if payload.rulebook_pdf_filename else None,
        entry_fee=payload.entry_fee,
        prize_pool=payload.prize_pool,
        start_date=start_dt,
        status=TournamentStatus.UPCOMING,
        created_at=datetime.now(timezone.utc),
    )

    db.add(new_tournament)
    db.commit()
    db.refresh(new_tournament)

    return _serialize_tournament(new_tournament, 0)


class TournamentRegisterPayload(BaseModel):
    name: Optional[str] = None
    player_name: Optional[str] = None
    game_id: Optional[str] = None
    game_name: Optional[str] = None
    whatsapp: Optional[str] = None
    whatsapp_number: Optional[str] = None
    is_available_to_play: Optional[bool] = None
    is_confirmed: Optional[bool] = None
    squad_name: Optional[str] = None
    squad_players: Optional[List[str]] = None
    squad: Optional[List[str]] = None
    ovr_rating: Optional[int] = Field(None, description="Player in-game Overall Rating")
    team_name: Optional[str] = Field(None, description="Team or Club Name for Co-op / Squad tournaments")
    teammates: Optional[List[Dict[str, Any]]] = Field(default_factory=list, description="Array of partner/teammate entries for Co-op tournaments")
    custom_responses: Optional[Dict[str, Any]] = Field(default_factory=dict, description="Answers to custom registration questions")
    payment_reference: Optional[str] = Field(None, max_length=120, description="Optional UTR / UPI transaction reference")


@router.post(
    "/{id}/register",
    response_model=RegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register player for tournament",
    description="Registers the authenticated player after validating name, game_id, game_name, and tournament availability confirmation.",
)
def register_for_tournament(
    id: int,
    payload: Optional[TournamentRegisterPayload] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Registration:
    """
    Registers an authenticated player for tournament with ID {id}.
    Enforces business logic validations:
      1. Tournament must exist and be in 'upcoming' status.
      2. Player must complete basic entries: name, game_id, game_name.
      3. Player must check confirmation box indicating they are able to play.
      4. Player cannot register multiple times.
    """
    # Step 1: Verify tournament exists
    tournament = db.query(Tournament).filter(Tournament.id == id).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {id} does not exist.",
        )

    # Step 2: Ensure tournament is open for registration (status must be 'UPCOMING')
    curr_status = getattr(tournament.status, "value", str(tournament.status)).upper()
    if curr_status != "UPCOMING" or tournament.is_deleted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Registration closed. Tournament '{tournament.title}' is currently "
                f"'{curr_status}'."
            ),
        )

    # Step 3: Prevent duplicate registrations by the same user
    existing_registration = (
        db.query(Registration)
        .filter(
            Registration.user_id == current_user.id,
            Registration.tournament_id == tournament.id,
        )
        .first()
    )
    if existing_registration:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You are already registered for tournament '{tournament.title}'.",
        )

    # Step 4: Validate user registration entries
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Registration entries are required. Please fill in your name, game ID, game name, and confirm availability.",
        )

    submitted_name = (payload.name or payload.player_name or "").strip()
    if not submitted_name or len(submitted_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter your full name (minimum 2 characters).",
        )

    submitted_game_id = (payload.game_id or "").strip()
    if not submitted_game_id or len(submitted_game_id) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter your In-Game ID / Gamer Tag (minimum 2 characters).",
        )

    submitted_game_name = (payload.game_name or "").strip()
    if not submitted_game_name or len(submitted_game_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter your In-Game Name / IGN (minimum 2 characters).",
        )

    confirmed = payload.is_available_to_play is True or payload.is_confirmed is True
    if not confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must check the confirmation box indicating that you are able to play in this tournament.",
        )

    submitted_ovr = payload.ovr_rating
    if submitted_ovr is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current OVR / Rating is required.",
        )

    # Require linking the tournament's game first if user already has another game linked
    raw_game_type_chk = getattr(tournament, "game_type", None) or getattr(tournament, "game", None)
    game_str_chk = (raw_game_type_chk.value if hasattr(raw_game_type_chk, "value") else str(raw_game_type_chk or "")).lower()
    t_game_key_chk = "pes" if ("pes" in game_str_chk or "efootball" in game_str_chk or "konami" in game_str_chk) else ("fc" if ("fc" in game_str_chk or "fifa" in game_str_chk) else None)
    user_profiles = dict(getattr(current_user, "game_profiles", None) or {})
    if t_game_key_chk and user_profiles and not (user_profiles.get(t_game_key_chk) or {}).get("game_id"):
        label = "eFootball (PES)" if t_game_key_chk == "pes" else "EA Sports FC"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Please link your {label} profile in your Dashboard before registering for a {label} tournament.",
        )

    # Sync and update player profile with the latest verified details
    current_user.name = submitted_name
    current_user.game_id = submitted_game_id
    wa = (payload.whatsapp or payload.whatsapp_number or "").strip()
    if wa:
        current_user.whatsapp_number = wa
    db.commit()
    db.refresh(current_user)

    # Step 5: Format specific & Dynamic validations (Co-op and Custom Fields)
    t_format = (getattr(tournament, "match_format", None) or ("auction" if getattr(tournament, "is_auction", False) else "individual")).lower()
    t_size = int(getattr(tournament, "team_size", 1) or 1)
    reg_cfg = getattr(tournament, "registration_config", None) or {}

    submitted_team_name = (payload.team_name or "").strip()
    submitted_teammates = payload.teammates or []
    submitted_custom_responses = payload.custom_responses or {}

    # Unified Club / Team Name Selection (FCFS if organiser set club_list, otherwise free custom name)
    raw_club_list = reg_cfg.get("club_list") or []
    club_list = [str(c).strip() for c in raw_club_list if str(c).strip()]
    if club_list:
        if not submitted_team_name:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Please select an available club from the tournament's shortlisted club list.",
            )
        club_lookup = {c.lower(): c for c in club_list}
        canonical_club = club_lookup.get(submitted_team_name.lower())
        if not canonical_club:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"'{submitted_team_name}' is not in this tournament's official club list.",
            )
        already_taken = (
            db.query(Registration)
            .filter(
                Registration.tournament_id == tournament.id,
                Registration.is_deleted == False,
                Registration.team_name.isnot(None),
                func.lower(Registration.team_name) == canonical_club.lower(),
            )
            .first()
        )
        if already_taken:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Club '{canonical_club}' has already been claimed by another participant! Please pick another available club.",
            )
        submitted_team_name = canonical_club

    # Co-op / Team validations
    if t_format == "coop" or t_size > 1:
        needed_partners = max(1, t_size - 1)
        if len(submitted_teammates) < needed_partners:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"This {t_size}v{t_size} Co-op tournament requires details for {needed_partners} teammate(s).",
            )
        for idx, partner in enumerate(submitted_teammates[:needed_partners], start=1):
            p_name = (partner.get("name") or partner.get("player_name") or "").strip()
            p_id = (partner.get("game_id") or partner.get("gamer_tag") or "").strip()
            if not p_name:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Teammate #{idx} Name is required.",
                )
            if not p_id:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Teammate #{idx} Gamer / In-Game ID is required.",
                )

    # Dynamic custom fields validation
    custom_fields = reg_cfg.get("custom_fields", [])
    if isinstance(custom_fields, list):
        for field in custom_fields:
            if not isinstance(field, dict):
                continue
            f_key = field.get("key") or field.get("id")
            f_label = field.get("label") or f_key or "Custom Field"
            f_req = field.get("required", False)
            f_val = submitted_custom_responses.get(f_key)
            if f_req:
                if f_val is None or (isinstance(f_val, str) and not f_val.strip()) or (isinstance(f_val, bool) and not f_val):
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Field '{f_label}' is required.",
                    )

    # Step 6: Check squad registration if required by tournament
    raw_squad = payload.squad_players or payload.squad or []
    cleaned_squad = [p.strip() for p in raw_squad if p and p.strip()]
    if tournament.requires_squad_registration:
        if not cleaned_squad:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This tournament requires squad registration. Please submit between 1 and 25 in-game player names.",
            )
        if len(cleaned_squad) > 25:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"A maximum of 25 players are allowed in your squad. You submitted {len(cleaned_squad)}.",
            )

    # Step 7: Determine initial payment status based on entry_fee
    if tournament.entry_fee == 0:
        initial_payment_status = PaymentStatus.FREE
    else:
        # For paid tournaments, mark as pending awaiting checkout/payment hook
        initial_payment_status = PaymentStatus.PENDING

    # Step 8: Create and commit the registration record with full competitor details
    new_registration = Registration(
        user_id=current_user.id,
        tournament_id=tournament.id,
        payment_status=initial_payment_status,
        player_name=submitted_name,
        game_id=submitted_game_id,
        game_name=submitted_game_name,
        contact_number=wa or current_user.whatsapp_number,
        is_confirmed=True,
        ovr_rating=submitted_ovr,
        team_name=submitted_team_name if submitted_team_name else None,
        teammates=submitted_teammates,
        custom_responses=submitted_custom_responses,
        payment_reference=(payload.payment_reference or "").strip() or None,
    )

    db.add(new_registration)

    # Auto-link/sync game_profiles[game_key] if player hasn't linked this game yet
    raw_game_type = getattr(tournament, "game_type", None) or getattr(tournament, "game", None)
    game_str = (raw_game_type.value if hasattr(raw_game_type, "value") else str(raw_game_type or "")).lower()
    t_game_key = "pes" if ("pes" in game_str or "efootball" in game_str or "konami" in game_str) else ("fc" if ("fc" in game_str or "fifa" in game_str) else None)
    if t_game_key and submitted_game_id:
        db_user = db.query(User).filter(User.id == current_user.id).first()
        if db_user:
            profiles = dict(db_user.game_profiles or {})
            existing_gp = dict(profiles.get(t_game_key) or {})
            if not existing_gp.get("game_id"):
                existing_gp["game_id"] = submitted_game_id
                if submitted_team_name or submitted_game_name:
                    existing_gp.setdefault("team_name", submitted_team_name or submitted_game_name)
                if t_game_key == "fc" and submitted_ovr:
                    existing_gp.setdefault("ovr", submitted_ovr)
                elif t_game_key == "pes" and submitted_ovr and submitted_ovr > 150:
                    existing_gp.setdefault("collective_strength", submitted_ovr)
                existing_gp["updated_at"] = datetime.now(timezone.utc).isoformat()
                profiles[t_game_key] = existing_gp
                db_user.game_profiles = profiles
                flag_modified(db_user, "game_profiles")

    db.commit()
    db.refresh(new_registration)

    # Step 9: Persist TournamentSquad if squad players were provided
    if cleaned_squad:
        # Remove any existing squad for this tournament and user to prevent duplicates
        existing_squad = db.query(TournamentSquad).filter(
            TournamentSquad.tournament_id == tournament.id,
            TournamentSquad.user_id == current_user.id,
        ).first()
        if existing_squad:
            db.delete(existing_squad)
            db.commit()

        squad_title = (payload.squad_name or f"{submitted_name}'s Squad").strip()
        new_squad = TournamentSquad(
            tournament_id=tournament.id,
            user_id=current_user.id,
            squad_name=squad_title,
            created_at=datetime.now(timezone.utc),
        )
        db.add(new_squad)
        db.commit()
        db.refresh(new_squad)

        for p_name in cleaned_squad[:25]:
            player_record = SquadPlayer(
                squad_id=new_squad.id,
                player_name=p_name,
                created_at=datetime.now(timezone.utc),
            )
            db.add(player_record)
        db.commit()

    # Ensure display properties are mapped for immediate response
    new_registration.player_name = new_registration.display_player_name
    new_registration.game_id = new_registration.display_game_id
    new_registration.game_name = new_registration.display_game_name
    new_registration.contact_number = new_registration.display_contact_number

    return new_registration


@router.get(
    "/admin/all-registrations",
    response_model=List[RegistrationResponse],
    summary="Get all tournament registrations (Admin only)",
    description="Retrieve all tournament competitor entries with filtering and export capabilities.",
)
def get_all_registrations_admin(
    tournament_id: Optional[int] = Query(None, description="Optional tournament ID filter"),
    search: Optional[str] = Query(None, description="Filter by player name, game ID, or game name"),
    format: Optional[str] = Query("json", description="Export format: 'json' or 'csv'"),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """
    Admin master roster access: Returns all player registration entries across all tournaments.
    Supports CSV export for administrative documents and records.
    """
    query = db.query(Registration)
    if tournament_id is not None:
        query = query.filter(Registration.tournament_id == tournament_id)

    registrations = query.order_by(Registration.registration_date.desc()).all()

    # Populate fallback display properties for older or unlinked records
    for r in registrations:
        if not r.player_name:
            r.player_name = r.display_player_name
        if not r.game_id:
            r.game_id = r.display_game_id
        if not r.game_name:
            r.game_name = r.display_game_name
        if not r.contact_number:
            r.contact_number = r.display_contact_number

    # Apply search filter if provided
    if search and search.strip():
        term = search.strip().lower()
        registrations = [
            r for r in registrations
            if (r.player_name and term in r.player_name.lower())
            or (r.game_id and term in r.game_id.lower())
            or (r.game_name and term in r.game_name.lower())
            or (r.contact_number and term in r.contact_number.lower())
            or (r.tournament and term in r.tournament.title.lower())
        ]

    # If CSV format requested, generate and return downloadable file
    if format == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow([
            "Registration ID",
            "Tournament Title",
            "Esports Title",
            "Player Full Name",
            "Team Name",
            "Teammates",
            "Custom Responses",
            "In-Game ID (Gamer Tag)",
            "Game Name (IGN)",
            "WhatsApp / Contact",
            "Availability Confirmed",
            "Payment Status",
            "Registration Date (UTC)",
        ])

        for r in registrations:
            t_title = r.tournament.title if r.tournament else f"Tournament #{r.tournament_id}"
            t_game = r.tournament.game_type if r.tournament else "N/A"
            reg_date = r.registration_date.strftime("%Y-%m-%d %H:%M:%S") if r.registration_date else "N/A"
            teammates_str = "; ".join([f"{t.get('name', '')} ({t.get('game_id', '')})" for t in (r.teammates or []) if isinstance(t, dict)]) if r.teammates else "N/A"
            custom_str = "; ".join([f"{k}: {v}" for k, v in (r.custom_responses or {}).items()]) if r.custom_responses else "N/A"
            writer.writerow([
                r.id,
                t_title,
                t_game,
                r.player_name,
                r.team_name or "N/A",
                teammates_str,
                custom_str,
                r.game_id,
                r.game_name,
                r.contact_number or "N/A",
                "YES" if r.is_confirmed else "NO",
                r.payment_status.value if hasattr(r.payment_status, "value") else str(r.payment_status),
                reg_date,
            ])

        csv_content = "\ufeff" + output.getvalue()
        return Response(
            content=csv_content,
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": 'attachment; filename="phoenix_legends_all_registrations.csv"'
            },
        )

    return registrations




@router.get(
    "/registrations/{registration_id}/payment-screenshot",
    summary="View uploaded payment screenshot (Owner or Admin)",
)
def get_registration_payment_screenshot(
    registration_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reg = db.query(Registration).filter(Registration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registration not found.")

    is_admin_user = current_user.role == UserRole.ADMIN or current_user.email == settings.BOSS_ADMIN_EMAIL
    if reg.user_id != current_user.id and not is_admin_user:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this payment screenshot.")

    img_bytes = getattr(reg, "payment_screenshot_data", None)
    img_mime = getattr(reg, "payment_screenshot_mime", None)
    if not img_bytes or not img_mime:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No payment screenshot uploaded for this registration.")

    return Response(
        content=img_bytes,
        media_type=img_mime,
        headers={"Cache-Control": "private, max-age=120"},
    )


class VerifyQRPaymentPayload(BaseModel):
    action: str = Field(..., description="'approve' or 'reject'")
    note: Optional[str] = Field(None, max_length=300)


@router.patch(
    "/registrations/{registration_id}/verify-payment",
    response_model=RegistrationResponse,
    summary="Approve or reject a player's QR payment screenshot (Admin only)",
)
def verify_registration_payment(
    registration_id: int,
    payload: VerifyQRPaymentPayload,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    reg = db.query(Registration).filter(Registration.id == registration_id, Registration.is_deleted == False).first()
    if not reg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registration not found.")

    act = payload.action.strip().lower()
    if act not in ("approve", "reject"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Action must be 'approve' or 'reject'.")

    if act == "approve":
        reg.payment_status = PaymentStatus.COMPLETED
        reg.payment_verified_at = datetime.now(timezone.utc)
        reg.payment_admin_note = (payload.note or "").strip() or None
        reg.is_confirmed = True
    else:
        reg.payment_status = PaymentStatus.FAILED
        reg.payment_admin_note = (payload.note or "").strip() or "Payment screenshot could not be verified. Please re-upload a valid screenshot."

    db.commit()
    db.refresh(reg)
    return reg


@admin_router.delete(
    "/{tournament_id}/registrations/{user_id}",
    summary="Dismiss tournament competitor registration (Admin)",
    description="Locates competitor registration by tournament_id and user_id, deletes registration and associated squad records, and decrements tournament player count.",
)
@router.delete(
    "/admin/{tournament_id}/registrations/{user_id}",
    summary="Dismiss tournament competitor registration (Admin - Alias)",
)
@router.delete(
    "/{tournament_id}/registrations/{user_id}",
    summary="Dismiss tournament competitor registration (Admin - Tournament Scope)",
)
def dismiss_tournament_registration(
    tournament_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """
    Dismiss and revoke a competitor's registration for a tournament.
    Enforces that only authenticated admins can invoke this deletion.
    """
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id, Tournament.is_deleted == False).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {tournament_id} does not exist.",
        )

    registration = (
        db.query(Registration)
        .filter(
            Registration.tournament_id == tournament_id,
            Registration.user_id == user_id,
        )
        .first()
    )

    if not registration:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Registration record for user #{user_id} in tournament #{tournament_id} was not found.",
        )

    # 1. Clean up associated squad registration if present
    squad = (
        db.query(TournamentSquad)
        .filter(
            TournamentSquad.tournament_id == tournament_id,
            TournamentSquad.user_id == user_id,
        )
        .first()
    )
    if squad:
        db.delete(squad)

    # 2. Delete the registration record
    reg_id = registration.id
    db.delete(registration)

    # 3. Decrement tournament player count if maintained
    if hasattr(tournament, "registered_players_count") and getattr(tournament, "registered_players_count", 0):
        if tournament.registered_players_count > 0:
            tournament.registered_players_count -= 1

    db.commit()

    return {
        "message": f"Registration #{reg_id} for user #{user_id} in tournament #{tournament_id} was successfully dismissed.",
        "tournament_id": tournament_id,
        "user_id": user_id,
        "registration_id": reg_id,
    }


@router.get(
    "/{tournament_id}/roster-document",
    summary="Get official tournament competitor roster document",
    description="Returns a formatted official dossier of all registered competitors in JSON, CSV, or Markdown format.",
)
def get_tournament_roster_document(
    tournament_id: int,
    format: str = Query("json", description="Document format: 'json', 'csv', or 'markdown'"),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """
    Generates an official Federation Document for tournament competitors.
    Used by tournament administrators, organizers, and casters.
    """
    tournament = db.query(Tournament).filter(
        Tournament.id == tournament_id,
        Tournament.is_deleted == False,
        ~Tournament.status.in_(["ARCHIVED", "DRAFT", "archived", "draft"])
    ).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    registrations = (
        db.query(Registration)
        .filter(Registration.tournament_id == tournament_id)
        .order_by(Registration.registration_date.asc())
        .all()
    )

    for r in registrations:
        if not r.player_name:
            r.player_name = r.display_player_name
        if not r.game_id:
            r.game_id = r.display_game_id
        if not r.game_name:
            r.game_name = r.display_game_name
        if not r.contact_number:
            r.contact_number = r.display_contact_number

    doc_id = f"PL-ROSTER-{datetime.now(timezone.utc).year}-T{tournament_id}-{str(uuid.uuid4())[:8].upper()}"
    timestamp_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    # CSV Export
    if format == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow([
            "Slot #",
            "Registration ID",
            "Player Full Name",
            "In-Game ID (Gamer Tag)",
            "Game Name (IGN)",
            "WhatsApp / Contact",
            "Confirmed Able to Play",
            "Payment Status",
            "Registration Date (UTC)",
        ])

        for idx, r in enumerate(registrations, start=1):
            reg_date = r.registration_date.strftime("%Y-%m-%d %H:%M:%S") if r.registration_date else "N/A"
            writer.writerow([
                idx,
                r.id,
                r.player_name,
                r.game_id,
                r.game_name,
                r.contact_number or "N/A",
                "CONFIRMED" if r.is_confirmed else "PENDING",
                r.payment_status.value if hasattr(r.payment_status, "value") else str(r.payment_status),
                reg_date,
            ])

        csv_content = "\ufeff" + output.getvalue()
        filename = f"phoenix_legends_tournament_{tournament_id}_roster.csv"
        return Response(
            content=csv_content,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    # Markdown Export
    if format == "markdown":
        md_lines = [
            "# PHOENIX LEGENDS ESPORTS FEDERATION",
            "## OFFICIAL TOURNAMENT REGISTRATION DOSSIER",
            "",
            f"**Document Reference:** `{doc_id}`  ",
            f"**Generated:** {timestamp_str}  ",
            f"**Classification:** Official Federation Record  ",
            "",
            "---",
            "",
            "### TOURNAMENT SPECIFICATIONS",
            f"- **Tournament Title:** {tournament.title}",
            f"- **Esports Game Title:** {tournament.game_type}",
            f"- **Format:** {tournament.format_type or 'Knockout'}",
            f"- **Scheduled Start Date:** {tournament.start_date.strftime('%Y-%m-%d %H:%M UTC') if tournament.start_date else 'TBD'}",
            f"- **Prize Pool:** ${tournament.prize_pool}",
            f"- **Entry Fee:** {'FREE' if tournament.entry_fee == 0 else f'${tournament.entry_fee}'}",
            f"- **Total Confirmed Competitors:** {len(registrations)}",
            "",
            "---",
            "",
            "### REGISTERED COMPETITOR ROSTER",
            "",
            "| Slot | Full Name | Game ID / Gamer Tag | In-Game Name (IGN) | Contact / WhatsApp | Available | Payment Status | Enrolled Date |",
            "| :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |",
        ]

        for idx, r in enumerate(registrations, start=1):
            reg_date = r.registration_date.strftime("%Y-%m-%d %H:%M") if r.registration_date else "N/A"
            status_val = r.payment_status.value if hasattr(r.payment_status, "value") else str(r.payment_status)
            md_lines.append(
                f"| #{idx} | {r.player_name} | `{r.game_id}` | **{r.game_name}** | {r.contact_number or 'N/A'} | {'✅ YES' if r.is_confirmed else '❌ NO'} | {status_val.upper()} | {reg_date} |"
            )

        md_lines.extend([
            "",
            "---",
            "",
            "### ADMINISTRATIVE CERTIFICATION",
            "This document is an authentic registration roster for Phoenix Legends Esports. All listed players have submitted valid gamer credentials and confirmed availability to participate in the scheduled competition.",
            "",
            f"*Certified by: Phoenix Legends Federation Operations Desk — {timestamp_str}*",
        ])

        filename = f"phoenix_legends_tournament_{tournament_id}_roster.md"
        return Response(
            content="\n".join(md_lines),
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    # Default: JSON Document Structure
    return {
        "document_id": doc_id,
        "federation": "Phoenix Legends Esports Federation",
        "document_title": "Official Tournament Registration Dossier",
        "classification": "CONFIDENTIAL / OFFICIAL TOURNAMENT RECORD",
        "generated_at": timestamp_str,
        "tournament": {
            "id": tournament.id,
            "title": tournament.title,
            "game_type": tournament.game_type,
            "format_type": tournament.format_type,
            "entry_fee": tournament.entry_fee,
            "prize_pool": tournament.prize_pool,
            "start_date": tournament.start_date.isoformat() if tournament.start_date else None,
            "status": tournament.status,
        },
        "stats": {
            "total_registered": len(registrations),
            "confirmed_available": sum(1 for r in registrations if r.is_confirmed),
            "free_entries": sum(1 for r in registrations if r.payment_status == PaymentStatus.FREE),
            "paid_entries": sum(1 for r in registrations if r.payment_status == PaymentStatus.COMPLETED),
            "pending_entries": sum(1 for r in registrations if r.payment_status == PaymentStatus.PENDING),
        },
        "competitors": [
            {
                "slot_number": idx,
                "registration_id": r.id,
                "user_id": r.user_id,
                "player_name": r.player_name,
                "game_id": r.game_id,
                "game_name": r.game_name,
                "contact_number": r.contact_number,
                "is_confirmed": r.is_confirmed,
                "payment_status": r.payment_status,
                "registration_date": r.registration_date.isoformat() if r.registration_date else None,
                "account_username": r.user.username if r.user else None,
                "account_email": r.user.email if r.user else None,
            }
            for idx, r in enumerate(registrations, start=1)
        ],
    }


@router.get(
    "/{tournament_id}",
    response_model=TournamentResponse,
    summary="Get tournament details",
)
def get_tournament(tournament_id: int, db: Session = Depends(get_db)) -> TournamentResponse:
    """
    Returns single tournament with computed registered players count.
    """
    tournament = db.query(Tournament).filter(
        Tournament.id == tournament_id,
        Tournament.is_deleted == False,
        ~Tournament.status.in_(["ARCHIVED", "DRAFT", "archived", "draft"])
    ).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    reg_count = (
        db.query(func.count(Registration.id))
        .filter(Registration.tournament_id == tournament.id, Registration.is_deleted == False)
        .scalar()
        or 0
    )

    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]

    return _serialize_tournament(tournament, reg_count, taken_clubs=taken_clubs)


@router.get(
    "/{tournament_id}/available-clubs",
    summary="Get shortlisted and available clubs for a tournament (FCFS)",
)
def get_tournament_available_clubs(tournament_id: int, db: Session = Depends(get_db)):
    tournament = db.query(Tournament).filter(
        Tournament.id == tournament_id,
        Tournament.is_deleted == False,
    ).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    reg_cfg = getattr(tournament, "registration_config", None) or {}
    club_list = [str(c).strip() for c in (reg_cfg.get("club_list") or []) if str(c).strip()]
    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]
    taken_lower = {c.lower() for c in taken_clubs}
    available_clubs = [c for c in club_list if c.lower() not in taken_lower]

    return {
        "club_list": club_list,
        "taken_clubs": taken_clubs,
        "available_clubs": available_clubs,
    }


@router.patch(
    "/{tournament_id}",
    response_model=TournamentResponse,
    summary="Update tournament configuration (Admin only)",
    description="Updates tournament settings, match format, team size, registration config, and purse.",
)
@router.put(
    "/{tournament_id}",
    response_model=TournamentResponse,
    summary="Update tournament configuration (Admin only)",
)
def update_tournament(
    tournament_id: int,
    payload: TournamentUpdate = Body(...),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> TournamentResponse:
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found.")

    if payload.title is not None:
        tournament.title = payload.title.strip()
    if payload.game_type is not None:
        tournament.game_type = payload.game_type
    if payload.format_type is not None:
        tournament.format_type = payload.format_type
    if payload.requires_squad_registration is not None:
        tournament.requires_squad_registration = payload.requires_squad_registration
    if payload.knockout_format is not None:
        tournament.knockout_format = payload.knockout_format
    if payload.match_format is not None:
        tournament.match_format = payload.match_format.lower()
        if tournament.match_format == "auction":
            tournament.is_auction = True
    if payload.is_auction is not None:
        tournament.is_auction = payload.is_auction
        if payload.is_auction and tournament.match_format != "auction":
            tournament.match_format = "auction"
    if payload.team_size is not None:
        tournament.team_size = payload.team_size
    if payload.registration_config is not None:
        tournament.registration_config = payload.registration_config
    if payload.default_purse is not None:
        tournament.default_purse = payload.default_purse
    if payload.description is not None:
        tournament.description = payload.description.strip() or None
    if payload.rules is not None:
        tournament.rules = payload.rules.strip() or None
    if payload.rulebook_pdf_url is not None:
        cleaned_url = payload.rulebook_pdf_url.strip()
        if not cleaned_url:
            tournament.rulebook_pdf_url = None
            tournament.rulebook_pdf_filename = None
            tournament.rulebook_pdf_data = None
        else:
            tournament.rulebook_pdf_url = cleaned_url
            if cleaned_url.startswith(("http://", "https://")):
                tournament.rulebook_pdf_data = None
    if payload.rulebook_pdf_filename is not None:
        tournament.rulebook_pdf_filename = payload.rulebook_pdf_filename.strip() or None
    if payload.entry_fee is not None:
        tournament.entry_fee = payload.entry_fee
    if payload.prize_pool is not None:
        tournament.prize_pool = payload.prize_pool
    if payload.start_date is not None:
        tournament.start_date = payload.start_date
    if payload.status is not None:
        tournament.status = payload.status.value if hasattr(payload.status, "value") else str(payload.status)

    db.commit()
    db.refresh(tournament)

    reg_count = (
        db.query(func.count(Registration.id))
        .filter(Registration.tournament_id == tournament.id, Registration.is_deleted == False)
        .scalar()
        or 0
    )
    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]

    return _serialize_tournament(tournament, reg_count, taken_clubs=taken_clubs)


@router.get(
    "/{tournament_id}/available-clubs",
    summary="Get shortlisted and available clubs for a tournament (FCFS)",
)
def get_tournament_available_clubs(tournament_id: int, db: Session = Depends(get_db)):
    tournament = db.query(Tournament).filter(
        Tournament.id == tournament_id,
        Tournament.is_deleted == False,
    ).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    reg_cfg = getattr(tournament, "registration_config", None) or {}
    club_list = [str(c).strip() for c in (reg_cfg.get("club_list") or []) if str(c).strip()]
    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]
    taken_lower = {c.lower() for c in taken_clubs}
    available_clubs = [c for c in club_list if c.lower() not in taken_lower]

    return {
        "club_list": club_list,
        "taken_clubs": taken_clubs,
        "available_clubs": available_clubs,
    }


@router.patch(
    "/{tournament_id}/status",
    response_model=TournamentResponse,
    summary="Update tournament status (Admin)",
    description="Dynamically updates the lifecycle status of a tournament: 'DRAFT', 'UPCOMING', 'ONGOING', 'COMPLETED', 'ARCHIVED'."
)
def patch_tournament_status(
    tournament_id: int,
    payload: TournamentStatusUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):

    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(status_code=404, detail="Tournament not found")

    new_status = payload.status.value if hasattr(payload.status, "value") else str(payload.status).upper()
    tournament.status = new_status
    if new_status == "ARCHIVED":
        tournament.is_deleted = True
        if tournament.registrations:
            for reg in tournament.registrations:
                reg.is_deleted = True
    elif new_status in ("UPCOMING", "ONGOING", "COMPLETED", "DRAFT"):
        tournament.is_deleted = False
        if tournament.registrations:
            for reg in tournament.registrations:
                reg.is_deleted = False

    db.commit()
    db.refresh(tournament)

    reg_count = (
        db.query(func.count(Registration.id))
        .filter(Registration.tournament_id == tournament.id, Registration.is_deleted == False)
        .scalar() or 0
    )

    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]

    return _serialize_tournament(tournament, reg_count, taken_clubs=taken_clubs)


@router.get(
    "/{tournament_id}/available-clubs",
    summary="Get shortlisted and available clubs for a tournament (FCFS)",
)
def get_tournament_available_clubs(tournament_id: int, db: Session = Depends(get_db)):
    tournament = db.query(Tournament).filter(
        Tournament.id == tournament_id,
        Tournament.is_deleted == False,
    ).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    reg_cfg = getattr(tournament, "registration_config", None) or {}
    club_list = [str(c).strip() for c in (reg_cfg.get("club_list") or []) if str(c).strip()]
    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]
    taken_lower = {c.lower() for c in taken_clubs}
    available_clubs = [c for c in club_list if c.lower() not in taken_lower]

    return {
        "club_list": club_list,
        "taken_clubs": taken_clubs,
        "available_clubs": available_clubs,
    }


def _sanitize_pdf_filename(raw_name: Optional[str], tournament_id: int) -> str:
    base = (raw_name or "").replace("\\", "/").split("/")[-1].strip()
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    if not cleaned:
        cleaned = f"tournament_{tournament_id}_rulebook.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned = f"{cleaned}.pdf"
    return cleaned[:200]


@router.post(
    "/{tournament_id}/rulebook-pdf",
    response_model=TournamentResponse,
    summary="Upload a PDF rulebook for a tournament (Admin only)",
    description="Stores an official PDF rulebook (max 10 MB) in the database for persistent player viewing/downloading.",
)
async def upload_tournament_rulebook_pdf(
    tournament_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> TournamentResponse:
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found.")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded PDF file is empty.")
    if len(content) > MAX_RULEBOOK_PDF_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="PDF file is too large. Maximum allowed size is 10 MB.",
        )
    if not content.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file format. Please upload a valid PDF document.",
        )

    safe_name = _sanitize_pdf_filename(file.filename, tournament_id)
    tournament.rulebook_pdf_data = content
    tournament.rulebook_pdf_filename = safe_name
    tournament.rulebook_pdf_url = f"/api/tournaments/{tournament_id}/rulebook-pdf"

    db.commit()
    db.refresh(tournament)

    reg_count = (
        db.query(func.count(Registration.id))
        .filter(Registration.tournament_id == tournament.id, Registration.is_deleted == False)
        .scalar()
        or 0
    )
    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]

    return _serialize_tournament(tournament, reg_count, taken_clubs=taken_clubs)


@router.get(
    "/{tournament_id}/available-clubs",
    summary="Get shortlisted and available clubs for a tournament (FCFS)",
)
def get_tournament_available_clubs(tournament_id: int, db: Session = Depends(get_db)):
    tournament = db.query(Tournament).filter(
        Tournament.id == tournament_id,
        Tournament.is_deleted == False,
    ).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    reg_cfg = getattr(tournament, "registration_config", None) or {}
    club_list = [str(c).strip() for c in (reg_cfg.get("club_list") or []) if str(c).strip()]
    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]
    taken_lower = {c.lower() for c in taken_clubs}
    available_clubs = [c for c in club_list if c.lower() not in taken_lower]

    return {
        "club_list": club_list,
        "taken_clubs": taken_clubs,
        "available_clubs": available_clubs,
    }


@router.get(
    "/{tournament_id}/rulebook-pdf",
    summary="View or download tournament PDF rulebook",
    description="Streams the uploaded tournament PDF rulebook inline or as an attachment (?download=true).",
)
def get_tournament_rulebook_pdf(
    tournament_id: int,
    download: bool = Query(False, description="Set true to force browser file download"),
    db: Session = Depends(get_db),
):
    tournament = (
        db.query(Tournament)
        .filter(Tournament.id == tournament_id, Tournament.is_deleted == False)
        .first()
    )
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found.")

    pdf_bytes = getattr(tournament, "rulebook_pdf_data", None)
    if pdf_bytes:
        filename = _sanitize_pdf_filename(getattr(tournament, "rulebook_pdf_filename", None), tournament_id)
        disposition = "attachment" if download else "inline"
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'{disposition}; filename="{filename}"',
                "Cache-Control": "public, max-age=300",
            },
        )

    ext_url = getattr(tournament, "rulebook_pdf_url", None)
    if ext_url and ext_url.startswith(("http://", "https://")):
        return RedirectResponse(url=ext_url)

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="No PDF rulebook is attached to this tournament.",
    )


@router.delete(
    "/{tournament_id}/rulebook-pdf",
    response_model=TournamentResponse,
    summary="Remove PDF rulebook from tournament (Admin only)",
)
def delete_tournament_rulebook_pdf(
    tournament_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> TournamentResponse:
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found.")

    tournament.rulebook_pdf_data = None
    tournament.rulebook_pdf_filename = None
    tournament.rulebook_pdf_url = None
    db.commit()
    db.refresh(tournament)

    reg_count = (
        db.query(func.count(Registration.id))
        .filter(Registration.tournament_id == tournament.id, Registration.is_deleted == False)
        .scalar()
        or 0
    )
    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]

    return _serialize_tournament(tournament, reg_count, taken_clubs=taken_clubs)


@router.get(
    "/{tournament_id}/available-clubs",
    summary="Get shortlisted and available clubs for a tournament (FCFS)",
)
def get_tournament_available_clubs(tournament_id: int, db: Session = Depends(get_db)):
    tournament = db.query(Tournament).filter(
        Tournament.id == tournament_id,
        Tournament.is_deleted == False,
    ).first()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found")

    reg_cfg = getattr(tournament, "registration_config", None) or {}
    club_list = [str(c).strip() for c in (reg_cfg.get("club_list") or []) if str(c).strip()]
    taken_rows = (
        db.query(Registration.team_name)
        .filter(
            Registration.tournament_id == tournament.id,
            Registration.is_deleted == False,
            Registration.team_name.isnot(None),
        )
        .all()
    )
    taken_clubs = [str(row[0]).strip() for row in taken_rows if row[0] and str(row[0]).strip()]
    taken_lower = {c.lower() for c in taken_clubs}
    available_clubs = [c for c in club_list if c.lower() not in taken_lower]

    return {
        "club_list": club_list,
        "taken_clubs": taken_clubs,
        "available_clubs": available_clubs,
    }


@router.get(
    "/{tournament_id}/registrations",
    response_model=List[RegistrationResponse],
    summary="List tournament registrations",
)
def list_tournament_registrations(
    tournament_id: int,
    db: Session = Depends(get_db),
) -> List[Registration]:
    """
    Returns confirmed/approved player registrations for a specific tournament.
    Pending or rejected paid entries are excluded until verified by an admin.
    """
    registrations = (
        db.query(Registration)
        .filter(
            Registration.tournament_id == tournament_id,
            Registration.is_deleted == False,
            Registration.payment_status.in_([
                PaymentStatus.FREE,
                PaymentStatus.COMPLETED,
                PaymentStatus.PAID,
            ]),
        )
        .order_by(Registration.registration_date.asc())
        .all()
    )

    for r in registrations:
        if not r.player_name:
            r.player_name = r.display_player_name
        if not r.game_id:
            r.game_id = r.display_game_id
        if not r.game_name:
            r.game_name = r.display_game_name
        # Force-load user & tournament before expunging so Pydantic can serialize safely
        _ = r.user
        _ = r.tournament

    db.expunge_all()

    for r in registrations:
        # Never expose private phone/WhatsApp or payment proof details on public roster
        r.contact_number = None
        r.payment_reference = None
        r.payment_admin_note = None
        if r.user:
            r.user.whatsapp_number = None

    return registrations


MAX_PAYMENT_SCREENSHOT_BYTES = 5 * 1024 * 1024  # 5 MB


def _detect_screenshot_mime(content: bytes) -> Optional[str]:
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"RIFF") and content[8:12] == b"WEBP":
        return "image/webp"
    return None


@router.post(
    "/registrations/{registration_id}/payment-screenshot",
    response_model=RegistrationResponse,
    summary="Upload payment screenshot for a tournament registration",
)
async def upload_registration_payment_screenshot(
    registration_id: int,
    file: UploadFile = File(...),
    payment_reference: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reg = db.query(Registration).filter(Registration.id == registration_id, Registration.is_deleted == False).first()
    if not reg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registration not found.")

    is_admin_user = current_user.role == UserRole.ADMIN or current_user.email == settings.BOSS_ADMIN_EMAIL
    if reg.user_id != current_user.id and not is_admin_user:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only upload payment proof for your own registration.")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded screenshot is empty.")
    if len(content) > MAX_PAYMENT_SCREENSHOT_BYTES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Payment screenshot must be 5 MB or smaller.")

    mime = _detect_screenshot_mime(content)
    if not mime:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image format. Please upload a PNG, JPG, or WEBP screenshot.",
        )

    reg.payment_screenshot_data = content
    reg.payment_screenshot_mime = mime
    if payment_reference is not None and payment_reference.strip():
        reg.payment_reference = payment_reference.strip()[:120]

    # If previously rejected, reset back to pending for re-verification
    if reg.payment_status == PaymentStatus.FAILED:
        reg.payment_status = PaymentStatus.PENDING
        reg.payment_admin_note = None

    db.commit()
    db.refresh(reg)
    return reg


@router.get(
    "/registrations/{registration_id}/payment-screenshot",
    summary="View uploaded payment screenshot (Owner or Admin)",
)
def get_registration_payment_screenshot(
    registration_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reg = db.query(Registration).filter(Registration.id == registration_id).first()
    if not reg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registration not found.")

    is_admin_user = current_user.role == UserRole.ADMIN or current_user.email == settings.BOSS_ADMIN_EMAIL
    if reg.user_id != current_user.id and not is_admin_user:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this payment screenshot.")

    img_bytes = getattr(reg, "payment_screenshot_data", None)
    img_mime = getattr(reg, "payment_screenshot_mime", None)
    if not img_bytes or not img_mime:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No payment screenshot uploaded for this registration.")

    return Response(
        content=img_bytes,
        media_type=img_mime,
        headers={"Cache-Control": "private, max-age=120"},
    )


class VerifyQRPaymentPayload(BaseModel):
    action: str = Field(..., description="'approve' or 'reject'")
    note: Optional[str] = Field(None, max_length=300)


@router.patch(
    "/registrations/{registration_id}/verify-payment",
    response_model=RegistrationResponse,
    summary="Approve or reject a player's QR payment screenshot (Admin only)",
)
def verify_registration_payment(
    registration_id: int,
    payload: VerifyQRPaymentPayload,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    reg = db.query(Registration).filter(Registration.id == registration_id, Registration.is_deleted == False).first()
    if not reg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registration not found.")

    act = payload.action.strip().lower()
    if act not in ("approve", "reject"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Action must be 'approve' or 'reject'.")

    if act == "approve":
        reg.payment_status = PaymentStatus.COMPLETED
        reg.payment_verified_at = datetime.now(timezone.utc)
        reg.payment_admin_note = (payload.note or "").strip() or None
        reg.is_confirmed = True
    else:
        reg.payment_status = PaymentStatus.FAILED
        reg.payment_admin_note = (payload.note or "").strip() or "Payment screenshot could not be verified. Please re-upload a valid screenshot."

    db.commit()
    db.refresh(reg)
    return reg


@router.get(
    "/{tournament_id}/squads",
    response_model=List[TournamentSquadResponse],
    summary="Fetch all competitor registered 25-man squads for tournament",
)
def get_tournament_squads(
    tournament_id: int,
    db: Session = Depends(get_db),
) -> List[TournamentSquadResponse]:
    """
    Returns all registered squads and their 25-man rosters for a tournament.
    """
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id, Tournament.is_deleted == False).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {tournament_id} not found.",
        )

    squads = (
        db.query(TournamentSquad)
        .filter(TournamentSquad.tournament_id == tournament_id)
        .all()
    )

    results: List[TournamentSquadResponse] = []
    for s in squads:
        u = db.query(User).filter(User.id == s.user_id).first()
        players_resp = [
            SquadPlayerResponse(
                id=p.id,
                squad_id=p.squad_id,
                player_name=p.player_name,
                jersey_number=p.jersey_number,
                position=p.position,
                created_at=p.created_at,
            )
            for p in s.players
        ]
        results.append(
            TournamentSquadResponse(
                id=s.id,
                tournament_id=s.tournament_id,
                user_id=s.user_id,
                squad_name=s.squad_name,
                created_at=s.created_at,
                players=players_resp,
                user_username=u.username if u else None,
                user_name=u.name if u else None,
            )
        )

    return results


@router.get(
    "/{tournament_id}/my-squad",
    response_model=Optional[TournamentSquadResponse],
    summary="Fetch current logged-in competitor's squad",
)
def get_my_tournament_squad(
    tournament_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Optional[TournamentSquadResponse]:
    """
    Returns current competitor's registered squad for this tournament.
    """
    squad = (
        db.query(TournamentSquad)
        .filter(
            TournamentSquad.tournament_id == tournament_id,
            TournamentSquad.user_id == current_user.id,
        )
        .first()
    )
    if not squad:
        return None

    players_resp = [
        SquadPlayerResponse(
            id=p.id,
            squad_id=p.squad_id,
            player_name=p.player_name,
            jersey_number=p.jersey_number,
            position=p.position,
            created_at=p.created_at,
        )
        for p in squad.players
    ]
    return TournamentSquadResponse(
        id=squad.id,
        tournament_id=squad.tournament_id,
        user_id=squad.user_id,
        squad_name=squad.squad_name,
        created_at=squad.created_at,
        players=players_resp,
        user_username=current_user.username,
        user_name=current_user.name,
    )


@router.post(
    "/{tournament_id}/generate-bracket",
    response_model=List[MatchFixtureResponse],
    summary="Generate Knockout Bracket from Group Standings (Admin only)",
    description="Reads top players from Group Stage standings (based on Points, then GD, then GF) and auto-generates linked knockout match fixtures with next_match_id tree links.",
)
@admin_router.post(
    "/{tournament_id}/generate-bracket",
    response_model=List[MatchFixtureResponse],
    include_in_schema=False,
)
def generate_knockout_bracket(
    tournament_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> List[MatchFixture]:
    """
    Auto-generates the Knockout Match records from the top players of the Group Stage.
    Creates a linked tree structure where preliminary round matches link to parent rounds via next_match_id.
    """
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id, Tournament.is_deleted == False).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {tournament_id} not found.",
        )

    # 1. Gather all existing group/round-robin fixtures and calculate standings
    existing_fixtures = (
        db.query(MatchFixture)
        .filter(MatchFixture.tournament_id == tournament_id)
        .all()
    )

    class PlayerStat:
        def __init__(self, pid: int):
            self.pid = pid
            self.points = 0
            self.goals_for = 0
            self.goals_against = 0
            self.goal_diff = 0

    stage_stats: Dict[str, Dict[int, PlayerStat]] = {}
    for f in existing_fixtures:
        # Exclude knockout stages from points calculation
        if f.stage in ("Quarterfinal", "Quarter-Final", "Semifinal", "Semi-Final", "Final"):
            continue
        stage = f.stage or "Group"
        if stage not in stage_stats:
            stage_stats[stage] = {}
        for pid in [f.player1_id, f.player2_id]:
            if pid and pid not in stage_stats[stage]:
                stage_stats[stage][pid] = PlayerStat(pid)

        if f.is_completed and f.player1_id and f.player2_id:
            s1 = f.player1_score or 0
            s2 = f.player2_score or 0
            p1 = stage_stats[stage][f.player1_id]
            p2 = stage_stats[stage][f.player2_id]
            p1.goals_for += s1
            p1.goals_against += s2
            p2.goals_for += s2
            p2.goals_against += s1
            if s1 > s2:
                p1.points += 3
            elif s2 > s1:
                p2.points += 3
            else:
                p1.points += 1
                p2.points += 1
            p1.goal_diff = p1.goals_for - p1.goals_against
            p2.goal_diff = p2.goals_for - p2.goals_against

    # Determine qualifying seeds
    qualifying_players: List[int] = []

    # If distinct groups exist (e.g. Group A, Group B)
    group_keys = [k for k in stage_stats.keys() if "group" in k.lower()]
    if len(group_keys) >= 2:
        sorted_groups = {}
        for gk in sorted(group_keys):
            sorted_players = sorted(
                stage_stats[gk].values(),
                key=lambda x: (x.points, x.goal_diff, x.goals_for),
                reverse=True,
            )
            sorted_groups[gk] = [p.pid for p in sorted_players]

        g_a = sorted_groups.get(group_keys[0], [])
        g_b = sorted_groups.get(group_keys[1], [])

        if len(g_a) >= 4 and len(g_b) >= 4:
            # 8 players: A1 vs B4, B2 vs A3, B1 vs A4, A2 vs B3
            qualifying_players = [g_a[0], g_b[3], g_b[1], g_a[2], g_b[0], g_a[3], g_a[1], g_b[2]]
        elif len(g_a) >= 2 and len(g_b) >= 2:
            # 4 players: A1 vs B2, B1 vs A2
            qualifying_players = [g_a[0], g_b[1], g_b[0], g_a[1]]
        else:
            qualifying_players = (g_a + g_b)[:8]
    elif stage_stats:
        overall_players: Dict[int, PlayerStat] = {}
        for s_dict in stage_stats.values():
            for pid, st in s_dict.items():
                if pid not in overall_players:
                    overall_players[pid] = PlayerStat(pid)
                overall_players[pid].points += st.points
                overall_players[pid].goals_for += st.goals_for
                overall_players[pid].goals_against += st.goals_against
                overall_players[pid].goal_diff += st.goal_diff

        sorted_all = sorted(
            overall_players.values(),
            key=lambda x: (x.points, x.goal_diff, x.goals_for),
            reverse=True,
        )
        qualifying_players = [p.pid for p in sorted_all]

    # Fallback to registered users if standings are insufficient
    if len(qualifying_players) < 2:
        registrations = (
            db.query(Registration)
            .filter(Registration.tournament_id == tournament_id)
            .all()
        )
        reg_ids = [r.user_id for r in registrations if r.user_id]
        for rid in reg_ids:
            if rid not in qualifying_players:
                qualifying_players.append(rid)

    if len(qualifying_players) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least 2 qualified or registered players are required to generate a knockout bracket.",
        )

    # 2. Clear out existing knockout matches to prevent duplication on re-generation
    knockout_stages = ("Quarterfinal", "Quarter-Final", "Semifinal", "Semi-Final", "Final")
    db.query(MatchFixture).filter(
        MatchFixture.tournament_id == tournament_id,
        MatchFixture.stage.in_(knockout_stages),
    ).delete(synchronize_session=False)
    db.commit()

    created_knockouts: List[MatchFixture] = []
    count = len(qualifying_players)

    if count >= 8:
        # 8-player bracket: 4 Quarterfinals -> 2 Semifinals -> 1 Final
        final_m = MatchFixture(
            tournament_id=tournament_id,
            stage="Final",
            player1_id=None,
            player2_id=None,
            next_match_id=None,
            is_completed=False,
        )
        db.add(final_m)
        db.flush()

        sf1 = MatchFixture(
            tournament_id=tournament_id,
            stage="Semifinal",
            player1_id=None,
            player2_id=None,
            next_match_id=final_m.id,
            is_completed=False,
        )
        sf2 = MatchFixture(
            tournament_id=tournament_id,
            stage="Semifinal",
            player1_id=None,
            player2_id=None,
            next_match_id=final_m.id,
            is_completed=False,
        )
        db.add_all([sf1, sf2])
        db.flush()

        qf1 = MatchFixture(
            tournament_id=tournament_id,
            stage="Quarterfinal",
            player1_id=qualifying_players[0],
            player2_id=qualifying_players[1],
            next_match_id=sf1.id,
            is_completed=False,
        )
        qf2 = MatchFixture(
            tournament_id=tournament_id,
            stage="Quarterfinal",
            player1_id=qualifying_players[2],
            player2_id=qualifying_players[3],
            next_match_id=sf1.id,
            is_completed=False,
        )
        qf3 = MatchFixture(
            tournament_id=tournament_id,
            stage="Quarterfinal",
            player1_id=qualifying_players[4],
            player2_id=qualifying_players[5],
            next_match_id=sf2.id,
            is_completed=False,
        )
        qf4 = MatchFixture(
            tournament_id=tournament_id,
            stage="Quarterfinal",
            player1_id=qualifying_players[6],
            player2_id=qualifying_players[7],
            next_match_id=sf2.id,
            is_completed=False,
        )
        db.add_all([qf1, qf2, qf3, qf4])
        db.commit()

        for m in [qf1, qf2, qf3, qf4, sf1, sf2, final_m]:
            db.refresh(m)
            created_knockouts.append(m)

    elif count >= 4:
        # 4-player bracket: 2 Semifinals -> 1 Final
        final_m = MatchFixture(
            tournament_id=tournament_id,
            stage="Final",
            player1_id=None,
            player2_id=None,
            next_match_id=None,
            is_completed=False,
        )
        db.add(final_m)
        db.flush()

        sf1 = MatchFixture(
            tournament_id=tournament_id,
            stage="Semifinal",
            player1_id=qualifying_players[0],
            player2_id=qualifying_players[1],
            next_match_id=final_m.id,
            is_completed=False,
        )
        sf2 = MatchFixture(
            tournament_id=tournament_id,
            stage="Semifinal",
            player1_id=qualifying_players[2],
            player2_id=qualifying_players[3],
            next_match_id=final_m.id,
            is_completed=False,
        )
        db.add_all([sf1, sf2])
        db.commit()

        for m in [sf1, sf2, final_m]:
            db.refresh(m)
            created_knockouts.append(m)

    else:
        # 2 players: Direct Final
        final_m = MatchFixture(
            tournament_id=tournament_id,
            stage="Final",
            player1_id=qualifying_players[0],
            player2_id=qualifying_players[1],
            next_match_id=None,
            is_completed=False,
        )
        db.add(final_m)
        db.commit()
        db.refresh(final_m)
        created_knockouts.append(final_m)

    return created_knockouts


@admin_router.delete(
    "/archived/purge",
    summary="Permanently delete all archived/soft-deleted tournaments (Boss Admin only)",
)
def purge_archived_tournaments(
    db: Session = Depends(get_db),
    boss_user: User = Depends(require_boss_admin),
):
    archived_items = (
        db.query(Tournament)
        .filter(
            (Tournament.is_deleted == True) | (Tournament.status == TournamentStatus.ARCHIVED)
        )
        .all()
    )
    count = len(archived_items)
    for t in archived_items:
        db.delete(t)
    db.commit()
    return {
        "deleted_count": count,
        "message": f"Permanently deleted {count} archived tournament(s).",
    }


@admin_router.delete(
    "/{tournament_id}/permanent",
    summary="Permanently delete a tournament and all its records (Boss Admin only)",
)
def permanent_delete_tournament(
    tournament_id: int,
    db: Session = Depends(get_db),
    boss_user: User = Depends(require_boss_admin),
):
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament #{tournament_id} not found.",
        )
    title = tournament.title
    db.delete(tournament)
    db.commit()
    return {
        "deleted_id": tournament_id,
        "message": f"Tournament '{title}' (#{tournament_id}) permanently deleted.",
    }