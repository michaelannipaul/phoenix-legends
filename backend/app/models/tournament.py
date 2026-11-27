"""
Tournament SQLAlchemy ORM Model.
=================================
Represents esports competitions hosted by Phoenix Legends.
Games supported:
  - 'FC': EA SPORTS FC
  - 'PES': eFootball PES
Tournament Formats:
  - 'Round Robin': All participants compete against every other player
  - 'Group Stage': Players divided into groups followed by playoff brackets
  - 'Knockout': Single/double elimination tournament tree
Statuses:
  - 'upcoming': Open for registration or awaiting kick-off
  - 'ongoing': Currently active matches
  - 'completed': Tournament concluded and prize pool distributed
"""

import enum
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, Enum, JSON, Text, LargeBinary
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship, deferred
from app.db.session import Base


class GameType(str, enum.Enum):
    FC = "FC"
    PES = "PES"


class TournamentStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    UPCOMING = "UPCOMING"
    ONGOING = "ONGOING"
    COMPLETED = "COMPLETED"
    ARCHIVED = "ARCHIVED"

    @classmethod
    def _missing_(cls, value):
        if isinstance(value, str):
            val_upper = value.upper()
            for member in cls:
                if member.value == val_upper:
                    return member
        return None


class TournamentFormat(str, enum.Enum):
    ROUND_ROBIN = "Round Robin"
    GROUP_STAGE = "Group Stage"
    KNOCKOUT = "Knockout"


class KnockoutFormat(str, enum.Enum):
    SINGLE_MATCH = "SINGLE_MATCH"
    HOME_AWAY = "HOME_AWAY"


class Tournament(Base):
    __tablename__ = "tournaments"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(150), nullable=False, index=True)
    game_type = Column(
        Enum(GameType, values_callable=lambda obj: [e.value for e in obj]),
        nullable=False,
        index=True,
    )
    format_type = Column(
        Enum(TournamentFormat, values_callable=lambda obj: [e.value for e in obj]),
        default=TournamentFormat.KNOCKOUT,
        nullable=False,
        index=True,
        doc="Tournament structure: Round Robin, Group Stage, or Knockout",
    )
    requires_squad_registration = Column(
        Boolean,
        default=False,
        nullable=False,
        doc="Whether competitors must register up to 25 squad players",
    )
    knockout_format = Column(
        Enum(KnockoutFormat, values_callable=lambda obj: [e.value for e in obj]),
        default=KnockoutFormat.SINGLE_MATCH,
        nullable=False,
        doc="Knockout tie format: SINGLE_MATCH or HOME_AWAY",
    )
    is_auction = Column(
        Boolean,
        default=False,
        nullable=False,
        doc="Whether this tournament utilizes real-time IPL-style auction player drafting",
    )
    match_format = Column(
        String(50),
        default="individual",
        nullable=False,
        doc="Tournament match mode: 'individual' (1v1), 'coop' (2v2/3v3 team), or 'auction' (draft pool)",
    )
    team_size = Column(
        Integer,
        default=1,
        nullable=False,
        doc="Number of players per team (1 for individual or solo auction pool, 2 for 2v2, 3 for 3v3, etc.)",
    )
    registration_config = Column(
        JSON,
        default=dict,
        nullable=False,
        doc="Custom registration fields, co-op teammate requirements, and auction draft configuration",
    )
    default_purse = Column(
        Float,
        default=100.0,
        nullable=False,
        doc="Starting purse budget in Crores allocated to each franchise",
    )
    description = Column(
        Text,
        nullable=True,
        doc="Detailed tournament overview and description for players",
    )
    rules = Column(
        Text,
        nullable=True,
        doc="Tournament-specific rules, match settings, and regulations",
    )
    rulebook_pdf_url = Column(
        String(500),
        nullable=True,
        doc="Optional URL or endpoint path to downloadable tournament PDF rulebook",
    )
    rulebook_pdf_filename = Column(
        String(255),
        nullable=True,
        doc="Original filename of the uploaded PDF rulebook",
    )
    rulebook_pdf_data = deferred(
        Column(
            LargeBinary,
            nullable=True,
            doc="Binary PDF content stored safely in DB for persistent downloads",
        )
    )
    auto_timer_enabled = Column(
        Boolean,
        default=True,
        nullable=False,
        doc="Whether automated countdown timers are enabled for live auction",
    )
    no_bid_unsold_seconds = Column(
        Integer,
        default=30,
        nullable=False,
        doc="Seconds before lot is automatically marked unsold if no opening bid arrives",
    )
    bid_gap_seconds = Column(
        Integer,
        default=60,
        nullable=False,
        doc="Max thinking gap seconds between bids before lot is automatically marked sold",
    )
    # Entry fee in integer units (e.g. 0 = Free-to-play, >0 = Paid entry)
    entry_fee = Column(Integer, default=0, nullable=False)
    # Total prize pool purse
    prize_pool = Column(Float, default=0.0, nullable=False)
    # Scheduled start date and time (saved as absolute UTC)
    start_date = Column(DateTime(timezone=True), nullable=False)
    # Lifecycle dynamic status: 'DRAFT', 'UPCOMING', 'ONGOING', 'COMPLETED', 'ARCHIVED'
    status = Column(
        String(50),
        default="UPCOMING",
        nullable=False,
        index=True,
        doc="Dynamic lifecycle status: 'DRAFT', 'UPCOMING', 'ONGOING', 'COMPLETED', 'ARCHIVED'",
    )
    is_deleted = Column(
        Boolean,
        default=False,
        nullable=False,
        index=True,
        doc="Soft delete flag to preserve financial and audit trails",
    )
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships
    registrations = relationship(
        "Registration",
        back_populates="tournament",
        cascade="all, delete-orphan",
    )
    fixtures = relationship(
        "MatchFixture",
        back_populates="tournament",
        cascade="all, delete-orphan",
    )
    announcements = relationship(
        "Announcement",
        back_populates="tournament",
        cascade="all, delete-orphan",
    )
    squads = relationship(
        "TournamentSquad",
        back_populates="tournament",
        cascade="all, delete-orphan",
    )
    match_events = relationship(
        "MatchEvent",
        back_populates="tournament",
        cascade="all, delete-orphan",
    )
    franchises = relationship(
        "AuctionFranchise",
        back_populates="tournament",
        cascade="all, delete-orphan",
    )

    def __repr__(self) -> str:
        return (
            f"<Tournament id={self.id} title='{self.title}' game='{self.game_type}' "
            f"format='{self.format_type}' status='{self.status}'>"
        )
