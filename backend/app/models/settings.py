"""
Platform Settings SQLAlchemy ORM Model.
========================================
Stores platform-wide configuration and baseline community statistics
displayed across the public homepage and marketing sections.
"""

from sqlalchemy import Column, Integer, Float, DateTime
from sqlalchemy.sql import func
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
