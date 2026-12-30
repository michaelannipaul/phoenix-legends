"""
Pydantic Schemas for Tournament Registration.
=============================================
Validates player enrollment requests and formats registration confirmations.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field
from app.models.registration import PaymentStatus
from app.schemas.user import UserSummary
from app.schemas.tournament import TournamentSummary


class RegistrationCreate(BaseModel):
    """
    Schema for POST /api/tournaments/{id}/register.
    User must fill basic entries and confirm availability to play.
    """
    name: str = Field(..., min_length=2, max_length=100, description="Competitor's full name", examples=["Alex Morgan"])
    game_id: str = Field(..., min_length=2, max_length=100, description="In-Game ID / Gamer Tag / PSN ID / EA ID", examples=["PhoenixStriker#10"])
    game_name: str = Field(..., min_length=2, max_length=100, description="In-Game Name (IGN) / Team Handle", examples=["PhoenixBlade"])
    ovr_rating: Optional[int] = Field(None, description="Player in-game Overall Rating", examples=[85])
    whatsapp_number: Optional[str] = Field(None, max_length=30, description="Contact/WhatsApp number for tournament room dispatch", examples=["+1234567890"])
    team_name: Optional[str] = Field(None, max_length=100, description="Team or Club Name for Co-op / Squad tournaments")
    teammates: Optional[list] = Field(default_factory=list, description="Array of partner/teammate entries for Co-op tournaments")
    custom_responses: Optional[dict] = Field(default_factory=dict, description="Answers to custom registration questions")
    is_available_to_play: bool = Field(..., description="Checkbox confirming availability to play the tournament")


class RegistrationResponse(BaseModel):
    """
    Detailed registration record returned to the client and admin document.
    """
    id: int
    user_id: int
    tournament_id: int
    payment_status: PaymentStatus
    registration_date: datetime
    player_name: Optional[str] = None
    game_id: Optional[str] = None
    game_name: Optional[str] = None
    ovr_rating: Optional[int] = 75
    contact_number: Optional[str] = None
    is_confirmed: Optional[bool] = True
    is_deleted: bool = False
    team_name: Optional[str] = None
    teammates: Optional[list] = None
    custom_responses: Optional[dict] = None
    payment_reference: Optional[str] = None
    payment_screenshot_mime: Optional[str] = None
    payment_verified_at: Optional[datetime] = None
    payment_admin_note: Optional[str] = None

    # Embedded relationships for rich client-side rendering
    user: Optional[UserSummary] = None
    tournament: Optional[TournamentSummary] = None

    model_config = ConfigDict(from_attributes=True)
