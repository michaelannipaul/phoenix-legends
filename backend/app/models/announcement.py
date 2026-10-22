"""
Announcement SQLAlchemy ORM Model.
===================================
Broadcast announcements, tournament updates, and platform notices
created by administrative users.
"""

from sqlalchemy import Column, Integer, Text, DateTime, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship, synonym
from app.db.session import Base


class Announcement(Base):
    __tablename__ = "announcements"

    id = Column(Integer, primary_key=True, index=True)
    message = Column(Text, nullable=False, doc="Announcement message text content")
    message_text = synonym("message")

    timestamp = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
        doc="Publication timestamp",
    )
    created_at = synonym("timestamp")

    admin_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
        doc="User ID of admin author",
    )
    tournament_id = Column(
        Integer,
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
        doc="Optional tournament context (null for global platform announcements)",
    )

    # Relationships
    admin = relationship(
        "User",
        foreign_keys=[admin_id],
        back_populates="announcements",
    )
    tournament = relationship(
        "Tournament",
        foreign_keys=[tournament_id],
        back_populates="announcements",
    )

    def __repr__(self) -> str:
        return (
            f"<Announcement id={self.id} admin_id={self.admin_id} "
            f"timestamp='{self.timestamp}' message='{self.message[:30]}...'>"
        )
