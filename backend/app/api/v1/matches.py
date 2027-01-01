"""
Match Fixtures and Standings API Router.
=========================================
Manages tournament match fixtures, score updating,
fixture generation, and live standings points table calculation.
"""

import os
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.core.config import settings
from app.db.session import get_db, SessionLocal
from app.api.deps import require_admin, require_executive, get_current_user
from app.models.user import User, UserRole
from app.models.tournament import Tournament, TournamentFormat
from app.models.registration import Registration
from app.models.match import MatchFixture
from app.models.match_event import MatchEvent, MatchEventType
from app.models.squad import TournamentSquad, SquadPlayer
from app.schemas.match import (
    MatchFixtureCreate,
    MatchFixtureUpdate,
    MatchFixtureResponse,
)
from app.schemas.match_event import (
    MatchEventResponse,
    OfficialMatchResultPayload,
)

try:
    import google.generativeai as genai
except ImportError:
    genai = None

router = APIRouter(tags=["Matches & Fixtures"])


class StandingRow(BaseModel):
    player_id: int
    username: str
    name: Optional[str] = None
    display_name: Optional[str] = None
    player_name: Optional[str] = None
    game_id: Optional[str] = None
    stage: str
    # Full names
    played: int = 0
    won: int = 0
    drawn: int = 0
    lost: int = 0
    goals_for: int = 0
    goals_against: int = 0
    goal_difference: int = 0
    points: int = 0
    # Required Phase 4 standard table columns: MP, W, D, L, GF, GA, GD, Pts
    mp: int = 0
    w: int = 0
    d: int = 0
    l: int = 0
    gf: int = 0
    ga: int = 0
    gd: int = 0
    pts: int = 0


class TournamentStandingsResponse(BaseModel):
    tournament_id: int
    format_type: str
    standings: List[StandingRow]
    groups: Dict[str, List[StandingRow]]


class PlayerStatItem(BaseModel):
    rank: int = 1
    squad_player_id: Optional[int] = None
    player_name: str
    competitor_id: Optional[int] = None
    competitor_username: str
    competitor_name: Optional[str] = None
    count: int = 0


class TournamentStatsResponse(BaseModel):
    tournament_id: int
    top_scorers: List[PlayerStatItem] = []
    yellow_cards: List[PlayerStatItem] = []
    red_cards: List[PlayerStatItem] = []


class OfficialMatchResultResponse(BaseModel):
    message: str
    fixture_id: int
    player1_score: int
    player2_score: int
    verified_winner_id: Optional[int] = None
    is_completed: bool
    events: List[MatchEventResponse] = []
    match_report: Optional[str] = None


def generate_ai_match_recap(match_id: int, db: Session) -> Optional[str]:
    """
    Generates a dramatic 3-paragraph esports sports journalism recap using gemini-1.5-pro.
    Gathers match metadata and official MatchEvent logs.
    """
    fixture = db.query(MatchFixture).filter(MatchFixture.id == match_id).first()
    if not fixture:
        return None

    p1_name = fixture.player1.username if fixture.player1 else f"Competitor #{fixture.player1_id}"
    p2_name = fixture.player2.username if fixture.player2 else f"Competitor #{fixture.player2_id}"
    s1 = fixture.player1_score or 0
    s2 = fixture.player2_score or 0
    stage = fixture.stage or "Knockout"
    game_title = fixture.tournament.game_type if (fixture.tournament and fixture.tournament.game_type) else "EA Sports FC / eFootball"

    events = (
        db.query(MatchEvent)
        .filter(MatchEvent.match_id == match_id)
        .order_by(MatchEvent.minute.asc())
        .all()
    )

    event_lines = []
    for ev in events:
        p_name = ev.squad_player.player_name if ev.squad_player else "Competitor"
        et = ev.event_type.value if hasattr(ev.event_type, "value") else str(ev.event_type)
        event_lines.append(f"- Minute {ev.minute}': {et} ({p_name})")

    events_summary = "\n".join(event_lines) if event_lines else "No individual player card/goal logs recorded."

    prompt = f"""
You are an elite esports sports journalist covering premier competitive {game_title} at the Phoenix Legends Championship.

Write an electrifying, dramatic 3-paragraph match report for the following official fixture:

[MATCH SUMMARY]
Tournament Stage: {stage}
Fixture: {p1_name} vs {p2_name}
Final Score: {p1_name} {s1} - {s2} {p2_name}
Winner: {p1_name if s1 > s2 else p2_name if s2 > s1 else 'Honors even in a gripping stalemate'}

[OFFICIAL MATCH TIMELINE & EVENTS]
{events_summary}

[STRICT GUIDELINES]
- Paragraph 1: Atmospheric arena buildup, kickoff tactics, high press, tactical setups, and the explosive opening exchanges. Use authentic competitive EA Sports FC / eFootball esports terminology.
- Paragraph 2: Mid-match momentum swings, pivotal goals, key defensive stops, referee card drama, and tactical adjustments detailed in the timeline.
- Paragraph 3: The thrilling climax, celebrating the winner's decisive composure or the dramatic draw, and the high-stakes implications for the Phoenix Legends championship standings.
- Output exactly 3 well-structured paragraphs with zero markdown headings or greeting intros.
"""

    api_key = settings.GEMINI_API_KEY or os.getenv("GEMINI_API_KEY")

    if not api_key or not genai:
        fallback = (
            f"Under the blinding stadium floodlights of the Phoenix Legends Arena, {p1_name} and {p2_name} locked horns in an unforgettable {stage} battle. From the opening referee whistle, both elite competitors pushed their digital tactical setups to the absolute limit, trading thunderous counter-attacks and vying fiercely for control of the midfield tempo in front of a breathless global audience.\n\n"
            f"As the contest wore on, momentum oscillated dramatically across every critical turnover. With the scoreline locked at {s1} - {s2}, each registered timeline breakthrough tested the composure and defensive resilience of both contestants under searing championship pressure.\n\n"
            f"When the final whistle officially brought hostilities to a close, {'the spoils belonged to ' + (p1_name if s1 > s2 else p2_name) + ' in a masterclass of clutch execution' if s1 != s2 else 'both warriors shared the honors in an epic tactical deadlock'}. This memorable chapter will resonate across the Phoenix Legends tournament brackets as the race for the championship title intensifies."
        )
        fixture.match_report = fallback
        db.commit()
        return fallback

    try:
        genai.configure(api_key=api_key)
        model = genai.GenerativeModel("gemini-2.5-flash")
        response = model.generate_content(prompt)
        report = response.text.strip()
        fixture.match_report = report
        db.commit()
        return report
    except Exception:
        fallback = (
            f"Under the blinding stadium floodlights of the Phoenix Legends Arena, {p1_name} and {p2_name} locked horns in an unforgettable {stage} battle. From the opening referee whistle, both elite competitors pushed their digital tactical setups to the absolute limit, trading thunderous counter-attacks and vying fiercely for control of the midfield tempo in front of a breathless global audience.\n\n"
            f"As the contest wore on, momentum oscillated dramatically across every critical turnover. With the scoreline locked at {s1} - {s2}, each registered timeline breakthrough tested the composure and defensive resilience of both contestants under searing championship pressure.\n\n"
            f"When the final whistle officially brought hostilities to a close, {'the spoils belonged to ' + (p1_name if s1 > s2 else p2_name) + ' in a masterclass of clutch execution' if s1 != s2 else 'both warriors shared the honors in an epic tactical deadlock'}. This memorable chapter will resonate across the Phoenix Legends tournament brackets as the race for the championship title intensifies."
        )
        fixture.match_report = fallback
        db.commit()
        return fallback


def generate_ai_match_recap_task(match_id: int):
    """Background task runner for AI match recap generation."""
    db = SessionLocal()
    try:
        generate_ai_match_recap(match_id, db)
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
    finally:
        try:
            db.close()
        except Exception:
            pass



def _resolve_competitor_display_name(
    tournament: Optional[Tournament],
    reg: Optional[Registration],
    user: Optional[User],
    fallback_id: Optional[int] = None,
) -> str:
    """
    Resolve fixture/standings display name:
    - Duo / Co-op / Squad tournaments: Team / Club Name gets highest priority (e.g. 'Real Madrid' vs 'FC Barcelona').
    - Solo tournaments: Participant Name gets highest priority.
    """
    is_team_mode = False
    if tournament is not None:
        m_fmt = (getattr(tournament, "match_format", None) or "").lower()
        t_sz = int(getattr(tournament, "team_size", 1) or 1)
        is_team_mode = (m_fmt == "coop") or (t_sz > 1)

    if is_team_mode and reg and reg.team_name and reg.team_name.strip():
        return reg.team_name.strip()

    if reg and reg.player_name and reg.player_name.strip():
        return reg.player_name.strip()
    if reg and reg.game_name and reg.game_name.strip():
        return reg.game_name.strip()
    if user:
        if user.name and user.name.strip():
            return user.name.strip()
        if user.username and user.username.strip():
            return user.username.strip()
        if user.email:
            return user.email
    return f"Player #{fallback_id}" if fallback_id else "TBD"


def _hydrate_fixtures_with_display_names(db: Session, fixtures: List[MatchFixture]) -> List[MatchFixture]:
    if not fixtures:
        return fixtures
    t_ids = {f.tournament_id for f in fixtures if f.tournament_id}
    tourneys = {
        t.id: t
        for t in db.query(Tournament).filter(Tournament.id.in_(t_ids)).all()
    } if t_ids else {}
    regs = (
        db.query(Registration)
        .filter(Registration.tournament_id.in_(t_ids), Registration.is_deleted == False)
        .all()
    ) if t_ids else []
    reg_lookup = {(r.tournament_id, r.user_id): r for r in regs}

    for f in fixtures:
        t = tourneys.get(f.tournament_id)
        r1 = reg_lookup.get((f.tournament_id, f.player1_id)) if f.player1_id else None
        r2 = reg_lookup.get((f.tournament_id, f.player2_id)) if f.player2_id else None
        f.player1_team_name = r1.team_name.strip() if r1 and r1.team_name else None
        f.player2_team_name = r2.team_name.strip() if r2 and r2.team_name else None
        f.player1_display_name = _resolve_competitor_display_name(t, r1, f.player1, f.player1_id)
        f.player2_display_name = _resolve_competitor_display_name(t, r2, f.player2, f.player2_id)
    return fixtures


@router.get(
    "/tournaments/{tournament_id}/fixtures",
    response_model=List[MatchFixtureResponse],
    summary="Get tournament match fixtures",
    description="Spectator-accessible endpoint returning all match fixtures and scores for a tournament.",
)
@router.get(
    "/tournaments/{tournament_id}/matches",
    response_model=List[MatchFixtureResponse],
    summary="Get tournament match fixtures (alias)",
    description="Returns all match fixtures for a tournament. Always returns a 200 OK with an empty array [] if no matches are found.",
)
def get_tournament_fixtures(
    tournament_id: int,
    stage: Optional[str] = Query(None, description="Optional stage filter e.g. 'Group A'"),
    db: Session = Depends(get_db),
) -> List[MatchFixture]:
    """
    Returns fixtures for a tournament, ordered by stage and fixture ID.
    Never raises a 404 error if query results are empty; returns 200 OK with an empty list [].
    """
    query = db.query(MatchFixture).filter(MatchFixture.tournament_id == tournament_id)
    if stage:
        query = query.filter(MatchFixture.stage == stage)

    fixtures = query.order_by(MatchFixture.stage.asc(), MatchFixture.id.asc()).all()
    return _hydrate_fixtures_with_display_names(db, fixtures or [])


@router.get(
    "/matches/",
    response_model=List[MatchFixtureResponse],
    summary="List all match fixtures across tournaments",
)
def list_all_fixtures(
    player_id: Optional[int] = Query(None, description="Filter matches by player User ID"),
    tournament_id: Optional[int] = Query(None, description="Filter by tournament ID"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
) -> List[MatchFixture]:
    """
    List fixtures filtered by player or tournament.
    """
    query = db.query(MatchFixture)
    if tournament_id:
        query = query.filter(MatchFixture.tournament_id == tournament_id)
    if player_id:
        query = query.filter(
            or_(
                MatchFixture.player1_id == player_id,
                MatchFixture.player2_id == player_id,
            )
        )
    fixtures = query.order_by(MatchFixture.created_at.desc()).limit(limit).all()
    return _hydrate_fixtures_with_display_names(db, fixtures)


@router.post(
    "/tournaments/{tournament_id}/fixtures",
    response_model=MatchFixtureResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create match fixture manually (Executive or Admin)",
)
def create_fixture(
    tournament_id: int,
    payload: MatchFixtureCreate,
    db: Session = Depends(get_db),
    current_staff: User = Depends(require_executive),
) -> MatchFixture:
    """
    Allows staff (executive or administrator) to manually add a match pairing.
    """
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {tournament_id} not found.",
        )

    p1 = db.query(User).filter(User.id == payload.player1_id).first()
    p2 = db.query(User).filter(User.id == payload.player2_id).first()
    if not p1 or not p2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both competing players must exist in the database.",
        )

    fixture = MatchFixture(
        tournament_id=tournament_id,
        player1_id=payload.player1_id,
        player2_id=payload.player2_id,
        stage=payload.stage,
        player1_score=payload.player1_score or 0,
        player2_score=payload.player2_score or 0,
        is_completed=False,
    )

    db.add(fixture)
    db.commit()
    db.refresh(fixture)
    return fixture


@router.post(
    "/tournaments/{tournament_id}/fixtures/generate",
    response_model=List[MatchFixtureResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Generate match fixtures automatically (Executive or Admin)",
    description="Pairs registered competitors into Round Robin, Group Stage, or Knockout fixtures.",
)
def generate_tournament_fixtures(
    tournament_id: int,
    db: Session = Depends(get_db),
    current_staff: User = Depends(require_executive),
) -> List[MatchFixture]:
    """
    Automatically creates fixtures based on tournament format:
    - Round Robin: Every registered competitor plays every other competitor once.
    - Group Stage: Divides players evenly into Group A and Group B, generating group-stage matches.
    - Knockout: Pairs players into initial bracket fixtures (Quarter-Finals or Semi-Finals).
    """
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {tournament_id} not found.",
        )

    # Fetch registered players
    registrations = (
        db.query(Registration)
        .filter(Registration.tournament_id == tournament_id)
        .order_by(Registration.registration_date.asc())
        .all()
    )
    player_ids = [r.user_id for r in registrations]

    if len(player_ids) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"At least 2 registered players are required to generate fixtures. Current count: {len(player_ids)}.",
        )

    # Clear existing uncompleted fixtures to allow regeneration
    db.query(MatchFixture).filter(
        MatchFixture.tournament_id == tournament_id,
        MatchFixture.is_completed == False,
    ).delete()
    db.commit()

    created_fixtures: List[MatchFixture] = []
    format_val = tournament.format_type.value if hasattr(tournament.format_type, "value") else str(tournament.format_type)

    if format_val == TournamentFormat.ROUND_ROBIN.value:
        # All vs All
        for i in range(len(player_ids)):
            for j in range(i + 1, len(player_ids)):
                fixture = MatchFixture(
                    tournament_id=tournament_id,
                    player1_id=player_ids[i],
                    player2_id=player_ids[j],
                    stage="Round Robin",
                    player1_score=0,
                    player2_score=0,
                    is_completed=False,
                )
                db.add(fixture)
                created_fixtures.append(fixture)

    elif format_val == TournamentFormat.GROUP_STAGE.value:
        # Divide into Group A and Group B
        group_a = [pid for idx, pid in enumerate(player_ids) if idx % 2 == 0]
        group_b = [pid for idx, pid in enumerate(player_ids) if idx % 2 != 0]

        # Group A fixtures
        for i in range(len(group_a)):
            for j in range(i + 1, len(group_a)):
                fixture = MatchFixture(
                    tournament_id=tournament_id,
                    player1_id=group_a[i],
                    player2_id=group_a[j],
                    stage="Group A",
                    player1_score=0,
                    player2_score=0,
                    is_completed=False,
                )
                db.add(fixture)
                created_fixtures.append(fixture)

        # Group B fixtures
        for i in range(len(group_b)):
            for j in range(i + 1, len(group_b)):
                fixture = MatchFixture(
                    tournament_id=tournament_id,
                    player1_id=group_b[i],
                    player2_id=group_b[j],
                    stage="Group B",
                    player1_score=0,
                    player2_score=0,
                    is_completed=False,
                )
                db.add(fixture)
                created_fixtures.append(fixture)

    else:
        # Knockout Bracket Initial Round
        stage_name = (
            "Quarter-Final"
            if len(player_ids) >= 8
            else "Semi-Final"
            if len(player_ids) >= 4
            else "Final"
        )
        for i in range(0, len(player_ids) - 1, 2):
            fixture = MatchFixture(
                tournament_id=tournament_id,
                player1_id=player_ids[i],
                player2_id=player_ids[i + 1],
                stage=stage_name,
                player1_score=0,
                player2_score=0,
                is_completed=False,
            )
            db.add(fixture)
            created_fixtures.append(fixture)

    db.commit()
    for f in created_fixtures:
        db.refresh(f)

    return created_fixtures


@router.put(
    "/matches/{fixture_id}",
    response_model=MatchFixtureResponse,
    summary="Update live score or match status (Executive or Admin)",
)
def update_match_score(
    fixture_id: int,
    payload: MatchFixtureUpdate,
    db: Session = Depends(get_db),
    current_staff: User = Depends(require_executive),
) -> MatchFixture:
    """
    Updates match scores, stage, and verified winner. Restricted to staff (executives and administrators).
    """
    fixture = db.query(MatchFixture).filter(MatchFixture.id == fixture_id).first()
    if not fixture:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Match fixture with ID {fixture_id} not found.",
        )

    if payload.stage is not None:
        fixture.stage = payload.stage
    if payload.player1_score is not None:
        fixture.player1_score = payload.player1_score
    if payload.player2_score is not None:
        fixture.player2_score = payload.player2_score

    # Determine completion and winner
    if payload.is_completed is not None:
        fixture.is_completed = payload.is_completed
    elif payload.player1_score is not None and payload.player2_score is not None:
        fixture.is_completed = True

    if payload.verified_winner_id is not None:
        fixture.verified_winner_id = payload.verified_winner_id
    elif fixture.is_completed:
        # Auto-compute winner based on score
        if fixture.player1_score > fixture.player2_score:
            fixture.verified_winner_id = fixture.player1_id
        elif fixture.player2_score > fixture.player1_score:
            fixture.verified_winner_id = fixture.player2_id
        else:
            fixture.verified_winner_id = None  # Draw

    # Advance winner to next round fixture if bracket node is connected
    if fixture.is_completed and fixture.next_match_id and fixture.verified_winner_id:
        next_fix = db.query(MatchFixture).filter(MatchFixture.id == fixture.next_match_id).first()
        if next_fix:
            if next_fix.player1_id is None:
                next_fix.player1_id = fixture.verified_winner_id
            elif next_fix.player2_id is None and next_fix.player1_id != fixture.verified_winner_id:
                next_fix.player2_id = fixture.verified_winner_id

    db.commit()
    db.refresh(fixture)
    return fixture


def require_admin_or_superadmin(
    current_user: User = Depends(get_current_user),
) -> User:
    """
    Security Requirement:
    Dependency verifying the current user.
    Only allows deletion if the user's role is 'admin' OR if the user's email is exactly
    'aniruddhap626@gmail.com' (the super admin).
    If they do not meet this criteria, raises a 403 Forbidden error.
    """
    user_role = getattr(current_user.role, "value", str(current_user.role)).lower()
    user_email = (current_user.email or "").strip().lower()

    if user_role != "admin" and user_role != UserRole.ADMIN and user_email != "aniruddhap626@gmail.com":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Administrative privileges or Super Admin authority required to delete match fixtures.",
        )
    return current_user


@router.delete(
    "/matches/{fixture_id}",
    summary="Delete match fixture (Admin or Super Admin only)",
    status_code=status.HTTP_200_OK,
)
@router.delete(
    "/fixtures/{fixture_id}",
    summary="Delete match fixture alias",
    status_code=status.HTTP_200_OK,
)
@router.delete(
    "/tournaments/{tournament_id}/fixtures/{fixture_id}",
    summary="Delete tournament match fixture alias",
    status_code=status.HTTP_200_OK,
)
def delete_fixture(
    fixture_id: int,
    tournament_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_superadmin),
):
    """
    Permanently deletes a match fixture (e.g. AI-generated match fixtures or manual pairings).
    Strictly restricted to administrators or the super admin (aniruddhap626@gmail.com).
    """
    fixture = db.query(MatchFixture).filter(MatchFixture.id == fixture_id).first()
    if not fixture:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Match fixture with ID {fixture_id} not found.",
        )

    # Clean up dependent match events if any
    db.query(MatchEvent).filter(MatchEvent.match_id == fixture_id).delete(synchronize_session=False)

    # Detach from bracket hierarchy if another match pointed to this as next_match_id
    db.query(MatchFixture).filter(MatchFixture.next_match_id == fixture_id).update(
        {"next_match_id": None}, synchronize_session=False
    )

    db.delete(fixture)
    db.commit()

    return {
        "status": "success",
        "message": f"Match fixture #{fixture_id} has been permanently deleted from the database.",
        "fixture_id": fixture_id,
    }


@router.delete(
    "/tournaments/{tournament_id}/matches",
    summary="Bulk delete all match fixtures for a tournament (Admin or Super Admin only)",
    status_code=status.HTTP_200_OK,
)
@router.delete(
    "/tournaments/{tournament_id}/fixtures",
    summary="Bulk delete all match fixtures for a tournament alias",
    status_code=status.HTTP_200_OK,
)
def bulk_delete_tournament_matches(
    tournament_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_superadmin),
):
    """
    Erases all match fixtures for a specific tournament at once.
    Strictly restricted to users with role 'admin' OR email 'aniruddhap626@gmail.com'.
    Returns a success message with the count of deleted rows.
    """
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {tournament_id} not found.",
        )

    # 1. Fetch all fixture IDs for this tournament
    fixtures = db.query(MatchFixture).filter(MatchFixture.tournament_id == tournament_id).all()
    count = len(fixtures)
    if count == 0:
        return {
            "status": "success",
            "message": f"No match fixtures found to delete for tournament #{tournament_id}.",
            "deleted_count": 0,
            "tournament_id": tournament_id,
        }

    fixture_ids = [f.id for f in fixtures]

    # 2. Delete child match events
    db.query(MatchEvent).filter(MatchEvent.match_id.in_(fixture_ids)).delete(synchronize_session=False)

    # 3. Break self-referencing next_match_id links
    db.query(MatchFixture).filter(MatchFixture.tournament_id == tournament_id).update(
        {"next_match_id": None}, synchronize_session=False
    )

    # 4. Bulk delete the match fixtures
    deleted_rows = db.query(MatchFixture).filter(MatchFixture.tournament_id == tournament_id).delete(
        synchronize_session=False
    )

    db.commit()

    return {
        "status": "success",
        "message": f"Successfully deleted all {deleted_rows} match fixtures for tournament #{tournament_id}.",
        "deleted_count": deleted_rows,
        "tournament_id": tournament_id,
    }


@router.get(
    "/tournaments/{tournament_id}/standings",
    response_model=TournamentStandingsResponse,
    summary="Compute tournament live points table standings",
    description="Calculates Played, Won, Drawn, Lost, Goals For/Against, and Points for each player.",
)
def get_tournament_standings(
    tournament_id: int,
    db: Session = Depends(get_db),
) -> TournamentStandingsResponse:
    """
    Computes standings points table for Round Robin or Group Stage competitions.
    """
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {tournament_id} not found.",
        )

    # Fetch all fixtures for tournament
    fixtures = (
        db.query(MatchFixture)
        .filter(MatchFixture.tournament_id == tournament_id)
        .all()
    )

    # Fetch all registered users to ensure all players appear on table
    registrations = (
        db.query(Registration)
        .filter(Registration.tournament_id == tournament_id)
        .all()
    )

    player_map: Dict[int, User] = {}
    reg_map: Dict[int, Registration] = {}
    for r in registrations:
        if r.user:
            player_map[r.user.id] = r.user
        reg_map[r.user_id] = r

    # Compute stats per player per stage
    stats_dict: Dict[str, Dict[int, StandingRow]] = {}

    for f in fixtures:
        stage = f.stage or "Overall"
        if stage not in stats_dict:
            stats_dict[stage] = {}

        for pid in [f.player1_id, f.player2_id]:
            if pid not in stats_dict[stage]:
                user_obj = player_map.get(pid) or db.query(User).filter(User.id == pid).first()
                reg_obj = reg_map.get(pid) or db.query(Registration).filter(
                    Registration.tournament_id == tournament_id,
                    Registration.user_id == pid,
                ).first()

                resolved_display_name = _resolve_competitor_display_name(
                    tournament, reg_obj, user_obj, pid
                )

                stats_dict[stage][pid] = StandingRow(
                    player_id=pid,
                    username=user_obj.username if user_obj else f"Player #{pid}",
                    name=resolved_display_name or (user_obj.name if user_obj else None),
                    display_name=resolved_display_name,
                    player_name=resolved_display_name,
                    game_id=(reg_obj.game_id if reg_obj and reg_obj.game_id else None) or (user_obj.game_id if user_obj else None),
                    stage=stage,
                )

        if f.is_completed:
            s1 = f.player1_score or 0
            s2 = f.player2_score or 0

            row1 = stats_dict[stage][f.player1_id]
            row2 = stats_dict[stage][f.player2_id]

            row1.played += 1
            row2.played += 1
            row1.mp += 1
            row2.mp += 1

            row1.goals_for += s1
            row2.goals_for += s2
            row1.gf += s1
            row2.gf += s2

            row1.goals_against += s2
            row2.goals_against += s1
            row1.ga += s2
            row2.ga += s1

            if s1 > s2:
                row1.won += 1
                row1.w += 1
                row1.points += 3
                row1.pts += 3
                row2.lost += 1
                row2.l += 1
            elif s2 > s1:
                row2.won += 1
                row2.w += 1
                row2.points += 3
                row2.pts += 3
                row1.lost += 1
                row1.l += 1
            else:
                row1.drawn += 1
                row1.d += 1
                row1.points += 1
                row1.pts += 1
                row2.drawn += 1
                row2.d += 1
                row2.points += 1
                row2.pts += 1

            row1.goal_difference = row1.goals_for - row1.goals_against
            row1.gd = row1.goal_difference
            row2.goal_difference = row2.goals_for - row2.goals_against
            row2.gd = row2.goal_difference

    all_standings: List[StandingRow] = []
    groups_dict: Dict[str, List[StandingRow]] = {}

    for stage_name, stage_players in stats_dict.items():
        # Sort primarily by Pts (descending), then GD (descending), then GF (descending)
        sorted_stage = sorted(
            stage_players.values(),
            key=lambda x: (x.pts, x.gd, x.gf),
            reverse=True,
        )
        groups_dict[stage_name] = sorted_stage
        all_standings.extend(sorted_stage)

    # If no fixtures yet, list registered players with 0 stats
    if not all_standings:
        for u in player_map.values():
            reg_obj = reg_map.get(u.id)
            resolved_display_name = _resolve_competitor_display_name(
                tournament, reg_obj, u, u.id
            )

            all_standings.append(
                StandingRow(
                    player_id=u.id,
                    username=u.username,
                    name=resolved_display_name or (u.name if u else None),
                    display_name=resolved_display_name,
                    player_name=resolved_display_name,
                    game_id=(reg_obj.game_id if reg_obj and reg_obj.game_id else None) or (u.game_id if u else None),
                    stage="Standby",
                )
            )
        groups_dict["All Players"] = all_standings

    format_str = (
        tournament.format_type.value
        if hasattr(tournament.format_type, "value")
        else str(tournament.format_type)
    )

    return TournamentStandingsResponse(
        tournament_id=tournament.id,
        format_type=format_str,
        standings=all_standings,
        groups=groups_dict,
    )


@router.put(
    "/admin/matches/{match_id}/official-result",
    response_model=OfficialMatchResultResponse,
    summary="Submit official match score and events (Admin only)",
    description="Allows administrators to submit official match scores along with match events (goals, yellow cards, red cards).",
)
@router.put(
    "/matches/{match_id}/official-result",
    response_model=OfficialMatchResultResponse,
    include_in_schema=False,
)
def submit_official_match_result(
    match_id: int,
    payload: OfficialMatchResultPayload,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> OfficialMatchResultResponse:
    fixture = db.query(MatchFixture).filter(MatchFixture.id == match_id).first()
    if not fixture:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Match fixture with ID {match_id} not found.",
        )

    fixture.player1_score = payload.player1_score
    fixture.player2_score = payload.player2_score
    fixture.is_completed = True
    fixture.updated_at = datetime.now(timezone.utc)
    if payload.stage:
        fixture.stage = payload.stage

    # Calculate verified winner
    if fixture.player1_score > fixture.player2_score:
        fixture.verified_winner_id = fixture.player1_id
    elif fixture.player2_score > fixture.player1_score:
        fixture.verified_winner_id = fixture.player2_id
    else:
        fixture.verified_winner_id = None  # Draw

    # Advance winner to next round fixture if knockout tree link exists
    if fixture.next_match_id and fixture.verified_winner_id:
        next_fix = db.query(MatchFixture).filter(MatchFixture.id == fixture.next_match_id).first()
        if next_fix:
            if next_fix.player1_id is None:
                next_fix.player1_id = fixture.verified_winner_id
            elif next_fix.player2_id is None and next_fix.player1_id != fixture.verified_winner_id:
                next_fix.player2_id = fixture.verified_winner_id

    # Delete previous events for this fixture to maintain idempotent overwrite
    db.query(MatchEvent).filter(MatchEvent.match_id == fixture.id).delete()
    db.commit()

    saved_events = []
    for ev in payload.events:
        new_event = MatchEvent(
            match_id=fixture.id,
            tournament_id=fixture.tournament_id,
            squad_player_id=ev.squad_player_id,
            event_type=ev.event_type,
            minute=ev.minute,
            created_at=datetime.now(timezone.utc),
        )
        db.add(new_event)
        saved_events.append(new_event)

    db.commit()
    db.refresh(fixture)

    # Queue AI Match Recap background task using Gemini 1.5 Pro
    background_tasks.add_task(generate_ai_match_recap_task, fixture.id)

    event_responses = []
    for ev in saved_events:
        db.refresh(ev)
        p_name = None
        comp_username = None
        if ev.squad_player:
            p_name = ev.squad_player.player_name
            if ev.squad_player.squad and ev.squad_player.squad.user:
                comp_username = ev.squad_player.squad.user.username
        event_responses.append(
            MatchEventResponse(
                id=ev.id,
                match_id=ev.match_id,
                tournament_id=ev.tournament_id,
                squad_player_id=ev.squad_player_id,
                event_type=ev.event_type,
                minute=ev.minute,
                created_at=ev.created_at,
                player_name=p_name,
                competitor_username=comp_username,
            )
        )

    return OfficialMatchResultResponse(
        message="Official match result and events recorded successfully. AI recap generation queued.",
        fixture_id=fixture.id,
        player1_score=fixture.player1_score,
        player2_score=fixture.player2_score,
        verified_winner_id=fixture.verified_winner_id,
        is_completed=fixture.is_completed,
        events=event_responses,
        match_report=fixture.match_report,
    )


@router.post(
    "/matches/{match_id}/generate-recap",
    summary="Generate or regenerate AI match recap (Gemini 1.5 Pro)",
    description="Synchronously generates a 3-paragraph esports sports journalism recap with EA FC/eFootball terminology.",
)
def generate_match_recap_endpoint(
    match_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    fixture = db.query(MatchFixture).filter(MatchFixture.id == match_id).first()
    if not fixture:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Match fixture with ID {match_id} not found.",
        )
    report = generate_ai_match_recap(match_id, db)
    return {
        "message": "AI match recap generated successfully.",
        "fixture_id": match_id,
        "match_report": report,
    }


@router.get(
    "/matches/{match_id}/sheet",
    summary="Get official match sheet with competitor squads and events",
)
def get_match_sheet(
    match_id: int,
    db: Session = Depends(get_db),
):
    fixture = db.query(MatchFixture).filter(MatchFixture.id == match_id).first()
    if not fixture:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Match fixture with ID {match_id} not found.",
        )

    squad1 = (
        db.query(TournamentSquad)
        .filter(
            TournamentSquad.tournament_id == fixture.tournament_id,
            TournamentSquad.user_id == fixture.player1_id,
        )
        .first()
    )
    squad2 = (
        db.query(TournamentSquad)
        .filter(
            TournamentSquad.tournament_id == fixture.tournament_id,
            TournamentSquad.user_id == fixture.player2_id,
        )
        .first()
    )

    events = (
        db.query(MatchEvent)
        .filter(MatchEvent.match_id == match_id)
        .order_by(MatchEvent.minute.asc())
        .all()
    )

    def serialize_players(sq):
        if not sq:
            return []
        return [
            {
                "id": p.id,
                "squad_id": p.squad_id,
                "player_name": p.player_name,
                "jersey_number": p.jersey_number,
                "position": p.position,
            }
            for p in sq.players
        ]

    event_list = []
    for ev in events:
        p_name = ev.squad_player.player_name if ev.squad_player else None
        comp_username = None
        if ev.squad_player and ev.squad_player.squad and ev.squad_player.squad.user:
            comp_username = ev.squad_player.squad.user.username
        event_list.append({
            "id": ev.id,
            "match_id": ev.match_id,
            "tournament_id": ev.tournament_id,
            "squad_player_id": ev.squad_player_id,
            "event_type": ev.event_type.value if hasattr(ev.event_type, "value") else str(ev.event_type),
            "minute": ev.minute,
            "player_name": p_name,
            "competitor_username": comp_username,
        })

    return {
        "fixture_id": fixture.id,
        "tournament_id": fixture.tournament_id,
        "stage": fixture.stage,
        "player1": {
            "id": fixture.player1_id,
            "username": fixture.player1.username if fixture.player1 else f"Player #{fixture.player1_id}",
            "name": fixture.player1.name if fixture.player1 else None,
            "game_id": fixture.player1.game_id if fixture.player1 else None,
            "score": fixture.player1_score,
            "squad": serialize_players(squad1),
        },
        "player2": {
            "id": fixture.player2_id,
            "username": fixture.player2.username if fixture.player2 else f"Player #{fixture.player2_id}",
            "name": fixture.player2.name if fixture.player2 else None,
            "game_id": fixture.player2.game_id if fixture.player2 else None,
            "score": fixture.player2_score,
            "squad": serialize_players(squad2),
        },
        "is_completed": fixture.is_completed,
        "verified_winner_id": fixture.verified_winner_id,
        "next_match_id": fixture.next_match_id,
        "match_report": fixture.match_report,
        "events": event_list,
    }


@router.get(
    "/tournaments/{tournament_id}/stats",
    response_model=TournamentStatsResponse,
    summary="Get tournament player statistics (Top Scorers, Yellow/Red Cards)",
    description="Aggregates data from the MatchEvent table for the tournament, returning Top Scorers, Most Yellow Cards, and Most Red Cards.",
)
def get_tournament_stats(
    tournament_id: int,
    db: Session = Depends(get_db),
) -> TournamentStatsResponse:
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tournament with ID {tournament_id} not found.",
        )

    events = (
        db.query(MatchEvent)
        .filter(MatchEvent.tournament_id == tournament_id)
        .all()
    )

    goal_counts: Dict[int, int] = {}
    yellow_counts: Dict[int, int] = {}
    red_counts: Dict[int, int] = {}

    for ev in events:
        pid = ev.squad_player_id
        if not pid:
            continue
        et = ev.event_type.value if hasattr(ev.event_type, "value") else str(ev.event_type)
        if et in (MatchEventType.GOAL.value, "GOAL"):
            goal_counts[pid] = goal_counts.get(pid, 0) + 1
        elif et in (MatchEventType.YELLOW_CARD.value, "YELLOW_CARD"):
            yellow_counts[pid] = yellow_counts.get(pid, 0) + 1
        elif et in (MatchEventType.RED_CARD.value, "RED_CARD"):
            red_counts[pid] = red_counts.get(pid, 0) + 1

    def build_stat_list(counts_dict: Dict[int, int]) -> List[PlayerStatItem]:
        items: List[PlayerStatItem] = []
        for sp_id, cnt in counts_dict.items():
            sp = db.query(SquadPlayer).filter(SquadPlayer.id == sp_id).first()
            if not sp:
                continue
            squad = db.query(TournamentSquad).filter(TournamentSquad.id == sp.squad_id).first()
            competitor_user = db.query(User).filter(User.id == squad.user_id).first() if squad else None
            items.append(
                PlayerStatItem(
                    squad_player_id=sp.id,
                    player_name=sp.player_name,
                    competitor_id=competitor_user.id if competitor_user else None,
                    competitor_username=competitor_user.username if competitor_user else "Unknown Competitor",
                    competitor_name=competitor_user.name if competitor_user else None,
                    count=cnt,
                )
            )
        items.sort(key=lambda x: (-x.count, x.player_name.lower()))
        for idx, item in enumerate(items, start=1):
            item.rank = idx
        return items

    return TournamentStatsResponse(
        tournament_id=tournament_id,
        top_scorers=build_stat_list(goal_counts),
        yellow_cards=build_stat_list(yellow_counts),
        red_cards=build_stat_list(red_counts),
    )
