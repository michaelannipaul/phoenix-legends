"""
Pydantic Schemas for Authentication and JWT Tokens.
===================================================
Structures credentials payloads and JWT token deliverables.
"""

from typing import Any, Dict, Optional
from pydantic import BaseModel, EmailStr, Field, ConfigDict, model_validator
from app.models.user import UserRole
from app.schemas.user import UserResponse


class SignupRequest(BaseModel):
    """
    Schema for POST /api/auth/signup.
    Accepts Name, Email, WhatsApp, Game ID, and Password.
    """
    name: str = Field(..., min_length=2, max_length=100, description="Full Name", examples=["Alex Morgan"])
    email: EmailStr = Field(..., description="Player email address", examples=["alex@phoenixlegends.gg"])
    whatsapp: Optional[str] = Field(None, max_length=30, description="WhatsApp contact number", examples=["+1234567890"])
    whatsapp_number: Optional[str] = Field(None, max_length=30, description="WhatsApp contact number alias", examples=["+1234567890"])
    game_id: Optional[str] = Field(None, min_length=2, max_length=100, description="Primary PSN ID, Xbox Gamertag, EA ID, or Konami ID", examples=["PSN: PhoenixStriker"])
    primary_game: Optional[str] = Field(None, max_length=20, description="Primary game key: 'fc', 'pes', or 'both'")
    game_profiles: Optional[Dict[str, Any]] = Field(None, description="Optional per-game IDs and stats keyed by 'fc' and/or 'pes'")
    password: str = Field(..., min_length=6, max_length=128, description="Account password")
    role: Optional[UserRole] = Field(default=UserRole.PLAYER, description="Account role ('player', 'executive', or 'admin')")
    username: Optional[str] = Field(None, max_length=50, description="Optional username handle")
    secret_role_code: Optional[str] = Field(None, description="Optional secret staff invite code for elevated role assignment")
    captcha_token: Optional[str] = Field(None, description="Signed captcha challenge token from GET /api/auth/captcha")
    captcha_answer: Optional[str] = Field(None, max_length=20, description="User-entered captcha verification code")

    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    @model_validator(mode="before")
    @classmethod
    def normalize_fields(cls, values: Any) -> Any:
        if isinstance(values, dict):
            # Normalize WhatsApp
            if "WhatsApp" in values and "whatsapp" not in values:
                values["whatsapp"] = values["WhatsApp"]
            if "whatsapp" in values and "whatsapp_number" not in values:
                values["whatsapp_number"] = values["whatsapp"]
            if "whatsapp_number" in values and "whatsapp" not in values:
                values["whatsapp"] = values["whatsapp_number"]
            # Normalize Game ID
            if "Game ID" in values and "game_id" not in values:
                values["game_id"] = values["Game ID"]
            if "gameId" in values and "game_id" not in values:
                values["game_id"] = values["gameId"]
            # Normalize Secret Role Code / Staff Invite Code
            if "secretRoleCode" in values and "secret_role_code" not in values:
                values["secret_role_code"] = values["secretRoleCode"]
            if "staff_invite_code" in values and "secret_role_code" not in values:
                values["secret_role_code"] = values["staff_invite_code"]
            if "invite_code" in values and "secret_role_code" not in values:
                values["secret_role_code"] = values["invite_code"]
            # Normalize other capitalized fields
            if "Name" in values and "name" not in values:
                values["name"] = values["Name"]
            if "Email" in values and "email" not in values:
                values["email"] = values["Email"]
            if "Password" in values and "password" not in values:
                values["password"] = values["Password"]
        return values

    @property
    def resolved_whatsapp(self) -> Optional[str]:
        return self.whatsapp or self.whatsapp_number

    @property
    def resolved_game_id(self) -> str:
        if self.game_id and self.game_id.strip():
            return self.game_id.strip()
        if isinstance(self.game_profiles, dict):
            for key in ("fc", "pes"):
                entry = self.game_profiles.get(key)
                if isinstance(entry, dict) and str(entry.get("game_id") or "").strip():
                    return str(entry["game_id"]).strip()
        return "N/A"


class SignupResponse(BaseModel):
    """
    Response returned after successful signup.
    """
    message: str = "Account created and verified successfully!"
    email: EmailStr
    user_id: int
    is_verified: bool = True
    access_token: Optional[str] = None
    token_type: str = "bearer"
    user: Optional[UserResponse] = None


class LoginRequest(BaseModel):
    """
    JSON credentials payload for POST /api/auth/login.
    Accepts either an Email OR WhatsApp number along with the password.
    Also supports username for backward compatibility.
    """
    email: Optional[str] = Field(None, description="Registered email address")
    whatsapp: Optional[str] = Field(None, description="Registered WhatsApp number")
    whatsapp_number: Optional[str] = Field(None, description="Registered WhatsApp number alias")
    email_or_whatsapp: Optional[str] = Field(None, description="Email or WhatsApp number")
    username_or_email: Optional[str] = Field(None, description="Username or email (backward compatibility)")
    username: Optional[str] = Field(None, description="Username alias")
    password: str = Field(..., min_length=1, description="Account password", examples=["SecretPass123!"])

    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    @model_validator(mode="before")
    @classmethod
    def normalize_login_payload(cls, values: Any) -> Any:
        if isinstance(values, dict):
            if "Email" in values and "email" not in values:
                values["email"] = values["Email"]
            if "WhatsApp" in values and "whatsapp" not in values:
                values["whatsapp"] = values["WhatsApp"]
            if "Password" in values and "password" not in values:
                values["password"] = values["Password"]
        return values

    @property
    def identifier(self) -> Optional[str]:
        val = (
            self.email_or_whatsapp
            or self.email
            or self.whatsapp
            or self.whatsapp_number
            or self.username_or_email
            or self.username
        )
        return val.strip() if val else None


class Token(BaseModel):
    """
    Bearer Token response returned upon successful authentication.
    """
    access_token: str = Field(..., description="Signed JSON Web Token")
    token_type: str = Field(default="bearer", description="Token authentication scheme")
    user: UserResponse = Field(..., description="Authenticated user profile")


class TokenPayload(BaseModel):
    """
    Decoded claims payload from inside the JWT.
    """
    sub: Optional[str] = None
    id: Optional[int] = None
    role: Optional[str] = None
    username: Optional[str] = None
    email: Optional[str] = None
    exp: Optional[int] = None
