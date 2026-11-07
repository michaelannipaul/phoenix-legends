"""
Support Ticket Model for AI Assistant escalations and admin support.
"""

from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.db.session import Base


class SupportTicket(Base):
    """
    Support ticket created when the AI assistant escalates a query,
    or when a user submits an inquiry / administrative question via Contact Us.
    """
    __tablename__ = "support_tickets"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    name = Column(String(100), nullable=True, doc="Submitter full name")
    email = Column(String(255), nullable=True, doc="Submitter contact email")
    message = Column(Text, nullable=True, doc="Inquiry details or message")
    question = Column(Text, nullable=False, doc="Inquiry or escalated question")
    status = Column(String(50), default="PENDING", nullable=False, index=True)  # PENDING, RESOLVED, CLOSED
    admin_response = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", backref="support_tickets")

    def __init__(self, **kwargs):
        # Synchronize question <-> message
        if "message" in kwargs and "question" not in kwargs:
            kwargs["question"] = kwargs["message"]
        elif "question" in kwargs and "message" not in kwargs:
            kwargs["message"] = kwargs["question"]
        super().__init__(**kwargs)
