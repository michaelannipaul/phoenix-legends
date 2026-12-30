"""
Test Suite: Schema Migrations & Broken Queries Resolution
==========================================================
Verifies that:
1. run_safe_startup_migrations successfully discovers missing columns and safely alters tables.
2. Dialect differences (PostgreSQL vs SQLite booleans, defaults) are handled safely without syntax errors.
3. GET /api/tournaments/ queries cleanly without UndefinedColumn errors.
4. GET /api/admin/tournaments returns all tournaments without crashing.
5. GET /api/admin/registrations returns registrations ledger without crashing.
6. GET /api/admin/staff-overview returns admins (including boss admin) & executives
   without crashing if franchise or tournament relations are empty/null.
"""

import os
import sys
import pytest
from datetime import datetime, timezone
from sqlalchemy import create_engine, inspect, text
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app, run_safe_startup_migrations
from app.db.session import engine, Base, SessionLocal
from app.models.tournament import Tournament, GameType, TournamentFormat, KnockoutFormat
from app.models.user import User, UserRole
from app.models.auction_franchise import AuctionFranchise
from app.models.registration import Registration, AuctionTier, AuctionStatus


def test_schema_migration_columns():
    """Verify that run_safe_startup_migrations inspects and migrates all columns cleanly."""
    print("\n--- 1. Testing run_safe_startup_migrations execution ---")
    Base.metadata.create_all(bind=engine)
    run_safe_startup_migrations(engine)

    inspector = inspect(engine)
    
    # 1. Tournaments
    tourney_cols = {c["name"].lower() for c in inspector.get_columns("tournaments")}
    assert "auto_timer_enabled" in tourney_cols, "auto_timer_enabled missing from tournaments"
    assert "no_bid_unsold_seconds" in tourney_cols, "no_bid_unsold_seconds missing from tournaments"
    assert "bid_gap_seconds" in tourney_cols, "bid_gap_seconds missing from tournaments"
    assert "is_auction" in tourney_cols, "is_auction missing from tournaments"
    assert "default_purse" in tourney_cols, "default_purse missing from tournaments"
    assert "is_deleted" in tourney_cols, "is_deleted missing from tournaments"
    print("✓ All tournament auction timer columns verified in schema!")

    # 2. Auction Franchises
    franchise_cols = {c["name"].lower() for c in inspector.get_columns("auction_franchises")}
    assert "name" in franchise_cols or "team_name" in franchise_cols
    assert "short_code" in franchise_cols or "team_short_code" in franchise_cols
    assert "purse_balance" in franchise_cols
    assert "owner_id" in franchise_cols
    print("✓ All franchise columns verified in schema!")

    # 3. Registrations
    reg_cols = {c["name"].lower() for c in inspector.get_columns("registrations")}
    assert "player_name" in reg_cols
    assert "game_id" in reg_cols
    assert "is_confirmed" in reg_cols
    assert "is_deleted" in reg_cols
    print("✓ All registration columns verified in schema!")


def test_queries_with_test_data():
    """Seed test data and verify that all endpoints return 200 without UndefinedColumn or relation crashes."""
    print("\n--- 2. Testing Endpoints with Seeded Records ---")
    
    with TestClient(app) as client:
        # Seed boss user, tournament, franchise, and registration
        with SessionLocal() as db:
            boss = db.query(User).filter(User.email == "aniruddhap626@gmail.com").first()
            if not boss:
                boss = User(
                    name="Boss Admin",
                    username="bossadmin",
                    email="aniruddhap626@gmail.com",
                    game_id="BOSS_IGN",
                    hashed_password="hashed_boss_pw",
                    role=UserRole.ADMIN,
                    is_verified=True,
                )
                db.add(boss)
                db.commit()
                db.refresh(boss)

            exec_user = db.query(User).filter(User.email == "exec_captain@phoenix.gg").first()
            if not exec_user:
                exec_user = User(
                    name="Captain Exec",
                    username="captain_exec",
                    email="exec_captain@phoenix.gg",
                    game_id="CAPT_IGN",
                    hashed_password="hashed_pw",
                    role=UserRole.EXECUTIVE,
                    is_verified=True,
                )
                db.add(exec_user)
                db.commit()
                db.refresh(exec_user)

            tourney = db.query(Tournament).filter(Tournament.title == "Phoenix Migration Test Cup").first()
            if not tourney:
                tourney = Tournament(
                    title="Phoenix Migration Test Cup",
                    game_type=GameType.FC,
                    format_type=TournamentFormat.KNOCKOUT,
                    knockout_format=KnockoutFormat.SINGLE_MATCH,
                    is_auction=True,
                    default_purse=100.0,
                    auto_timer_enabled=True,
                    no_bid_unsold_seconds=30,
                    bid_gap_seconds=60,
                    entry_fee=0,
                    prize_pool=1000.0,
                    start_date=datetime.now(timezone.utc),
                    status="UPCOMING",
                )
                db.add(tourney)
                db.commit()
                db.refresh(tourney)

            # Franchise linked to Captain Exec
            franchise = db.query(AuctionFranchise).filter(AuctionFranchise.tournament_id == tourney.id).first()
            if not franchise:
                franchise = AuctionFranchise(
                    tournament_id=tourney.id,
                    team_name="Titans FC",
                    team_short_code="TTC",
                    purse_balance=100.0,
                    initial_purse=100.0,
                    owner_id=exec_user.id,
                )
                db.add(franchise)
                db.commit()
                db.refresh(franchise)

            # Registration
            reg = db.query(Registration).filter(Registration.tournament_id == tourney.id).first()
            if not reg:
                reg = Registration(
                    user_id=boss.id,
                    tournament_id=tourney.id,
                    player_name="Test Star Player",
                    game_id="STAR_IGN",
                    game_name="StarPlayer",
                    is_confirmed=True,
                    auction_tier=AuctionTier.LEGENDARY,
                    base_price=0.50,
                    auction_status=AuctionStatus.PENDING,
                )
                db.add(reg)
                db.commit()

        # A. Public Tournaments Query
        res_tourneys = client.get("/api/tournaments/")
        assert res_tourneys.status_code == 200, f"Expected 200, got {res_tourneys.status_code}: {res_tourneys.text}"
        data_tourneys = res_tourneys.json()
        assert isinstance(data_tourneys, list)
        assert len(data_tourneys) >= 1
        print(f"✓ GET /api/tournaments/ succeeded with {len(data_tourneys)} tournaments!")

        # B. Boss Admin Tournaments Query
        from app.core.security import create_access_token
        boss_token = create_access_token(
            subject=str(boss.id),
            claims={"role": "admin", "email": boss.email},
        )
        res_boss_tourneys = client.get(
            "/api/admin/tournaments",
            headers={"Authorization": f"Bearer {boss_token}"},
        )
        assert res_boss_tourneys.status_code == 200, f"Expected 200, got {res_boss_tourneys.status_code}: {res_boss_tourneys.text}"
        data_boss_tourneys = res_boss_tourneys.json()
        assert isinstance(data_boss_tourneys, list)
        assert len(data_boss_tourneys) >= 1
        print(f"✓ GET /api/admin/tournaments succeeded with {len(data_boss_tourneys)} tournaments!")

        # C. Boss Admin Registrations Query (Razorpay Ledger)
        res_regs = client.get("/api/admin/registrations", headers={"Authorization": f"Bearer {boss_token}"})
        assert res_regs.status_code == 200, f"Expected 200, got {res_regs.status_code}: {res_regs.text}"
        data_regs = res_regs.json()
        assert isinstance(data_regs, list)
        assert len(data_regs) >= 1
        print(f"✓ GET /api/admin/registrations succeeded with {len(data_regs)} registrations!")

        # D. Boss Admin Staff Overview
        res_staff = client.get("/api/admin/staff-overview", headers={"Authorization": f"Bearer {boss_token}"})
        assert res_staff.status_code == 200, f"Expected 200, got {res_staff.status_code}: {res_staff.text}"
        data_staff = res_staff.json()
        assert "admins" in data_staff
        assert "executives" in data_staff
        assert data_staff["total_admins"] >= 1
        assert any(a["email"] == "aniruddhap626@gmail.com" for a in data_staff["admins"]), "Boss admin missing from admins list"
        assert any(e["email"] == "exec_captain@phoenix.gg" for e in data_staff["executives"]), "Captain Exec missing from executives list"
        print(f"✓ GET /api/admin/staff-overview succeeded with {data_staff['total_admins']} Admins and {data_staff['total_executives']} Executives!")


if __name__ == "__main__":
    test_schema_migration_columns()
    test_queries_with_test_data()
    print("\n🎉 ALL SCHEMA MIGRATION & BROKEN QUERIES TESTS PASSED PERFECTLY!")
