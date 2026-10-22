"""
Unit Tests for Phoenix Legends SQLAlchemy Models.
=================================================
Validates:
  1. User model with fields: id, name, email (unique), whatsapp_number (unique),
     game_id, hashed_password, role (Enum: admin/player), and is_verified (Boolean).
  2. OTPVerification model with fields: email, otp_code, expires_at, and expiration logic.
  3. Tournament model with format_type (Enum: Round Robin, Group Stage, Knockout).
  4. MatchFixture model linking two User IDs to a Tournament ID, including stage,
     player1_score, player2_score, and verified_winner_id.
  5. Announcement model containing message text, timestamp, and linked admin_id.
  6. All SQLAlchemy relationships, back-populates, and foreign keys.
"""

import os
import sys
import pytest
from datetime import datetime, timezone, timedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.exc import IntegrityError

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.db.session import Base
from app.models.user import User, UserRole
from app.models.tournament import Tournament, GameType, TournamentStatus, TournamentFormat
from app.models.registration import Registration, PaymentStatus
from app.models.otp import OTPVerification
from app.models.match import MatchFixture
from app.models.announcement import Announcement


@pytest.fixture
def db_session():
    """Provides a fresh, isolated in-memory SQLite database session for each test."""
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


def test_user_model_fields_and_rbac(db_session):
    """
    Test 1: User model with id, name, email (unique), whatsapp_number (unique),
    game_id, hashed_password, role (Enum: admin/player), and is_verified (Boolean).
    """
    player = User(
        name="Kylian Striker",
        username="kylian99",
        email="kylian@phoenixlegends.gg",
        whatsapp_number="+15551234567",
        game_id="PSN: KylianStrike",
        hashed_password="hashed_pass_secret",
        role=UserRole.PLAYER,
        is_verified=False,
    )
    admin = User(
        name="Admin Boss",
        username="admin_boss",
        email="boss@phoenixlegends.gg",
        whatsapp_number="+15559876543",
        game_id="Steam: AdminBoss",
        hashed_password="hashed_pass_admin",
        role=UserRole.ADMIN,
        is_verified=True,
    )
    db_session.add_all([player, admin])
    db_session.commit()

    # Query back and verify all fields
    saved_player = db_session.query(User).filter(User.email == "kylian@phoenixlegends.gg").first()
    assert saved_player is not None
    assert saved_player.id is not None
    assert saved_player.name == "Kylian Striker"
    assert saved_player.whatsapp_number == "+15551234567"
    assert saved_player.game_id == "PSN: KylianStrike"
    assert saved_player.role == UserRole.PLAYER
    assert saved_player.role.value == "player"
    assert saved_player.is_verified is False
    assert saved_player.is_active is True
    assert saved_player.created_at is not None

    saved_admin = db_session.query(User).filter(User.email == "boss@phoenixlegends.gg").first()
    assert saved_admin is not None
    assert saved_admin.role == UserRole.ADMIN
    assert saved_admin.role.value == "admin"
    assert saved_admin.is_verified is True


def test_user_unique_constraints(db_session):
    """Verify unique constraints on email and whatsapp_number."""
    u1 = User(
        name="User One",
        username="user1",
        email="unique@test.com",
        whatsapp_number="+10000000001",
        game_id="G1",
        hashed_password="h",
    )
    db_session.add(u1)
    db_session.commit()

    # Duplicate email
    u_dup_email = User(
        name="User Two",
        username="user2",
        email="unique@test.com",
        whatsapp_number="+10000000002",
        game_id="G2",
        hashed_password="h",
    )
    db_session.add(u_dup_email)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # Duplicate WhatsApp number
    u_dup_wa = User(
        name="User Three",
        username="user3",
        email="other@test.com",
        whatsapp_number="+10000000001",
        game_id="G3",
        hashed_password="h",
    )
    db_session.add(u_dup_wa)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_otp_verification_model(db_session):
    """
    Test 2: OTPVerification model with fields: email, otp_code, and expires_at.
    """
    now = datetime.now(timezone.utc)
    future_time = now + timedelta(minutes=10)
    past_time = now - timedelta(minutes=5)

    valid_otp = OTPVerification(
        email="competitor@phoenixlegends.gg",
        otp_code="492810",
        expires_at=future_time,
    )
    expired_otp = OTPVerification(
        email="expired@phoenixlegends.gg",
        otp_code="112233",
        expires_at=past_time,
    )
    db_session.add_all([valid_otp, expired_otp])
    db_session.commit()

    queried_otp = db_session.query(OTPVerification).filter(OTPVerification.email == "competitor@phoenixlegends.gg").first()
    assert queried_otp is not None
    assert queried_otp.id is not None
    assert queried_otp.otp_code == "492810"
    assert queried_otp.expires_at.replace(tzinfo=timezone.utc) == future_time
    assert queried_otp.is_expired is False
    assert queried_otp.is_used is False

    queried_expired = db_session.query(OTPVerification).filter(OTPVerification.email == "expired@phoenixlegends.gg").first()
    assert queried_expired.is_expired is True


def test_tournament_format_type_enum(db_session):
    """
    Test 3: Tournament model expanded with format_type (Round Robin, Group Stage, Knockout).
    """
    now = datetime.now(timezone.utc)
    t_rr = Tournament(
        title="FC Round Robin League",
        game_type=GameType.FC,
        format_type=TournamentFormat.ROUND_ROBIN,
        entry_fee=0,
        prize_pool=1500.0,
        start_date=now + timedelta(days=2),
    )
    t_gs = Tournament(
        title="PES Group Stage Super Cup",
        game_type=GameType.PES,
        format_type=TournamentFormat.GROUP_STAGE,
        entry_fee=10,
        prize_pool=2500.0,
        start_date=now + timedelta(days=5),
    )
    t_ko = Tournament(
        title="FC Knockout Invitational",
        game_type=GameType.FC,
        format_type=TournamentFormat.KNOCKOUT,
        entry_fee=25,
        prize_pool=5000.0,
        start_date=now + timedelta(days=10),
    )
    db_session.add_all([t_rr, t_gs, t_ko])
    db_session.commit()

    assert t_rr.format_type == TournamentFormat.ROUND_ROBIN
    assert t_rr.format_type.value == "Round Robin"
    assert t_gs.format_type == TournamentFormat.GROUP_STAGE
    assert t_gs.format_type.value == "Group Stage"
    assert t_ko.format_type == TournamentFormat.KNOCKOUT
    assert t_ko.format_type.value == "Knockout"


def test_match_fixture_model_and_relationships(db_session):
    """
    Test 4: MatchFixture model linking two User IDs to a Tournament ID,
    including stage, player1_score, player2_score, and verified_winner_id.
    """
    p1 = User(name="Player A", username="playera", email="a@test.com", game_id="PSN:A", hashed_password="h")
    p2 = User(name="Player B", username="playerb", email="b@test.com", game_id="PSN:B", hashed_password="h")
    tournament = Tournament(
        title="Apex FC Invitational",
        game_type=GameType.FC,
        format_type=TournamentFormat.KNOCKOUT,
        start_date=datetime.now(timezone.utc),
    )
    db_session.add_all([p1, p2, tournament])
    db_session.commit()

    fixture = MatchFixture(
        tournament_id=tournament.id,
        player1_id=p1.id,
        player2_id=p2.id,
        stage="Quarter-Final",
        player1_score=3,
        player2_score=1,
        verified_winner_id=p1.id,
        is_completed=True,
    )
    db_session.add(fixture)
    db_session.commit()

    saved = db_session.query(MatchFixture).filter(MatchFixture.id == fixture.id).first()
    assert saved is not None
    assert saved.tournament_id == tournament.id
    assert saved.player1_id == p1.id
    assert saved.player2_id == p2.id
    assert saved.stage == "Quarter-Final"
    assert saved.player1_score == 3
    assert saved.player2_score == 1
    assert saved.verified_winner_id == p1.id
    assert saved.is_completed is True

    # Test relationships & back-populates
    assert saved.tournament.title == "Apex FC Invitational"
    assert saved.player1.username == "playera"
    assert saved.player2.username == "playerb"
    assert saved.verified_winner.username == "playera"

    # Back-populates on User and Tournament
    assert saved in tournament.fixtures
    assert saved in p1.fixtures_as_player1
    assert saved in p2.fixtures_as_player2
    assert saved in p1.won_matches


def test_announcement_model_and_relationships(db_session):
    """
    Test 5: Announcement model containing message text, timestamp, and linked admin_id.
    """
    admin = User(
        name="Platform Admin",
        username="superadmin",
        email="admin@test.com",
        game_id="ADMIN",
        hashed_password="h",
        role=UserRole.ADMIN,
    )
    tourney = Tournament(
        title="Konami PES Cup",
        game_type=GameType.PES,
        format_type=TournamentFormat.ROUND_ROBIN,
        start_date=datetime.now(timezone.utc),
    )
    db_session.add_all([admin, tourney])
    db_session.commit()

    announcement = Announcement(
        message="Important: Round 1 match fixtures have been published!",
        admin_id=admin.id,
        tournament_id=tourney.id,
    )
    db_session.add(announcement)
    db_session.commit()

    saved = db_session.query(Announcement).filter(Announcement.id == announcement.id).first()
    assert saved is not None
    assert saved.admin_id == admin.id
    assert saved.message == "Important: Round 1 match fixtures have been published!"
    # Verify synonym message_text works identically
    assert saved.message_text == "Important: Round 1 match fixtures have been published!"
    assert saved.timestamp is not None
    assert saved.created_at is not None

    # Relationship tests
    assert saved.admin.username == "superadmin"
    assert saved.tournament.title == "Konami PES Cup"
    assert saved in admin.announcements
    assert saved in tourney.announcements


def test_cascade_deletes(db_session):
    """
    Test 6: Verify cascade deletion rules.
    Deleting a tournament should remove its registrations, fixtures, and announcements.
    """
    admin = User(name="Admin", username="adm", email="adm@test.com", game_id="A", hashed_password="h", role=UserRole.ADMIN)
    p1 = User(name="P1", username="p1", email="p1@test.com", game_id="P1", hashed_password="h")
    p2 = User(name="P2", username="p2", email="p2@test.com", game_id="P2", hashed_password="h")
    tourney = Tournament(
        title="Cascade Test Tournament",
        game_type=GameType.FC,
        format_type=TournamentFormat.KNOCKOUT,
        start_date=datetime.now(timezone.utc),
    )
    db_session.add_all([admin, p1, p2, tourney])
    db_session.commit()

    reg = Registration(user_id=p1.id, tournament_id=tourney.id, payment_status=PaymentStatus.FREE)
    fix = MatchFixture(tournament_id=tourney.id, player1_id=p1.id, player2_id=p2.id, stage="Final")
    ann = Announcement(message="Alert", admin_id=admin.id, tournament_id=tourney.id)
    db_session.add_all([reg, fix, ann])
    db_session.commit()

    assert db_session.query(MatchFixture).filter(MatchFixture.tournament_id == tourney.id).count() == 1
    assert db_session.query(Announcement).filter(Announcement.tournament_id == tourney.id).count() == 1
    assert db_session.query(Registration).filter(Registration.tournament_id == tourney.id).count() == 1

    # Delete tournament
    db_session.delete(tourney)
    db_session.commit()

    assert db_session.query(MatchFixture).filter(MatchFixture.tournament_id == tourney.id).count() == 0
    assert db_session.query(Announcement).filter(Announcement.tournament_id == tourney.id).count() == 0
    assert db_session.query(Registration).filter(Registration.tournament_id == tourney.id).count() == 0
