"""
FastAPI Security and Authentication Dependencies.
==================================================
Handles:
  - Extracting Bearer JWT tokens from the HTTP Authorization header.
  - Verifying and decoding token signatures and expirations.
  - Looking up the authenticated user in the database.
  - Enforcing Role-Based Access Control (RBAC), e.g., Admin authorization.
"""

from typing import Optional
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.security import decode_access_token
from app.core.config import settings
from app.models.user import User, UserRole

# OAuth2 scheme: Tells Swagger UI / OpenAPI docs where to send credentials for testing
oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/api/auth/login",
    auto_error=False,
)


def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """
    Dependency to resolve the currently authenticated User from a Bearer JWT.

    DATA FLOW:
    1. Reads HTTP 'Authorization: Bearer <token>' header.
    2. Validates token existence. If missing -> HTTP 401 Unauthorized.
    3. Calls `decode_access_token()` to cryptographically verify signature & expiration.
    4. Extracts subject 'sub' claim or 'id' (User ID).
    5. Queries database for the corresponding User record.
    6. Ensures user account is active.
    7. Returns the verified User ORM instance to the downstream endpoint.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials or session has expired",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if not token:
        raise credentials_exception

    payload = decode_access_token(token)
    if payload is None:
        raise credentials_exception

    user_id_val = payload.get("id") or payload.get("sub")
    if user_id_val is None:
        raise credentials_exception

    try:
        user_id = int(user_id_val)
    except ValueError:
        raise credentials_exception

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Authenticated user record no longer exists",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive player account",
        )

    return user


def require_boss_admin(
    request: Request,
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """
    Dependency that enforces Boss Admin (Super Admin) privileges strictly.
    Regular 'admin' and 'executive' accounts MUST receive HTTP 403 Forbidden.
    Verifies:
      1. Direct header: 'boss-email' or 'x-boss-email' == settings.BOSS_ADMIN_EMAIL
      2. Bearer JWT: token resolving to active user with email == settings.BOSS_ADMIN_EMAIL
    """
    boss_email = request.headers.get("boss-email") or request.headers.get("x-boss-email")
    if boss_email == settings.BOSS_ADMIN_EMAIL:
        boss_user = db.query(User).filter(User.email == settings.BOSS_ADMIN_EMAIL).first()
        if boss_user:
            return boss_user

    auth_header = request.headers.get("authorization")
    jwt_token = token
    if not jwt_token and auth_header and auth_header.startswith("Bearer "):
        jwt_token = auth_header.split(" ")[1]

    if not jwt_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required for host stage controls",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(jwt_token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials or session has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id_val = payload.get("id") or payload.get("sub")
    email_val = payload.get("email")

    user = None
    if user_id_val is not None:
        try:
            user = db.query(User).filter(User.id == int(user_id_val)).first()
        except (ValueError, TypeError):
            pass

    if not user and email_val:
        user = db.query(User).filter(User.email == email_val).first()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Admin user record no longer exists",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive player account",
        )

    # STRICT BOSS ADMIN VERIFICATION: Non-boss accounts receive 403 Forbidden
    if user.email != settings.BOSS_ADMIN_EMAIL:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access Denied: Host stage controls are strictly reserved for the Super Admin (Boss).",
        )

    return user


def require_admin(
    request: Request,
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """
    Dependency that enforces Administrator privileges with LIVE Database Role Verification.
    Validates token signature/expiration, resolves the User from the database, and ensures
    their current live role in the DB is 'admin' (or super admin aniruddhap626@gmail.com).
    Also honors the boss-email header for super admin requests.
    """
    boss_email = request.headers.get("boss-email") or request.headers.get("x-boss-email")
    if boss_email == "aniruddhap626@gmail.com":
        boss_user = db.query(User).filter(User.email == "aniruddhap626@gmail.com").first()
        if boss_user:
            return boss_user

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials or session has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials or session has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Resolve User ID from payload
    user_id_val = payload.get("id") or payload.get("sub")
    if user_id_val is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token claims",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user_id = int(user_id_val)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user ID in token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Admin user record no longer exists",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive player account",
        )

    # Live DB Role Verification: check current live role in database record
    if user.role != UserRole.ADMIN and user.email != "aniruddhap626@gmail.com":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrative privileges required to perform this action",
        )

    return user


def require_executive(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """
    Dependency that enforces Executive or Administrator privileges with LIVE Database Role Verification.
    Validates token signature/expiration, resolves the User from the database, and ensures
    their current live role in the DB is 'executive' or 'admin' (or super admin aniruddhap626@gmail.com).
    """
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials or session has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials or session has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Resolve User ID from payload
    user_id_val = payload.get("id") or payload.get("sub")
    if user_id_val is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token claims",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user_id = int(user_id_val)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user ID in token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Staff user record no longer exists",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive account",
        )

    # Live DB Role Verification: check current live role in database record
    is_boss = user.email == "aniruddhap626@gmail.com"
    if user.role not in [UserRole.EXECUTIVE, UserRole.ADMIN] and not is_boss:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Executive or Administrative privileges required to perform this action",
        )

    return user


def get_optional_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """
    Optional user dependency. Returns verified User if valid token is provided,
    otherwise returns None without raising an unauthorized error.
    """
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        if not payload:
            return None
        user_id_val = payload.get("id") or payload.get("sub")
        if not user_id_val:
            return None
        user_id = int(user_id_val)
        user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
        return user
    except Exception:
        return None

