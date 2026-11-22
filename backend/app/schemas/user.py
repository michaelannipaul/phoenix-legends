"""
Pydantic Schemas for User Validation and Serialization.
========================================================
Validates incoming registration/login payloads and sanitizes outgoing responses.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from app.models.user import UserRole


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
    role: UserRole
    is_verified: bool = False
    is_active: bool = True
    created_at: datetime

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

