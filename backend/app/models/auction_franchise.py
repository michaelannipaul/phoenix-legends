"""
AuctionFranchise SQLAlchemy ORM Model.
======================================
Represents an IPL-style Team Franchise participating in an Auction Tournament.
Owned by an Executive or Admin. Tracks the team's purse balance (in Crores),
short codes, logos, and drafted/purchased players.
"""

from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.db.session import Base


class AuctionFranchise(Base):
    __tablename__ = "auction_franchises"

    id = Column(Integer, primary_key=True, index=True)
    tournament_id = Column(
        Integer,
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    owner_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        doc="User (Executive or Admin) who operates this franchise in the live bidding room",
    )
    team_name = Column(String(100), nullable=False, doc="Franchise full team name (e.g. Phoenix Titans)")
    team_short_code = Column(String(10), nullable=False, default="TEAM", doc="Short code / ticker (e.g. PTN, CSK)")
    team_logo_url = Column(String(255), nullable=True, doc="Optional team emblem or logo image URL")
    purse_balance = Column(
        Float,
        default=100.0,
        nullable=False,
        doc="Remaining purse balance in Crores (Cr) available for bidding",
    )
    initial_purse = Column(
        Float,
        default=100.0,
        nullable=False,
        doc="Starting purse balance in Crores (Cr) allocated by the host",
    )
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    tournament = relationship("Tournament", back_populates="franchises")
    owner = relationship("User", back_populates="franchises")
    purchased_players = relationship(
        "Registration",
        back_populates="sold_to_franchise",
        foreign_keys="Registration.sold_to_franchise_id",
    )

    def __repr__(self) -> str:
        return (
            f"<AuctionFranchise id={self.id} team_name='{self.team_name}' "
            f"code='{self.team_short_code}' purse={self.purse_balance}Cr>"
        )
