"""
Test Suite for Auction Timers, Timer Settings, and Live Franchise State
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
from datetime import datetime, timezone


def run_tests():
    with TestClient(app) as client:
        db = SessionLocal()

        # Clean up test data
        test_emails = ["aniruddhap626@gmail.com", "boss_timer_test@phoenix.gg"]
        db.query(User).filter(User.email.in_(test_emails)).delete(synchronize_session=False)
        old_tourneys = db.query(Tournament).filter(Tournament.title == "Timer Test Tournament").all()
        for ot in old_tourneys:
            db.query(AuctionFranchise).filter(AuctionFranchise.tournament_id == ot.id).delete(synchronize_session=False)
            db.delete(ot)
        db.commit()

        # 1. Seed Boss Admin
        boss = User(
            name="Timer Boss",
            username="timerboss",
            email="aniruddhap626@gmail.com",
            game_id="PSN:TimerBoss",
            hashed_password="hash",
            role=UserRole.ADMIN,
            is_active=True,
        )
        db.add(boss)
        db.commit()
        db.refresh(boss)

        # 2. Seed Tournament
        tourney = Tournament(
            title="Timer Test Tournament",
            game_type=GameType.FC,
            format_type=TournamentFormat.KNOCKOUT,
            entry_fee=0.0,
            prize_pool=1000.0,
            start_date=datetime.now(timezone.utc),
            status=TournamentStatus.UPCOMING,
            is_auction=True,
            auto_timer_enabled=True,
            no_bid_unsold_seconds=30,
            bid_gap_seconds=60,
        )
        db.add(tourney)
        db.commit()
        db.refresh(tourney)

        # 3. Seed Franchise
        franchise = AuctionFranchise(
            tournament_id=tourney.id,
            name="Timer Titans",
            team_name="Timer Titans",
            short_code="TTN",
            team_short_code="TTN",
            purse_balance=100.0,
            initial_purse=100.0,
            owner_id=boss.id,
        )
        db.add(franchise)
        db.commit()
        db.refresh(franchise)

        print("\n--- 1. Testing GET /api/tournaments/{id}/auction/state ---")
        res = client.get(f"/api/tournaments/{tourney.id}/auction/state")
        assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"
        data = res.json()
        assert "franchises" in data
        assert len(data["franchises"]) == 1
        assert data["franchises"][0]["team_name"] == "Timer Titans"
        assert data["franchises"][0]["purse_balance"] == 100.0
        assert data["auto_timer_enabled"] is True
        assert data["no_bid_unsold_seconds"] == 30
        assert data["bid_gap_seconds"] == 60
        assert data["timer_phase"] == "idle"
        print("✓ State endpoint returns all registered franchises and default timer settings!")

        print("\n--- 2. Testing PATCH /api/admin/tournaments/{id}/auction/settings ---")
        # Deny without boss / admin auth
        res = client.patch(
            f"/api/admin/tournaments/{tourney.id}/auction/settings",
            json={"auto_timer_enabled": False, "no_bid_unsold_seconds": 20, "bid_gap_seconds": 45},
        )
        assert res.status_code in (401, 403), f"Expected 401 or 403, got {res.status_code}"

        # Update with boss auth
        res = client.patch(
            f"/api/admin/tournaments/{tourney.id}/auction/settings",
            json={"auto_timer_enabled": False, "no_bid_unsold_seconds": 20, "bid_gap_seconds": 45},
            headers={"boss-email": "aniruddhap626@gmail.com"},
        )
        assert res.status_code == 200
        settings_data = res.json()
        assert settings_data["auto_timer_enabled"] is False
        assert settings_data["no_bid_unsold_seconds"] == 20
        assert settings_data["bid_gap_seconds"] == 45

        # Verify persisted in DB
        db.refresh(tourney)
        assert tourney.auto_timer_enabled is False
        assert tourney.no_bid_unsold_seconds == 20
        assert tourney.bid_gap_seconds == 45
        print("✓ Timer settings updated and persisted successfully!")

        print("\n--- 3. Testing WebSocket INIT_STATE with franchises ---")
        with client.websocket_connect(f"/ws/auction/{tourney.id}") as ws:
            msg = ws.receive_json()
            assert msg["type"] == "INIT_STATE"
            assert "franchises" in msg
            assert len(msg["franchises"]) >= 1
            assert msg["franchises"][0]["team_name"] == "Timer Titans"
            print("✓ WebSocket INIT_STATE delivers full franchises list to connected clients!")

        print("\n--- 4. Testing Auto-Unsold Resolution (Server-Authoritative Timer) ---")
        from app.models.registration import Registration, AuctionTier, AuctionStatus
        import time

        player_reg = Registration(
            tournament_id=tourney.id,
            user_id=boss.id,
            player_name="Timer Star",
            game_id="Timer#123",
            auction_tier=AuctionTier.COMMON,
            base_price=0.20,
            auction_status=AuctionStatus.PENDING,
        )
        db.add(player_reg)
        db.commit()
        db.refresh(player_reg)

        # Set fast 1-second timeout for testing auto-resolution
        tourney.auto_timer_enabled = True
        tourney.no_bid_unsold_seconds = 1
        tourney.bid_gap_seconds = 1
        db.commit()

        from app.core.auction_engine import auction_manager
        room = auction_manager.get_room(tourney.id)
        room.auto_timer_enabled = True
        room.no_bid_unsold_seconds = 1
        room.bid_gap_seconds = 1

        from app.core.security import create_access_token
        boss_token = create_access_token(
            subject=str(boss.id),
            claims={"role": "admin", "username": boss.username, "email": boss.email}
        )

        tourney_id = tourney.id
        player_id = player_reg.id

        # Close DB session before websocket testing to prevent SQLite lock contention
        db.commit()
        db.close()

        with client.websocket_connect(f"/ws/auction/{tourney_id}?token={boss_token}") as ws:
            # Host starts player on block
            ws.send_json({"action": "START_PLAYER", "registration_id": player_id})
            start_msg = None
            for _ in range(10):
                m = ws.receive_json()
                print("WS received:", m.get("type"))
                if m.get("type") == "PLAYER_ON_BLOCK":
                    start_msg = m
                    break

            assert start_msg is not None, "Did not receive PLAYER_ON_BLOCK"
            assert start_msg["type"] == "PLAYER_ON_BLOCK"
            assert start_msg["timer_phase"] == "opening_bid"
            assert start_msg["timer_expires_at"] is not None

            # Next broadcast message after timer expires will be PLAYER_UNSOLD
            unsold_msg = None
            for _ in range(5):
                m = ws.receive_json()
                print("WS received after timer:", m.get("type"))
                if m.get("type") == "PLAYER_UNSOLD":
                    unsold_msg = m
                    break

            assert unsold_msg is not None, "Did not receive PLAYER_UNSOLD after timer expiry"
            assert unsold_msg["auto_resolved"] is True
            print("✓ Auto-Unsold triggered automatically after timer expired!")

        # Clean up
        db = SessionLocal()
        db.delete(player_reg)
        db.delete(franchise)
        db.delete(tourney)
        db.delete(boss)
        db.commit()
        db.close()
        print("\nAll auction timer & franchise backend tests passed!")


if __name__ == "__main__":
    run_tests()
