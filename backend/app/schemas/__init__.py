"""
Pydantic Schemas Package Export.
================================
Exports all request/response models for clean imports across routers and services.
"""

from app.schemas.user import UserBase, UserRegisterRequest, UserResponse, UserSummary
from app.schemas.tournament import (
    TournamentBase,
    TournamentCreate,
    TournamentUpdate,
    TournamentResponse,
    TournamentSummary,
)
from app.schemas.registration import RegistrationCreate, RegistrationResponse
from app.schemas.auth import (
    SignupRequest,
    SignupResponse,
    LoginRequest,
    Token,
    TokenPayload,
)
from app.schemas.otp import (
    OTPRequest,
    OTPVerifyRequest,
    OTPVerifyResponse,
    OTPResponse,
)
from app.schemas.match import (
    MatchFixtureBase,
    MatchFixtureCreate,
    MatchScoreReport,
    MatchFixtureUpdate,
    MatchFixtureResponse,
)
from app.schemas.announcement import (
    AnnouncementBase,
    AnnouncementCreate,
    AnnouncementResponse,
)
from app.schemas.settings import (
    PlatformStatsResponse,
    PlatformStatsUpdate,
)

from app.schemas.squad import (
    SquadPlayerBase,
    SquadPlayerCreate,
    SquadPlayerResponse,
    TournamentSquadCreate,
    TournamentSquadResponse,
)
from app.schemas.match_event import (
    MatchEventBase,
    MatchEventCreate,
    MatchEventResponse,
    OfficialMatchResultPayload,
)

__all__ = [
    "UserBase",
    "UserRegisterRequest",
    "UserResponse",
    "UserSummary",
    "TournamentBase",
    "TournamentCreate",
    "TournamentUpdate",
    "TournamentResponse",
    "TournamentSummary",
    "RegistrationCreate",
    "RegistrationResponse",
    "SignupRequest",
    "SignupResponse",
    "LoginRequest",
    "Token",
    "TokenPayload",
    "OTPRequest",
    "OTPVerifyRequest",
    "OTPVerifyResponse",
    "OTPResponse",
    "MatchFixtureBase",
    "MatchFixtureCreate",
    "MatchScoreReport",
    "MatchFixtureUpdate",
    "MatchFixtureResponse",
    "AnnouncementBase",
    "AnnouncementCreate",
    "AnnouncementResponse",
    "PlatformStatsResponse",
    "PlatformStatsUpdate",
    "SquadPlayerBase",
    "SquadPlayerCreate",
    "SquadPlayerResponse",
    "TournamentSquadCreate",
    "TournamentSquadResponse",
    "MatchEventBase",
    "MatchEventCreate",
    "MatchEventResponse",
    "OfficialMatchResultPayload",
]

