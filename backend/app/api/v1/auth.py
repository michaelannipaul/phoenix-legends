"""
Authentication and Role-Based Access Control Router.
=====================================================
Endpoints:
  - POST /api/auth/signup     : Accepts Name, Email, WhatsApp, Game ID, Password.
                                Hashes password, saves user as is_verified=False,
                                generates 6-digit OTP, saves it to DB, and mocks sending OTP email.
  - POST /api/auth/verify-otp : Validates 6-digit OTP against database and activates is_verified=True.
  - POST /api/auth/login      : Accepts Email OR WhatsApp number along with password.
                                Returns signed JWT containing user's id and role.
  - POST /api/auth/register   : Backward-compatible registration endpoint.
"""

import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict
from fastapi import APIRouter, Depends, HTTPException, Request, status, BackgroundTasks
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_

from app.db.session import get_db
from app.api.deps import get_current_user
from app.core.limiter import limiter
from app.models.user import User, UserRole
from app.models.otp import OTPVerification
from app.schemas.user import UserRegisterRequest, UserResponse, UserCreate
from app.schemas.auth import (
    SignupRequest,
    SignupResponse,
    LoginRequest,
    Token,
)
from app.schemas.otp import OTPVerifyRequest, OTPVerifyResponse
from app.core.config import settings
from app.core.security import hash_password, verify_password, create_access_token
from app.core.email import send_otp_email

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Track failed OTP verification attempts per email to prevent distributed brute-force
_otp_failed_attempts: Dict[str, int] = {}
MAX_OTP_ATTEMPTS = 5


def mock_send_otp_email(email: str, otp_code: str, name: Optional[str] = None) -> None:
    """
    Backwards-compatible wrapper calling send_otp_email.
    """
    send_otp_email(recipient_email=email, otp_code=otp_code, recipient_name=name)


@router.post(
    "/signup",
    response_model=SignupResponse,
    status_code=status.HTTP_201_CREATED,
    summary="User Registration with OTP Dispatch",
    description=(
        "Accepts Name, Email, WhatsApp, Game ID, and Password. "
        "Hashes the password, saves user as is_verified=False, generates a 6-digit OTP, "
        "stores it in the database, and dispatches an HTML verification email in background."
    ),
)
@limiter.limit("10/minute")
def signup(
    request: Request,
    payload: SignupRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> SignupResponse:
    """
    Handles player/admin signup, creates user record with unverified status,
    and issues a 6-digit OTP stored in the database.
    """
    # 1. Ensure email is not already registered
    existing_email = db.query(User).filter(User.email == payload.email).first()
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Email '{payload.email}' is already registered.",
        )

    # 2. Ensure WhatsApp number is unique (if provided)
    wa_number = payload.resolved_whatsapp
    if wa_number:
        existing_wa = db.query(User).filter(User.whatsapp_number == wa_number).first()
        if existing_wa:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"WhatsApp number '{wa_number}' is already registered.",
            )

    # 3. Derive username handle if not explicitly provided
    if payload.username:
        base_username = payload.username
        existing_username = db.query(User).filter(User.username == base_username).first()
        if existing_username:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Username '{base_username}' is already in use.",
            )
        resolved_username = base_username
    else:
        # Create a handle from email prefix
        base_prefix = payload.email.split("@")[0].replace(".", "_")
        resolved_username = base_prefix
        # If collision exists, append unique suffix
        if db.query(User).filter(User.username == resolved_username).first():
            resolved_username = f"{base_prefix}_{secrets.randbelow(9000) + 1000}"

    # 4. Hash password
    hashed_pwd = hash_password(payload.password)

    # 5. Determine assigned role based on secret_role_code (loaded securely from environment)
    assigned_role = UserRole.PLAYER
    if payload.secret_role_code:
        code = payload.secret_role_code.strip()
        if settings.ADMIN_SECRET_KEY and code == settings.ADMIN_SECRET_KEY.strip():
            assigned_role = UserRole.ADMIN
        elif settings.EXEC_SECRET_KEY and code == settings.EXEC_SECRET_KEY.strip():
            assigned_role = UserRole.EXECUTIVE
        else:
            assigned_role = UserRole.PLAYER

    # 6. Save User with is_verified=False
    new_user = User(
        name=payload.name,
        username=resolved_username,
        email=payload.email,
        whatsapp_number=wa_number,
        game_id=payload.resolved_game_id,
        hashed_password=hashed_pwd,
        role=assigned_role,
        is_verified=False,
        is_active=True,
    )
    db.add(new_user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email, username, or WhatsApp number is already registered.",
        )
    db.refresh(new_user)

    # 6. Generate 6-digit OTP code
    otp_code = f"{secrets.randbelow(900000) + 100000}"

    # 7. Save OTP to DB with 10-minute expiry
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    otp_record = OTPVerification(
        email=new_user.email,
        otp_code=otp_code,
        expires_at=expires_at,
        is_used=False,
    )
    db.add(otp_record)
    db.commit()

    # 8. Dispatch real verification email in the background via Gmail SMTP
    background_tasks.add_task(
        send_otp_email,
        recipient_email=new_user.email,
        otp_code=otp_code,
        recipient_name=new_user.name,
    )

    return SignupResponse(
        message="User registered successfully. An OTP verification code has been sent to your email.",
        email=new_user.email,
        user_id=new_user.id,
        is_verified=new_user.is_verified,
        user=UserResponse.model_validate(new_user),
    )


@router.post(
    "/verify-otp",
    response_model=OTPVerifyResponse,
    status_code=status.HTTP_200_OK,
    summary="Verify account using 6-digit OTP",
    description="Validates OTP code against the database and sets is_verified=True on the user's account.",
)
@limiter.limit("10/minute")
def verify_otp(
    request: Request,
    payload: OTPVerifyRequest,
    db: Session = Depends(get_db),
) -> OTPVerifyResponse:
    """
    Accepts email and OTP code.
    Validates code against database records and sets is_verified=True upon match.
    """
    code = payload.resolved_code
    if not code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP code is required.",
        )

    # 1. Verify user exists
    user = db.query(User).filter(User.email == payload.email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No user account found for email '{payload.email}'.",
        )

    # 2. Query unused OTP record for this email
    otp_record = (
        db.query(OTPVerification)
        .filter(
            OTPVerification.email == payload.email,
            OTPVerification.otp_code == code,
            OTPVerification.is_used == False,
        )
        .order_by(OTPVerification.created_at.desc())
        .first()
    )

    if not otp_record:
        attempts = _otp_failed_attempts.get(payload.email, 0) + 1
        _otp_failed_attempts[payload.email] = attempts
        if attempts >= MAX_OTP_ATTEMPTS:
            db.query(OTPVerification).filter(
                OTPVerification.email == payload.email,
                OTPVerification.is_used == False,
            ).update({"is_used": True})
            db.commit()
            _otp_failed_attempts.pop(payload.email, None)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many invalid OTP attempts. Please request a new verification code.",
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OTP code or verification expired.",
        )

    # 3. Check expiration
    if otp_record.is_expired:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP code has expired. Please request a new verification code.",
        )

    # 4. Mark OTP as used and user as verified
    otp_record.is_used = True
    user.is_verified = True
    _otp_failed_attempts.pop(payload.email, None)

    db.commit()
    db.refresh(user)

    return OTPVerifyResponse(
        message="Account successfully verified.",
        email=user.email,
        is_verified=True,
    )


@router.post(
    "/login",
    response_model=Token,
    summary="User Login with Email or WhatsApp",
    description=(
        "Accepts either an Email OR WhatsApp number along with the password. "
        "Verifies credentials and returns a signed JWT containing user's id and role."
    ),
)
@limiter.limit("15/minute")
async def login_user(
    request: Request,
    db: Session = Depends(get_db),
) -> Token:
    """
    Login endpoint supporting either Email or WhatsApp number (as well as username),
    for both Next.js JSON payloads and Swagger OAuth2 form posts.
    Returns JWT containing user 'id' and 'role' claims.
    """
    content_type = request.headers.get("content-type", "")
    identifier = ""
    password = ""

    if "application/x-www-form-urlencoded" in content_type:
        # Request originated from Swagger UI / OAuth2 form
        form = await request.form()
        identifier = str(form.get("username", "")).strip()
        password = str(form.get("password", "")).strip()
    else:
        # Request originated from JSON client
        try:
            body = await request.json()
            payload = LoginRequest(**body)
            identifier = payload.identifier or ""
            password = payload.password
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Invalid login payload. Expected JSON with 'email' (or 'whatsapp') and 'password'.",
            )

    if not identifier or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email/WhatsApp and password are required.",
        )

    # Step 1 & 2: Offload synchronous DB lookup and CPU-bound bcrypt check to threadpool
    def _authenticate_sync() -> Optional[User]:
        found = (
            db.query(User)
            .filter(
                or_(
                    User.email == identifier,
                    User.whatsapp_number == identifier,
                    User.username == identifier,
                )
            )
            .first()
        )
        if not found or not verify_password(password, found.hashed_password):
            return None
        return found

    user = await run_in_threadpool(_authenticate_sync)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials. Please verify your email/WhatsApp and password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Step 3: Check if account is active
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Account is disabled. Please contact support.",
        )

    # ---> NEW VERIFICATION CHECK HERE <---
    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account not verified. Please verify your email/identity."
        )

    # Step 4: Mint JWT access token containing 'id' and 'role' claims
    role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
    token_claims = {
        "id": user.id,
        "role": role_str,
        "username": user.username,
        "email": user.email,
        "is_verified": user.is_verified,
    }
    access_token = create_access_token(subject=user.id, claims=token_claims)

    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Player Registration",
    description="Registers new player strictly as role='player' with IP-based rate limiting.",
)
@limiter.limit("10/minute")
def register_user(
    request: Request,
    payload: UserCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> User:
    """
    Standard player registration endpoint.
    Strictly hardcodes role='player' to prevent privilege escalation.
    Protected by slowapi rate limiting (3 requests per minute per IP).
    """
    # Check username
    if payload.username:
        existing_username = db.query(User).filter(User.username == payload.username).first()
        if existing_username:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Username '{payload.username}' is already in use.",
            )

    # Check email
    existing_email = db.query(User).filter(User.email == payload.email).first()
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Email '{payload.email}' is already registered.",
        )

    # Check WhatsApp
    if payload.whatsapp_number:
        existing_whatsapp = db.query(User).filter(User.whatsapp_number == payload.whatsapp_number).first()
        if existing_whatsapp:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"WhatsApp number '{payload.whatsapp_number}' is already registered.",
            )

    hashed_pwd = hash_password(payload.password)
    user_name = payload.name or payload.username or payload.email.split("@")[0]
    user_handle = payload.username or payload.name or payload.email.split("@")[0]

    # Hardcode role assignment strictly to PLAYER to prevent privilege escalation
    assigned_role = UserRole.PLAYER

    new_user = User(
        name=user_name,
        username=user_handle,
        email=payload.email,
        whatsapp_number=payload.whatsapp_number,
        hashed_password=hashed_pwd,
        game_id=payload.game_id,
        role=assigned_role,
        is_verified=False,
        is_active=True,
    )

    db.add(new_user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email, username, or WhatsApp number is already registered.",
        )
    db.refresh(new_user)

    # Generate and store OTP
    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    otp_record = OTPVerification(
        email=new_user.email,
        otp_code=otp_code,
        expires_at=expires_at,
        is_used=False,
    )
    db.add(otp_record)
    db.commit()

    # Dispatch email via FastAPI BackgroundTasks (non-blocking)
    background_tasks.add_task(
        send_otp_email,
        recipient_email=new_user.email,
        otp_code=otp_code,
        recipient_name=new_user.name,
    )

    return new_user


@router.post(
    "/resend-otp",
    response_model=SignupResponse,
    status_code=status.HTTP_200_OK,
    summary="Resend Account Verification OTP",
    description="Generates a new 6-digit OTP code and dispatches it in background.",
)
@limiter.limit("5/minute")
def resend_otp(
    request: Request,
    payload: OTPVerifyRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> SignupResponse:
    """
    Resends a fresh 6-digit OTP code to an unverified user's email address.
    """
    user = db.query(User).filter(User.email == payload.email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No account found for email '{payload.email}'.",
        )
    if user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Account is already verified. You can log in directly.",
        )

    # Invalidate previous unused OTPs
    db.query(OTPVerification).filter(
        OTPVerification.email == user.email,
        OTPVerification.is_used == False,
    ).update({"is_used": True})

    # Generate new OTP
    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    otp_record = OTPVerification(
        email=user.email,
        otp_code=otp_code,
        expires_at=expires_at,
        is_used=False,
    )
    db.add(otp_record)
    db.commit()

    # Dispatch in background
    background_tasks.add_task(
        send_otp_email,
        recipient_email=user.email,
        otp_code=otp_code,
        recipient_name=user.name,
    )

    return SignupResponse(
        message="A fresh OTP verification code has been dispatched to your email.",
        email=user.email,
        user_id=user.id,
        is_verified=user.is_verified,
        user=UserResponse.model_validate(user),
    )


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get current user live profile",
    description="Returns the live user profile directly from the database, reflecting real-time role changes.",
)
def get_auth_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.refresh(current_user)
    return current_user
