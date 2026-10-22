"""
SQLAlchemy ORM Models Module Export.
====================================
Ensures all ORM models are registered with the Base metadata.
"""

from app.models.user import User, UserRole
from app.models.tournament import (
    Tournament,
    GameType,
    TournamentStatus,
    TournamentFormat,
    KnockoutFormat,
)
from app.models.registration import Registration, PaymentStatus, AuctionTier, AuctionStatus
from app.models.otp import OTPVerification
from app.models.match import MatchFixture, Match
from app.models.announcement import Announcement
from app.models.settings import PlatformSettings
from app.models.squad import TournamentSquad, SquadPlayer
from app.models.match_event import MatchEvent, MatchEventType
from app.models.auction_franchise import AuctionFranchise
from app.models.support_ticket import SupportTicket

__all__ = [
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
    "AuctionFranchise",
    "SupportTicket",
]

