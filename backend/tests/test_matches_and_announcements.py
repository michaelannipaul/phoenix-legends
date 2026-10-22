"""
Tests for Match Fixtures, Score Updates, Standings, and Announcements.
=======================================================================
"""

import os
import sys
import pytest
from datetime import datetime, timezone, timedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi.testclient import TestClient
from app.main import app
from app.db.session import Base, get_db
from app.models.user import User, UserRole
from app.models.tournament import Tournament, GameType, TournamentFormat, TournamentStatus
from app.models.registration import Registration, PaymentStatus
from app.models.match import MatchFixture
from app.models.announcement import Announcement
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
def setup_test_db():
    Base.metadata.create_all(bind=test_engine)
    app.dependency_overrides[get_db] = override_get_db
    yield
    app.dependency_overrides.pop(get_db, None)
    Base.metadata.drop_all(bind=test_engine)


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


@pytest.fixture(autouse=True)
def clean_db(db):
    yield
    db.query(MatchFixture).delete()
    db.query(Announcement).delete()
    db.query(Registration).delete()
    db.query(Tournament).delete()
    db.query(User).delete()
    db.commit()


@pytest.fixture
def test_setup(db):
    # Create Admin
    admin = User(
        name="Head Admin",
        username="head_admin",
        email="admin@phoenixlegends.gg",
        whatsapp_number="+15550001111",
        game_id="PSN: AdminGamer",
        hashed_password=hash_password("AdminPass123!"),
        role=UserRole.ADMIN,
        is_verified=True,
        is_active=True,
    )
    # Create Players
    p1 = User(
        name="Player One",
        username="player_one",
        email="p1@phoenixlegends.gg",
        whatsapp_number="+15550002222",
        game_id="PSN: StrikerOne",
        hashed_password=hash_password("PlayerPass123!"),
        role=UserRole.PLAYER,
        is_verified=True,
        is_active=True,
    )
    p2 = User(
        name="Player Two",
        username="player_two",
        email="p2@phoenixlegends.gg",
        whatsapp_number="+15550003333",
        game_id="PSN: StrikerTwo",
        hashed_password=hash_password("PlayerPass123!"),
        role=UserRole.PLAYER,
        is_verified=True,
        is_active=True,
    )
    p3 = User(
        name="Player Three",
        username="player_three",
        email="p3@phoenixlegends.gg",
        whatsapp_number="+15550004444",
        game_id="PSN: StrikerThree",
        hashed_password=hash_password("PlayerPass123!"),
        role=UserRole.PLAYER,
        is_verified=True,
        is_active=True,
    )
    db.add_all([admin, p1, p2, p3])
    db.commit()

    # Create Group Stage Tournament
    tournament = Tournament(
        title="Phoenix Apex Cup",
        game_type=GameType.FC,
        format_type=TournamentFormat.GROUP_STAGE,
        entry_fee=0,
        prize_pool=500.0,
        start_date=datetime.now(timezone.utc) + timedelta(days=2),
        status=TournamentStatus.UPCOMING,
    )
    db.add(tournament)
    db.commit()

    # Register players
    r1 = Registration(user_id=p1.id, tournament_id=tournament.id, payment_status=PaymentStatus.FREE)
    r2 = Registration(user_id=p2.id, tournament_id=tournament.id, payment_status=PaymentStatus.FREE)
    r3 = Registration(user_id=p3.id, tournament_id=tournament.id, payment_status=PaymentStatus.FREE)
    db.add_all([r1, r2, r3])
    db.commit()

    admin_token = create_access_token(
        subject=admin.id,
        claims={"id": admin.id, "role": "admin", "username": admin.username},
    )
    player_token = create_access_token(
        subject=p1.id,
        claims={"id": p1.id, "role": "player", "username": p1.username},
    )

    return {
        "admin_id": admin.id,
        "p1_id": p1.id,
        "p2_id": p2.id,
        "p3_id": p3.id,
        "tournament_id": tournament.id,
        "admin_token": admin_token,
        "player_token": player_token,
    }


def test_announcements_creation_and_listing(client: TestClient, test_setup):
    data = test_setup
    admin_headers = {"Authorization": f"Bearer {data['admin_token']}"}
    player_headers = {"Authorization": f"Bearer {data['player_token']}"}

    # 1. Non-admin forbidden from creating announcement (403)
    resp = client.post(
        "/api/announcements/",
        headers=player_headers,
        json={"message": "Player trying to post"},
    )
    assert resp.status_code == 403

    # 2. Admin creates global announcement
    resp = client.post(
        "/api/announcements/",
        headers=admin_headers,
        json={"message": "Global Championship starts Saturday! Check in on Discord."},
    )
    assert resp.status_code == 201
    announcement_id = resp.json()["id"]
    assert resp.json()["admin_id"] == data["admin_id"]

    # 3. Public list announcements (spectator mode)
    resp = client.get("/api/announcements/")
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) >= 1
    assert any(a["id"] == announcement_id for a in items)


def test_fixture_generation_score_update_and_standings(client: TestClient, test_setup):
    data = test_setup
    admin_headers = {"Authorization": f"Bearer {data['admin_token']}"}
    tournament_id = data["tournament_id"]

    # 1. Admin generates fixtures automatically
    resp = client.post(
        f"/api/tournaments/{tournament_id}/fixtures/generate",
        headers=admin_headers,
    )
    assert resp.status_code == 201
    fixtures = resp.json()
    assert len(fixtures) >= 1
    fixture_id = fixtures[0]["id"]

    # 2. Spectator gets fixtures
    resp = client.get(f"/api/tournaments/{tournament_id}/fixtures")
    assert resp.status_code == 200
    assert len(resp.json()) == len(fixtures)

    # 3. Admin updates live match score
    resp = client.put(
        f"/api/matches/{fixture_id}",
        headers=admin_headers,
        json={"player1_score": 3, "player2_score": 1, "is_completed": True},
    )
    assert resp.status_code == 200
    updated = resp.json()
    assert updated["player1_score"] == 3
    assert updated["player2_score"] == 1
    assert updated["is_completed"] is True
    assert updated["verified_winner_id"] == updated["player1_id"]

    # 4. Spectator gets standings table
    resp = client.get(f"/api/tournaments/{tournament_id}/standings")
    assert resp.status_code == 200
    standings_data = resp.json()
    assert "standings" in standings_data
    assert "groups" in standings_data
    winner_row = next(r for r in standings_data["standings"] if r["player_id"] == updated["player1_id"])
    assert winner_row["points"] == 3
    assert winner_row["won"] == 1
    assert winner_row["goals_for"] == 3
    assert winner_row["goals_against"] == 1
    assert winner_row["goal_difference"] == 2
