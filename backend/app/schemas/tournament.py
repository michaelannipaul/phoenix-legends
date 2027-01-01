"""
Pydantic Schemas for Tournament Validation and Serialization.
=============================================================
Validates tournament creation/updates and structures tournament list/detail responses.
"""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field, ConfigDict
from app.models.tournament import GameType, TournamentStatus, TournamentFormat, KnockoutFormat


class TournamentBase(BaseModel):
    title: str = Field(..., min_length=3, max_length=150, description="Tournament title", examples=["Phoenix Champions Cup Season 1"])
    game_type: GameType = Field(..., description="Esports game type: 'FC' (EA Sports FC) or 'PES' (eFootball PES)")
    format_type: TournamentFormat = Field(
        default=TournamentFormat.KNOCKOUT,
        description="Tournament format: 'Round Robin', 'Group Stage', or 'Knockout'",
    )
    requires_squad_registration: bool = Field(
        default=False,
        description="Whether competitors must submit up to 25 squad players",
    )
    knockout_format: KnockoutFormat = Field(
        default=KnockoutFormat.SINGLE_MATCH,
        description="Knockout format: 'SINGLE_MATCH' or 'HOME_AWAY'",
    )
    is_auction: bool = Field(
        default=False,
        description="Whether this tournament utilizes real-time IPL-style auction drafting",
    )
    match_format: str = Field(
        default="individual",
        description="Tournament match format: 'individual', 'coop', or 'auction'",
    )
    team_size: int = Field(
        default=1,
        ge=1,
        le=11,
        description="Players per team: 1 for individual or auction draft pool, 2 for 2v2 co-op, 3 for 3v3 co-op",
    )
    registration_config: Optional[dict] = Field(
        default_factory=dict,
        description="Custom fields, co-op partner requirements, and auction banner settings",
    )
    default_purse: float = Field(
        default=100.0,
        ge=0.0,
        description="Default franchise purse balance in Crores (Cr)",
    )
    description: Optional[str] = Field(
        default=None,
        description="Detailed tournament overview and description for players",
    )
    rules: Optional[str] = Field(
        default=None,
        description="Tournament-specific rules, match settings, and regulations",
    )
    rulebook_pdf_url: Optional[str] = Field(
        default=None,
        max_length=500,
        description="Optional URL or endpoint path to downloadable tournament PDF rulebook",
    )
    rulebook_pdf_filename: Optional[str] = Field(
        default=None,
        max_length=255,
        description="Original filename of uploaded PDF rulebook",
    )
    entry_fee: int = Field(default=0, ge=0, description="Entry fee in INR (0 for free tournament, >0 for paid in INR)")
    prize_pool: float = Field(default=0.0, ge=0.0, description="Total prize pool value in INR")
    start_date: datetime = Field(..., description="Scheduled start timestamp (UTC or ISO 8601)")


class TournamentCreate(TournamentBase):
    """
    Schema for POST /api/tournaments/ (Admin only)
    """
    pass


class TournamentUpdate(BaseModel):
    """
    Schema for partial tournament updates
    """
    title: Optional[str] = Field(None, min_length=3, max_length=150)
    game_type: Optional[GameType] = None
    format_type: Optional[TournamentFormat] = None
    requires_squad_registration: Optional[bool] = None
    knockout_format: Optional[KnockoutFormat] = None
    is_auction: Optional[bool] = None
    match_format: Optional[str] = None
    team_size: Optional[int] = Field(None, ge=1, le=11)
    registration_config: Optional[dict] = None
    default_purse: Optional[float] = Field(None, ge=0.0)
    description: Optional[str] = None
    rules: Optional[str] = None
    rulebook_pdf_url: Optional[str] = Field(None, max_length=500)
    rulebook_pdf_filename: Optional[str] = Field(None, max_length=255)
    entry_fee: Optional[int] = Field(None, ge=0)
    prize_pool: Optional[float] = Field(None, ge=0.0)
    start_date: Optional[datetime] = None
    status: Optional[TournamentStatus] = None


class TournamentStatusUpdate(BaseModel):
    status: TournamentStatus = Field(
        ...,
        description="Dynamic status: 'DRAFT', 'UPCOMING', 'ONGOING', 'COMPLETED', 'ARCHIVED'",
        examples=["UPCOMING"],
    )


class TournamentResponse(TournamentBase):
    """
    Schema for outgoing tournament responses.
    Includes database identifiers, lifecycle status, creation timestamp,
    and computed registration counter.
    """
    id: int
    status: TournamentStatus
    is_deleted: bool = False
    created_at: datetime
    registered_players_count: int = Field(default=0, description="Total number of registered competitors")
    taken_clubs: List[str] = Field(default_factory=list, description="Clubs already claimed on first-come, first-served basis")

    model_config = ConfigDict(from_attributes=True)


class TournamentSummary(BaseModel):
    """
    Concise tournament info embedded inside Registration responses.
    """
    id: int
    title: str
    game_type: GameType
    format_type: TournamentFormat
    requires_squad_registration: bool = False
    knockout_format: KnockoutFormat = KnockoutFormat.SINGLE_MATCH
    is_auction: bool = False
    default_purse: float = 100.0
    entry_fee: int
    status: TournamentStatus
    start_date: datetime

    model_config = ConfigDict(from_attributes=True)
