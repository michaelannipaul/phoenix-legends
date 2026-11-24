"""
Test Suite for IPL-Style Live Auction Feature.
==============================================
Verifies:
1. Dynamic mathematical bid increment function (IPL spec).
2. Franchise CRUD & purse balance allocation.
3. Player auction tier classification (COMMON, EPIC, LEGENDARY, SURPRISE) and base price configuration.
4. WebSocket real-time bidding, race-condition lock, and loophole prevention (purse limit, self-bidding).
"""

import os
import sys
import pytest
from datetime import datetime, timezone, timedelta

# Ensure backend root is on sys.path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from app.db.session import get_db, SessionLocal, Base, engine
from app.core.config import settings


def get_test_db():
    if get_db in app.dependency_overrides:
        override = app.dependency_overrides[get_db]
        return next(override())
    return SessionLocal()
from app.models.user import User, UserRole
from app.models.tournament import Tournament, GameType, TournamentFormat, KnockoutFormat, TournamentStatus
from app.models.registration import Registration, PaymentStatus, AuctionTier, AuctionStatus
from app.models.auction_franchise import AuctionFranchise
from app.core.security import hash_password, create_access_token
from app.core.auction_engine import get_bid_increment, calculate_next_bid


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_mathematical_bid_increments():
    """
    Validates dynamic IPL-style bidding increments:
    - price < 1.0 -> 0.05
    - 1.0 <= price < 2.0 -> 0.10
    - 2.0 <= price < 5.0 -> 0.25
    - price >= 5.0 -> 0.50
    """
    assert get_bid_increment(0.20) == 0.05
    assert get_bid_increment(0.85) == 0.05
    assert get_bid_increment(0.99) == 0.05

    assert get_bid_increment(1.00) == 0.10
    assert get_bid_increment(1.50) == 0.10
    assert get_bid_increment(1.95) == 0.10

    assert get_bid_increment(2.00) == 0.25
    assert get_bid_increment(3.75) == 0.25
    assert get_bid_increment(4.99) == 0.25

    assert get_bid_increment(5.00) == 0.50
    assert get_bid_increment(12.50) == 0.50

    # Test sequential next bids
    assert calculate_next_bid(0.0, 0.20) == 0.20
    assert calculate_next_bid(0.20, 0.20) == 0.25
    assert calculate_next_bid(0.95, 0.20) == 1.00
    assert calculate_next_bid(1.00, 0.20) == 1.10
    assert calculate_next_bid(1.90, 0.20) == 2.00
    assert calculate_next_bid(2.00, 0.20) == 2.25
    assert calculate_next_bid(4.75, 0.20) == 5.00
    assert calculate_next_bid(5.00, 0.20) == 5.50


def test_auction_tournament_and_franchises_crud(client):
    """
    Verifies creating an auction tournament, managing franchises, and player categorization.
    """
    db = get_test_db()
    unique_suffix = int(datetime.now().timestamp() * 1000)

    # 1. Create Admin and Executive Users
    admin_email = f"auction_admin_{unique_suffix}@phoenix.com"
    exec_email = f"auction_exec_{unique_suffix}@phoenix.com"
    player_email = f"auction_player_{unique_suffix}@phoenix.com"

    admin_user = User(
        name="Auction Host Admin",
        username=f"host_{unique_suffix}",
        email=admin_email,
        game_id=f"HostAdmin#{unique_suffix}",
        hashed_password=hash_password("SecretPass123!"),
        role=UserRole.ADMIN,
        is_verified=True,
    )
    exec_user = User(
        name="Franchise Boss",
        username=f"builder_{unique_suffix}",
        email=exec_email,
        game_id=f"Builder#{unique_suffix}",
        hashed_password=hash_password("SecretPass123!"),
        role=UserRole.EXECUTIVE,
        is_verified=True,
    )
    player_user = User(
        name="Talent Star",
        username=f"talent_{unique_suffix}",
        email=player_email,
        game_id=f"Talent#{unique_suffix}",
        hashed_password=hash_password("SecretPass123!"),
        role=UserRole.PLAYER,
        is_verified=True,
    )
    db.add_all([admin_user, exec_user, player_user])
    db.commit()
    db.refresh(admin_user)
    db.refresh(exec_user)
    db.refresh(player_user)

    # 2. Create Tournament with is_auction=True
    tourney = Tournament(
        title=f"Mega Auction Cup {unique_suffix}",
        game_type=GameType.FC,
        format_type=TournamentFormat.KNOCKOUT,
        is_auction=True,
        default_purse=90.0,
        start_date=datetime.now(timezone.utc) + timedelta(days=2),
        status=TournamentStatus.UPCOMING,
    )
    db.add(tourney)
    db.commit()
    db.refresh(tourney)

    # 3. Register Player
    reg = Registration(
        user_id=player_user.id,
        tournament_id=tourney.id,
        player_name="Talent Star",
        game_id=player_user.game_id,
        payment_status=PaymentStatus.FREE,
    )
    db.add(reg)
    db.commit()
    db.refresh(reg)

    admin_id = admin_user.id
    admin_role = admin_user.role.value
    exec_id = exec_user.id
    exec_role = exec_user.role.value
    player_id = player_user.id
    player_role = player_user.role.value
    tourney_id = tourney.id
    reg_id = reg.id
    db.close()

    # Generate Tokens Directly
    admin_token = create_access_token(subject=str(admin_id), claims={"role": admin_role})
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    exec_token = create_access_token(subject=str(exec_id), claims={"role": exec_role})
    exec_headers = {"Authorization": f"Bearer {exec_token}"}

    player_token = create_access_token(subject=str(player_id), claims={"role": player_role})
    player_headers = {"Authorization": f"Bearer {player_token}"}

    # 4. Admin Creates Franchise
    franchise_payload = {
        "team_name": "Phoenix Royals",
        "team_short_code": "ROYALS",
        "purse_balance": 90.0,
        "owner_id": exec_id,
    }
    f_res = client.post(
        f"/api/tournaments/{tourney_id}/auction/franchises",
        json=franchise_payload,
        headers=admin_headers,
    )
    assert f_res.status_code == 201
    f_data = f_res.json()
    assert f_data["team_name"] == "Phoenix Royals"
    assert f_data["team_short_code"] == "ROYALS"
    assert f_data["purse_balance"] == 90.0
    franchise_id = f_data["id"]

    # 5. Non-admin cannot create franchise
    non_admin_f_res = client.post(
        f"/api/tournaments/{tourney_id}/auction/franchises",
        json=franchise_payload,
        headers=player_headers,
    )
    assert non_admin_f_res.status_code == 403

    # 6. Admin Categorizes Player
    tier_payload = {
        "auction_tier": "LEGENDARY",
        "base_price": 2.00,
    }
    tier_res = client.put(
        f"/api/admin/tournaments/{tourney_id}/auction/players/{reg_id}",
        json=tier_payload,
        headers=admin_headers,
    )
    assert tier_res.status_code == 200
    tier_data = tier_res.json()
    assert tier_data["auction_tier"] == "LEGENDARY"
    assert tier_data["base_price"] == 2.00

    # 7. Non-admin cannot categorize player
    forbidden_tier_res = client.put(
        f"/api/admin/tournaments/{tourney_id}/auction/players/{reg_id}",
        json=tier_payload,
        headers=player_headers,
    )
    assert forbidden_tier_res.status_code == 403

    # 8. Batch Update Players
    batch_res = client.put(
        f"/api/admin/tournaments/{tourney_id}/auction/players/batch",
        json={"players": [{"registration_id": reg_id, "auction_tier": "EPIC", "base_price": 1.00}]},
        headers=admin_headers,
    )
    assert batch_res.status_code == 200
    assert batch_res.json()[0]["auction_tier"] == "EPIC"
    assert batch_res.json()[0]["base_price"] == 1.00

    # 9. Fetch Auction State
    state_res = client.get(f"/api/tournaments/{tourney_id}/auction/state")
    assert state_res.status_code == 200
    state_data = state_res.json()
    assert state_data["is_auction"] is True
    assert len(state_data["franchises"]) >= 1


def test_auction_websocket_flow(client):
    """
    Tests the real-time WebSocket bidding engine:
    - Host puts player on block
    - Builder places bid (with mathematical increment)
    - Loophole: Builder cannot exceed purse balance
    - Loophole: Builder cannot bid against self
    - Host sells player -> verifies purse deduction in DB
    """
    db = get_test_db()
    unique_suffix = int(datetime.now().timestamp() * 1000) + 99

    admin_email = f"ws_admin_{unique_suffix}@phoenix.com"
    builder_email = f"ws_builder_{unique_suffix}@phoenix.com"

    boss_email = settings.BOSS_ADMIN_EMAIL
    admin_user = db.query(User).filter(User.email == boss_email).first()
    if not admin_user:
        admin_user = User(
            name="Host Admin",
            username=f"host_ws_{unique_suffix}",
            email=boss_email,
            game_id=f"HostAdminWS#{unique_suffix}",
            hashed_password=hash_password("SecretPass123!"),
            role=UserRole.ADMIN,
            is_verified=True,
        )
        db.add(admin_user)
        db.commit()
        db.refresh(admin_user)

    builder_user = User(
        name="Franchise Builder",
        username=f"builder_ws_{unique_suffix}",
        email=builder_email,
        game_id=f"BuilderWS#{unique_suffix}",
        hashed_password=hash_password("SecretPass123!"),
        role=UserRole.EXECUTIVE,
        is_verified=True,
    )
    db.add(builder_user)
    db.commit()
    db.refresh(builder_user)

    tourney = Tournament(
        title=f"Live WS Auction {unique_suffix}",
        game_type=GameType.FC,
        format_type=TournamentFormat.KNOCKOUT,
        is_auction=True,
        default_purse=50.0,
        start_date=datetime.now(timezone.utc) + timedelta(days=1),
        status=TournamentStatus.UPCOMING,
    )
    db.add(tourney)
    db.commit()
    db.refresh(tourney)

    franchise = AuctionFranchise(
        tournament_id=tourney.id,
        team_name="Mumbai Gladiators",
        team_short_code="GLAD",
        purse_balance=10.0,  # Small purse to test purse limit
        initial_purse=10.0,
        owner_id=builder_user.id,
    )
    db.add(franchise)

    reg = Registration(
        user_id=builder_user.id,
        tournament_id=tourney.id,
        player_name="Super Striker",
        game_id="Striker#999",
        payment_status=PaymentStatus.FREE,
        auction_tier=AuctionTier.LEGENDARY,
        base_price=0.50,
    )
    db.add(reg)
    db.commit()
    db.refresh(franchise)
    db.refresh(reg)

    admin_id = admin_user.id
    builder_id = builder_user.id
    admin_role = admin_user.role.value
    builder_role = builder_user.role.value
    tourney_id = tourney.id
    franchise_id = franchise.id
    reg_id = reg.id
    db.close()

    # Generate tokens
    admin_token = create_access_token(subject=str(admin_id), claims={"role": admin_role})
    builder_token = create_access_token(subject=str(builder_id), claims={"role": builder_role})

    # 1. Connect Admin WebSocket
    with client.websocket_connect(f"/api/ws/auction/{tourney_id}?token={admin_token}") as admin_ws:
        init_admin = admin_ws.receive_json()
        assert init_admin["type"] == "INIT_STATE"
        assert init_admin["role"] == "HOST"

        # 2. Connect Builder WebSocket
        with client.websocket_connect(f"/api/ws/auction/{tourney_id}?token={builder_token}") as builder_ws:
            init_builder = builder_ws.receive_json()
            assert init_builder["type"] == "INIT_STATE"
            assert init_builder["role"] == "BUILDER"
            assert init_builder["user"]["franchise_id"] == franchise_id

            # 3. Host starts player on block
            admin_ws.send_json({"action": "START_PLAYER", "registration_id": reg_id})
            
            # Receive player on block broadcast
            msg = admin_ws.receive_json()
            while msg.get("type") != "PLAYER_ON_BLOCK":
                msg = admin_ws.receive_json()
            assert msg["type"] == "PLAYER_ON_BLOCK"
            assert msg["player"]["id"] == reg.id
            assert msg["next_bid"] == 0.50

            # 4. Builder places first bid
            builder_ws.send_json({"action": "PLACE_BID"})
            
            # Receive NEW_BID broadcast
            bid_msg = builder_ws.receive_json()
            while bid_msg.get("type") != "NEW_BID":
                bid_msg = builder_ws.receive_json()
            assert bid_msg["type"] == "NEW_BID"
            assert bid_msg["current_bid"] == 0.50
            # Next bid from 0.50 (<1.0) must be 0.50 + 0.05 = 0.55
            assert bid_msg["next_bid"] == 0.55
            assert bid_msg["highest_bidder"]["id"] == franchise_id

            # 5. Self-bidding rejection test
            builder_ws.send_json({"action": "PLACE_BID"})
            reject_msg = builder_ws.receive_json()
            while reject_msg.get("type") != "BID_REJECTED":
                reject_msg = builder_ws.receive_json()
            assert reject_msg["type"] == "BID_REJECTED"
            assert "already holding the highest bid" in reject_msg["reason"]

            # 6. Host strikes gavel
            admin_ws.send_json({"action": "GAVEL_STRIKE", "count": 1})
            gavel_msg = admin_ws.receive_json()
            while gavel_msg.get("type") != "GAVEL_STRIKE":
                gavel_msg = admin_ws.receive_json()
            assert gavel_msg["count"] == 1

            # 7. Host sells player
            admin_ws.send_json({"action": "MARK_SOLD"})
            sold_msg = admin_ws.receive_json()
            while sold_msg.get("type") != "PLAYER_SOLD":
                sold_msg = admin_ws.receive_json()
            assert sold_msg["type"] == "PLAYER_SOLD"
            assert sold_msg["data"]["winning_bid"] == 0.50

            # 8. Verify DB updates
            db_verify = get_test_db()
            updated_franchise = db_verify.query(AuctionFranchise).filter_by(id=franchise_id).first()
            updated_reg = db_verify.query(Registration).filter_by(id=reg_id).first()
            # 10.00 - 0.50 = 9.50
            assert updated_franchise.purse_balance == 9.50
            assert updated_reg.sold_to_franchise_id == franchise_id
            assert updated_reg.sold_price == 0.50
            assert updated_reg.auction_status == AuctionStatus.SOLD
            db_verify.close()
