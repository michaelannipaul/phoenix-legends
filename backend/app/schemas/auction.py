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

    model_config = ConfigDict(from_attributes=True)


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
