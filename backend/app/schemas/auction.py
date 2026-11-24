"""
Pydantic Schemas for Auction Feature.
=====================================
Structures requests and responses for:
- Auction Franchises (creation, updates, balances)
- Player Categorization (Tiers: COMMON, EPIC, LEGENDARY, SURPRISE and Base Prices in Cr)
- Live Auction Room State and WebSocket payloads.
"""

from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, ConfigDict
from app.models.registration import AuctionTier, AuctionStatus


class AuctionFranchiseBase(BaseModel):
    team_name: str = Field(..., min_length=2, max_length=100, examples=["Phoenix Titans"])
    team_short_code: str = Field(..., min_length=2, max_length=10, examples=["PTN"])
    team_logo_url: Optional[str] = Field(None, max_length=255)
    purse_balance: float = Field(default=100.0, ge=0.0, description="Purse in Crores (Cr)")
    owner_id: Optional[int] = Field(None, description="User ID of Executive or Admin operating the franchise")


class AuctionFranchiseCreate(AuctionFranchiseBase):
    pass


class AuctionFranchiseUpdate(BaseModel):
    team_name: Optional[str] = Field(None, min_length=2, max_length=100)
    team_short_code: Optional[str] = Field(None, min_length=2, max_length=10)
    team_logo_url: Optional[str] = None
    purse_balance: Optional[float] = Field(None, ge=0.0)
    owner_id: Optional[int] = None


class AuctionFranchiseResponse(AuctionFranchiseBase):
    id: int
    tournament_id: int
    initial_purse: float
    created_at: datetime
    players_count: int = Field(default=0, description="Number of players drafted so far")
    owner_name: Optional[str] = None
    owner_username: Optional[str] = None
    owner_email: Optional[str] = None
    owner_role: Optional[str] = None
    is_captain_demoted: bool = False

    model_config = ConfigDict(from_attributes=True)


class FranchiseCaptainAssignment(BaseModel):
    owner_id: Optional[int] = Field(None, description="User ID to assign as franchise Captain (null to unassign)")


class UserCaptainAssignment(BaseModel):
    tournament_id: int
    tournament_name: str
    franchise_id: int
    team_name: str
    short_code: str
    logo_url: Optional[str] = None
    purse_balance: float

    model_config = ConfigDict(from_attributes=True)


class UserSearchItem(BaseModel):
    id: int
    name: Optional[str] = None
    username: Optional[str] = None
    email: str
    game_id: Optional[str] = None
    role: str

    model_config = ConfigDict(from_attributes=True)


class FranchiseCreate(BaseModel):
    tournament_id: int = Field(..., description="Target tournament ID")
    name: Optional[str] = Field(None, min_length=1, max_length=100, description="Franchise full team name")
    team_name: Optional[str] = Field(None, min_length=1, max_length=100, description="Alternative key for team name")
    short_code: Optional[str] = Field(None, max_length=20, description="Short code / ticker (e.g. PTN)")
    team_short_code: Optional[str] = Field(None, max_length=20, description="Alternative key for short code")
    purse_balance: Optional[float] = Field(default=100.0, ge=0.0, description="Purse in Crores (Cr)")
    initial_purse: Optional[float] = Field(default=None, ge=0.0, description="Starting purse balance")
    logo_url: Optional[str] = Field(None, max_length=255, description="Team logo image URL")
    team_logo_url: Optional[str] = Field(None, max_length=255, description="Alternative key for logo URL")
    owner_id: Optional[int] = Field(None, description="User ID of Executive or Admin operating the franchise")

    @property
    def effective_name(self) -> str:
        val = self.name or self.team_name or ""
        return val.strip()

    @property
    def effective_short_code(self) -> str:
        val = self.short_code or self.team_short_code or "TEAM"
        return val.strip().upper()

    @property
    def effective_logo_url(self) -> Optional[str]:
        return self.logo_url or self.team_logo_url or None

    @property
    def effective_purse(self) -> float:
        if self.purse_balance is not None:
            return float(self.purse_balance)
        if self.initial_purse is not None:
            return float(self.initial_purse)
        return 100.0


class FranchiseResponse(BaseModel):
    id: int
    tournament_id: int
    name: str
    short_code: str
    purse_balance: float
    logo_url: Optional[str] = None
    owner_id: Optional[int] = None
    team_name: Optional[str] = None
    team_short_code: Optional[str] = None
    team_logo_url: Optional[str] = None
    initial_purse: Optional[float] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class PlayerAuctionTierUpdate(BaseModel):
    auction_tier: AuctionTier = Field(..., description="COMMON, EPIC, LEGENDARY, or SURPRISE")
    base_price: float = Field(..., ge=0.05, description="Base starting price in Crores (Cr)")


class BatchPlayerAuctionItem(BaseModel):
    registration_id: int
    auction_tier: AuctionTier
    base_price: float = Field(..., ge=0.05)


class BatchPlayerAuctionTierUpdate(BaseModel):
    players: List[BatchPlayerAuctionItem]


class AuctionPlayerResponse(BaseModel):
    id: int
    user_id: int
    tournament_id: int
    player_name: str
    name: Optional[str] = None
    full_name: Optional[str] = None
    game_id: str
    game_name: Optional[str] = None
    ovr_rating: Optional[int] = 75
    contact_number: Optional[str] = None
    auction_tier: Optional[AuctionTier] = None
    base_price: float = 0.20
    sold_to_franchise_id: Optional[int] = None
    sold_to_franchise_name: Optional[str] = None
    sold_to_franchise_code: Optional[str] = None
    sold_price: Optional[float] = None
    auction_status: AuctionStatus = AuctionStatus.PENDING
    team_name: Optional[str] = None
    teammates: Optional[list] = None
    custom_responses: Optional[dict] = None

    model_config = ConfigDict(from_attributes=True)


class AuctionSettingsUpdate(BaseModel):
    auto_timer_enabled: Optional[bool] = None
    no_bid_unsold_seconds: Optional[int] = Field(None, ge=5, le=300, description="Opening bid timeout in seconds")
    bid_gap_seconds: Optional[int] = Field(None, ge=5, le=300, description="Thinking gap between bids in seconds")


class AuctionSettingsResponse(BaseModel):
    auto_timer_enabled: bool = True
    no_bid_unsold_seconds: int = 30
    bid_gap_seconds: int = 60

    model_config = ConfigDict(from_attributes=True)


class SoldPlayerItem(BaseModel):
    player_id: int
    player_name: str
    tier: Optional[str] = None
    ign: Optional[str] = None
    ovr_rating: Optional[int] = 75
    franchise_id: int
    franchise_name: str
    franchise_short_code: str
    franchise_logo_url: Optional[str] = None
    sold_price: float
    sold_at: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class StartLotPayload(BaseModel):
    registration_id: int


class StrikeGavelPayload(BaseModel):
    count: Optional[int] = 1


class AuctionRoomState(BaseModel):
    tournament_id: int
    tournament_title: str
    is_auction: bool
    status: str = Field(default="WAITING", description="WAITING, IN_AUCTION, GOING_1, GOING_2, SOLD, UNSOLD, PAUSED")
    current_player: Optional[AuctionPlayerResponse] = None
    current_bid: float = 0.0
    next_bid: float = 0.20
    highest_bidder_franchise: Optional[Dict[str, Any]] = None
    timer_seconds: Optional[int] = None
    active_warning: Optional[str] = None
    spectator_count: int = 0
    franchises: List[AuctionFranchiseResponse] = []
    bid_history: List[Dict[str, Any]] = []
    sold_players: List[SoldPlayerItem] = []

    # Configurable Server-Authoritative Timer State
    auto_timer_enabled: bool = True
    no_bid_unsold_seconds: int = 30
    bid_gap_seconds: int = 60
    timer_phase: str = "idle"  # "opening_bid", "bid_gap", "paused", "idle"
    timer_expires_at: Optional[str] = None  # ISO UTC timestamp
    timer_remaining_paused_sec: Optional[float] = None
    server_time: Optional[str] = None
