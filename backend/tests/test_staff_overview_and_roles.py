"""
Comprehensive Test Suite for Boss Admin Staff Overview, Role Management,
Live DB Auth Verification, and Demoted Executive Auction Protections:
- GET /api/admin/staff-overview
- PATCH /api/admin/users/{user_id}/role
- GET /api/admin/users
- GET /api/admin/users/search
- Live DB Role update verification with cached JWT
- /api/auth/me, /api/users/me, /api/me live role reflection
- Executive demotion preserving franchise.owner_id + is_captain_demoted flag
- Captain assignments API revoking assignment for demoted user
- WebSocket bidding rejection for demoted executive
"""

import os
import sys

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi.testclient import TestClient
from app.main import app
from app.db.session import SessionLocal
from app.models.user import User, UserRole
from app.models.tournament import Tournament, GameType, TournamentFormat, TournamentStatus
from app.models.auction_franchise import AuctionFranchise
from app.core.security import create_access_token
from datetime import datetime, timezone


def run_tests():
    client = TestClient(app)
    db = SessionLocal()

    # Clean up test users and tournaments
    test_emails = [
        "aniruddhap626@gmail.com",
        "admin_staff_test@phoenix.gg",
        "exec_staff_test@phoenix.gg",
        "player_staff_test@phoenix.gg",
    ]
    # Clean up any leftover test tournaments & franchises
    old_tourneys = db.query(Tournament).filter(Tournament.title == "Staff Test Tournament").all()
    for ot in old_tourneys:
        db.query(AuctionFranchise).filter(AuctionFranchise.tournament_id == ot.id).delete(synchronize_session=False)
        db.delete(ot)
    db.query(User).filter(User.email.in_(test_emails)).delete(synchronize_session=False)
    db.commit()

    # 1. Seed Users
    boss = User(
        name="Boss Test",
        username="bosstest",
        email="aniruddhap626@gmail.com",
        game_id="PSN:Boss",
        hashed_password="hash",
        role=UserRole.ADMIN,
        is_active=True,
    )
    admin_u = User(
        name="Admin Staff",
        username="adminstaff",
        email="admin_staff_test@phoenix.gg",
        game_id="PSN:Admin",
        hashed_password="hash",
        role=UserRole.ADMIN,
        is_active=True,
    )
    exec_u = User(
        name="Exec Staff",
        username="execstaff",
        email="exec_staff_test@phoenix.gg",
        game_id="PSN:Exec",
        hashed_password="hash",
        role=UserRole.EXECUTIVE,
        is_active=True,
    )
    player_u = User(
        name="Player Staff",
        username="playerstaff",
        email="player_staff_test@phoenix.gg",
        game_id="PSN:Player",
        hashed_password="hash",
        role=UserRole.PLAYER,
        is_active=True,
    )
    db.add_all([boss, admin_u, exec_u, player_u])
    db.commit()
    db.refresh(boss)
    db.refresh(admin_u)
    db.refresh(exec_u)
    db.refresh(player_u)

    # 2. Seed Tournament and Franchise
    tourney = Tournament(
        title="Staff Test Tournament",
        game_type=GameType.FC,
        format_type=TournamentFormat.KNOCKOUT,
        entry_fee=0.0,
        prize_pool=1000.0,
        start_date=datetime.now(timezone.utc),
        status=TournamentStatus.UPCOMING,
        is_auction=True,
    )
    db.add(tourney)
    db.commit()
    db.refresh(tourney)

    franchise = AuctionFranchise(
        tournament_id=tourney.id,
        name="Test Titans",
        team_name="Test Titans",
        short_code="TT",
        team_short_code="TT",
        owner_id=exec_u.id,
        purse_balance=100.0,
        initial_purse=100.0,
    )
    db.add(franchise)
    db.commit()
    db.refresh(franchise)

    print("\n--- 1. Testing Staff Overview Endpoint ---")
    # Deny without boss auth
    res = client.get("/api/admin/staff-overview")
    assert res.status_code == 403, f"Expected 403, got {res.status_code}"

    # Allow with boss-email header
    res = client.get(
        "/api/admin/staff-overview",
        headers={"boss-email": "aniruddhap626@gmail.com"}
    )
    assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"
    data = res.json()
    assert "admins" in data
    assert "executives" in data
    admin_emails = [a["email"] for a in data["admins"]]
    assert "aniruddhap626@gmail.com" in admin_emails
    assert "admin_staff_test@phoenix.gg" in admin_emails

    boss_entry = next(a for a in data["admins"] if a["email"] == "aniruddhap626@gmail.com")
    assert boss_entry["is_boss"] is True

    exec_emails = [e["email"] for e in data["executives"]]
    assert "exec_staff_test@phoenix.gg" in exec_emails
    exec_entry = next(e for e in data["executives"] if e["email"] == "exec_staff_test@phoenix.gg")
    assert exec_entry["franchise_name"] == "Test Titans"
    assert exec_entry["tournament_title"] == "Staff Test Tournament"
    print("✓ Staff Overview returned admins and executives with linked franchises!")

    print("\n--- 2. Testing User Search Endpoint ---")
    res = client.get("/api/admin/users/search?q=Exec", headers={"boss-email": "aniruddhap626@gmail.com"})
    assert res.status_code == 200
    search_results = res.json()
    assert any(u["email"] == "exec_staff_test@phoenix.gg" for u in search_results)
    print("✓ User search endpoint returned matching users!")

    print("\n--- 3. Testing Role Update Rules ---")
    # Boss Admin self-demotion protection
    res = client.patch(
        f"/api/admin/users/{boss.id}/role",
        json={"role": "player"},
        headers={"boss-email": "aniruddhap626@gmail.com"}
    )
    assert res.status_code == 400
    assert "Super Admin" in res.json()["detail"] or "Boss Admin" in res.json()["detail"]
    print("✓ Boss Admin self-demotion is strictly blocked!")

    # Promote player to executive
    res = client.patch(
        f"/api/admin/users/{player_u.id}/role",
        json={"role": "executive"},
        headers={"boss-email": "aniruddhap626@gmail.com"}
    )
    assert res.status_code == 200
    assert res.json()["user"]["role"] == "executive"

    # Demote back to player
    res = client.patch(
        f"/api/admin/users/{player_u.id}/role",
        json={"role": "player"},
        headers={"boss-email": "aniruddhap626@gmail.com"}
    )
    assert res.status_code == 200
    assert res.json()["user"]["role"] == "player"
    print("✓ Player promotion and demotion via Boss Admin succeeded!")

    print("\n--- 4. Testing Live DB Role Verification (Cached JWT Bypass Test) ---")
    # Mint a JWT with role "player"
    stale_player_token = create_access_token(
        subject=str(player_u.id),
        claims={"role": "player", "username": player_u.username}
    )
    # Trying to access admin endpoint with player token fails (require_admin dependency)
    res = client.get(
        "/api/admin/users/search?q=test",
        headers={"Authorization": f"Bearer {stale_player_token}"}
    )
    assert res.status_code == 403, f"Expected 403, got {res.status_code}"

    # Now promote player_u in the database directly to ADMIN
    db.refresh(player_u)
    player_u.role = UserRole.ADMIN
    db.commit()

    # Re-use the EXACT same token whose payload has "role": "player"!
    # Since deps.py queries the DB live, it should now succeed!
    res = client.get(
        "/api/admin/users/search?q=test",
        headers={"Authorization": f"Bearer {stale_player_token}"}
    )
    assert res.status_code == 200, f"Expected 200 via Live DB Role promotion, got {res.status_code}: {res.text}"
    print("✓ Live DB upgrade passed: Stale JWT with 'player' role immediately granted Admin access once promoted in DB!")

    # Now demote player_u in the database back to PLAYER
    db.refresh(player_u)
    player_u.role = UserRole.PLAYER
    db.commit()

    # The exact same token should now be immediately rejected with 403
    res = client.get(
        "/api/admin/users/search?q=test",
        headers={"Authorization": f"Bearer {stale_player_token}"}
    )
    assert res.status_code == 403, f"Expected 403, got {res.status_code}"
    print("✓ Live DB revocation passed: Stale JWT immediately received 403 once demoted in DB!")

    print("\n--- 5. Testing /me Endpoints Live Role Reflection ---")
    res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {stale_player_token}"}
    )
    assert res.status_code == 200
    assert res.json()["role"] == "player"

    # Promote to executive in DB
    db.refresh(player_u)
    player_u.role = UserRole.EXECUTIVE
    db.commit()

    # Query /api/auth/me again with the same token
    res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {stale_player_token}"}
    )
    assert res.status_code == 200
    assert res.json()["role"] == "executive"
    print("✓ /api/auth/me reflects live database role instantly without re-logging in!")

    print("\n--- 6. Testing Executive Demotion & Auction Franchise Protections ---")
    # Mint token for exec_u
    exec_token = create_access_token(
        subject=str(exec_u.id),
        claims={"role": "executive", "username": exec_u.username}
    )

    # Currently exec_u is executive and owner of franchise
    res = client.get(
        "/api/users/me/captain-assignments",
        headers={"Authorization": f"Bearer {exec_token}"}
    )
    assert res.status_code == 200
    assignments = res.json()
    assert len(assignments) == 1
    assert assignments[0]["franchise_id"] == franchise.id

    # Check franchise listing shows active captain
    res = client.get(f"/api/tournaments/{tourney.id}/auction/franchises")
    assert res.status_code == 200
    f_list = res.json()
    assert f_list[0]["owner_role"] == "executive"
    assert f_list[0]["is_captain_demoted"] is False

    # Now demote exec_u to player via Boss Admin
    res = client.patch(
        f"/api/admin/users/{exec_u.id}/role",
        json={"role": "player"},
        headers={"boss-email": "aniruddhap626@gmail.com"}
    )
    assert res.status_code == 200

    # Verify franchise.owner_id is PRESERVED (not wiped)
    db.refresh(franchise)
    assert franchise.owner_id == exec_u.id, "franchise.owner_id must NOT be auto-cleared upon demotion!"

    # Verify franchise listing now flags is_captain_demoted = True
    res = client.get(f"/api/tournaments/{tourney.id}/auction/franchises")
    assert res.status_code == 200
    f_list = res.json()
    assert f_list[0]["is_captain_demoted"] is True
    assert f_list[0]["owner_role"] == "player"

    # Verify /api/users/me/captain-assignments now returns empty [] for demoted user
    res = client.get(
        "/api/users/me/captain-assignments",
        headers={"Authorization": f"Bearer {exec_token}"}
    )
    assert res.status_code == 200
    assert len(res.json()) == 0
    print("✓ Demoted executive has captain assignments revoked and franchise flagged with is_captain_demoted = True while preserving owner_id!")

    print("\n--- 7. Testing Live Auction WebSocket Rejection for Demoted Executive ---")
    # Connect to WebSocket with demoted user's token
    with client.websocket_connect(f"/ws/auction/{tourney.id}?token={exec_token}") as ws:
        # Initial state message is sent with SPECTATOR role since user is demoted
        initial_msg = ws.receive_json()
        assert initial_msg["type"] == "INIT_STATE"
        assert initial_msg["role"] == "SPECTATOR", f"Expected SPECTATOR role for demoted user, got {initial_msg['role']}"

        # Demoted user attempts to place a bid
        ws.send_json({"action": "PLACE_BID"})
        found_bid_rejected = False
        for _ in range(5):
            reply = ws.receive_json()
            if reply.get("type") == "BID_REJECTED":
                found_bid_rejected = True
                print(f"✓ WebSocket bid rejected as expected: {reply['reason']}")
                break
        assert found_bid_rejected, "Expected BID_REJECTED message from WebSocket!"

    # Clean up
    db.delete(franchise)
    db.delete(tourney)
    db.query(User).filter(User.email.in_(test_emails)).delete(synchronize_session=False)
    db.commit()
    db.close()
    print("\n==========================================")
    print("ALL TESTS PASSED WITH 100% SUCCESS!")
    print("==========================================")


if __name__ == "__main__":
    run_tests()
