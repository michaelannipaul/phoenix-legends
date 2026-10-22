"""
Pydantic Schemas for Match Event Reporting and Official Result Payloads.
========================================================================
Supports Admin-controlled official score submission and in-game events (goals, cards).
"""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field, ConfigDict
from app.models.match_event import MatchEventType


class MatchEventBase(BaseModel):
    squad_player_id: Optional[int] = Field(None, description="Optional registered squad player ID")
    event_type: MatchEventType = Field(..., description="GOAL, YELLOW_CARD, or RED_CARD")
    minute: int = Field(..., ge=1, le=130, description="Match minute when event occurred (1-120+)")


class MatchEventCreate(MatchEventBase):
    pass


class MatchEventResponse(MatchEventBase):
    id: int
    match_id: int
    tournament_id: int
    created_at: datetime
    player_name: Optional[str] = None
    competitor_username: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class OfficialMatchResultPayload(BaseModel):
    player1_score: int = Field(..., ge=0, description="Official final score for Competitor 1 (Home)")
    player2_score: int = Field(..., ge=0, description="Official final score for Competitor 2 (Away)")
    events: List[MatchEventCreate] = Field(
        default_factory=list,
        description="Official match events (who scored, who got carded)",
    )
    stage: Optional[str] = Field(None, description="Optional tournament stage update")
