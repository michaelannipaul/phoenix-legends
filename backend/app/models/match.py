"""
MatchFixture SQLAlchemy ORM Model.
===================================
Represents head-to-head match fixtures within a tournament stage.
Links two competing Users (player1 and player2) to a Tournament,
tracks scores, stage progression (Group A, Quarter-Final, etc.),
and records the verified winner.
"""

from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.db.session import Base


class MatchFixture(Base):
    __tablename__ = "match_fixtures"

    id = Column(Integer, primary_key=True, index=True)
    tournament_id = Column(
        Integer,
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    player1_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    player2_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    stage = Column(
        String(50),
        nullable=False,
        index=True,
        default="Group",
        doc="Tournament stage, e.g., 'Group', 'Quarterfinal', 'Semifinal', 'Final'",
    )
    next_match_id = Column(
        Integer,
        ForeignKey("match_fixtures.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        doc="Parent match ID in knockout tree that the winner advances to",
    )
    match_report = Column(
        Text,
        nullable=True,
        doc="AI-powered sports journalism match recap generated via Gemini API",
    )
    player1_score = Column(Integer, default=0, nullable=True)
    player2_score = Column(Integer, default=0, nullable=True)
    verified_winner_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        doc="User ID of verified winner once match outcome is validated",
    )
    is_completed = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    # Relationships
    tournament = relationship("Tournament", back_populates="fixtures")
    player1 = relationship(
        "User",
        foreign_keys=[player1_id],
        back_populates="fixtures_as_player1",
    )
    player2 = relationship(
        "User",
        foreign_keys=[player2_id],
        back_populates="fixtures_as_player2",
    )
    verified_winner = relationship(
        "User",
        foreign_keys=[verified_winner_id],
        back_populates="won_matches",
    )
    next_match = relationship(
        "MatchFixture",
        remote_side=[id],
        backref="previous_matches",
        foreign_keys=[next_match_id],
    )
    events = relationship(
        "MatchEvent",
        back_populates="fixture",
        cascade="all, delete-orphan",
        order_by="MatchEvent.minute.asc()",
    )

    def __repr__(self) -> str:
        return (
            f"<MatchFixture id={self.id} tournament_id={self.tournament_id} "
            f"stage='{self.stage}' player1_id={self.player1_id} vs player2_id={self.player2_id} "
            f"score={self.player1_score}-{self.player2_score} next_match_id={self.next_match_id}>"
        )


# Model alias for Phase 5 'Match' compatibility
Match = MatchFixture
__all__ = ["MatchFixture", "Match"]
