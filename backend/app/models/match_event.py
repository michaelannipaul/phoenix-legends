"""
MatchEvent SQLAlchemy ORM Model.
================================
Tracks in-match official events: GOAL, YELLOW_CARD, RED_CARD,
associated with a fixture, tournament, and optional squad player.
"""

import enum
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, DateTime, Enum, ForeignKey
from sqlalchemy.orm import relationship
from app.db.session import Base


class MatchEventType(str, enum.Enum):
    GOAL = "GOAL"
    YELLOW_CARD = "YELLOW_CARD"
    RED_CARD = "RED_CARD"


class MatchEvent(Base):
    __tablename__ = "match_events"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(
        Integer,
        ForeignKey("match_fixtures.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tournament_id = Column(
        Integer,
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    squad_player_id = Column(
        Integer,
        ForeignKey("squad_players.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    event_type = Column(
        Enum(MatchEventType, values_callable=lambda obj: [e.value for e in obj]),
        nullable=False,
        index=True,
    )
    minute = Column(Integer, nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    fixture = relationship("MatchFixture", back_populates="events")
    tournament = relationship("Tournament", back_populates="match_events")
    squad_player = relationship("SquadPlayer", back_populates="events")

    def __repr__(self) -> str:
        return f"<MatchEvent id={self.id} match={self.match_id} type={self.event_type} min={self.minute}>"
