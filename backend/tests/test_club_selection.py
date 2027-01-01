import re
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.db.session import Base, get_db
from app.models.user import User, UserRole
from app.core.security import hash_password, create_access_token

SQLALCHEMY_TEST_DATABASE_URL = "sqlite:///./test_club_selection.db"
engine = create_engine(
    SQLALCHEMY_TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def setup_test_db():
    app.dependency_overrides[get_db] = override_get_db
    if hasattr(app.state, "limiter") and hasattr(app.state.limiter, "_storage"):
        app.state.limiter._storage.reset()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    app.dependency_overrides.clear()


def _create_user_and_token(role: UserRole, suffix: str):
    db = TestingSessionLocal()
    u = User(
        name=f"User {suffix}",
        username=f"user_{suffix}",
        email=f"user_{suffix}@phoenixlegends.gg",
        whatsapp_number=f"+9190000000{suffix[-2:]}",
        game_id=f"GID_{suffix}",
        hashed_password=hash_password("Password123!"),
        role=role,
        is_verified=True,
        is_active=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    token = create_access_token(subject=u.id, claims={"id": u.id, "role": role.value})
    db.close()
    return {"Authorization": f"Bearer {token}"}


def test_fcfs_club_selection_and_custom_team_name():
    client = TestClient(app)
    admin_headers = _create_user_and_token(UserRole.ADMIN, "01")
    p1_headers = _create_user_and_token(UserRole.PLAYER, "02")
    p2_headers = _create_user_and_token(UserRole.PLAYER, "03")

    start_iso = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()

    # 1. Create tournament with shortlisted club_list
    t_res = client.post(
        "/api/tournaments/",
        headers=admin_headers,
        json={
            "title": "European Clubs Cup",
            "game_type": "PES",
            "format_type": "Knockout",
            "match_format": "individual",
            "team_size": 1,
            "entry_fee": 0,
            "prize_pool": 500,
            "start_date": start_iso,
            "registration_config": {
                "club_list": ["Real Madrid", "FC Barcelona"],
            },
        },
    )
    assert t_res.status_code == 201, t_res.text
    tid = t_res.json()["id"]

    # 2. Player 1 claims Real Madrid
    r1 = client.post(
        f"/api/tournaments/{tid}/register",
        headers=p1_headers,
        json={
            "name": "Player One",
            "game_id": "PES-111",
            "game_name": "P1_IGN",
            "ovr_rating": 3150,
            "is_available_to_play": True,
            "team_name": "Real Madrid",
        },
    )
    assert r1.status_code == 201, r1.text

    # 3. Check available-clubs endpoint
    avail = client.get(f"/api/tournaments/{tid}/available-clubs")
    assert avail.status_code == 200
    assert avail.json()["taken_clubs"] == ["Real Madrid"]
    assert avail.json()["available_clubs"] == ["FC Barcelona"]

    # 4. Player 2 tries to claim Real Madrid (case-insensitive) -> 409 Conflict
    r2_dup = client.post(
        f"/api/tournaments/{tid}/register",
        headers=p2_headers,
        json={
            "name": "Player Two",
            "game_id": "PES-222",
            "game_name": "P2_IGN",
            "ovr_rating": 3100,
            "is_available_to_play": True,
            "team_name": "real madrid",
        },
    )
    assert r2_dup.status_code == 409

    # 5. Player 2 claims FC Barcelona -> 201
    r2_ok = client.post(
        f"/api/tournaments/{tid}/register",
        headers=p2_headers,
        json={
            "name": "Player Two",
            "game_id": "PES-222",
            "game_name": "P2_IGN",
            "ovr_rating": 3100,
            "is_available_to_play": True,
            "team_name": "FC Barcelona",
        },
    )
    assert r2_ok.status_code == 201, r2_ok.text

    # 6. Tournament without club_list allows custom fancy esports name
    t2_res = client.post(
        "/api/tournaments/",
        headers=admin_headers,
        json={
            "title": "Open Custom Esports Cup",
            "game_type": "FC",
            "format_type": "Group Stage",
            "match_format": "individual",
            "team_size": 1,
            "entry_fee": 0,
            "prize_pool": 1000,
            "start_date": start_iso,
            "registration_config": {"club_list": []},
        },
    )
    assert t2_res.status_code == 201
    t2_id = t2_res.json()["id"]

    r_custom = client.post(
        f"/api/tournaments/{t2_id}/register",
        headers=p1_headers,
        json={
            "name": "Player One",
            "game_id": "FC-111",
            "game_name": "P1_FC",
            "ovr_rating": 108,
            "is_available_to_play": True,
            "team_name": "Phoenix Esports X",
        },
    )
    assert r_custom.status_code == 201, r_custom.text
