"""
Phoenix Legends Database Seeder
===============================
Initializes tables and seeds initial tournaments and demo player/admin accounts.
"""

import sys
import os
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.db.session import Base, engine, SessionLocal
from app.models.user import User, UserRole
from app.models.tournament import Tournament, GameType, TournamentStatus, TournamentFormat
from app.models.registration import Registration, PaymentStatus
from app.models.match import MatchFixture
from app.models.announcement import Announcement
from app.models.otp import OTPVerification
from app.models.settings import PlatformSettings
from app.core.security import hash_password



def seed():
    print("[INFO] Initializing database schema...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # 1. Seed Demo Admin & Players
        admin = db.query(User).filter(User.username == "phoenix_admin").first()
        if not admin:
            admin = User(
                name="Phoenix Administrator",
                username="phoenix_admin",
                email="admin@phoenixlegends.gg",
                whatsapp_number="+15550001111",
                hashed_password=hash_password("AdminSecurePass123!"),
                game_id="ADMIN #001",
                role=UserRole.ADMIN,
                is_verified=True,
                is_active=True,
            )
            db.add(admin)
            print("[ADMIN] Seeded Admin: phoenix_admin (Pass: AdminSecurePass123!)")
        else:
            if not admin.name:
                admin.name = "Phoenix Administrator"
            if not admin.whatsapp_number:
                admin.whatsapp_number = "+15550001111"
            admin.is_verified = True

        player = db.query(User).filter(User.username == "fc_striker99").first()
        if not player:
            player = User(
                name="Leo Striker",
                username="fc_striker99",
                email="striker@phoenixlegends.gg",
                whatsapp_number="+15550002222",
                hashed_password=hash_password("PlayerSecurePass123!"),
                game_id="PSN: PhoenixStriker",
                role=UserRole.PLAYER,
                is_verified=True,
                is_active=True,
            )
            db.add(player)
            print("[PLAYER] Seeded Player: fc_striker99 (Pass: PlayerSecurePass123!)")
        else:
            if not player.name:
                player.name = "Leo Striker"
            if not player.whatsapp_number:
                player.whatsapp_number = "+15550002222"
            player.is_verified = True

        player2 = db.query(User).filter(User.username == "pes_legend").first()
        if not player2:
            player2 = User(
                name="Marcus Legend",
                username="pes_legend",
                email="pesmaster@phoenixlegends.gg",
                whatsapp_number="+15550003333",
                hashed_password=hash_password("PlayerSecurePass123!"),
                game_id="Steam: PESLegendary",
                role=UserRole.PLAYER,
                is_verified=True,
                is_active=True,
            )
            db.add(player2)
            print("[PLAYER] Seeded Player: pes_legend (Pass: PlayerSecurePass123!)")

        db.commit()
        db.refresh(admin)
        db.refresh(player)
        if player2:
            db.refresh(player2)

        # 2. Seed Tournaments with format_type
        now = datetime.now(timezone.utc)
        tournaments_data = [
            {
                "title": "Phoenix FC Champions Cup Season 1",
                "game_type": GameType.FC,
                "format_type": TournamentFormat.KNOCKOUT,
                "entry_fee": 0,
                "prize_pool": 2500.0,
                "start_date": now + timedelta(days=5),
                "status": TournamentStatus.UPCOMING,
            },
            {
                "title": "eFootball Masters Super Cup 2026",
                "game_type": GameType.PES,
                "format_type": TournamentFormat.GROUP_STAGE,
                "entry_fee": 15,
                "prize_pool": 3500.0,
                "start_date": now + timedelta(days=12),
                "status": TournamentStatus.UPCOMING,
            },
            {
                "title": "Neon Strikers FC Blitz Tournament",
                "game_type": GameType.FC,
                "format_type": TournamentFormat.ROUND_ROBIN,
                "entry_fee": 5,
                "prize_pool": 1200.0,
                "start_date": now - timedelta(hours=2),
                "status": TournamentStatus.ONGOING,
            },
            {
                "title": "Konami Elite PES Showdown",
                "game_type": GameType.PES,
                "format_type": TournamentFormat.KNOCKOUT,
                "entry_fee": 0,
                "prize_pool": 1000.0,
                "start_date": now + timedelta(days=20),
                "status": TournamentStatus.UPCOMING,
            },
            {
                "title": "Phoenix Apex FC Open Cup",
                "game_type": GameType.FC,
                "format_type": TournamentFormat.GROUP_STAGE,
                "entry_fee": 20,
                "prize_pool": 5000.0,
                "start_date": now + timedelta(days=8),
                "status": TournamentStatus.UPCOMING,
            },
            {
                "title": "eFootball Midnight Clash Weekly",
                "game_type": GameType.PES,
                "format_type": TournamentFormat.ROUND_ROBIN,
                "entry_fee": 0,
                "prize_pool": 800.0,
                "start_date": now + timedelta(days=3),
                "status": TournamentStatus.UPCOMING,
            },
        ]

        seeded_tournaments = []
        for t_info in tournaments_data:
            existing = db.query(Tournament).filter(Tournament.title == t_info["title"]).first()
            if not existing:
                tourney = Tournament(**t_info)
                db.add(tourney)
                db.commit()
                db.refresh(tourney)
                print(f"[TOURNAMENT] Seeded: {tourney.title} ({tourney.game_type.value} - {tourney.format_type.value})")
                seeded_tournaments.append(tourney)
            else:
                existing.format_type = t_info["format_type"]
                db.commit()
                seeded_tournaments.append(existing)

        # 3. Seed Match Fixture
        first_tourney = seeded_tournaments[0] if seeded_tournaments else None
        if first_tourney and player and player2:
            existing_fixture = (
                db.query(MatchFixture)
                .filter(MatchFixture.tournament_id == first_tourney.id)
                .first()
            )
            if not existing_fixture:
                fixture = MatchFixture(
                    tournament_id=first_tourney.id,
                    player1_id=player.id,
                    player2_id=player2.id,
                    stage="Quarter-Final",
                    player1_score=3,
                    player2_score=2,
                    verified_winner_id=player.id,
                    is_completed=True,
                )
                db.add(fixture)
                db.commit()
                print(f"[FIXTURE] Seeded Match Fixture: {player.username} vs {player2.username} in {first_tourney.title}")

        # 4. Seed Platform Announcement
        existing_announcement = db.query(Announcement).first()
        if not existing_announcement:
            announcement = Announcement(
                message="Welcome to Phoenix Legends Season 1! Registrations are now open for EA Sports FC and eFootball PES.",
                admin_id=admin.id,
                tournament_id=first_tourney.id if first_tourney else None,
            )
            db.add(announcement)
            db.commit()
            print("[ANNOUNCEMENT] Seeded initial welcome announcement")

        # 5. Seed Sample OTP
        existing_otp = db.query(OTPVerification).first()
        if not existing_otp:
            otp = OTPVerification(
                email="striker@phoenixlegends.gg",
                otp_code="784920",
                expires_at=now + timedelta(minutes=15),
                is_used=False,
            )
            db.add(otp)
            db.commit()
            print("[OTP] Seeded demo OTP verification token")

        # 6. Seed Platform Settings Baseline Numbers
        existing_settings = db.query(PlatformSettings).first()
        if not existing_settings:
            settings_row = PlatformSettings(
                id=1,
                total_prize_money=25000.0,
                active_competitors=12400,
                tournaments_hosted=180,
            )
            db.add(settings_row)
            db.commit()
            print("[SETTINGS] Seeded initial PlatformSettings baseline community statistics")
        else:
            print(f"[SETTINGS] Existing PlatformSettings found: {existing_settings}")

        print("[SUCCESS] Database seeding complete!")


    finally:
        db.close()


if __name__ == "__main__":
    seed()
