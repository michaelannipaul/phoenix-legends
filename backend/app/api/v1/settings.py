"""
Platform Settings & Community Statistics Router.
================================================
Endpoints:
- GET /api/settings/stats (Public): Retrieves live platform statistics for the homepage.
- PUT /api/admin/settings/stats (Protected): Allows administrators to update platform statistics.
"""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, File, Form, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import require_admin
from app.models.user import User
from app.models.settings import PlatformSettings
from app.schemas.settings import PlatformStatsResponse, PlatformStatsUpdate

router = APIRouter(tags=["Platform Settings"])

MAX_QR_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def _detect_image_mime(content: bytes) -> Optional[str]:
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"RIFF") and content[8:12] == b"WEBP":
        return "image/webp"
    return None


def get_or_create_settings(db: Session) -> PlatformSettings:
    """
    Retrieves the singleton platform settings record, or seeds the initial
    baseline statistics if the table is currently empty.
    """
    settings = db.query(PlatformSettings).first()
    if not settings:
        settings = PlatformSettings(
            id=1,
            total_prize_money=25000.0,
            active_competitors=12400,
            tournaments_hosted=180,
        )
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return settings


@router.get(
    "/settings/stats",
    response_model=PlatformStatsResponse,
    summary="Get platform community statistics",
    description="Public endpoint to fetch community statistics (prize money, active competitors, tournaments hosted).",
)
def get_platform_stats(db: Session = Depends(get_db)) -> PlatformSettings:
    """
    Fetch the community statistics row for display across marketing sections and hero banner.
    """
    return get_or_create_settings(db)


@router.put(
    "/admin/settings/stats",
    response_model=PlatformStatsResponse,
    summary="Update platform community statistics (Admin only)",
    description="Protected administrative endpoint to update total prize money, active competitors, and tournaments hosted.",
)
def update_platform_stats(
    payload: PlatformStatsUpdate,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> PlatformSettings:
    """
    Updates the platform community statistics baseline.
    Requires administrator authorization.
    """
    settings = get_or_create_settings(db)

    if payload.total_prize_money is not None:
        settings.total_prize_money = payload.total_prize_money
    if payload.active_competitors is not None:
        settings.active_competitors = payload.active_competitors
    if payload.tournaments_hosted is not None:
        settings.tournaments_hosted = payload.tournaments_hosted

    db.commit()
    db.refresh(settings)
    return settings


@router.get(
    "/settings/payment-qr",
    summary="Get active QR payment configuration",
    description="Public endpoint returning whether an official payment QR is configured, its image URL, UPI ID, and instructions.",
)
def get_payment_qr_info(db: Session = Depends(get_db)):
    settings = get_or_create_settings(db)
    has_qr = bool(getattr(settings, "payment_qr_mime", None))
    return {
        "has_qr": has_qr,
        "qr_image_url": "/api/settings/payment-qr/image" if has_qr else None,
        "recipient_name": getattr(settings, "payment_recipient_name", None) or "Shilton Naskar",
        "upi_id": getattr(settings, "payment_upi_id", None),
        "instructions": getattr(settings, "payment_instructions", None),
    }


@router.get(
    "/settings/payment-qr/image",
    summary="Serve official payment QR code image",
)
def get_payment_qr_image(db: Session = Depends(get_db)):
    settings = get_or_create_settings(db)
    qr_bytes = getattr(settings, "payment_qr_data", None)
    qr_mime = getattr(settings, "payment_qr_mime", None)
    if not qr_bytes or not qr_mime:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment QR code has not been configured yet.")
    return Response(
        content=qr_bytes,
        media_type=qr_mime,
        headers={"Cache-Control": "no-cache, max-age=0"},
    )


@router.post(
    "/admin/settings/payment-qr",
    summary="Upload or update official payment QR code & UPI details (Admin only)",
)
async def update_payment_qr_settings(
    file: Optional[UploadFile] = File(None),
    recipient_name: Optional[str] = Form(None),
    upi_id: Optional[str] = Form(None),
    instructions: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    settings = get_or_create_settings(db)

    if file is not None:
        content = await file.read()
        if not content:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded QR image is empty.")
        if len(content) > MAX_QR_IMAGE_BYTES:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="QR image must be 5 MB or smaller.")
        mime = _detect_image_mime(content)
        if not mime:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid image format. Please upload a PNG, JPG, or WEBP QR code image.",
            )
        settings.payment_qr_data = content
        settings.payment_qr_mime = mime

    if recipient_name is not None:
        settings.payment_recipient_name = recipient_name.strip() or "Shilton Naskar"
    if upi_id is not None:
        settings.payment_upi_id = upi_id.strip() or None
    if instructions is not None:
        settings.payment_instructions = instructions.strip() or None

    db.commit()
    db.refresh(settings)
    has_qr = bool(settings.payment_qr_mime)
    return {
        "status": "success",
        "has_qr": has_qr,
        "qr_image_url": "/api/settings/payment-qr/image" if has_qr else None,
        "recipient_name": settings.payment_recipient_name or "Shilton Naskar",
        "upi_id": settings.payment_upi_id,
        "instructions": settings.payment_instructions,
    }


@router.delete(
    "/admin/settings/payment-qr",
    summary="Remove uploaded payment QR image (Admin only)",
)
def delete_payment_qr_image(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    settings = get_or_create_settings(db)
    settings.payment_qr_data = None
    settings.payment_qr_mime = None
    db.commit()
    return {"status": "success", "has_qr": False}
