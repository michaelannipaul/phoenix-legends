"""
Pydantic Schemas for Announcements.
===================================
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict
from app.schemas.user import UserSummary


class AnnouncementBase(BaseModel):
    message: str = Field(..., min_length=1, max_length=5000, description="Announcement text content")
    tournament_id: Optional[int] = Field(None, description="Optional associated tournament ID")


class AnnouncementCreate(AnnouncementBase):
    pass


class AnnouncementResponse(AnnouncementBase):
    id: int
    message_text: str
    admin_id: int
    timestamp: datetime
    created_at: datetime
    admin: Optional[UserSummary] = None

    model_config = ConfigDict(from_attributes=True)
