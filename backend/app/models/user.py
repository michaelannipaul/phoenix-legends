"""
User SQLAlchemy ORM Model.
===========================
Represents registered users in the Phoenix Legends platform.
Roles:
  - 'player': Standard esports competitor who can register for tournaments.
  - 'admin': Platform administrator with privileges to create and manage tournaments.

Supports:
  - Role-Based Access Control (RBAC) via UserRole enum
  - OTP and account verification tracking (is_verified)
  - Direct player contact via unique whatsapp_number
"""

import enum
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Enum, JSON
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.db.session import Base


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    EXECUTIVE = "executive"
    PLAYER = "player"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=True, doc="Full name of the user/player")
    username = Column(String(50), unique=True, index=True, nullable=True, doc="Platform handle")
    email = Column(String(255), unique=True, index=True, nullable=False, doc="Unique email address")
    whatsapp_number = Column(
        String(30),
        unique=True,
        index=True,
        nullable=True,
        doc="Unique WhatsApp number for tournament coordination and alerts",
    )
    game_id = Column(String(100), nullable=False, doc="Primary PSN ID, Xbox Gamertag, EA ID, or Konami ID")
    game_profiles = Column(
        JSON,
        nullable=False,
        default=dict,
        doc="Per-game credentials and community stats keyed by 'fc', 'pes', etc.",
    )
    identity_change_history = Column(
        JSON,
        nullable=False,
        default=list,
        doc="UTC ISO timestamps of identity edits (name/username/game_id) for 3-per-90-days limit",
    )
    bio = Column(String(300), nullable=True, doc="Optional player community bio")
    hashed_password = Column(String(255), nullable=False)
    role = Column(
        Enum(UserRole, values_callable=lambda obj: [e.value for e in obj]),
        default=UserRole.PLAYER,
        nullable=False,
        doc="Account role: 'admin' or 'player'",
    )
    is_verified = Column(
        Boolean,
        default=False,
        nullable=False,
        doc="Email/OTP verification status",
    )
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    # Relationships
    registrations = relationship(
        "Registration",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    fixtures_as_player1 = relationship(
        "MatchFixture",
        foreign_keys="MatchFixture.player1_id",
        back_populates="player1",
    )
    fixtures_as_player2 = relationship(
        "MatchFixture",
        foreign_keys="MatchFixture.player2_id",
        back_populates="player2",
    )
    won_matches = relationship(
        "MatchFixture",
        foreign_keys="MatchFixture.verified_winner_id",
        back_populates="verified_winner",
    )
    announcements = relationship(
        "Announcement",
        foreign_keys="Announcement.admin_id",
        back_populates="admin",
        cascade="all, delete-orphan",
    )
    franchises = relationship(
        "AuctionFranchise",
        back_populates="owner",
    )
    tournament_squads = relationship(
        "TournamentSquad",
        back_populates="user",
        cascade="all, delete-orphan",
    )

    @property
    def display_name(self) -> str:
        """Helper to get user's displayable name."""
        return self.name or self.username or self.email

    def __repr__(self) -> str:
        return (
            f"<User id={self.id} name='{self.name}' email='{self.email}' "
            f"role='{self.role}' is_verified={self.is_verified}>"
        )
