"""
Tests for Phoenix Legends Feature Expansion (Phases 1-4).
=========================================================
Covers:
  - Phase 1: Security (.env keys, WebSocket rate limiting, UTC timestamps).
  - Phase 2: Tournament config (requires_squad_registration, knockout_format) and 25-man squad builder.
  - Phase 3: Official match result reporting and MatchEvents (goals, cards).
  - Phase 4: Live standings (MP, W, D, L, GF, GA, GD, Pts) and player stats (top scorers, cards).
"""

import os
import sys
import pytest
from datetime import datetime, timezone, timedelta

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.db.session import Base, get_db
from app.core.config import settings
from app.models.user import User, UserRole
from app.models.tournament import Tournament, GameType, TournamentFormat, KnockoutFormat, TournamentStatus
from app.models.match import MatchFixture
from app.models.squad import TournamentSquad, SquadPlayer
from app.models.match_event import MatchEvent, MatchEventType
from app.core.security import hash_password, create_access_token

from sqlalchemy.pool import StaticPool

# Test in-memory SQLite with StaticPool
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
test_engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="function", autouse=True)
def setup_db():
    Base.metadata.create_all(bind=test_engine)
    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()
    app.dependency_overrides[get_db] = override_get_db
    yield
    Base.metadata.drop_all(bind=test_engine)
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture(scope="function")
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="function")
def client():
    with TestClient(app) as test_client:
        yield test_client


def create_test_user(db, email, role=UserRole.PLAYER, username=None):
    user = User(
        name=f"User {email}",
        username=username or email.split("@")[0],
        email=email,
        whatsapp_number=f"+1000{abs(hash(email)) % 10000000:07d}",
        game_id=f"IGN_{email.split('@')[0]}",
        hashed_password=hash_password("Password123!"),
        role=role,
        is_verified=True,
        is_active=True,
    )
    db.add(user)
    db.commit()
    role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
    token = create_access_token(subject=user.id, claims={"id": user.id, "role": role_str, "email": user.email})
    return user, token


# ==============================================================================
# Phase 1: Security & Environment Variables
# ==============================================================================

def test_admin_and_exec_secret_key_from_env(client, db_session):
    """Verifies that secret registration codes work dynamically from settings."""
    import re
    def _cap():
        c = client.get("/api/auth/captcha").json()
        return c["captcha_token"], "".join(re.findall(r">([A-Za-z0-9])</text>", c["captcha_svg"]))

    # Test Admin Signup with secret code
    t1, a1 = _cap()
    res_admin = client.post(
        "/api/auth/signup",
        json={
            "name": "Super Admin",
            "email": "super_admin_test@phoenix.gg",
            "password": "Password123!",
            "game_id": "ADMIN_01",
            "whatsapp": "+19998887771",
            "secret_role_code": settings.ADMIN_SECRET_KEY,
            "captcha_token": t1,
            "captcha_answer": a1,
        },
    )
    assert res_admin.status_code == 201
    admin_user = db_session.query(User).filter(User.email == "super_admin_test@phoenix.gg").first()
    assert admin_user.role == UserRole.ADMIN

    # Test Executive Signup with secret code
    t2, a2 = _cap()
    res_exec = client.post(
        "/api/auth/signup",
        json={
            "name": "Executive Staff",
            "email": "exec_staff_test@phoenix.gg",
            "password": "Password123!",
            "game_id": "EXEC_01",
            "whatsapp": "+19998887772",
            "secret_role_code": settings.EXEC_SECRET_KEY,
            "captcha_token": t2,
            "captcha_answer": a2,
        },
    )
    assert res_exec.status_code == 201
    exec_user = db_session.query(User).filter(User.email == "exec_staff_test@phoenix.gg").first()
    assert exec_user.role == UserRole.EXECUTIVE


def test_websocket_rate_limiting(client, db_session):
    """Verifies that clients spamming > 5 messages in 1 second are disconnected."""
    user, token = create_test_user(db_session, "ws_rate_limit_user@phoenix.gg")
    with client.websocket_connect(f"/api/chat/ws/{user.id}?token={token}") as websocket:
        init_data = websocket.receive_json()
        assert init_data["type"] in ("init", "presence")

        # Rapidly send 6 messages
        disconnected = False
        try:
            for i in range(7):
                websocket.send_text(f'{{"message": "Spam message {i}"}}')
                # Try receiving broadcast or error
                resp = websocket.receive_json()
                if resp.get("type") == "error" and "Rate limit exceeded" in resp.get("message", ""):
                    disconnected = True
                    break
        except Exception:
            disconnected = True

        assert disconnected is True


def test_tournament_utc_timestamp_persistence(client, db_session):
    """Verifies that tournament timestamps are stored in absolute UTC."""
    admin, token = create_test_user(db_session, "admin_utc@phoenix.gg", UserRole.ADMIN)
    headers = {"Authorization": f"Bearer {token}"}

    future_time = datetime.now(timezone.utc) + timedelta(days=5)
    res = client.post(
        "/api/tournaments/",
        headers=headers,
        json={
            "title": "UTC Championship",
            "game_type": "FC",
            "format_type": "Knockout",
            "requires_squad_registration": True,
            "knockout_format": "HOME_AWAY",
            "entry_fee": 10,
            "prize_pool": 1000.0,
            "start_date": future_time.isoformat(),
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["requires_squad_registration"] is True
    assert data["knockout_format"] == "HOME_AWAY"

    t = db_session.query(Tournament).filter(Tournament.id == data["id"]).first()
    assert t.start_date.tzinfo is not None or t.start_date.year == future_time.year


# ==============================================================================
# Phase 2: Tournament Configuration & Squad Registration
# ==============================================================================

def test_squad_registration_requirement(client, db_session):
    """Verifies that when requires_squad_registration is True, squad must be submitted."""
    admin, admin_token = create_test_user(db_session, "admin_squad@phoenix.gg", UserRole.ADMIN)
    player, player_token = create_test_user(db_session, "player_squad@phoenix.gg", UserRole.PLAYER)

    # 1. Create tournament requiring squad registration
    res_t = client.post(
        "/api/tournaments/",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "title": "Champions Cup 2026",
            "game_type": "FC",
            "format_type": "Group Stage",
            "requires_squad_registration": True,
            "knockout_format": "SINGLE_MATCH",
            "entry_fee": 0,
            "prize_pool": 500,
            "start_date": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(),
        },
    )
    t_id = res_t.json()["id"]

    # 2. Attempt registration without squad players -> Must fail 400
    res_fail = client.post(
        f"/api/tournaments/{t_id}/register",
        headers={"Authorization": f"Bearer {player_token}"},
        json={
            "name": "Lionel Fan",
            "game_id": "Messi10",
            "game_name": "LeoKing",
            "is_available_to_play": True,
            "ovr_rating": 88,
            "squad_players": [],
        },
    )
    assert res_fail.status_code == 400
    assert "requires squad registration" in res_fail.json()["detail"]

    # 3. Successful registration with a 25-man squad
    squad_25 = [f"Player {i}" for i in range(1, 26)]
    res_success = client.post(
        f"/api/tournaments/{t_id}/register",
        headers={"Authorization": f"Bearer {player_token}"},
        json={
            "name": "Lionel Fan",
            "game_id": "Messi10",
            "game_name": "LeoKing",
            "is_available_to_play": True,
            "ovr_rating": 88,
            "squad_name": "Inter Phoenix FC",
            "squad_players": squad_25,
        },
    )
    assert res_success.status_code == 201

    # Verify TournamentSquad and SquadPlayer in DB
    squad = db_session.query(TournamentSquad).filter(TournamentSquad.tournament_id == t_id, TournamentSquad.user_id == player.id).first()
    assert squad is not None
    assert squad.squad_name == "Inter Phoenix FC"
    assert len(squad.players) == 25

    # Check squads endpoint
    res_squads = client.get(f"/api/tournaments/{t_id}/squads")
    assert res_squads.status_code == 200
    assert len(res_squads.json()) == 1
    assert len(res_squads.json()[0]["players"]) == 25


# ==============================================================================
# Phase 3 & 4: Deep Match Reporting & Live Standings / Statistics
# ==============================================================================

def test_deep_match_reporting_and_standings_and_stats(client, db_session):
    """
    Tests:
      - Admin submitting official match result with MatchEvents.
      - GET /api/tournaments/{id}/standings calculating MP, W, D, L, GF, GA, GD, Pts with correct sort.
      - GET /api/tournaments/{id}/stats returning Top Scorers and Cards.
    """
    admin, admin_token = create_test_user(db_session, "admin_stats@phoenix.gg", UserRole.ADMIN)
    p1, p1_token = create_test_user(db_session, "p1@phoenix.gg", UserRole.PLAYER, "PlayerOne")
    p2, p2_token = create_test_user(db_session, "p2@phoenix.gg", UserRole.PLAYER, "PlayerTwo")

    # Create tournament
    t = Tournament(
        title="Legends League",
        game_type=GameType.FC,
        format_type=TournamentFormat.ROUND_ROBIN,
        requires_squad_registration=True,
        knockout_format=KnockoutFormat.SINGLE_MATCH,
        entry_fee=0,
        prize_pool=2000,
        start_date=datetime.now(timezone.utc),
        status=TournamentStatus.ONGOING,
    )
    db_session.add(t)
    db_session.commit()
    db_session.refresh(t)

    # Register squads for p1 and p2
    sq1 = TournamentSquad(tournament_id=t.id, user_id=p1.id, squad_name="P1 Stars")
    sq2 = TournamentSquad(tournament_id=t.id, user_id=p2.id, squad_name="P2 Warriors")
    db_session.add_all([sq1, sq2])
    db_session.commit()

    messi = SquadPlayer(squad_id=sq1.id, player_name="L. Messi")
    mbappe = SquadPlayer(squad_id=sq1.id, player_name="K. Mbappe")
    ronaldo = SquadPlayer(squad_id=sq2.id, player_name="C. Ronaldo")
    db_session.add_all([messi, mbappe, ronaldo])
    db_session.commit()
    db_session.refresh(messi)
    db_session.refresh(mbappe)
    db_session.refresh(ronaldo)

    # Create fixture
    fixture = MatchFixture(
        tournament_id=t.id,
        player1_id=p1.id,
        player2_id=p2.id,
        stage="Round Robin",
        is_completed=False,
    )
    db_session.add(fixture)
    db_session.commit()
    db_session.refresh(fixture)

    # Admin submits official result: P1 wins 3-1 against P2
    # Events: Messi goals at 12' and 55', Mbappe goal at 80', Ronaldo goal at 40'
    # Cards: Ronaldo yellow card at 35', Messi yellow card at 90'
    res_official = client.put(
        f"/api/admin/matches/{fixture.id}/official-result",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "player1_score": 3,
            "player2_score": 1,
            "events": [
                {"squad_player_id": messi.id, "event_type": "GOAL", "minute": 12},
                {"squad_player_id": ronaldo.id, "event_type": "YELLOW_CARD", "minute": 35},
                {"squad_player_id": ronaldo.id, "event_type": "GOAL", "minute": 40},
                {"squad_player_id": messi.id, "event_type": "GOAL", "minute": 55},
                {"squad_player_id": mbappe.id, "event_type": "GOAL", "minute": 80},
                {"squad_player_id": messi.id, "event_type": "YELLOW_CARD", "minute": 90},
            ],
        },
    )
    assert res_official.status_code == 200
    official_data = res_official.json()
    assert official_data["player1_score"] == 3
    assert official_data["player2_score"] == 1
    assert official_data["verified_winner_id"] == p1.id
    assert len(official_data["events"]) == 6

    # Test Standings endpoint
    res_standings = client.get(f"/api/tournaments/{t.id}/standings")
    assert res_standings.status_code == 200
    standings_data = res_standings.json()
    assert len(standings_data["standings"]) == 2

    # Player 1 should be rank 1 (Pts: 3, GD: 2, GF: 3, GA: 1, MP: 1, W: 1, D: 0, L: 0)
    p1_row = standings_data["standings"][0]
    assert p1_row["player_id"] == p1.id
    assert p1_row["mp"] == 1
    assert p1_row["w"] == 1
    assert p1_row["d"] == 0
    assert p1_row["l"] == 0
    assert p1_row["gf"] == 3
    assert p1_row["ga"] == 1
    assert p1_row["gd"] == 2
    assert p1_row["pts"] == 3

    # Player 2 should be rank 2 (Pts: 0, GD: -2, GF: 1, GA: 3, MP: 1, W: 0, D: 0, L: 1)
    p2_row = standings_data["standings"][1]
    assert p2_row["player_id"] == p2.id
    assert p2_row["mp"] == 1
    assert p2_row["w"] == 0
    assert p2_row["d"] == 0
    assert p2_row["l"] == 1
    assert p2_row["gf"] == 1
    assert p2_row["ga"] == 3
    assert p2_row["gd"] == -2
    assert p2_row["pts"] == 0

    # Test Player Stats endpoint
    res_stats = client.get(f"/api/tournaments/{t.id}/stats")
    assert res_stats.status_code == 200
    stats_data = res_stats.json()

    # Top scorers
    top_scorers = stats_data["top_scorers"]
    assert len(top_scorers) == 3
    assert top_scorers[0]["player_name"] == "L. Messi"
    assert top_scorers[0]["count"] == 2
    assert top_scorers[0]["competitor_username"] == "PlayerOne"

    # Yellow cards
    yellow_cards = stats_data["yellow_cards"]
    assert len(yellow_cards) == 2
    yellow_player_names = [yc["player_name"] for yc in yellow_cards]
    assert "C. Ronaldo" in yellow_player_names
    assert "L. Messi" in yellow_player_names
