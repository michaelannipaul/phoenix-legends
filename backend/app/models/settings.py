"""
Platform Settings SQLAlchemy ORM Model.
========================================
Stores platform-wide configuration and baseline community statistics
displayed across the public homepage and marketing sections.
"""

from sqlalchemy import Column, Integer, Float, DateTime, String, Text, LargeBinary
from sqlalchemy.sql import func
from sqlalchemy.orm import deferred
from app.db.session import Base


class PlatformSettings(Base):
    __tablename__ = "platform_settings"

    id = Column(Integer, primary_key=True, index=True)
    total_prize_money = Column(
        Float,
        default=25000.0,
        nullable=False,
        doc="Total cumulative prize money paid in INR",
    )
    active_competitors = Column(
        Integer,
        default=12400,
        nullable=False,
        doc="Total registered active esports competitors",
    )
    tournaments_hosted = Column(
        Integer,
        default=180,
        nullable=False,
        doc="Total competitive tournaments hosted across FC and PES",
    )
    payment_qr_data = deferred(
        Column(
            LargeBinary,
            nullable=True,
            doc="Uploaded official UPI/QR payment image bytes",
        )
    )
    payment_qr_mime = Column(
        String(50),
        nullable=True,
        doc="MIME type of uploaded QR payment image",
    )
    payment_upi_id = Column(
        String(150),
        nullable=True,
        doc="Optional UPI ID displayed alongside payment QR",
    )
    payment_recipient_name = Column(
        String(150),
        default="Shilton Naskar",
        nullable=True,
        doc="Recipient name shown under the payment QR code",
    )
    payment_instructions = Column(
        Text,
        nullable=True,
        doc="Optional payment instructions shown to players",
    )
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
        doc="Timestamp of last administrative update",
    )

    def __repr__(self) -> str:
        return (
            f"<PlatformSettings id={self.id} "
            f"prize_money={self.total_prize_money} "
            f"competitors={self.active_competitors} "
            f"tournaments={self.tournaments_hosted}>"
        )
