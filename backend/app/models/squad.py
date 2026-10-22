"""
TournamentSquad and SquadPlayer SQLAlchemy ORM Models.
=====================================================
Represents competitor squad submissions for tournaments requiring squad registration.
A competitor registers up to 25 in-game player names (e.g. "L. Messi", "C. Ronaldo").
"""

from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from app.db.session import Base


class TournamentSquad(Base):
    __tablename__ = "tournament_squads"

    id = Column(Integer, primary_key=True, index=True)
    tournament_id = Column(
        Integer,
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    squad_name = Column(String(100), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Composite unique: One squad per user per tournament
    __table_args__ = (
        UniqueConstraint("tournament_id", "user_id", name="uq_tournament_user_squad"),
    )

    tournament = relationship("Tournament", back_populates="squads")
    user = relationship("User", back_populates="tournament_squads")
    players = relationship(
        "SquadPlayer",
        back_populates="squad",
        cascade="all, delete-orphan",
        order_by="SquadPlayer.id.asc()",
    )

    def __repr__(self) -> str:
        return f"<TournamentSquad id={self.id} tournament_id={self.tournament_id} user_id={self.user_id}>"


class SquadPlayer(Base):
    __tablename__ = "squad_players"

    id = Column(Integer, primary_key=True, index=True)
    squad_id = Column(
        Integer,
        ForeignKey("tournament_squads.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    player_name = Column(String(100), nullable=False, index=True)
    jersey_number = Column(Integer, nullable=True)
    position = Column(String(20), nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    squad = relationship("TournamentSquad", back_populates="players")
    events = relationship("MatchEvent", back_populates="squad_player")

    def __repr__(self) -> str:
        return f"<SquadPlayer id={self.id} squad_id={self.squad_id} name='{self.player_name}'>"
