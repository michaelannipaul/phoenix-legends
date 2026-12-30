"""
Registration SQLAlchemy ORM Model.
===================================
Associates players (Users) with Tournaments.
Enforces that a user can only register once per tournament (UniqueConstraint).
Payment Statuses:
  - 'free': Automatically assigned when tournament entry_fee == 0
  - 'pending': Awaiting payment confirmation for paid tournaments
  - 'completed': Verified paid entry
  - 'failed': Payment attempt rejected or aborted
"""

import enum
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, Enum, ForeignKey, UniqueConstraint, JSON, LargeBinary
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship, deferred
from app.db.session import Base


class PaymentStatus(str, enum.Enum):
    FREE = "free"
    PENDING = "pending"
    COMPLETED = "completed"
    PAID = "paid"
    FAILED = "failed"


class AuctionTier(str, enum.Enum):
    COMMON = "COMMON"
    EPIC = "EPIC"
    LEGENDARY = "LEGENDARY"
    SURPRISE = "SURPRISE"


class AuctionStatus(str, enum.Enum):
    PENDING = "PENDING"
    IN_AUCTION = "IN_AUCTION"
    SOLD = "SOLD"
    UNSOLD = "UNSOLD"


class Registration(Base):
    __tablename__ = "registrations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tournament_id = Column(
        Integer,
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    payment_status = Column(
        Enum(PaymentStatus, values_callable=lambda obj: [e.value for e in obj]),
        default=PaymentStatus.FREE,
        nullable=False,
    )
    registration_date = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    player_name = Column(
        String(100),
        nullable=True,
        doc="Full player/competitor name entered during registration",
    )
    game_id = Column(
        String(100),
        nullable=True,
        doc="In-game ID (PSN, Xbox Gamertag, EA ID, Konami ID)",
    )
    game_name = Column(
        String(100),
        nullable=True,
        doc="In-game name / IGN nickname entered for this tournament",
    )
    contact_number = Column(
        String(50),
        nullable=True,
        doc="WhatsApp or phone contact number",
    )
    is_confirmed = Column(
        Boolean,
        default=True,
        nullable=False,
        doc="Confirmation that player is able and available to play",
    )
    ovr_rating = Column(
        Integer,
        default=75,
        nullable=False,
        doc="Player in-game Overall Rating (OVR)",
    )
    team_name = Column(
        String(100),
        nullable=True,
        doc="Team, squad, or club name for Co-op / Team tournament registrations",
    )
    teammates = Column(
        JSON,
        default=list,
        nullable=False,
        doc="Array of partner/teammate objects registered for Co-op / Team formats",
    )
    custom_responses = Column(
        JSON,
        default=dict,
        nullable=False,
        doc="Key-value mapping of answers to dynamic custom registration fields",
    )

    # Legacy Razorpay columns (kept nullable for DB compatibility; unused)
    razorpay_order_id = Column(
        String(100),
        nullable=True,
        unique=True,
        index=True,
        doc="Deprecated legacy order ID",
    )
    razorpay_payment_id = Column(
        String(100),
        nullable=True,
        unique=True,
        index=True,
        doc="Deprecated legacy payment ID",
    )
    # QR / Screenshot Payment Verification Fields
    payment_reference = Column(
        String(120),
        nullable=True,
        doc="Optional UTR / UPI transaction reference submitted by player",
    )
    payment_screenshot_data = deferred(
        Column(
            LargeBinary,
            nullable=True,
            doc="Uploaded payment screenshot image bytes",
        )
    )
    payment_screenshot_mime = Column(
        String(50),
        nullable=True,
        doc="MIME type of uploaded payment screenshot",
    )
    payment_verified_at = Column(
        DateTime(timezone=True),
        nullable=True,
        doc="Timestamp when admin approved/verified the payment",
    )
    payment_admin_note = Column(
        String(300),
        nullable=True,
        doc="Optional admin verification or rejection note",
    )
    is_deleted = Column(
        Boolean,
        default=False,
        nullable=False,
        index=True,
        doc="Soft delete flag to preserve financial audit trails",
    )

    # IPL-style Live Auction Fields
    auction_tier = Column(
        Enum(AuctionTier, values_callable=lambda obj: [e.value for e in obj]),
        nullable=True,
        default=None,
        doc="Tier categorization: COMMON, EPIC, LEGENDARY, SURPRISE",
    )
    base_price = Column(
        Float,
        default=0.20,
        nullable=False,
        doc="Starting bid price in Crores (Cr)",
    )
    sold_to_franchise_id = Column(
        Integer,
        ForeignKey("auction_franchises.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
        doc="The winning franchise that drafted/bought this player",
    )
    sold_price = Column(
        Float,
        nullable=True,
        doc="Winning bid price in Crores (Cr)",
    )
    auction_status = Column(
        Enum(AuctionStatus, values_callable=lambda obj: [e.value for e in obj]),
        default=AuctionStatus.PENDING,
        nullable=False,
        doc="Auction lifecycle state: PENDING, IN_AUCTION, SOLD, UNSOLD",
    )
    sold_at = Column(
        DateTime(timezone=True),
        nullable=True,
        doc="Timestamp when the player was knocked down and marked SOLD",
    )

    # Relationships
    user = relationship("User", back_populates="registrations")
    tournament = relationship("Tournament", back_populates="registrations")
    sold_to_franchise = relationship(
        "AuctionFranchise",
        back_populates="purchased_players",
        foreign_keys=[sold_to_franchise_id],
    )

    # Composite Unique Constraint: A player can only register once per tournament
    __table_args__ = (
        UniqueConstraint("user_id", "tournament_id", name="uq_user_tournament_registration"),
    )

    @property
    def display_player_name(self) -> str:
        if self.player_name and self.player_name.strip():
            return self.player_name.strip()
        if self.user:
            return self.user.name or self.user.username or f"Player #{self.user_id}"
        return f"Player #{self.user_id}"

    @property
    def display_game_id(self) -> str:
        if self.game_id and self.game_id.strip():
            return self.game_id.strip()
        if self.user:
            return self.user.game_id
        return "Unlinked"

    @property
    def display_game_name(self) -> str:
        if self.game_name and self.game_name.strip():
            return self.game_name.strip()
        if self.user:
            return self.user.username or self.user.name or "N/A"
        return "N/A"

    @property
    def display_contact_number(self) -> str:
        if self.contact_number and self.contact_number.strip():
            return self.contact_number.strip()
        if self.user and self.user.whatsapp_number:
            return self.user.whatsapp_number
        return "N/A"

    def __repr__(self) -> str:
        return (
            f"<Registration id={self.id} user_id={self.user_id} "
            f"tournament_id={self.tournament_id} player_name='{self.player_name}' "
            f"game_name='{self.game_name}' status='{self.payment_status}'>"
        )
