"""
Alembic Base & Model Registry.
==============================
Imports the Declarative Base and all SQLAlchemy ORM models so Alembic autogenerate
can detect all table definitions reliably.
"""

from app.db.session import Base
from app.models.auction_franchise import AuctionFranchise
from app.models.user import User, UserRole
from app.models.tournament import (
    Tournament,
    GameType,
    TournamentStatus,
    TournamentFormat,
    KnockoutFormat,
)
from app.models.registration import (
    Registration,
    PaymentStatus,
    AuctionTier,
    AuctionStatus,
)
from app.models.otp import OTPVerification
from app.models.match import MatchFixture, Match
from app.models.announcement import Announcement
from app.models.settings import PlatformSettings
from app.models.squad import TournamentSquad, SquadPlayer
from app.models.match_event import MatchEvent, MatchEventType
from app.models.support_ticket import SupportTicket

__all__ = [
    "Base",
    "AuctionFranchise",
    "User",
    "UserRole",
    "Tournament",
    "GameType",
    "TournamentStatus",
    "TournamentFormat",
    "KnockoutFormat",
    "Registration",
    "PaymentStatus",
    "AuctionTier",
    "AuctionStatus",
    "OTPVerification",
    "MatchFixture",
    "Match",
    "Announcement",
    "PlatformSettings",
    "TournamentSquad",
    "SquadPlayer",
    "MatchEvent",
    "MatchEventType",
    "SupportTicket",
]

