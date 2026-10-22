"""
Pydantic Schemas for Tournament Squad and Squad Player Validation.
==================================================================
Supports submitting and viewing 25-man squad rosters for registered competitors.
"""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field, ConfigDict


class SquadPlayerBase(BaseModel):
    player_name: str = Field(..., min_length=1, max_length=100, description="In-game player name, e.g. 'L. Messi'")
    jersey_number: Optional[int] = Field(None, ge=1, le=99)
    position: Optional[str] = Field(None, max_length=20)


class SquadPlayerCreate(SquadPlayerBase):
    pass


class SquadPlayerResponse(SquadPlayerBase):
    id: int
    squad_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TournamentSquadCreate(BaseModel):
    squad_name: Optional[str] = Field(None, max_length=100)
    players: List[str] = Field(
        default_factory=list,
        max_length=25,
        description="Up to 25 in-game player names (e.g. ['L. Messi', 'C. Ronaldo'])",
    )


class TournamentSquadResponse(BaseModel):
    id: int
    tournament_id: int
    user_id: int
    squad_name: Optional[str] = None
    created_at: datetime
    players: List[SquadPlayerResponse] = []
    user_username: Optional[str] = None
    user_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
