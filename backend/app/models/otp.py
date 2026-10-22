"""
OTP Verification SQLAlchemy ORM Model.
======================================
Stores one-time passwords for email verification, password reset,
and role-based security actions.
"""

from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Boolean, DateTime
from sqlalchemy.sql import func
from app.db.session import Base


class OTPVerification(Base):
    __tablename__ = "otp_verifications"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), index=True, nullable=False)
    otp_code = Column(String(10), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    is_used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    @property
    def is_expired(self) -> bool:
        """Checks if the OTP has expired relative to current UTC time."""
        now = datetime.now(timezone.utc)
        target = self.expires_at
        if target.tzinfo is None:
            target = target.replace(tzinfo=timezone.utc)
        return now > target

    def __repr__(self) -> str:
        return f"<OTPVerification id={self.id} email='{self.email}' expires_at='{self.expires_at}' is_used={self.is_used}>"
