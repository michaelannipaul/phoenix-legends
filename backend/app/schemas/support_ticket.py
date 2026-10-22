"""
Schemas for Support Tickets and AI Chat Assistant.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict


class ChatAskPayload(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000, description="User question for the AI Assistant")


class ChatAskResponse(BaseModel):
    response: str
    escalated: bool = False
    ticket_id: Optional[int] = None


class SupportTicketResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: Optional[int] = None
    question: str
    status: str
    admin_response: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    user_name: Optional[str] = None


class SupportTicketUpdate(BaseModel):
    status: Optional[str] = Field(None, description="Updated ticket status e.g. PENDING, RESOLVED, CLOSED")
    admin_response: Optional[str] = Field(None, description="Admin resolution or response message")
