"""
Pydantic Schemas for User Validation and Serialization.
========================================================
Validates incoming registration/login payloads and sanitizes outgoing responses.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field, ConfigDict, computed_field
from app.models.user import UserRole


class GameProfileEntry(BaseModel):
    """Per-game credentials & community card stats for FC or PES."""
    game_id: Optional[str] = Field(None, max_length=100)
    team_name: Optional[str] = Field(None, max_length=100)
    ovr: Optional[int] = Field(None, ge=1, le=200)
    collective_strength: Optional[int] = Field(None, ge=100, le=5000)
    division: Optional[str] = Field(None, max_length=60)
    playstyle: Optional[str] = Field(None, max_length=60)
    platform: Optional[str] = Field(None, max_length=40)
    team_screenshot: Optional[str] = Field(None, max_length=2_200_000)
    updated_at: Optional[str] = None

    model_config = ConfigDict(extra="ignore")


class UserGameProfilesUpdate(BaseModel):
    """Update gaming stats/credentials for a specific game ('fc' or 'pes')."""
    game: str = Field(..., min_length=2, max_length=20)
    profile: GameProfileEntry
    bio: Optional[str] = Field(None, max_length=300)


class UserIdentityUpdate(BaseModel):
    """
    Update player identity fields (name, username, game_id, bio).
    Email and WhatsApp/Phone are permanently locked and cannot be changed.
    Name/Username/Game ID edits are limited to 3 times per 90 days.
    """
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    username: Optional[str] = Field(None, min_length=3, max_length=50)
    game_id: Optional[str] = Field(None, min_length=2, max_length=100)
    bio: Optional[str] = Field(None, max_length=300)

    model_config = ConfigDict(extra="allow")


class UserBase(BaseModel):
    name: Optional[str] = Field(None, max_length=100, description="Player full name")
    username: Optional[str] = Field(None, min_length=3, max_length=50, description="Unique platform username")
    email: EmailStr = Field(..., description="Player contact and verification email")
    whatsapp_number: Optional[str] = Field(None, max_length=30, description="Unique WhatsApp contact number")
    game_id: str = Field(..., min_length=2, max_length=100, description="PSN ID, Xbox Gamertag, or Steam ID")
    role: UserRole = Field(default=UserRole.PLAYER, description="Account role ('player', 'executive', or 'admin')")


class UserRegisterRequest(BaseModel):
    """
    Schema for POST /api/auth/register (UserCreate)
    Strictly accepts only player registration details. Role cannot be requested by clients.
    """
    name: Optional[str] = Field(None, max_length=100, description="Player full name", examples=["Alex Morgan"])
    username: Optional[str] = Field(None, min_length=3, max_length=50, examples=["pro_striker99"])
    email: EmailStr = Field(..., examples=["striker@phoenixlegends.gg"])
    whatsapp_number: Optional[str] = Field(None, max_length=30, description="WhatsApp contact number", examples=["+1234567890"])
    password: str = Field(..., min_length=6, max_length=128, description="Plain text password (hashed upon receipt)")
    game_id: str = Field(..., min_length=2, max_length=100, description="PSN/Xbox/Steam Gamertag", examples=["PSN: PhoenixStriker"])
    secret_role_code: Optional[str] = Field(None, description="Optional secret staff invite code for role assignment")

    model_config = ConfigDict(extra="ignore")


UserCreate = UserRegisterRequest


class UserResponse(BaseModel):
    """
    Sanitized User Response schema (never leaks password hash).
    """
    id: int
    name: Optional[str] = None
    username: Optional[str] = None
    email: EmailStr
    whatsapp_number: Optional[str] = None
    game_id: str
    game_profiles: Dict[str, Any] = Field(default_factory=dict)
    identity_change_history: List[str] = Field(default_factory=list)
    bio: Optional[str] = None
    role: UserRole
    is_verified: bool = False
    is_active: bool = True
    created_at: datetime

    @computed_field
    @property
    def identity_edits_remaining(self) -> int:
        cutoff = datetime.now(timezone.utc) - timedelta(days=90)
        recent = 0
        for raw_ts in (self.identity_change_history or []):
            try:
                dt = datetime.fromisoformat(str(raw_ts).replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                if dt >= cutoff:
                    recent += 1
            except Exception:
                continue
        return max(0, 3 - recent)

    @computed_field
    @property
    def next_identity_edit_at(self) -> Optional[str]:
        cutoff = datetime.now(timezone.utc) - timedelta(days=90)
        recent_dts: List[datetime] = []
        for raw_ts in (self.identity_change_history or []):
            try:
                dt = datetime.fromisoformat(str(raw_ts).replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                if dt >= cutoff:
                    recent_dts.append(dt)
            except Exception:
                continue
        if len(recent_dts) < 3:
            return None
        oldest = min(recent_dts)
        return (oldest + timedelta(days=90)).isoformat()

    model_config = ConfigDict(from_attributes=True)


class UserSummary(BaseModel):
    """
    Compact user info embedded within tournament registration details.
    """
    id: int
    name: Optional[str] = None
    username: Optional[str] = None
    game_id: str
    role: UserRole

    model_config = ConfigDict(from_attributes=True)


class StaffMemberResponse(BaseModel):
    """
    Response schema for an Admin or Executive staff member.
    """
    id: int
    name: Optional[str] = None
    username: Optional[str] = None
    email: EmailStr
    game_id: Optional[str] = None
    role: str
    is_boss: bool = False
    franchise_name: Optional[str] = None
    tournament_title: Optional[str] = None
    franchise_id: Optional[int] = None
    tournament_id: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)


class StaffOverviewResponse(BaseModel):
    """
    Response schema for GET /api/admin/staff-overview.
    Categorized into admins and executives.
    """
    admins: list[StaffMemberResponse]
    executives: list[StaffMemberResponse]
    total_admins: int
    total_executives: int


class UserRoleUpdateRequest(BaseModel):
    """
    Payload schema for PATCH /api/admin/users/{user_id}/role.
    """
    role: str = Field(..., description="Target role: 'admin', 'executive', or 'player'")

