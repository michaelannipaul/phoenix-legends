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
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.security import decode_access_token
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


def require_admin(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """
    Dependency that enforces Administrator privileges.
    Decodes the JWT token and raises a 403 Forbidden exception if the user's role is not 'admin'.

    DATA FLOW:
    1. Reads Bearer token from the request Authorization header.
    2. Validates token existence and decodes payload with secret key.
    3. Inspects token claims ('role'); if not 'admin', immediately raises HTTP 403 Forbidden.
    4. Verifies database record to confirm account is active and role is confirmed.
    5. Returns the verified admin User instance.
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

    # Decode role claim and verify administrator authorization
    role = payload.get("role")
    if role != "admin" and role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrative privileges required to perform this action",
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

    if user.role != UserRole.ADMIN:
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
    Dependency that enforces Executive or Administrator privileges.
    Decodes the JWT token and raises a 403 Forbidden exception if the user's role
    is neither 'executive' nor 'admin'.

    DATA FLOW:
    1. Reads Bearer token from the request Authorization header.
    2. Validates token existence and decodes payload with secret key.
    3. Inspects token claims ('role'); if not 'executive' or 'admin', raises HTTP 403 Forbidden.
    4. Verifies database record to confirm account is active and role is confirmed.
    5. Returns the verified staff User instance (Executive or Admin).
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

    role = payload.get("role")
    allowed_roles = ["executive", "admin", UserRole.EXECUTIVE, UserRole.ADMIN]
    if role not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Executive or Administrative privileges required to perform this action",
        )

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

    if user.role not in [UserRole.EXECUTIVE, UserRole.ADMIN]:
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

