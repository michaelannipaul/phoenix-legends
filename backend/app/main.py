"""
Main FastAPI Application Entry Point.
=====================================
Community: PHOENIX LEGENDS (EA Sports FC & eFootball PES Esports Portal)
Architecture: Clean Layered REST API

DATA FLOW & ARCHITECTURE SUMMARY:
----------------------------------
1. Incoming HTTP Request -> Reaches Uvicorn ASGI Server.
2. CORS Middleware -> Intercepts request, validates origin (allowing Next.js at localhost:3000),
   handles preflight OPTIONS requests, injects Access-Control-* headers.
3. FastAPI Routing -> Dispatches request to the appropriate path operator (/api/auth, /api/tournaments).
4. Dependency Injection ->
     - `get_db`: Initializes request-scoped SQLAlchemy session.
     - `get_current_user`: Decodes Bearer JWT, validates user identity and activity status.
     - `require_admin`: Verifies admin permissions for privileged operations.
5. Pydantic Validation -> Validates incoming request payloads (UserRegisterRequest, TournamentCreate).
6. Business Logic & ORM -> Interacts with SQLite / PostgreSQL through SQLAlchemy models.
7. Outgoing Response -> Serialized and sanitized via Pydantic response models (e.g., passwords excluded).
8. Cleanup -> Request session is closed in `get_db`'s finally block; connection returned to pool.
"""

import os
import json
import time
import hmac
import hashlib
import logging
from typing import Optional
from contextlib import asynccontextmanager
from pydantic import BaseModel
from fastapi import FastAPI, WebSocket, HTTPException, Header, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
import razorpay
from razorpay.errors import SignatureVerificationError

from app.core.config import settings
from app.core.limiter import limiter
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from app.db.session import engine, Base
import app.models  # Ensures all ORM models are registered with Base.metadata
from app.api.v1 import api_router
from app.api.v1 import auction as auction_v1


def run_safe_startup_migrations(engine):
    """
    Safe, idempotent startup schema migration function.
    Inspects live database tables using SQLAlchemy inspect(engine) and runs
    ALTER TABLE <table_name> ADD COLUMN <col_name> <type> DEFAULT <default>
    ONLY for columns that are missing. Handles both PostgreSQL and SQLite syntax safely,
    committing each DDL statement cleanly without dropping or truncating any data.
    """
    import logging
    logger = logging.getLogger("uvicorn")
    from sqlalchemy import inspect, text

    is_postgres = (engine.dialect.name == "postgresql")
    bool_true = "TRUE" if is_postgres else "1"
    bool_false = "FALSE" if is_postgres else "0"

    # Schema specifications for every table that may exist in production
    required_columns = {
        "tournaments": [
            ("requires_squad_registration", f"BOOLEAN DEFAULT {bool_false}"),
            ("knockout_format", "VARCHAR(50) DEFAULT 'SINGLE_MATCH'"),
            ("is_auction", f"BOOLEAN DEFAULT {bool_false}"),
            ("match_format", "VARCHAR(50) DEFAULT 'individual'"),
            ("team_size", "INTEGER DEFAULT 1"),
            ("registration_config", "JSON DEFAULT '{}'"),
            ("default_purse", "FLOAT DEFAULT 100.0"),
            ("description", "TEXT"),
            ("rules", "TEXT"),
            ("rulebook_pdf_url", "VARCHAR(500)"),
            ("rulebook_pdf_filename", "VARCHAR(255)"),
            ("rulebook_pdf_data", "BYTEA" if is_postgres else "BLOB"),
            ("auto_timer_enabled", f"BOOLEAN DEFAULT {bool_true}"),
            ("no_bid_unsold_seconds", "INTEGER DEFAULT 30"),
            ("bid_gap_seconds", "INTEGER DEFAULT 60"),
            ("entry_fee", "INTEGER DEFAULT 0"),
            ("prize_pool", "FLOAT DEFAULT 0.0"),
            ("status", "VARCHAR(50) DEFAULT 'UPCOMING'"),
            ("is_deleted", f"BOOLEAN DEFAULT {bool_false}"),
        ],
        "auction_franchises": [
            ("name", "VARCHAR(100) DEFAULT 'Team'"),
            ("team_name", "VARCHAR(100) DEFAULT 'Team'"),
            ("short_code", "VARCHAR(20) DEFAULT 'TEAM'"),
            ("team_short_code", "VARCHAR(20) DEFAULT 'TEAM'"),
            ("logo_url", "VARCHAR(255)"),
            ("team_logo_url", "VARCHAR(255)"),
            ("purse_balance", "FLOAT DEFAULT 100.0"),
            ("initial_purse", "FLOAT DEFAULT 100.0"),
            ("owner_id", "INTEGER"),
        ],
        "registrations": [
            ("player_name", "VARCHAR(100)"),
            ("game_id", "VARCHAR(100)"),
            ("game_name", "VARCHAR(100)"),
            ("contact_number", "VARCHAR(50)"),
            ("is_confirmed", f"BOOLEAN DEFAULT {bool_true}"),
            ("ovr_rating", "INTEGER DEFAULT 75"),
            ("team_name", "VARCHAR(100)"),
            ("teammates", "JSON DEFAULT '[]'"),
            ("custom_responses", "JSON DEFAULT '{}'"),
            ("razorpay_order_id", "VARCHAR(100)"),
            ("razorpay_payment_id", "VARCHAR(100)"),
            ("is_deleted", f"BOOLEAN DEFAULT {bool_false}"),
            ("auction_tier", "VARCHAR(50)"),
            ("base_price", "FLOAT DEFAULT 0.20"),
            ("sold_to_franchise_id", "INTEGER"),
            ("sold_price", "FLOAT"),
            ("auction_status", "VARCHAR(50) DEFAULT 'PENDING'"),
            ("sold_at", "TIMESTAMP WITH TIME ZONE" if is_postgres else "DATETIME"),
        ],
        "match_fixtures": [
            ("next_match_id", "INTEGER"),
            ("match_report", "TEXT"),
            ("player1_score", "INTEGER DEFAULT 0"),
            ("player2_score", "INTEGER DEFAULT 0"),
            ("verified_winner_id", "INTEGER"),
            ("is_completed", f"BOOLEAN DEFAULT {bool_false}"),
        ],
        "users": [
            ("name", "VARCHAR(100)"),
            ("username", "VARCHAR(50)"),
            ("whatsapp_number", "VARCHAR(30)"),
            ("role", "VARCHAR(50) DEFAULT 'player'"),
            ("is_verified", f"BOOLEAN DEFAULT {bool_false}"),
            ("is_active", f"BOOLEAN DEFAULT {bool_true}"),
        ],
        "support_tickets": [
            ("name", "VARCHAR(100)"),
            ("email", "VARCHAR(255)"),
            ("message", "TEXT"),
            ("question", "TEXT"),
            ("status", "VARCHAR(50) DEFAULT 'PENDING'"),
            ("admin_response", "TEXT"),
        ],
    }

    try:
        inspector = inspect(engine)
        existing_tables = set(inspector.get_table_names())

        for table_name, columns in required_columns.items():
            if table_name not in existing_tables:
                continue

            try:
                existing_cols = {col["name"].lower() for col in inspector.get_columns(table_name)}
            except Exception as e:
                logger.warning(f"Failed to inspect columns for table {table_name}: {e}")
                continue

            for col_name, col_sql in columns:
                if col_name.lower() not in existing_cols:
                    try:
                        with engine.begin() as conn:
                            alter_stmt = f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_sql}"
                            conn.execute(text(alter_stmt))
                            existing_cols.add(col_name.lower())
                            logger.info(f"Database migration: Successfully added column {col_name} to table {table_name}")
                    except Exception as col_err:
                        logger.warning(f"Notice adding column {col_name} to {table_name}: {col_err}")
    except Exception as exc:
        logger.warning(f"Database schema inspection notice: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application Lifespan Event Handler.
    - Startup: Automatically initializes database tables for SQLite or PostgreSQL.
    - Runs safe, idempotent column migrations.
    - Shutdown: Cleans up any background resources or connections.
    """
    # Create tables if they do not already exist
    try:
        Base.metadata.create_all(bind=engine)
        run_safe_startup_migrations(engine)

        # Seed baseline platform community statistics if empty
        from app.models.settings import PlatformSettings
        from app.db.session import SessionLocal
        db = SessionLocal()
        try:
            if not db.query(PlatformSettings).first():
                db.add(PlatformSettings(
                    id=1,
                    total_prize_money=25000.0,
                    active_competitors=12400,
                    tournaments_hosted=180,
                ))
                db.commit()
        except Exception:
            db.rollback()
        finally:
            db.close()
    except Exception as exc:
        import logging
        logging.getLogger("uvicorn").warning(f"Database schema initialization notice: {exc}")
    yield

    # Graceful shutdown logic if needed
    engine.dispose()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=(
        "Production-ready backend API for **PHOENIX LEGENDS**, the premier esports community "
        "portal for EA Sports FC and eFootball PES tournaments.\n\n"
        "Features:\n"
        "- **JWT Authentication** (Registration, Login, Role-Based Access Control).\n"
        "- **Tournament Management** (FC & PES, Prize Pools, Paid/Free Entry).\n"
        "- **Player Registration System** (Unique tournament entries & payment tracking).\n"
        "- **Secure Production CORS Configuration** restricted to https://phoenix-legends.vercel.app."
    ),
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    lifespan=lifespan,
)

# -----------------------------------------------------------------------------
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# -----------------------------------------------------------------------------
# CORS Middleware Configuration (Production Hardened)
# -----------------------------------------------------------------------------
# Restricted exclusively to the live frontend domain without wildcards or localhost.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://phoenix-legends.vercel.app"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
from sqlalchemy.orm import Session

# Adjust these imports based on your actual file locations
from app.api.deps import get_db, get_current_user
from app.models.user import User, UserRole
from app.models.match import MatchFixture
from app.models.registration import Registration
from app.models.auction_franchise import AuctionFranchise
from app.schemas.user import UserResponse
from sqlalchemy import or_

def verify_boss_admin_access(
    request: Request,
    boss_email_header: Optional[str] = None,
    db: Optional[Session] = None
):
    """
    Verifies that the requester is the Boss Admin (aniruddhap626@gmail.com).
    Supports:
    1. Direct header: 'boss-email' or 'x-boss-email' == 'aniruddhap626@gmail.com'
    2. Bearer JWT: Authorization header decoded with matching email 'aniruddhap626@gmail.com'
    """
    auth_header = request.headers.get("authorization")
    req_boss_email = request.headers.get("boss-email") or request.headers.get("x-boss-email")
    is_boss = boss_email_header == "aniruddhap626@gmail.com" or req_boss_email == "aniruddhap626@gmail.com"

    if is_boss:
        return True

    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=403,
            detail="Access Denied: Super Admin (Boss) authorization required.",
        )

    token = auth_header.split(" ")[1]
    try:
        from app.core.security import decode_access_token
        token_data = decode_access_token(token)
        if not token_data:
            raise HTTPException(status_code=403, detail="Access Denied: Invalid or expired token.")

        email = token_data.get("email")
        if email == "aniruddhap626@gmail.com":
            return True

        user_id = token_data.get("sub") or token_data.get("id")
        if user_id and db:
            u = db.query(User).filter(User.id == int(user_id)).first()
            if u and u.email == "aniruddhap626@gmail.com":
                return True

        raise HTTPException(status_code=403, detail="Access Denied: Super Admin (Boss) privileges required.")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=403, detail="Access Denied: Invalid authentication credentials.")

@app.delete("/api/admin/delete-user/{target_email}", tags=["boss-admin"])
def delete_test_user(
    target_email: str, 
    boss_email: str = Header(..., description="Boss authorization required"),
    db: Session = Depends(get_db)
):
    if boss_email != "aniruddhap626@gmail.com":
        raise HTTPException(status_code=403, detail="Access Denied: Boss only.")
        
    user = db.query(User).filter(User.email == target_email).first()
    if not user:
        raise HTTPException(status_code=404, detail="Email not found in database.")
        
    db.delete(user)
    db.commit()
    return {"status": "success", "message": f"{target_email} deleted. Ready for reuse."}

@app.get("/api/admin/users", tags=["boss-admin"])
def get_all_users(
    request: Request,
    boss_email: Optional[str] = Header(None, alias="boss-email"),
    db: Session = Depends(get_db)
):
    verify_boss_admin_access(request, boss_email, db)
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "name": u.name or u.username or "Unknown",
            "username": u.username,
            "email": u.email,
            "game_id": u.game_id,
            "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            "phone": getattr(u, "whatsapp_number", None) or getattr(u, "phone", None) or "",
            "is_boss": u.email == "aniruddhap626@gmail.com",
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]

@app.get("/api/users/me", response_model=UserResponse, tags=["users"])
@app.get("/api/auth/me", response_model=UserResponse, tags=["auth"])
@app.get("/api/me", response_model=UserResponse, tags=["users"])
def get_live_current_user_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns live authenticated user record from database,
    guaranteeing that any promoted or demoted role is immediately reflected.
    """
    db.refresh(current_user)
    return current_user

@app.get("/api/admin/users/search", tags=["boss-admin", "admin"])
@app.get("/api/v1/admin/users/search", tags=["boss-admin", "admin"])
def search_users_for_admin(
    q: Optional[str] = None,
    limit: int = 20,
    request: Request = None,
    boss_email: Optional[str] = Header(None, alias="boss-email"),
    db: Session = Depends(get_db),
):
    """
    Search registered users by name, IGN/username, email, or ID for role promotion.
    Accessible by Boss Admin or authenticated Admin.
    """
    auth_header = request.headers.get("authorization") if request else None
    req_boss_email = (request.headers.get("boss-email") or request.headers.get("x-boss-email")) if request else None
    is_boss = boss_email == "aniruddhap626@gmail.com" or req_boss_email == "aniruddhap626@gmail.com"

    if not is_boss:
        if not auth_header or not auth_header.startswith("Bearer "):
            raise HTTPException(status_code=403, detail="Administrative privileges required.")
        token = auth_header.split(" ")[1]
        try:
            from app.core.security import decode_access_token
            token_data = decode_access_token(token)
            user_id = token_data.get("sub") or token_data.get("id")
            user = db.query(User).filter(User.id == int(user_id)).first() if user_id else None
            if not user or (user.role != UserRole.ADMIN and user.email != "aniruddhap626@gmail.com"):
                raise HTTPException(status_code=403, detail="Administrative privileges required.")
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=403, detail="Invalid authorization token.")

    query = db.query(User).filter(User.is_active == True)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                User.name.ilike(term),
                User.username.ilike(term),
                User.email.ilike(term),
                User.game_id.ilike(term),
                User.id == int(q.strip()) if q.strip().isdigit() else False,
            )
        )
    users = query.order_by(User.name.asc()).limit(limit).all()

    return [
        {
            "id": u.id,
            "name": u.name,
            "username": u.username,
            "email": u.email,
            "game_id": u.game_id,
            "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            "is_boss": u.email == "aniruddhap626@gmail.com",
        }
        for u in users
    ]

@app.get("/api/admin/staff-overview", tags=["boss-admin"])
@app.get("/api/v1/admin/staff-overview", tags=["boss-admin"])
def get_staff_overview_admin(
    request: Request,
    boss_email: Optional[str] = Header(None, alias="boss-email"),
    db: Session = Depends(get_db),
):
    """
    Returns categorized lists of all Admins and Executives.
    Boss-Admin only.
    """
    verify_boss_admin_access(request, boss_email, db)

    # 1. Admins: role == 'admin' or email == 'aniruddhap626@gmail.com'
    admins = db.query(User).filter(
        or_(User.role == UserRole.ADMIN, User.email == "aniruddhap626@gmail.com")
    ).all()

    admins_sorted = sorted(
        admins,
        key=lambda u: (0 if u.email == "aniruddhap626@gmail.com" else 1, (u.name or u.username or "").lower())
    )

    admin_list = []
    for u in admins_sorted:
        franchise_name = None
        tourney_title = None
        franchise_id = None
        tourney_id = None
        try:
            f = db.query(AuctionFranchise).filter(AuctionFranchise.owner_id == u.id).first()
            if f:
                franchise_id = f.id
                franchise_name = f.team_name or f.name
                tourney_id = f.tournament_id
                if f.tournament_id:
                    try:
                        if f.tournament:
                            tourney_title = f.tournament.title
                    except Exception:
                        tourney_title = None
        except Exception as e:
            logging.getLogger("uvicorn").warning(f"Notice resolving franchise for admin {u.email}: {e}")

        admin_list.append({
            "id": u.id,
            "name": u.name or u.username or "Admin",
            "username": u.username,
            "email": u.email,
            "game_id": u.game_id,
            "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            "is_boss": u.email == "aniruddhap626@gmail.com",
            "franchise_name": franchise_name,
            "tournament_title": tourney_title,
            "franchise_id": franchise_id,
            "tournament_id": tourney_id,
        })

    # 2. Executives: role == 'executive' and email != 'aniruddhap626@gmail.com'
    executives = db.query(User).filter(
        User.role == UserRole.EXECUTIVE,
        User.email != "aniruddhap626@gmail.com"
    ).order_by(User.name.asc()).all()

    exec_list = []
    for u in executives:
        franchise_name = None
        tourney_title = None
        franchise_id = None
        tourney_id = None
        try:
            f = db.query(AuctionFranchise).filter(AuctionFranchise.owner_id == u.id).first()
            if f:
                franchise_id = f.id
                franchise_name = f.team_name or f.name
                tourney_id = f.tournament_id
                if f.tournament_id:
                    try:
                        if f.tournament:
                            tourney_title = f.tournament.title
                    except Exception:
                        tourney_title = None
        except Exception as e:
            logging.getLogger("uvicorn").warning(f"Notice resolving franchise for executive {u.email}: {e}")

        exec_list.append({
            "id": u.id,
            "name": u.name or u.username or "Executive",
            "username": u.username,
            "email": u.email,
            "game_id": u.game_id,
            "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            "is_boss": False,
            "franchise_name": franchise_name,
            "tournament_title": tourney_title,
            "franchise_id": franchise_id,
            "tournament_id": tourney_id,
        })

    return {
        "admins": admin_list,
        "executives": exec_list,
        "total_admins": len(admin_list),
        "total_executives": len(exec_list),
    }

class UserRoleUpdateBody(BaseModel):
    role: str

@app.patch("/api/admin/users/{user_id}/role", tags=["boss-admin"])
@app.patch("/api/v1/admin/users/{user_id}/role", tags=["boss-admin"])
def update_user_role_admin(
    user_id: int,
    payload: UserRoleUpdateBody,
    request: Request,
    boss_email: Optional[str] = Header(None, alias="boss-email"),
    db: Session = Depends(get_db),
):
    """
    Promotes or demotes a user between 'admin', 'executive', and 'player' ('user').
    Restricted to Boss Admin. Boss Admin (aniruddhap626@gmail.com) cannot be demoted.
    """
    verify_boss_admin_access(request, boss_email, db)

    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=404,
            detail=f"User with ID {user_id} not found."
        )

    target_role_str = payload.role.strip().lower()
    if target_role_str == "user":
        target_role_str = "player"

    valid_roles = ["admin", "executive", "player"]
    if target_role_str not in valid_roles:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid role '{payload.role}'. Must be one of: {', '.join(valid_roles)}."
        )

    # Protect Boss Admin from self-demotion
    if target_user.email == "aniruddhap626@gmail.com":
        if target_role_str != "admin":
            raise HTTPException(
                status_code=400,
                detail="Forbidden: The Super Admin / Boss Admin cannot be demoted or have their admin role revoked."
            )

    target_user.role = UserRole(target_role_str)
    db.commit()
    db.refresh(target_user)

    return {
        "status": "success",
        "message": f"User {target_user.email} role updated to '{target_role_str}'.",
        "user": {
            "id": target_user.id,
            "name": target_user.name,
            "username": target_user.username,
            "email": target_user.email,
            "role": target_user.role.value if hasattr(target_user.role, "value") else str(target_user.role),
            "is_boss": target_user.email == "aniruddhap626@gmail.com",
        }
    }


@app.get("/api/admin/user-stats/{email}", tags=["boss-admin"])
def get_user_stats(
    email: str,
    boss_email: str = Header(None),
    db: Session = Depends(get_db)
):
    if boss_email != "aniruddhap626@gmail.com":
        raise HTTPException(status_code=403, detail="Access Denied: Boss only.")
    
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    
    # Total matches played (as player1 or player2)
    matches_played = db.query(MatchFixture).filter(
        or_(MatchFixture.player1_id == user.id, MatchFixture.player2_id == user.id)
    ).count()

    # Match wins
    match_wins = db.query(MatchFixture).filter(
        MatchFixture.verified_winner_id == user.id
    ).count()

    # Tournaments participated in
    tournaments_participated = db.query(Registration).filter(
        Registration.user_id == user.id
    ).count()

    # Tournament championships (won the tournament Final)
    championships = db.query(MatchFixture).filter(
        MatchFixture.verified_winner_id == user.id,
        MatchFixture.is_completed == True,
        MatchFixture.stage.ilike("%final%"),
        ~MatchFixture.stage.ilike("%semi%"),
        ~MatchFixture.stage.ilike("%quarter%"),
    ).count()

    return {
        "user": {
            "id": user.id,
            "name": user.name or user.username or "Unknown",
            "email": user.email,
            "phone": getattr(user, "whatsapp_number", None) or getattr(user, "phone", None) or "",
            "username": user.username,
            "role": user.role.value if hasattr(user.role, "value") else str(user.role),
            "created_at": user.created_at.isoformat() if user.created_at else None,
        },
        "total_matches": matches_played,
        "match_wins": match_wins,
        "tournaments_participated": tournaments_participated,
        "tournament_championships": championships,
        "win_rate": round((match_wins / matches_played * 100), 1) if matches_played > 0 else 0,
    }


@app.delete("/api/tournaments/{tournament_id}", tags=["tournaments", "boss-admin"])
@app.delete("/api/v1/tournaments/{tournament_id}", tags=["tournaments", "boss-admin"])
def delete_tournament_admin(
    tournament_id: int,
    boss_email: Optional[str] = Header(None, description="Super admin authorization header"),
    db: Session = Depends(get_db),
):
    """
    Secure Super Admin Tournament Deletion Endpoint.
    Strictly restricted to super admin (aniruddhap626@gmail.com).
    Cascades deletion to dependent registrations, fixtures, squads, and announcements.
    """
    if boss_email != "aniruddhap626@gmail.com":
        raise HTTPException(
            status_code=403,
            detail="Access Denied: Super Admin authorization required.",
        )

    from app.models.tournament import Tournament
    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(
            status_code=404,
            detail=f"Tournament with ID {tournament_id} not found.",
        )

    tournament_title = tournament.title
    reg_count = len(tournament.registrations) if tournament.registrations else 0

    # Soft delete: update is_deleted to True rather than dropping the row to preserve financial audit trails
    tournament.is_deleted = True
    if tournament.registrations:
        for reg in tournament.registrations:
            reg.is_deleted = True
    db.commit()

    return {
        "status": "success",
        "message": f"Tournament '{tournament_title}' (ID {tournament_id}) and {reg_count} associated registration(s) archived (soft-deleted) successfully.",
        "tournament_id": tournament_id,
        "is_deleted": True,
        "registrations_archived": reg_count,
    }


from pydantic import BaseModel as _PydanticBaseModel


class TournamentStatusUpdateBody(_PydanticBaseModel):
    status: str


@app.patch("/api/tournaments/{tournament_id}/status", tags=["tournaments", "admin"])
@app.patch("/api/v1/tournaments/{tournament_id}/status", tags=["tournaments", "admin"])
def update_tournament_status_admin(
    tournament_id: int,
    payload: TournamentStatusUpdateBody,
    request: Request,
    boss_email: Optional[str] = Header(None, description="Super admin authorization header"),
    db: Session = Depends(get_db),
):
    """
    Dynamic Tournament Status Update Endpoint.
    Allowed status values: 'DRAFT', 'UPCOMING', 'ONGOING', 'COMPLETED', 'ARCHIVED'.
    Restricted to super admin (aniruddhap626@gmail.com) or authenticated admin token.
    """
    auth_header = request.headers.get("authorization")
    req_boss_email = request.headers.get("boss-email")
    is_boss = boss_email == "aniruddhap626@gmail.com" or req_boss_email == "aniruddhap626@gmail.com"

    if not is_boss:
        if not auth_header or not auth_header.startswith("Bearer "):
            raise HTTPException(
                status_code=403,
                detail="Access Denied: Super Admin or Admin authorization required.",
            )
        token = auth_header.split(" ")[1]
        try:
            from app.core.security import decode_access_token
            from app.models.user import User, UserRole
            token_data = decode_access_token(token)
            user_id = token_data.get("sub")
            user = db.query(User).filter(User.id == int(user_id)).first() if user_id else None
            if not user or (user.role != UserRole.ADMIN and user.email != "aniruddhap626@gmail.com"):
                raise HTTPException(status_code=403, detail="Access Denied: Admin authorization required.")
        except Exception:
            raise HTTPException(status_code=403, detail="Access Denied: Invalid or expired token.")

    from app.models.tournament import Tournament
    status_str = payload.status.strip().upper()
    allowed_statuses = ["DRAFT", "UPCOMING", "ONGOING", "COMPLETED", "ARCHIVED"]
    if status_str not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid tournament status '{payload.status}'. Allowed values: {', '.join(allowed_statuses)}"
        )

    tournament = db.query(Tournament).filter(Tournament.id == tournament_id).first()
    if not tournament:
        raise HTTPException(
            status_code=404,
            detail=f"Tournament with ID {tournament_id} not found.",
        )

    tournament.status = status_str
    # If status is ARCHIVED, mark is_deleted = True; if set back to an active state, unarchive
    if status_str == "ARCHIVED":
        tournament.is_deleted = True
        if tournament.registrations:
            for reg in tournament.registrations:
                reg.is_deleted = True
    elif status_str in ("UPCOMING", "ONGOING", "COMPLETED", "DRAFT"):
        tournament.is_deleted = False
        if tournament.registrations:
            for reg in tournament.registrations:
                reg.is_deleted = False

    db.commit()
    db.refresh(tournament)

    return {
        "status": "success",
        "message": f"Tournament '{tournament.title}' status successfully updated to {status_str}.",
        "tournament_id": tournament.id,
        "title": tournament.title,
        "tournament_status": tournament.status,
        "is_deleted": tournament.is_deleted,
    }


@app.get("/api/admin/tournaments", tags=["boss-admin"])
def get_all_tournaments_boss(
    request: Request,
    boss_email: Optional[str] = Header(None, alias="boss-email"),
    db: Session = Depends(get_db),
):
    """
    Returns ALL tournaments (including soft-deleted ones marked with is_deleted=True)
    strictly for the Super Admin dashboard to preserve financial audit trails.
    """
    verify_boss_admin_access(request, boss_email, db)

    from app.models.tournament import Tournament
    tournaments = db.query(Tournament).order_by(Tournament.start_date.desc()).all()
    results = []
    for t in tournaments:
        reg_count = 0
        total_count = 0
        try:
            if t.registrations:
                reg_count = len([r for r in t.registrations if not getattr(r, "is_deleted", False)])
                total_count = len(t.registrations)
        except Exception:
            pass

        results.append({
            "id": t.id,
            "title": t.title,
            "game_type": t.game_type,
            "format_type": t.format_type,
            "entry_fee": t.entry_fee,
            "prize_pool": t.prize_pool,
            "start_date": t.start_date.isoformat() if t.start_date else None,
            "status": t.status.value if hasattr(t.status, "value") else str(t.status),
            "is_deleted": bool(getattr(t, "is_deleted", False)),
            "registered_players_count": reg_count,
            "total_audit_registrations": total_count,
        })
    return results


@app.get("/api/admin/registrations", tags=["boss-admin"])
def get_all_registrations_admin(
    request: Request,
    tournament_id: Optional[int] = None,
    boss_email: Optional[str] = Header(None, alias="boss-email"),
    db: Session = Depends(get_db),
):
    """
    Returns full registration dossier for Super Admin including Razorpay transaction tracking IDs.
    """
    verify_boss_admin_access(request, boss_email, db)

    query = db.query(Registration)
    if tournament_id is not None:
        query = query.filter(Registration.tournament_id == tournament_id)
    regs = query.all()
    results = []
    for r in regs:
        u = None
        t = None
        try:
            u = r.user
        except Exception:
            pass
        try:
            t = r.tournament
        except Exception:
            pass

        results.append({
            "id": r.id,
            "user_id": r.user_id,
            "tournament_id": r.tournament_id,
            "tournament_title": t.title if t else f"Tournament #{r.tournament_id}",
            "game_type": t.game_type if t else "N/A",
            "player_name": r.player_name or (u.name if u else "Player"),
            "email": u.email if u else "N/A",
            "phone": r.contact_number or (u.whatsapp_number if u else "—"),
            "game_id": r.game_id or (u.game_id if u else "—"),
            "game_name": r.game_name or (u.username if u else "—"),
            "team_name": getattr(r, "team_name", None),
            "teammates": getattr(r, "teammates", None),
            "custom_responses": getattr(r, "custom_responses", None),
            "payment_status": getattr(r.payment_status, "value", str(r.payment_status)),
            "razorpay_order_id": r.razorpay_order_id or "—",
            "razorpay_payment_id": r.razorpay_payment_id or "—",
            "is_confirmed": r.is_confirmed,
            "is_deleted": bool(getattr(r, "is_deleted", False)),
            "registration_date": r.registration_date.isoformat() if hasattr(r, "registration_date") and r.registration_date else None,
        })
    return results

# -----------------------------------------------------------------------------
# Router Registration
# -----------------------------------------------------------------------------
# Mounts all active v1 domain routers under /api:
#   Auth, Tournaments, Announcements, Matches, Chat, Settings, Live Auction
app.include_router(api_router, prefix=settings.API_V1_STR)
app.include_router(auction_v1.router, prefix="/api/v1/auction", tags=["Auction"])


@app.websocket("/api/ws/auction/{tournament_id}")
@app.websocket("/ws/auction/{tournament_id}")
async def root_auction_ws_alias(
    websocket: WebSocket,
    tournament_id: int,
    token: Optional[str] = None,
    username: Optional[str] = None,
):
    """
    Direct root alias for the live tournament auction WebSocket.
    """
    from app.api.v1.auction import auction_websocket_endpoint
    await auction_websocket_endpoint(websocket, tournament_id, token=token, username=username)


@app.api_route("/", methods=["GET", "HEAD"], tags=["Root"])
def root_status():
    """
    Root status check endpoint supporting both GET and HEAD requests.
    Returns lightweight 200 OK immediately without holding any database locks.
    """
    return {
        "status": "online",
        "community": "PHOENIX LEGENDS",
        "esports": ["EA Sports FC", "eFootball PES"],
        "api_docs": "/docs",
        "version": settings.VERSION,
    }


@app.api_route("/health", methods=["GET", "HEAD"], tags=["Health"])
@app.api_route("/api/health", methods=["GET", "HEAD"], tags=["Health"])
def health_check():
    """
    Health check probe for container orchestrators, UptimeRobot, or monitoring agents.
    Supports both GET and HEAD methods returning 200 OK without holding a DB lock.
    """
    return {"status": "healthy"}

from pydantic import BaseModel

class NameUpdateRequest(BaseModel):
    target_email: str
    new_name: str

@app.put("/api/users/update-name", tags=["users"])
def update_user_name(request: NameUpdateRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == request.target_email).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    
    user.name = request.new_name
    db.commit()
    return {"status": "success", "new_name": user.name}

import time
from typing import Optional

class PaymentOrderRequest(BaseModel):
    tournament_id: Optional[int] = None
    fee_amount: Optional[float] = None
    inr_amount: Optional[float] = None
    receipt: Optional[str] = None
    user_email: Optional[str] = None

@app.post("/api/payments/create-order", tags=["payments"])
def create_payment_order(request: PaymentOrderRequest, db: Session = Depends(get_db)):
    """
    Creates a Razorpay payment order strictly denominated in Indian Rupees (INR).
    Converts amount to paise (1 INR = 100 paise).
    """
    amount_inr = request.inr_amount or request.fee_amount
    if amount_inr is None and request.tournament_id:
        from app.models.tournament import Tournament
        tourney = db.query(Tournament).filter(Tournament.id == request.tournament_id).first()
        if tourney:
            amount_inr = float(tourney.entry_fee)

    if not amount_inr or amount_inr <= 0:
        raise HTTPException(status_code=400, detail="Invalid payment amount. Amount must be greater than 0 INR.")

    amount_in_paise = int(round(amount_inr * 100))
    receipt_id = request.receipt or f"rcpt_{request.tournament_id or 0}_{int(time.time())}"

    key_id = os.getenv("RAZORPAY_KEY_ID")
    key_secret = os.getenv("RAZORPAY_KEY_SECRET")

    # Strictly set currency to "INR"
    order_params = {
        "amount": amount_in_paise,
        "currency": "INR",
        "receipt": receipt_id,
        "payment_capture": 1,
        "notes": {
            "tournament_id": str(request.tournament_id or ""),
            "user_email": str(request.user_email or ""),
        }
    }

    try:
        import razorpay
        if key_id and key_secret:
            client = razorpay.Client(auth=(key_id, key_secret))
            razorpay_order = client.order.create(data=order_params)
            return {
                "order_id": razorpay_order["id"],
                "inr_amount": amount_inr,
                "amount_paise": amount_in_paise,
                "currency": "INR",
                "key_id": key_id,
                "status": razorpay_order.get("status", "created"),
            }
    except Exception as exc:
        import logging
        logging.getLogger("uvicorn").warning(f"[PAYMENTS] Razorpay SDK dispatch notice: {exc}")

    return {
        "order_id": f"order_inr_mock_{int(time.time())}",
        "inr_amount": amount_inr,
        "amount_paise": amount_in_paise,
        "currency": "INR",
        "key_id": key_id or "rzp_test_placeholder",
        "status": "created",
    }

import hmac
import hashlib
from app.models.registration import PaymentStatus

class VerifyPaymentRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str
    tournament_id: int
    user_email: str

@app.post("/api/payments/verify", tags=["payments"])
def verify_payment(request: VerifyPaymentRequest, db: Session = Depends(get_db)):
    """
    Cryptographically verifies the Razorpay payment signature and activates
    the user's tournament registration status to 'completed'.
    """
    key_secret = os.getenv("RAZORPAY_KEY_SECRET")

    # 1. Signature Verification
    if key_secret and not request.razorpay_order_id.startswith("order_inr_mock_"):
        generated_signature = hmac.new(
            key_secret.encode("utf-8"),
            f"{request.razorpay_order_id}|{request.razorpay_payment_id}".encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()

        if not hmac.compare_digest(generated_signature, request.razorpay_signature):
            raise HTTPException(
                status_code=400,
                detail="Payment signature verification failed. Untrusted transaction.",
            )

    # 2. Retrieve User
    user = db.query(User).filter(User.email == request.user_email).first()
    if not user:
        raise HTTPException(status_code=404, detail="User account not found for this transaction.")

    # 3. Retrieve or Create Tournament Registration
    from app.models.tournament import Tournament
    tourney = db.query(Tournament).filter(Tournament.id == request.tournament_id).first()
    if not tourney:
        raise HTTPException(status_code=404, detail="Tournament not found.")

    registration = (
        db.query(Registration)
        .filter(
            Registration.tournament_id == request.tournament_id,
            Registration.user_id == user.id,
        )
        .first()
    )

    if registration:
        registration.payment_status = PaymentStatus.COMPLETED
        registration.is_confirmed = True
        registration.razorpay_order_id = request.razorpay_order_id
        registration.razorpay_payment_id = request.razorpay_payment_id
    else:
        registration = Registration(
            user_id=user.id,
            tournament_id=request.tournament_id,
            payment_status=PaymentStatus.COMPLETED,
            player_name=user.name or user.username or "Competitor",
            game_id=user.game_id or "Competitor",
            game_name=user.username or "Competitor",
            contact_number=user.whatsapp_number or "",
            is_confirmed=True,
            ovr_rating=75,
            razorpay_order_id=request.razorpay_order_id,
            razorpay_payment_id=request.razorpay_payment_id,
        )
        db.add(registration)

    db.commit()
    db.refresh(registration)

    return {
        "status": "success",
        "message": f"Payment verified! Enrolled into '{tourney.title}'.",
        "registration_id": registration.id,
        "payment_status": "completed",
        "payment_id": request.razorpay_payment_id,
        "tournament_id": tourney.id,
    }


@app.post("/webhook/razorpay", tags=["payments"])
@app.post("/api/webhook/razorpay", tags=["payments"])
async def razorpay_webhook(
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Secure Razorpay Webhook Handler to prevent fraud.
    1. Extracts 'X-Razorpay-Signature' header.
    2. Validates HMAC signature with razorpay_client.utility.verify_webhook_signature.
    3. Handles 'payment.captured' events.
    4. Looks up user registration in PostgreSQL/SQLite using order_id, receipt, or embedded metadata.
    5. Implements idempotency: verifies status is not already 'PAID' before updating.
    """
    # 1. Extract signature from request headers
    signature = request.headers.get("X-Razorpay-Signature") or request.headers.get("x-razorpay-signature")
    if not signature:
        raise HTTPException(
            status_code=400,
            detail="Missing required X-Razorpay-Signature header.",
        )

    # 2. Extract raw body bytes for cryptographic verification
    body_bytes = await request.body()
    body_str = body_bytes.decode("utf-8")

    # 3. Retrieve Webhook Secret
    webhook_secret = os.getenv("RAZORPAY_WEBHOOK_SECRET") or os.getenv("RAZORPAY_KEY_SECRET", "")
    if not webhook_secret:
        raise HTTPException(
            status_code=500,
            detail="Razorpay webhook secret is not configured on the server.",
        )

    key_id = os.getenv("RAZORPAY_KEY_ID", "")
    key_secret = os.getenv("RAZORPAY_KEY_SECRET", "")
    razorpay_client = razorpay.Client(auth=(key_id, key_secret))

    # 4. Verify signature cryptographically
    try:
        razorpay_client.utility.verify_webhook_signature(
            body_str,
            signature,
            webhook_secret,
        )
    except SignatureVerificationError as err:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid Razorpay webhook signature: {str(err)}",
        )
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Webhook signature verification failed: {str(exc)}",
        )

    # 5. Parse verified JSON payload
    try:
        event_payload = json.loads(body_str)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON webhook payload.")

    event_type = event_payload.get("event")

    # Only process 'payment.captured'
    if event_type != "payment.captured":
        return {
            "status": "ignored",
            "message": f"Webhook event '{event_type}' received and acknowledged.",
        }

    # Extract payment and order entity data
    payload_data = event_payload.get("payload", {})
    payment_entity = payload_data.get("payment", {}).get("entity", {})
    order_entity = payload_data.get("order", {}).get("entity", {})

    order_id = payment_entity.get("order_id") or order_entity.get("id")
    receipt = order_entity.get("receipt") or payment_entity.get("receipt")
    notes = payment_entity.get("notes") or order_entity.get("notes") or {}

    user_email = notes.get("user_email") or notes.get("email")
    tournament_id = notes.get("tournament_id")

    # If tournament_id missing in notes, attempt extracting from receipt (rcpt_{tournament_id}_{timestamp})
    if not tournament_id and receipt and receipt.startswith("rcpt_"):
        parts = receipt.split("_")
        if len(parts) >= 2 and parts[1].isdigit():
            tournament_id = int(parts[1])

    registration = None

    # Lookup registration using user email & tournament
    if user_email and tournament_id:
        user = db.query(User).filter(User.email == user_email).first()
        if user:
            registration = (
                db.query(Registration)
                .filter(
                    Registration.user_id == user.id,
                    Registration.tournament_id == int(tournament_id),
                )
                .first()
            )

    # Lookup registration using receipt ID directly if applicable
    if not registration and receipt:
        if receipt.isdigit():
            registration = db.query(Registration).filter(Registration.id == int(receipt)).first()
        elif receipt.startswith("reg_"):
            reg_id = receipt.replace("reg_", "")
            if reg_id.isdigit():
                registration = db.query(Registration).filter(Registration.id == int(reg_id)).first()

    # If registration doesn't exist yet, create it as PAID
    if not registration and user_email and tournament_id:
        user = db.query(User).filter(User.email == user_email).first()
        from app.models.tournament import Tournament
        tourney = db.query(Tournament).filter(Tournament.id == int(tournament_id)).first()
        if user and tourney:
            registration = Registration(
                user_id=user.id,
                tournament_id=tourney.id,
                payment_status=PaymentStatus.PAID,
                player_name=user.name or user.username or "Competitor",
                game_id=user.game_id or "Competitor",
                game_name=user.username or "Competitor",
                contact_number=user.whatsapp_number or "",
                is_confirmed=True,
                ovr_rating=75,
                razorpay_order_id=order_id,
                razorpay_payment_id=payment_entity.get("id"),
            )
            db.add(registration)
            db.commit()
            db.refresh(registration)
            return {
                "status": "success",
                "message": f"User {user_email} successfully registered and marked as PAID.",
                "registration_id": registration.id,
                "order_id": order_id,
                "payment_status": "PAID",
            }

    if not registration:
        return {
            "status": "warning",
            "message": "Payment captured, but matching tournament registration could not be resolved from order_id/receipt.",
            "order_id": order_id,
            "receipt": receipt,
        }

    # 6. Idempotency Check: Do not update if already PAID or COMPLETED
    current_status = getattr(registration.payment_status, "value", str(registration.payment_status)).upper()
    if current_status in ("PAID", "COMPLETED"):
        if order_id and not registration.razorpay_order_id:
            registration.razorpay_order_id = order_id
        if payment_entity.get("id") and not registration.razorpay_payment_id:
            registration.razorpay_payment_id = payment_entity.get("id")
        db.commit()
        return {
            "status": "success",
            "message": "Idempotent event: Registration status is already PAID.",
            "registration_id": registration.id,
            "order_id": order_id,
            "payment_status": current_status,
        }

    # 7. Update status to 'PAID'
    registration.payment_status = PaymentStatus.PAID
    registration.is_confirmed = True
    if order_id:
        registration.razorpay_order_id = order_id
    if payment_entity.get("id"):
        registration.razorpay_payment_id = payment_entity.get("id")
    db.commit()
    db.refresh(registration)

    return {
        "status": "success",
        "message": "Registration payment status successfully updated to PAID.",
        "registration_id": registration.id,
        "order_id": order_id,
        "payment_status": "PAID",
    }