"""
Platform Settings Pydantic Schemas.
==================================
Schemas for reading and updating platform community statistics.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class PlatformStatsResponse(BaseModel):
    id: int
    total_prize_money: float = Field(..., description="Total cumulative prize money paid in INR")
    active_competitors: int = Field(..., description="Total registered active esports competitors")
    tournaments_hosted: int = Field(..., description="Total competitive tournaments hosted")
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class PlatformStatsUpdate(BaseModel):
    total_prize_money: Optional[float] = Field(None, ge=0, description="Total cumulative prize money in INR")
    active_competitors: Optional[int] = Field(None, ge=0, description="Total registered active esports competitors")
    tournaments_hosted: Optional[int] = Field(None, ge=0, description="Total competitive tournaments hosted")
