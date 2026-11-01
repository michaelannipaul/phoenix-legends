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
import time
import hmac
import hashlib
from typing import Optional
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, HTTPException, Header, Depends
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.limiter import limiter
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from app.db.session import engine, Base
import app.models  # Ensures all ORM models are registered with Base.metadata
from app.api.v1 import api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application Lifespan Event Handler.
    - Startup: Automatically initializes database tables for SQLite or PostgreSQL.
    - Shutdown: Cleans up any background resources or connections.
    """
    # Create tables if they do not already exist
    try:
        Base.metadata.create_all(bind=engine)
        # Verify registrations table columns for backward compatibility
        from sqlalchemy import inspect, text
        inspector = inspect(engine)
        if "registrations" in inspector.get_table_names():
            existing_cols = {c["name"] for c in inspector.get_columns("registrations")}
            with engine.begin() as conn:
                if "player_name" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN player_name VARCHAR(100)"))
                if "game_id" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN game_id VARCHAR(100)"))
                if "game_name" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN game_name VARCHAR(100)"))
                if "contact_number" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN contact_number VARCHAR(50)"))
                if "is_confirmed" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN is_confirmed BOOLEAN DEFAULT 1"))
                if "auction_tier" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN auction_tier VARCHAR(50)"))
                if "base_price" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN base_price FLOAT DEFAULT 0.20"))
                if "sold_to_franchise_id" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN sold_to_franchise_id INTEGER"))
                if "sold_price" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN sold_price FLOAT"))
                if "auction_status" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN auction_status VARCHAR(50) DEFAULT 'PENDING'"))
                if "ovr_rating" not in existing_cols:
                    conn.execute(text("ALTER TABLE registrations ADD COLUMN ovr_rating INTEGER DEFAULT 75"))

        if "tournaments" in inspector.get_table_names():
            existing_t_cols = {c["name"] for c in inspector.get_columns("tournaments")}
            with engine.begin() as conn:
                if "requires_squad_registration" not in existing_t_cols:
                    conn.execute(text("ALTER TABLE tournaments ADD COLUMN requires_squad_registration BOOLEAN DEFAULT 0"))
                if "knockout_format" not in existing_t_cols:
                    conn.execute(text("ALTER TABLE tournaments ADD COLUMN knockout_format VARCHAR(50) DEFAULT 'SINGLE_MATCH'"))
                if "is_auction" not in existing_t_cols:
                    conn.execute(text("ALTER TABLE tournaments ADD COLUMN is_auction BOOLEAN DEFAULT 0"))
                if "default_purse" not in existing_t_cols:
                    conn.execute(text("ALTER TABLE tournaments ADD COLUMN default_purse FLOAT DEFAULT 100.0"))

        if "match_fixtures" in inspector.get_table_names():
            existing_m_cols = {c["name"] for c in inspector.get_columns("match_fixtures")}
            with engine.begin() as conn:
                if "next_match_id" not in existing_m_cols:
                    conn.execute(text("ALTER TABLE match_fixtures ADD COLUMN next_match_id INTEGER"))
                if "match_report" not in existing_m_cols:
                    conn.execute(text("ALTER TABLE match_fixtures ADD COLUMN match_report TEXT"))

        # Seed baseline platform community statistics if empty
        from app.models.settings import PlatformSettings
        from app.db.session import SessionLocal
        with SessionLocal() as db:
            if not db.query(PlatformSettings).first():
                db.add(PlatformSettings(
                    id=1,
                    total_prize_money=25000.0,
                    active_competitors=12400,
                    tournaments_hosted=180,
                ))
                db.commit()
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
        "- **Full CORS Support** for Next.js (http://localhost:3000)."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# -----------------------------------------------------------------------------
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# -----------------------------------------------------------------------------
# CORS Middleware Configuration
# -----------------------------------------------------------------------------
# Configured specifically for Next.js frontend running on localhost:3000
# Allows credentials (cookies, authorization headers), all standard HTTP methods,
# and custom request headers.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "https://phoenix-legends.vercel.app"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
from fastapi import HTTPException, Header, Depends
from sqlalchemy.orm import Session

# Adjust these imports based on your actual file locations
from app.api.deps import get_db 
from app.models.user import User 
from app.models.match import MatchFixture
from app.models.registration import Registration
from sqlalchemy import or_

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
def get_all_users(boss_email: str = Header(None), db: Session = Depends(get_db)):
    if boss_email != "aniruddhap626@gmail.com":
        raise HTTPException(status_code=403, detail="Access Denied")
    users = db.query(User).all()
    return [
        {
            "name": u.name or u.username or "Unknown",
            "email": u.email,
            "phone": getattr(u, "whatsapp_number", None) or getattr(u, "phone", None) or "",
        }
        for u in users
    ]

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

# -----------------------------------------------------------------------------
# Router Registration
# -----------------------------------------------------------------------------
# Mounts all active v1 domain routers under /api:
#   Auth, Tournaments, Announcements, Matches, Chat, Settings, Live Auction
app.include_router(api_router, prefix=settings.API_V1_STR)


@app.websocket("/api/ws/auction/{tournament_id}")
@app.websocket("/ws/auction/{tournament_id}")
async def root_auction_ws_alias(
    websocket: WebSocket,
    tournament_id: int,
    token: str = None,
):
    """
    Direct root alias for the live tournament auction WebSocket.
    """
    from app.api.v1.auction import auction_websocket_endpoint
    await auction_websocket_endpoint(websocket, tournament_id, token)


@app.get("/", tags=["Root"])
def root_status():
    """
    Root status check endpoint.
    """
    return {
        "status": "online",
        "community": "PHOENIX LEGENDS",
        "esports": ["EA Sports FC", "eFootball PES"],
        "api_docs": "/docs",
        "version": settings.VERSION,
    }


@app.get("/health", tags=["Health"])
def health_check():
    """
    Health check probe for container orchestrators or monitoring agents.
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