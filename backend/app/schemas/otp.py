"""
Pydantic Schemas for OTP Verification.
======================================
"""

from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, EmailStr, Field, ConfigDict, model_validator


class OTPRequest(BaseModel):
    email: EmailStr = Field(..., description="Target email address for OTP delivery")


class OTPVerifyRequest(BaseModel):
    email: EmailStr = Field(..., description="User email to verify", examples=["player@phoenixlegends.gg"])
    otp: Optional[str] = Field(None, min_length=4, max_length=10, description="Verification code", examples=["123456"])
    otp_code: Optional[str] = Field(None, min_length=4, max_length=10, description="Verification code alias", examples=["123456"])

    @model_validator(mode="before")
    @classmethod
    def normalize_otp_fields(cls, values: Any) -> Any:
        if isinstance(values, dict):
            if "otp_code" in values and "otp" not in values:
                values["otp"] = values["otp_code"]
            if "otp" in values and "otp_code" not in values:
                values["otp_code"] = values["otp"]
            if "OTP" in values and "otp" not in values:
                values["otp"] = values["OTP"]
                values["otp_code"] = values["OTP"]
            if "Email" in values and "email" not in values:
                values["email"] = values["Email"]
        return values

    @property
    def resolved_code(self) -> Optional[str]:
        return self.otp or self.otp_code


class OTPVerifyResponse(BaseModel):
    message: str = "Account successfully verified."
    email: EmailStr
    is_verified: bool = True


class OTPResponse(BaseModel):
    id: int
    email: EmailStr
    expires_at: datetime
    is_used: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
