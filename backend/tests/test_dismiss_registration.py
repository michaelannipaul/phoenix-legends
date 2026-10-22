"""
Tests for Admin Registration Dismissal Feature.
==============================================
Tests:
- DELETE /api/admin/tournaments/{tournament_id}/registrations/{user_id}
- DELETE /api/tournaments/admin/{tournament_id}/registrations/{user_id}
- Verification that non-admins cannot dismiss registrations.
- Verification that associated squad records are cleaned up upon dismissal.
"""

import os
import sys
import pytest

# Ensure backend root is on sys.path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi.testclient import TestClient
from datetime import datetime, timezone, timedelta
from app.main import app
from app.db.session import SessionLocal, Base, engine
from app.models.user import User, UserRole
from app.models.tournament import Tournament, GameType, TournamentFormat, TournamentStatus
from app.models.registration import Registration, PaymentStatus
from app.models.squad import TournamentSquad, SquadPlayer
from app.core.security import hash_password, create_access_token


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def test_dismiss_registration_admin_and_security(client, db_session):
    # 1. Create an admin user and a regular player
    admin = db_session.query(User).filter(User.email == "dismiss_admin@test.com").first()
    if not admin:
        admin = User(
            name="Dismiss Admin",
            email="dismiss_admin@test.com",
            username="dismiss_admin",
            game_id="ADMIN#0001",
            whatsapp_number="+10000000001",
            hashed_password=hash_password("AdminPass123!"),
            role=UserRole.ADMIN,
            is_active=True,
            is_verified=True,
        )
        db_session.add(admin)
        db_session.commit()
        db_session.refresh(admin)

    player = db_session.query(User).filter(User.email == "fake_player@test.com").first()
    if not player:
        player = User(
            name="Fake Player",
            email="fake_player@test.com",
            username="fake_player",
            game_id="FAKE#9999",
            whatsapp_number="+10000000002",
            hashed_password=hash_password("PlayerPass123!"),
            role=UserRole.PLAYER,
            is_active=True,
            is_verified=True,
        )
        db_session.add(player)
        db_session.commit()
        db_session.refresh(player)

    # 2. Create tournament
    tournament = Tournament(
        title="Dismissal Test Championship",
        game_type=GameType.FC,
        format_type=TournamentFormat.KNOCKOUT,
        entry_fee=0.0,
        prize_pool=500.0,
        start_date=datetime.now(timezone.utc) + timedelta(days=7),
        status=TournamentStatus.UPCOMING,
        requires_squad_registration=True,
    )
    db_session.add(tournament)
    db_session.commit()
    db_session.refresh(tournament)

    # 3. Create registration and squad
    reg = Registration(
        user_id=player.id,
        tournament_id=tournament.id,
        payment_status=PaymentStatus.FREE,
        player_name="Fake Competitor",
        game_id="FAKE#9999",
        game_name="FakeStriker",
        contact_number="+1234567890",
        is_confirmed=True,
    )
    db_session.add(reg)
    db_session.commit()

    squad = TournamentSquad(
        tournament_id=tournament.id,
        user_id=player.id,
        squad_name="Fake Squad",
    )
    db_session.add(squad)
    db_session.commit()
    db_session.refresh(squad)

    squad_player = SquadPlayer(
        squad_id=squad.id,
        player_name="Sub Player 1",
    )
    db_session.add(squad_player)
    db_session.commit()

    saved_squad_id = squad.id

    admin.role = UserRole.ADMIN
    admin.is_active = True
    admin.is_verified = True
    db_session.commit()
    db_session.refresh(admin)

    # Login to obtain real JWT tokens
    admin_login = client.post("/api/auth/login", json={
        "email": admin.email,
        "password": "AdminPass123!",
    }).json()
    admin_token = admin_login["access_token"]

    player_login = client.post("/api/auth/login", json={
        "email": player.email,
        "password": "PlayerPass123!",
    }).json()
    player_token = player_login["access_token"]

    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    player_headers = {"Authorization": f"Bearer {player_token}"}

    # 4. Non-admin player attempts to dismiss: Must be rejected with 403 Forbidden
    unauthorized_res = client.delete(
        f"/api/admin/tournaments/{tournament.id}/registrations/{player.id}",
        headers=player_headers,
    )
    assert unauthorized_res.status_code == 403

    # 5. Admin dismisses registration via primary route: /api/admin/tournaments/{t_id}/registrations/{u_id}
    dismiss_res = client.delete(
        f"/api/admin/tournaments/{tournament.id}/registrations/{player.id}",
        headers=admin_headers,
    )
    print("DISMISS STATUS:", dismiss_res.status_code, dismiss_res.json())
    assert dismiss_res.status_code == 200
    data = dismiss_res.json()
    assert "successfully dismissed" in data["message"].lower()
    assert data["tournament_id"] == tournament.id
    assert data["user_id"] == player.id

    # Verify registration and squad are purged from DB
    remaining_reg = db_session.query(Registration).filter(
        Registration.tournament_id == tournament.id,
        Registration.user_id == player.id,
    ).first()
    assert remaining_reg is None

    remaining_squad = db_session.query(TournamentSquad).filter(
        TournamentSquad.tournament_id == tournament.id,
        TournamentSquad.user_id == player.id,
    ).first()
    assert remaining_squad is None

    remaining_squad_players = db_session.query(SquadPlayer).filter(
        SquadPlayer.squad_id == saved_squad_id
    ).all()
    assert len(remaining_squad_players) == 0

    # 6. Attempting to dismiss again should return 404
    not_found_res = client.delete(
        f"/api/admin/tournaments/{tournament.id}/registrations/{player.id}",
        headers=admin_headers,
    )
    assert not_found_res.status_code == 404

    # 7. Non-existent tournament ID should return 404
    tourney_not_found = client.delete(
        f"/api/admin/tournaments/9999999/registrations/{player.id}",
        headers=admin_headers,
    )
    assert tourney_not_found.status_code == 404


def test_dismiss_registration_alias_route(client, db_session):
    admin = db_session.query(User).filter(User.email == "dismiss_admin@test.com").first()
    player = db_session.query(User).filter(User.email == "fake_player@test.com").first()

    tournament = Tournament(
        title="Alias Dismissal Test",
        game_type=GameType.PES,
        format_type=TournamentFormat.KNOCKOUT,
        entry_fee=0.0,
        prize_pool=250.0,
        start_date=datetime.now(timezone.utc) + timedelta(days=3),
        status=TournamentStatus.UPCOMING,
    )
    db_session.add(tournament)
    db_session.commit()
    db_session.refresh(tournament)

    reg = Registration(
        user_id=player.id,
        tournament_id=tournament.id,
        payment_status=PaymentStatus.FREE,
        player_name="Alias Competitor",
        game_id="PES#1111",
        game_name="PESPro",
        is_confirmed=True,
    )
    db_session.add(reg)
    db_session.commit()

    admin_login = client.post("/api/auth/login", json={
        "email": admin.email,
        "password": "AdminPass123!",
    }).json()
    admin_headers = {"Authorization": f"Bearer {admin_login['access_token']}"}

    # Test /api/tournaments/admin/{tournament_id}/registrations/{user_id}
    res = client.delete(
        f"/api/tournaments/admin/{tournament.id}/registrations/{player.id}",
        headers=admin_headers,
    )
    assert res.status_code == 200
    assert "successfully dismissed" in res.json()["message"].lower()
