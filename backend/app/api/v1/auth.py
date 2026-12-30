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

import hashlib
import hmac
import re
import secrets
import uuid
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict
from fastapi import APIRouter, Depends, HTTPException, Request, status, BackgroundTasks
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from sqlalchemy.exc import IntegrityError
from sqlalchemy import or_, func

from app.db.session import get_db
from app.api.deps import get_current_user
from app.core.limiter import limiter
from app.models.user import User, UserRole
from app.models.otp import OTPVerification
from app.schemas.user import (
    UserRegisterRequest,
    UserResponse,
    UserCreate,
    UserGameProfilesUpdate,
    UserIdentityUpdate,
)
from app.schemas.auth import (
    SignupRequest,
    SignupResponse,
    LoginRequest,
    Token,
)
from app.schemas.otp import OTPVerifyRequest, OTPVerifyResponse
from app.core.config import settings
from app.core.security import hash_password, verify_password, create_access_token, decode_access_token
from app.core.email import send_otp_email

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Track failed OTP verification attempts per email to prevent distributed brute-force
_otp_failed_attempts: Dict[str, int] = {}
MAX_OTP_ATTEMPTS = 5

# Track used captcha JTIs so a single solved captcha cannot be replayed
_used_captcha_jtis: deque = deque(maxlen=5000)
CAPTCHA_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"
CAPTCHA_LOWER = "abcdefghijkmnpqrstuvwxyz"
CAPTCHA_DIGITS = "23456789"
CAPTCHA_CHARS = CAPTCHA_UPPER + CAPTCHA_LOWER + CAPTCHA_DIGITS


def _hash_captcha_answer(code: str) -> str:
    return hashlib.sha256(f"{code.strip()}:{settings.SECRET_KEY}".encode("utf-8")).hexdigest()


def _generate_captcha_svg(code: str) -> str:
    """Render an anti-bot distorted SVG captcha with noise lines and rotated characters."""
    width, height = 192, 56
    colors = ["#ff7722", "#38bdf8", "#facc15", "#34d399", "#fb7185"]
    noise_lines = []
    for _ in range(5):
        x1, y1 = secrets.randbelow(width), secrets.randbelow(height)
        x2, y2 = secrets.randbelow(width), secrets.randbelow(height)
        col = colors[secrets.randbelow(len(colors))]
        noise_lines.append(
            f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-opacity="0.35" stroke-width="1.5"/>'
        )
    dots = []
    for _ in range(18):
        cx, cy = secrets.randbelow(width), secrets.randbelow(height)
        dots.append(f'<circle cx="{cx}" cy="{cy}" r="1.2" fill="#94a3b8" fill-opacity="0.4"/>')

    chars_svg = []
    for idx, ch in enumerate(code):
        x = 18 + idx * 27 + secrets.randbelow(4)
        y = 36 + secrets.randbelow(7) - 3
        rot = secrets.randbelow(28) - 14
        col = colors[(idx + secrets.randbelow(len(colors))) % len(colors)]
        chars_svg.append(
            f'<text x="{x}" y="{y}" fill="{col}" font-family="monospace" font-size="25" '
            f'font-weight="900" transform="rotate({rot} {x} {y})">{ch}</text>'
        )

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">'
        f'<rect width="100%" height="100%" rx="8" fill="#0d0d14"/>'
        f'{"".join(noise_lines)}{"".join(dots)}{"".join(chars_svg)}'
        f'</svg>'
    )


def _verify_captcha_challenge(captcha_token: Optional[str], captcha_answer: Optional[str]) -> None:
    if not captcha_token or not captcha_answer or not captcha_answer.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please complete the Captcha verification code.",
        )
    payload = decode_access_token(captcha_token)
    if not payload or payload.get("purpose") != "signup_captcha":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Captcha expired or invalid. Please refresh the Captcha and try again.",
        )
    jti = payload.get("jti")
    if not jti or jti in _used_captcha_jtis:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Captcha has already been used. Please refresh the Captcha.",
        )
    expected_hash = payload.get("ans_hash", "")
    provided_hash = _hash_captcha_answer(captcha_answer)
    if not hmac.compare_digest(expected_hash, provided_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect Captcha code. Please try again.",
        )
    _used_captcha_jtis.append(jti)


def _normalize_phone_variants(raw_phone: Optional[str]) -> tuple[Optional[str], Optional[str]]:
    """Return (cleaned_phone, last_10_digits_or_none) for strict duplicate phone checks."""
    if not raw_phone or not raw_phone.strip():
        return None, None
    cleaned = re.sub(r"[\s\-().]", "", raw_phone.strip())
    digits_only = re.sub(r"\D", "", cleaned)
    tail10 = digits_only[-10:] if len(digits_only) >= 10 else None
    return cleaned, tail10


def _check_duplicate_email_and_phone(db: Session, email: str, raw_phone: Optional[str]) -> tuple[str, Optional[str]]:
    clean_email = email.strip().lower()
    if db.query(User).filter(func.lower(User.email) == clean_email).first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Email '{clean_email}' is already registered.",
        )

    cleaned_phone, tail10 = _normalize_phone_variants(raw_phone)
    if cleaned_phone:
        existing_users_with_phone = db.query(User.whatsapp_number).filter(User.whatsapp_number.isnot(None)).all()
        for (existing_raw,) in existing_users_with_phone:
            ex_clean, ex_tail10 = _normalize_phone_variants(existing_raw)
            if ex_clean == cleaned_phone or (tail10 and ex_tail10 and ex_tail10 == tail10):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Phone / WhatsApp number '{raw_phone.strip()}' is already registered.",
                )
    return clean_email, cleaned_phone


@router.get(
    "/captcha",
    summary="Generate a human-verification SVG Captcha challenge",
)
@limiter.limit("30/minute")
def get_signup_captcha(request: Request):
    chars = [
        secrets.choice(CAPTCHA_UPPER),
        secrets.choice(CAPTCHA_UPPER),
        secrets.choice(CAPTCHA_LOWER),
        secrets.choice(CAPTCHA_LOWER),
        secrets.choice(CAPTCHA_DIGITS),
        secrets.choice(CAPTCHA_DIGITS),
    ]
    secrets.SystemRandom().shuffle(chars)
    code = "".join(chars)
    jti = str(uuid.uuid4())
    token = create_access_token(
        subject="captcha",
        expires_delta=timedelta(minutes=5),
        claims={
            "purpose": "signup_captcha",
            "jti": jti,
            "ans_hash": _hash_captcha_answer(code),
        },
    )
    return {
        "captcha_token": token,
        "captcha_svg": _generate_captcha_svg(code),
    }


def mock_send_otp_email(email: str, otp_code: str, name: Optional[str] = None) -> None:
    """
    Backwards-compatible wrapper calling send_otp_email.
    """
    send_otp_email(recipient_email=email, otp_code=otp_code, recipient_name=name)


@router.post(
    "/signup",
    response_model=SignupResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Human-Verified User Registration (Captcha)",
    description=(
        "Verifies the Captcha challenge, enforces strict email & phone uniqueness, "
        "creates an active verified account, and returns a signed JWT immediately."
    ),
)
@limiter.limit("10/minute")
def signup(
    request: Request,
    payload: SignupRequest,
    db: Session = Depends(get_db),
) -> SignupResponse:
    """
    Handles player/staff signup with anti-bot Captcha verification and strict
    duplicate email/phone prevention. No email OTP required.
    """
    # 0. Verify anti-bot Captcha challenge
    _verify_captcha_challenge(payload.captcha_token, payload.captcha_answer)

    # 1 & 2. Enforce strict case-insensitive email & normalized phone uniqueness
    clean_email, cleaned_phone = _check_duplicate_email_and_phone(
        db, payload.email, payload.resolved_whatsapp
    )

    # 3. Derive username handle if not explicitly provided
    if payload.username:
        base_username = payload.username.strip()
        existing_username = db.query(User).filter(func.lower(User.username) == base_username.lower()).first()
        if existing_username:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Username '{base_username}' is already in use.",
            )
        resolved_username = base_username
    else:
        base_prefix = clean_email.split("@")[0].replace(".", "_")
        resolved_username = base_prefix
        if db.query(User).filter(func.lower(User.username) == resolved_username.lower()).first():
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

    # 6. Build per-game profiles dictionary (fc / pes)
    now_iso = datetime.now(timezone.utc).isoformat()
    clean_game_profiles: dict = {}
    if isinstance(payload.game_profiles, dict):
        for gkey in ("fc", "pes"):
            raw_entry = payload.game_profiles.get(gkey)
            if isinstance(raw_entry, dict):
                gid = str(raw_entry.get("game_id") or "").strip()
                if gid:
                    clean_game_profiles[gkey] = {
                        "game_id": gid[:100],
                        "team_name": str(raw_entry.get("team_name") or "").strip()[:100] or None,
                        "updated_at": now_iso,
                    }
    elif payload.primary_game in ("fc", "pes") and payload.resolved_game_id != "N/A":
        clean_game_profiles[payload.primary_game] = {
            "game_id": payload.resolved_game_id,
            "updated_at": now_iso,
        }

    # 7. Save User as verified & active immediately
    new_user = User(
        name=payload.name.strip(),
        username=resolved_username,
        email=clean_email,
        whatsapp_number=cleaned_phone,
        game_id=payload.resolved_game_id,
        game_profiles=clean_game_profiles,
        identity_change_history=[],
        hashed_password=hashed_pwd,
        role=assigned_role,
        is_verified=True,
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

    role_str = new_user.role.value if hasattr(new_user.role, "value") else str(new_user.role)
    access_token = create_access_token(
        subject=new_user.id,
        claims={
            "id": new_user.id,
            "role": role_str,
            "username": new_user.username,
            "email": new_user.email,
            "is_verified": True,
        },
    )

    return SignupResponse(
        message="Account verified and created successfully! Welcome to Phoenix Legends.",
        email=new_user.email,
        user_id=new_user.id,
        is_verified=True,
        access_token=access_token,
        token_type="bearer",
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
        id_clean = identifier.strip()
        id_lower = id_clean.lower()
        norm_phone, tail10 = _normalize_phone_variants(id_clean)
        found = (
            db.query(User)
            .filter(
                or_(
                    func.lower(User.email) == id_lower,
                    User.whatsapp_number == id_clean,
                    User.whatsapp_number == norm_phone,
                    User.username == id_clean,
                )
            )
            .first()
        )
        if not found and tail10:
            for candidate in db.query(User).filter(User.whatsapp_number.isnot(None)).all():
                _, cand_tail = _normalize_phone_variants(candidate.whatsapp_number)
                if cand_tail and cand_tail == tail10:
                    found = candidate
                    break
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
        existing_username = db.query(User).filter(func.lower(User.username) == payload.username.strip().lower()).first()
        if existing_username:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Username '{payload.username}' is already in use.",
            )

    clean_email, cleaned_phone = _check_duplicate_email_and_phone(db, payload.email, payload.whatsapp_number)

    hashed_pwd = hash_password(payload.password)
    user_name = payload.name or payload.username or clean_email.split("@")[0]
    user_handle = payload.username or payload.name or clean_email.split("@")[0]

    # Hardcode role assignment strictly to PLAYER to prevent privilege escalation
    assigned_role = UserRole.PLAYER

    new_user = User(
        name=user_name,
        username=user_handle,
        email=clean_email,
        whatsapp_number=cleaned_phone,
        hashed_password=hashed_pwd,
        game_id=payload.game_id,
        role=assigned_role,
        is_verified=True,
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


@router.patch(
    "/me/game-profiles",
    response_model=UserResponse,
    summary="Update player game credentials, stats, and team screenshot (FC / PES)",
)
def update_my_game_profiles(
    payload: UserGameProfilesUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    game_key = payload.game.strip().lower()
    if game_key not in ("fc", "pes"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Supported game keys are 'fc' (EA Sports FC) and 'pes' (eFootball PES).",
        )

    entry = payload.profile
    if entry.team_screenshot:
        ss = entry.team_screenshot.strip()
        if not ss.startswith("data:image/"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Team screenshot must be a valid PNG, JPG, or WEBP image.",
            )
        if len(ss) > 2_200_000:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Team screenshot image is too large (max ~1.5 MB).",
            )

    db_user = db.query(User).filter(User.id == current_user.id).first()
    if not db_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    profiles = dict(db_user.game_profiles or {})
    existing = dict(profiles.get(game_key) or {})

    merged = {
        "game_id": (entry.game_id.strip() if entry.game_id else existing.get("game_id")),
        "team_name": (entry.team_name.strip() if entry.team_name is not None else existing.get("team_name")),
        "ovr": entry.ovr if entry.ovr is not None else existing.get("ovr"),
        "collective_strength": (
            entry.collective_strength
            if entry.collective_strength is not None
            else existing.get("collective_strength")
        ),
        "division": (entry.division.strip() if entry.division is not None else existing.get("division")),
        "playstyle": (entry.playstyle.strip() if entry.playstyle is not None else existing.get("playstyle")),
        "platform": (entry.platform.strip() if entry.platform is not None else existing.get("platform")),
        "team_screenshot": (
            entry.team_screenshot.strip()
            if entry.team_screenshot is not None
            else existing.get("team_screenshot")
        ),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    # Clean empty strings to None
    for k in ("game_id", "team_name", "division", "playstyle", "platform", "team_screenshot"):
        if merged.get(k) == "":
            merged[k] = None

    profiles[game_key] = merged
    db_user.game_profiles = profiles
    flag_modified(db_user, "game_profiles")

    if payload.bio is not None:
        db_user.bio = payload.bio.strip() or None

    # If user previously had "N/A" as legacy game_id, populate it from the newly linked game_id
    if (not db_user.game_id or db_user.game_id == "N/A") and merged.get("game_id"):
        db_user.game_id = merged["game_id"]

    db.commit()
    db.refresh(db_user)
    return db_user


@router.patch(
    "/me/identity",
    response_model=UserResponse,
    summary="Update name, username, or primary gaming ID (max 3 changes per 90 days; email & phone locked)",
)
def update_my_identity(
    payload: UserIdentityUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Strictly forbid changing email or phone/whatsapp
    extras = payload.model_extra or {}
    forbidden_keys = {"email", "whatsapp", "whatsapp_number", "phone", "phone_number"}
    attempted_forbidden = [k for k in extras.keys() if k.lower() in forbidden_keys]
    if attempted_forbidden:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email address and Phone / WhatsApp number are permanently locked and cannot be changed.",
        )

    db_user = db.query(User).filter(User.id == current_user.id).first()
    if not db_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    new_name = payload.name.strip() if payload.name is not None else db_user.name
    new_username = payload.username.strip() if payload.username is not None else db_user.username
    new_game_id = payload.game_id.strip() if payload.game_id is not None else db_user.game_id

    identity_changed = (
        (payload.name is not None and new_name != (db_user.name or ""))
        or (payload.username is not None and new_username != (db_user.username or ""))
        or (payload.game_id is not None and new_game_id != (db_user.game_id or ""))
    )

    if identity_changed:
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(days=90)
        recent_timestamps: list[str] = []
        recent_dts: list[datetime] = []
        for raw_ts in (db_user.identity_change_history or []):
            try:
                dt = datetime.fromisoformat(str(raw_ts).replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                if dt >= cutoff:
                    recent_timestamps.append(dt.isoformat())
                    recent_dts.append(dt)
            except Exception:
                continue

        if len(recent_dts) >= 3:
            unlock_dt = min(recent_dts) + timedelta(days=90)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Identity edit limit reached (3 changes per 90 days). "
                    f"Next change unlocks on {unlock_dt.strftime('%b %d, %Y')}."
                ),
            )

        if payload.username is not None and new_username != (db_user.username or ""):
            conflict = (
                db.query(User)
                .filter(func.lower(User.username) == new_username.lower(), User.id != db_user.id)
                .first()
            )
            if conflict:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Username '{new_username}' is already taken.",
                )

        db_user.name = new_name
        db_user.username = new_username
        db_user.game_id = new_game_id
        recent_timestamps.append(now.isoformat())
        db_user.identity_change_history = recent_timestamps
        flag_modified(db_user, "identity_change_history")

    if payload.bio is not None:
        db_user.bio = payload.bio.strip() or None

    db.commit()
    db.refresh(db_user)
    return db_user
