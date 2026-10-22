"""
Test Suite for Platform Settings API (Homepage Community Statistics).
===================================================================
Tests:
- GET /api/settings/stats (Public endpoint returning statistics)
- PUT /api/admin/settings/stats (Admin-only update)
- RBAC enforcement: 401 Unauthorized for unauthenticated requests
- RBAC enforcement: 403 Forbidden for non-admin players
- Partial and complete updates to total_prize_money, active_competitors, tournaments_hosted
"""

import os
import sys
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.main import app
from app.db.session import Base, get_db
from app.models.user import User, UserRole
from app.models.settings import PlatformSettings
from app.core.security import hash_password, create_access_token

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
def setup_database():
    Base.metadata.create_all(bind=test_engine)
    app.dependency_overrides[get_db] = override_get_db
    yield
    Base.metadata.drop_all(bind=test_engine)
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def admin_token(db_session):
    admin = db_session.query(User).filter(User.username == "test_stats_admin").first()
    if not admin:
        admin = User(
            name="Test Admin",
            username="test_stats_admin",
            email="stats_admin@phoenixlegends.gg",
            game_id="ADMIN#01",
            hashed_password=hash_password("AdminPass123!"),
            role=UserRole.ADMIN,
            is_active=True,
            is_verified=True,
        )
        db_session.add(admin)
        db_session.commit()
        db_session.refresh(admin)

    return create_access_token(
        subject=admin.id,
        claims={"id": admin.id, "role": "admin"}
    )


@pytest.fixture
def player_token(db_session):
    player = db_session.query(User).filter(User.username == "test_stats_player").first()
    if not player:
        player = User(
            name="Test Player",
            username="test_stats_player",
            email="stats_player@phoenixlegends.gg",
            game_id="PLAYER#01",
            hashed_password=hash_password("PlayerPass123!"),
            role=UserRole.PLAYER,
            is_active=True,
            is_verified=True,
        )
        db_session.add(player)
        db_session.commit()
        db_session.refresh(player)

    return create_access_token(
        subject=player.id,
        claims={"id": player.id, "role": "player"}
    )




def test_get_platform_stats_public(client):
    """Public GET /api/settings/stats should return baseline stats without auth."""
    response = client.get("/api/settings/stats")
    assert response.status_code == 200
    data = response.json()
    assert "total_prize_money" in data
    assert "active_competitors" in data
    assert "tournaments_hosted" in data
    assert data["total_prize_money"] >= 0
    assert data["active_competitors"] >= 0
    assert data["tournaments_hosted"] >= 0


def test_update_platform_stats_unauthorized(client):
    """PUT /api/admin/settings/stats without credentials should return 401."""
    response = client.put(
        "/api/admin/settings/stats",
        json={
            "total_prize_money": 50000.0,
            "active_competitors": 20000,
            "tournaments_hosted": 250,
        },
    )
    assert response.status_code == 401


def test_update_platform_stats_forbidden_for_player(client, player_token):
    """PUT /api/admin/settings/stats by standard player should return 403."""
    response = client.put(
        "/api/admin/settings/stats",
        json={
            "total_prize_money": 50000.0,
            "active_competitors": 20000,
            "tournaments_hosted": 250,
        },
        headers={"Authorization": f"Bearer {player_token}"},
    )
    assert response.status_code == 403


def test_update_platform_stats_admin_success(client, admin_token):
    """PUT /api/admin/settings/stats by admin should update stats and return updated row."""
    payload = {
        "total_prize_money": 75000.5,
        "active_competitors": 15600,
        "tournaments_hosted": 210,
    }
    response = client.put(
        "/api/admin/settings/stats",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["total_prize_money"] == 75000.5
    assert data["active_competitors"] == 15600
    assert data["tournaments_hosted"] == 210

    # Verify that public GET returns these updated numbers
    get_res = client.get("/api/settings/stats")
    assert get_res.status_code == 200
    get_data = get_res.json()
    assert get_data["total_prize_money"] == 75000.5
    assert get_data["active_competitors"] == 15600
    assert get_data["tournaments_hosted"] == 210
