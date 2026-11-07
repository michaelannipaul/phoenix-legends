"""
Support Tickets & Contact Inquiries API Router.
===============================================
Handles administrative inquiries submitted through the Contact Us desk,
saves tickets to the database, and dispatches email notifications via BackgroundTasks.
"""

import logging
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_optional_current_user
from app.models.user import User
from app.models.support_ticket import SupportTicket
from app.schemas.support_ticket import (
    SupportTicketCreate,
    SupportTicketResponse,
)
from app.core.email import send_inquiry_notification_email

logger = logging.getLogger("support_api")

router = APIRouter(tags=["Support & Inquiries"])


@router.post(
    "/support-tickets",
    status_code=status.HTTP_200_OK,
    summary="Submit administrative inquiry (Contact Us)",
    description="Saves Name, Email, and Message to support_tickets and dispatches email notification to aniruddhap626@gmail.com.",
)
@router.post(
    "/contact",
    status_code=status.HTTP_200_OK,
    summary="Submit administrative inquiry alias",
)
def create_support_ticket(
    payload: SupportTicketCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    1. Validates and saves Name, Email, and Message to support_tickets table.
    2. Enqueues background email dispatch to aniruddhap626@gmail.com via SMTP.
    3. Returns 200 OK confirmation.
    """
    try:
        # Create support ticket in DB
        ticket = SupportTicket(
            name=payload.name.strip(),
            email=payload.email.strip(),
            message=payload.message.strip(),
            question=payload.message.strip(),
            user_id=current_user.id if current_user else None,
            status="PENDING",
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)
        logger.info(f"[SUPPORT] Created support ticket #{ticket.id} from {payload.email}")
    except Exception as exc:
        db.rollback()
        logger.error(f"[SUPPORT] Failed to save support ticket: {exc}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save inquiry to the database.",
        )

    # Dispatch email notification in background via SMTP
    background_tasks.add_task(
        send_inquiry_notification_email,
        name=payload.name.strip(),
        email=payload.email.strip(),
        message=payload.message.strip(),
    )

    return {
        "status": "success",
        "message": "Inquiry sent successfully! We will respond within 24 hours.",
        "ticket_id": ticket.id,
        "name": ticket.name or payload.name,
        "email": ticket.email or payload.email,
    }

