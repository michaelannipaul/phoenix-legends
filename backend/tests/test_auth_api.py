"""
Automated Test Suite for Secure Authentication API and Admin Middleware.
========================================================================
Tests:
  1. POST /api/auth/signup:
     - Accepts Name, Email, WhatsApp, Game ID, and Password.
     - Hashes password.
     - Saves user as is_verified=False.
     - Generates 6-digit OTP and saves to database.
     - Mocks sending OTP email.
     - Enforces unique email and WhatsApp number.
  2. POST /api/auth/verify-otp:
     - Validates OTP code against DB.
     - Sets user is_verified=True.
     - Rejects invalid or expired OTP codes.
  3. POST /api/auth/login:
     - Authenticates using Email + Password.
     - Authenticates using WhatsApp + Password.
     - Returns signed JWT containing user's 'id' and 'role'.
     - Rejects bad credentials.
  4. require_admin dependency:
     - Decodes JWT and validates permissions.
     - Raises HTTP 403 Forbidden for non-admin ('player') role.
     - Grants access to admin users.
     - Raises HTTP 401 for invalid/missing tokens.
"""

import os
import re
import sys
import pytest
from datetime import datetime, timedelta, timezone

# Ensure backend root is on sys.path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.db.session import Base, get_db
from app.models.user import User, UserRole
from app.models.otp import OTPVerification
from app.models.tournament import Tournament, GameType, TournamentFormat
from app.core.security import decode_access_token, hash_password


# Use an isolated test database with StaticPool so all threads/sessions share the in-memory schema
test_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=test_engine)
    app.dependency_overrides[get_db] = override_get_db
    yield
    Base.metadata.drop_all(bind=test_engine)
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db():
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


def _solve_captcha(client):
    cap = client.get("/api/auth/captcha").json()
    chars = re.findall(r">([A-Za-z0-9])</text>", cap["captcha_svg"])
    assert len(chars) == 6
    code = "".join(chars)
    assert any(c.isupper() for c in code)
    assert any(c.islower() for c in code)
    assert any(c.isdigit() for c in code)
    return cap["captcha_token"], code


# =============================================================================
# 1. POST /api/auth/signup Tests (Captcha + Strict Uniqueness)
# =============================================================================

def test_signup_creates_unverified_user_and_stores_otp(client, db):
    """
    Test 1: POST /api/auth/signup requires a valid Captcha, creates an active
    verified user (no OTP email gate), hashes password, and returns JWT.
    Also verifies wrong Captcha and Captcha replay are rejected (400).
    """
    token, answer = _solve_captcha(client)

    # Wrong-case captcha rejected (case-sensitive)
    bad_cap_res = client.post("/api/auth/signup", json={
        "name": "Marcus Rashford",
        "email": "rashford@phoenixlegends.gg",
        "whatsapp": "+447700900077",
        "game_id": "PSN: MRashford10",
        "password": "SecurePassword123!",
        "captcha_token": token,
        "captcha_answer": answer.swapcase(),
    })
    assert bad_cap_res.status_code == 400
    assert "captcha" in bad_cap_res.json()["detail"].lower()

    signup_payload = {
        "name": "Marcus Rashford",
        "email": "rashford@phoenixlegends.gg",
        "whatsapp": "+447700900077",
        "game_id": "PSN: MRashford10",
        "password": "SecurePassword123!",
        "captcha_token": token,
        "captcha_answer": answer,
    }

    res = client.post("/api/auth/signup", json=signup_payload)
    assert res.status_code == 201
    data = res.json()
    assert data["email"] == "rashford@phoenixlegends.gg"
    assert data["is_verified"] is True
    assert "access_token" in data and data["access_token"]

    # Replay of same captcha token must fail
    replay_res = client.post("/api/auth/signup", json={
        **signup_payload,
        "email": "rashford2@phoenixlegends.gg",
        "whatsapp": "+447700900099",
    })
    assert replay_res.status_code == 400

    # Verify user in database
    user = db.query(User).filter(User.email == "rashford@phoenixlegends.gg").first()
    assert user is not None
    assert user.name == "Marcus Rashford"
    assert user.whatsapp_number == "+447700900077"
    assert user.game_id == "PSN: MRashford10"
    assert user.is_verified is True
    assert user.hashed_password != "SecurePassword123!"
    assert user.hashed_password.startswith("$2")


def test_signup_duplicate_email_and_whatsapp_prevention(client):
    """Test strict duplicate validation for email (case-insensitive) and phone/WhatsApp (normalized)."""
    t1, a1 = _solve_captcha(client)
    dup_email_payload = {
        "name": "Marcus Fake",
        "email": "RASHFORD@PHOENIXLEGENDS.GG",  # case-variant duplicate email
        "whatsapp": "+447700900088",
        "game_id": "PSN: MRashfordFake",
        "password": "AnotherPassword123!",
        "captcha_token": t1,
        "captcha_answer": a1,
    }
    res_email = client.post("/api/auth/signup", json=dup_email_payload)
    assert res_email.status_code == 400
    assert "already registered" in res_email.json()["detail"]

    t2, a2 = _solve_captcha(client)
    dup_wa_payload = {
        "name": "Marcus Twin",
        "email": "twin@phoenixlegends.gg",
        "whatsapp": "+44 7700-900077",  # formatted duplicate phone
        "game_id": "PSN: MRashfordTwin",
        "password": "AnotherPassword123!",
        "captcha_token": t2,
        "captcha_answer": a2,
    }
    res_wa = client.post("/api/auth/signup", json=dup_wa_payload)
    assert res_wa.status_code == 400
    assert "already registered" in res_wa.json()["detail"]


# =============================================================================
# 2. POST /api/auth/verify-otp Tests (Backward compatibility)
# =============================================================================

def test_verify_otp_validates_and_marks_user_verified(client, db):
    """
    Test 2: Legacy POST /api/auth/verify-otp still works if called with an OTP record.
    """
    email = "rashford@phoenixlegends.gg"
    otp_record = OTPVerification(
        email=email,
        otp_code="654321",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        is_used=False,
    )
    db.add(otp_record)
    db.commit()

    verify_payload = {
        "email": email,
        "otp": "654321",
    }
    res = client.post("/api/auth/verify-otp", json=verify_payload)
    assert res.status_code == 200
    assert res.json()["is_verified"] is True
    assert "Account successfully verified" in res.json()["message"]

    db.expire_all()
    updated_otp = db.query(OTPVerification).filter(OTPVerification.id == otp_record.id).first()
    assert updated_otp.is_used is True


def test_verify_otp_invalid_or_expired_code(client, db):
    """Test rejection of invalid or expired OTP codes."""
    # 1. Invalid code
    res_bad = client.post("/api/auth/verify-otp", json={
        "email": "rashford@phoenixlegends.gg",
        "otp": "000000",
    })
    assert res_bad.status_code == 400
    assert "Invalid OTP code" in res_bad.json()["detail"]

    # 2. Non-existent email
    res_no_user = client.post("/api/auth/verify-otp", json={
        "email": "nobody@phoenixlegends.gg",
        "otp": "123456",
    })
    assert res_no_user.status_code == 404

    # 3. Expired OTP
    expired_user = User(
        name="Expired Player",
        username="expired_p",
        email="expired@phoenixlegends.gg",
        whatsapp_number="+19998887777",
        game_id="PSN: Expired",
        hashed_password=hash_password("Pass123!"),
        is_verified=False,
    )
    db.add(expired_user)
    db.commit()

    expired_otp = OTPVerification(
        email="expired@phoenixlegends.gg",
        otp_code="999888",
        expires_at=datetime.now(timezone.utc) - timedelta(minutes=5),  # in the past
        is_used=False,
    )
    db.add(expired_otp)
    db.commit()

    res_exp = client.post("/api/auth/verify-otp", json={
        "email": "expired@phoenixlegends.gg",
        "otp": "999888",
    })
    assert res_exp.status_code == 400
    assert "expired" in res_exp.json()["detail"]


# =============================================================================
# 3. POST /api/auth/login Tests (Email OR WhatsApp & JWT claims)
# =============================================================================

def test_login_with_email_returns_jwt_with_id_and_role(client):
    """
    Test 3a: POST /api/auth/login accepts Email + password and returns
    JWT containing user's id and role.
    """
    login_payload = {
        "email": "rashford@phoenixlegends.gg",
        "password": "SecurePassword123!",
    }
    res = client.post("/api/auth/login", json=login_payload)
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"

    # Decode JWT and inspect claims
    payload = decode_access_token(data["access_token"])
    assert payload is not None
    assert "id" in payload
    assert payload["id"] == data["user"]["id"]
    assert "role" in payload
    assert payload["role"] == "player"


def test_login_with_whatsapp_returns_jwt_with_id_and_role(client):
    """
    Test 3b: POST /api/auth/login accepts WhatsApp number + password and returns
    JWT containing user's id and role.
    """
    login_payload = {
        "whatsapp": "+447700900077",
        "password": "SecurePassword123!",
    }
    res = client.post("/api/auth/login", json=login_payload)
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "rashford@phoenixlegends.gg"

    payload = decode_access_token(data["access_token"])
    assert payload is not None
    assert payload["id"] == data["user"]["id"]
    assert payload["role"] == "player"


def test_login_invalid_credentials(client):
    """Test login rejection on wrong password or unregistered identifier."""
    res_wrong_pass = client.post("/api/auth/login", json={
        "email": "rashford@phoenixlegends.gg",
        "password": "WrongPassword!",
    })
    assert res_wrong_pass.status_code == 401
    assert "Invalid credentials" in res_wrong_pass.json()["detail"]

    res_no_user = client.post("/api/auth/login", json={
        "whatsapp": "+999999999999",
        "password": "Password123!",
    })
    assert res_no_user.status_code == 401


# =============================================================================
# 4. require_admin Dependency & Middleware Tests
# =============================================================================

def test_require_admin_allows_admin_and_forbids_player(client, db):
    """
    Test 4: In dependencies file, require_admin decodes the JWT and raises a
    403 Forbidden exception if the user's role is not 'admin'.
    """
    # 1. Create an admin user
    admin = User(
        name="Chief Admin",
        username="chief_admin",
        email="chief@phoenixlegends.gg",
        whatsapp_number="+15554443333",
        game_id="ADMIN #001",
        hashed_password=hash_password("ChiefAdminPass123!"),
        role=UserRole.ADMIN,
        is_verified=True,
    )
    db.add(admin)
    db.commit()

    # Login as Admin
    admin_login = client.post("/api/auth/login", json={
        "email": "chief@phoenixlegends.gg",
        "password": "ChiefAdminPass123!",
    }).json()
    admin_token = admin_login["access_token"]

    # Login as Player
    player_login = client.post("/api/auth/login", json={
        "email": "rashford@phoenixlegends.gg",
        "password": "SecurePassword123!",
    }).json()
    player_token = player_login["access_token"]

    tournament_payload = {
        "title": "FC Pro Championship Series",
        "game_type": "FC",
        "format_type": "Knockout",
        "entry_fee": 10,
        "prize_pool": 3000.0,
        "start_date": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat(),
    }

    # A. Player token -> 403 Forbidden
    res_player = client.post(
        "/api/tournaments/",
        json=tournament_payload,
        headers={"Authorization": f"Bearer {player_token}"},
    )
    assert res_player.status_code == 403
    assert "Administrative privileges required" in res_player.json()["detail"]

    # B. Admin token -> 201 Created
    res_admin = client.post(
        "/api/tournaments/",
        json=tournament_payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_admin.status_code == 201
    assert res_admin.json()["title"] == "FC Pro Championship Series"

    # C. Missing token -> 401 Unauthorized
    res_unauth = client.post("/api/tournaments/", json=tournament_payload)
    assert res_unauth.status_code == 401

    # D. Invalid/tampered token -> 401 Unauthorized
    res_bad_token = client.post(
        "/api/tournaments/",
        json=tournament_payload,
        headers={"Authorization": "Bearer invalid.jwt.token"},
    )
    assert res_bad_token.status_code == 401
