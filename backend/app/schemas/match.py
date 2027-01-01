"""
Pydantic Schemas for Match Fixtures and Score Reporting.
=========================================================
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict
from app.schemas.user import UserSummary


class MatchFixtureBase(BaseModel):
    tournament_id: int = Field(..., description="Parent tournament ID")
    player1_id: Optional[int] = Field(default=None, description="User ID of player 1")
    player2_id: Optional[int] = Field(default=None, description="User ID of player 2")
    stage: str = Field(default="Group", max_length=50, description="Tournament stage: e.g. Group, Quarterfinal, Semifinal, Final", examples=["Quarterfinal"])
    player1_score: Optional[int] = Field(default=0, ge=0)
    player2_score: Optional[int] = Field(default=0, ge=0)
    next_match_id: Optional[int] = Field(default=None, description="Next bracket match ID for advancement")
    match_report: Optional[str] = Field(default=None, description="AI-generated sports journalism match recap")


class MatchFixtureCreate(MatchFixtureBase):
    pass


class MatchScoreReport(BaseModel):
    tournament_id: Optional[int] = None
    player1_score: int = Field(..., ge=0, description="Player 1 match score")
    player2_score: int = Field(..., ge=0, description="Player 2 match score")


class MatchFixtureUpdate(BaseModel):
    stage: Optional[str] = None
    player1_score: Optional[int] = Field(None, ge=0)
    player2_score: Optional[int] = Field(None, ge=0)
    verified_winner_id: Optional[int] = None
    is_completed: Optional[bool] = None
    next_match_id: Optional[int] = None
    match_report: Optional[str] = None


class MatchFixtureResponse(MatchFixtureBase):
    id: int
    verified_winner_id: Optional[int] = None
    is_completed: bool
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    player1: Optional[UserSummary] = None
    player2: Optional[UserSummary] = None
    verified_winner: Optional[UserSummary] = None
    player1_display_name: Optional[str] = None
    player2_display_name: Optional[str] = None
    player1_team_name: Optional[str] = None
    player2_team_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# Aliases
MatchBase = MatchFixtureBase
MatchCreate = MatchFixtureCreate
MatchUpdate = MatchFixtureUpdate
MatchResponse = MatchFixtureResponse
