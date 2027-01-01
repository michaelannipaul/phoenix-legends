"""
Automated Test Suite for PHOENIX LEGENDS Backend API.
======================================================
Tests:
  - Auth registration (Player & Admin)
  - Duplicate detection (username & email)
  - JWT Login & token validation
  - Role-Based Access Control (RBAC): Admin permissions
  - Tournament creation & querying with filters
  - Tournament player registration and idempotency
  - CORS headers for Next.js (http://localhost:3000)
"""

import os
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


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    """Ensure database schema is fresh for testing in isolated in-memory DB."""
    Base.metadata.create_all(bind=test_engine)
    app.dependency_overrides[get_db] = override_get_db
    yield
    Base.metadata.drop_all(bind=test_engine)
    app.dependency_overrides.pop(get_db, None)



@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_root_and_health(client):
    """Test health check and root endpoints."""
    res = client.get("/")
    assert res.status_code == 200
    assert res.json()["community"] == "PHOENIX LEGENDS"

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "healthy"}


def test_cors_preflight(client):
    """Test that CORS headers permit requests from Next.js on localhost:3000."""
    headers = {
        "Origin": "http://localhost:3000",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Authorization,Content-Type",
    }
    res = client.options("/api/tournaments/", headers=headers)
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_auth_registration_and_login(client):
    """Test player registration and JWT login."""
    # Register player
    reg_payload = {
        "username": "fc_striker",
        "email": "striker@phoenixlegends.gg",
        "password": "PlayerSecurePass123!",
        "game_id": "PSN: PhoenixStriker99",
        "role": "player",
    }
    reg_res = client.post("/api/auth/register", json=reg_payload)
    assert reg_res.status_code == 201
    user_data = reg_res.json()
    assert user_data["username"] == "fc_striker"
    assert user_data["role"] == "player"
    assert "password" not in user_data
    assert "hashed_password" not in user_data

    # Duplicate registration check
    dup_res = client.post("/api/auth/register", json=reg_payload)
    assert dup_res.status_code == 400
    assert "already in use" in dup_res.json()["detail"]

    # Mark player as OTP-verified in DB before login
    from app.models.user import User
    db_sess = TestingSessionLocal()
    u = db_sess.query(User).filter(User.email == "striker@phoenixlegends.gg").first()
    u.is_verified = True
    db_sess.commit()
    db_sess.close()

    # Login with JSON payload (Next.js format)
    login_payload = {
        "username_or_email": "fc_striker",
        "password": "PlayerSecurePass123!",
    }
    login_res = client.post("/api/auth/login", json=login_payload)
    assert login_res.status_code == 200
    login_data = login_res.json()
    assert "access_token" in login_data
    assert login_data["token_type"] == "bearer"
    assert login_data["user"]["username"] == "fc_striker"


def test_admin_rbac_and_tournament_creation(client):
    """Test role-based access control: Only Admin can create tournaments."""
    # 1. Register an Admin user (with Captcha)
    import re
    cap = client.get("/api/auth/captcha").json()
    cap_ans = "".join(re.findall(r">([A-Za-z0-9])</text>", cap["captcha_svg"]))
    admin_reg = {
        "name": "Super Admin",
        "username": "phoenix_admin",
        "email": "admin@phoenixlegends.gg",
        "password": "AdminSuperPass2026!",
        "game_id": "Steam: PhoenixBoss",
        "secret_role_code": "admin@phoenix_legends",
        "captcha_token": cap["captcha_token"],
        "captcha_answer": cap_ans,
    }
    reg_admin_res = client.post("/api/auth/signup", json=admin_reg)
    assert reg_admin_res.status_code == 201, reg_admin_res.text

    # Login as Admin
    admin_login = client.post(
        "/api/auth/login",
        json={"username_or_email": "phoenix_admin", "password": "AdminSuperPass2026!"},
    ).json()
    admin_token = admin_login["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Login as Player
    player_login = client.post(
        "/api/auth/login",
        json={"username_or_email": "fc_striker", "password": "PlayerSecurePass123!"},
    ).json()
    player_token = player_login["access_token"]
    player_headers = {"Authorization": f"Bearer {player_token}"}

    # Tournament Payload
    start_time = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
    tournament_payload = {
        "title": "Phoenix FC Champions Cup",
        "game_type": "FC",
        "entry_fee": 0,
        "prize_pool": 1000.0,
        "start_date": start_time,
    }

    # Attempt creation without token -> 401
    res_no_auth = client.post("/api/tournaments/", json=tournament_payload)
    assert res_no_auth.status_code == 401

    # Attempt creation with Player token -> 403 Forbidden
    res_player = client.post(
        "/api/tournaments/",
        json=tournament_payload,
        headers=player_headers,
    )
    assert res_player.status_code == 403
    assert "Administrative privileges required" in res_player.json()["detail"]

    # Creation with Admin token -> 201 Created
    res_admin = client.post(
        "/api/tournaments/",
        json=tournament_payload,
        headers=admin_headers,
    )
    assert res_admin.status_code == 201
    created_t = res_admin.json()
    assert created_t["title"] == "Phoenix FC Champions Cup"
    assert created_t["game_type"] == "FC"
    assert created_t["status"] == "UPCOMING"

    # Also create a PES tournament with entry fee
    pes_payload = {
        "title": "eFootball Masters League",
        "game_type": "PES",
        "entry_fee": 15,
        "prize_pool": 2500.0,
        "start_date": start_time,
    }
    res_pes = client.post(
        "/api/tournaments/",
        json=pes_payload,
        headers=admin_headers,
    )
    assert res_pes.status_code == 201
    assert res_pes.json()["game_type"] == "PES"


def test_tournament_query_and_filtering(client):
    """Test GET /api/tournaments/ with game_type and status filtering."""
    # Fetch all
    res_all = client.get("/api/tournaments/")
    assert res_all.status_code == 200
    all_t = res_all.json()
    assert len(all_t) >= 2

    # Filter by FC
    res_fc = client.get("/api/tournaments/?game_type=FC")
    assert res_fc.status_code == 200
    for t in res_fc.json():
        assert t["game_type"] == "FC"

    # Filter by PES
    res_pes = client.get("/api/tournaments/?game_type=PES")
    assert res_pes.status_code == 200
    for t in res_pes.json():
        assert t["game_type"] == "PES"

    # Filter by status
    res_status = client.get("/api/tournaments/?status=upcoming")
    assert res_status.status_code == 200
    for t in res_status.json():
        assert t["status"] == "UPCOMING"


def test_player_tournament_registration(client):
    """Test POST /api/tournaments/{id}/register, payment status, and duplicate prevention."""
    # Login player
    player_login = client.post(
        "/api/auth/login",
        json={"username_or_email": "fc_striker", "password": "PlayerSecurePass123!"},
    ).json()
    player_token = player_login["access_token"]
    player_headers = {"Authorization": f"Bearer {player_token}"}

    # Fetch tournament list to get IDs
    tournaments = client.get("/api/tournaments/").json()
    free_tournament = next(t for t in tournaments if t["entry_fee"] == 0)
    paid_tournament = next(t for t in tournaments if t["entry_fee"] > 0)

    # 1a. Test missing payload -> 400 Bad Request
    res_no_payload = client.post(
        f"/api/tournaments/{free_tournament['id']}/register",
        headers=player_headers,
    )
    assert res_no_payload.status_code == 400

    # 1b. Test missing confirmation checkbox -> 400 Bad Request
    res_unconfirmed = client.post(
        f"/api/tournaments/{free_tournament['id']}/register",
        headers=player_headers,
        json={
            "name": "Alex Striker",
            "game_id": "EA_Striker#99",
            "game_name": "PhoenixLegend",
            "is_available_to_play": False,
            "ovr_rating": 85,
        },
    )
    assert res_unconfirmed.status_code == 400
    assert "confirmation box" in res_unconfirmed.json()["detail"].lower()

    # 1c. Register for free tournament with complete entries
    valid_payload = {
        "name": "Alex Striker",
        "game_id": "EA_Striker#99",
        "game_name": "PhoenixBlade",
        "whatsapp_number": "+1234567890",
        "is_available_to_play": True,
        "ovr_rating": 85,
    }
    res_free = client.post(
        f"/api/tournaments/{free_tournament['id']}/register",
        headers=player_headers,
        json=valid_payload,
    )
    assert res_free.status_code == 201
    reg_free_data = res_free.json()
    assert reg_free_data["tournament_id"] == free_tournament["id"]
    assert reg_free_data["payment_status"] == "free"
    assert reg_free_data["player_name"] == "Alex Striker"
    assert reg_free_data["game_id"] == "EA_Striker#99"
    assert reg_free_data["game_name"] == "PhoenixBlade"
    assert reg_free_data["is_confirmed"] is True

    # 2. Duplicate registration attempt -> 400 Bad Request
    res_dup = client.post(
        f"/api/tournaments/{free_tournament['id']}/register",
        headers=player_headers,
        json=valid_payload,
    )
    assert res_dup.status_code == 400
    assert "already registered" in res_dup.json()["detail"]

    # 3. Trying to register for PES paid tournament without linking PES first -> 400
    res_unlinked = client.post(
        f"/api/tournaments/{paid_tournament['id']}/register",
        headers=player_headers,
        json=valid_payload,
    )
    assert res_unlinked.status_code == 400
    assert "link your" in res_unlinked.json()["detail"].lower()

    # Link PES profile, then register for paid tournament -> status 'pending'
    link_res = client.patch(
        "/api/auth/me/game-profiles",
        headers=player_headers,
        json={"game": "pes", "profile": {"game_id": "PES_STRIKER_99"}},
    )
    assert link_res.status_code == 200

    res_paid = client.post(
        f"/api/tournaments/{paid_tournament['id']}/register",
        headers=player_headers,
        json=valid_payload,
    )
    assert res_paid.status_code == 201
    assert res_paid.json()["payment_status"] == "pending"

    # 4. Check registered players count in GET /api/tournaments/
    updated_list = client.get("/api/tournaments/").json()
    t_updated = next(t for t in updated_list if t["id"] == free_tournament["id"])
    assert t_updated["registered_players_count"] == 1

    # 5. Test roster document endpoint (Admin-only JSON & CSV)
    assert client.get(f"/api/tournaments/{free_tournament['id']}/roster-document?format=json").status_code == 401
    assert client.get(
        f"/api/tournaments/{free_tournament['id']}/roster-document?format=json",
        headers=player_headers,
    ).status_code == 403

    admin_login = client.post(
        "/api/auth/login",
        json={"username_or_email": "phoenix_admin", "password": "AdminSuperPass2026!"},
    ).json()
    admin_headers = {"Authorization": f"Bearer {admin_login['access_token']}"}

    doc_res = client.get(
        f"/api/tournaments/{free_tournament['id']}/roster-document?format=json",
        headers=admin_headers,
    )
    assert doc_res.status_code == 200
    doc_data = doc_res.json()
    assert doc_data["tournament"]["id"] == free_tournament["id"]
    assert len(doc_data["competitors"]) == 1
    assert doc_data["competitors"][0]["player_name"] == "Alex Striker"
    assert doc_data["competitors"][0]["game_name"] == "PhoenixBlade"

    csv_res = client.get(
        f"/api/tournaments/{free_tournament['id']}/roster-document?format=csv",
        headers=admin_headers,
    )
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    assert "Alex Striker" in csv_res.text
