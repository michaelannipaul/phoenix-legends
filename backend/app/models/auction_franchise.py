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
    name = Column(String(100), nullable=False, default="Team", doc="Franchise full team name")
    team_name = Column(String(100), nullable=False, default="Team", doc="Franchise team name alias")
    short_code = Column(String(10), nullable=False, default="TEAM", doc="Short code / ticker (e.g. PTN, CSK)")
    team_short_code = Column(String(10), nullable=False, default="TEAM", doc="Short code alias")
    logo_url = Column(String(255), nullable=True, doc="Optional team emblem or logo image URL")
    team_logo_url = Column(String(255), nullable=True, doc="Team emblem alias")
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
    owner_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        doc="User (Executive or Admin) who operates this franchise in the live bidding room",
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

    def __init__(self, **kwargs):
        # Synchronize name <-> team_name
        if "name" in kwargs and "team_name" not in kwargs:
            kwargs["team_name"] = kwargs["name"]
        elif "team_name" in kwargs and "name" not in kwargs:
            kwargs["name"] = kwargs["team_name"]

        # Synchronize short_code <-> team_short_code
        if "short_code" in kwargs and "team_short_code" not in kwargs:
            kwargs["team_short_code"] = kwargs["short_code"]
        elif "team_short_code" in kwargs and "short_code" not in kwargs:
            kwargs["short_code"] = kwargs["team_short_code"]

        # Synchronize logo_url <-> team_logo_url
        if "logo_url" in kwargs and "team_logo_url" not in kwargs:
            kwargs["team_logo_url"] = kwargs["logo_url"]
        elif "team_logo_url" in kwargs and "logo_url" not in kwargs:
            kwargs["logo_url"] = kwargs["team_logo_url"]

        # Synchronize purse_balance <-> initial_purse
        if "purse_balance" in kwargs and "initial_purse" not in kwargs:
            kwargs["initial_purse"] = kwargs["purse_balance"]
        elif "initial_purse" in kwargs and "purse_balance" not in kwargs:
            kwargs["purse_balance"] = kwargs["initial_purse"]

        super().__init__(**kwargs)

    def __repr__(self) -> str:
        display = self.name or self.team_name or "Unknown"
        code = self.short_code or self.team_short_code or "TEAM"
        return f"<AuctionFranchise id={self.id} name='{display}' code='{code}' purse={self.purse_balance}Cr>"
