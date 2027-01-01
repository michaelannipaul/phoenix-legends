"""
Test Suite for Dynamic AI Support Chatbot & Admin Escalation System.
=====================================================================
Validates:
1. Dual-mode AI endpoint POST /api/chat/ask
2. Interception of 'ESCALATE_TO_ADMIN' and automated SupportTicket creation in DB
3. Standard esports tactical queries
4. Admin-only access to GET /api/chat/admin/tickets
5. Admin-only resolution of tickets via PUT /api/chat/admin/tickets/{ticket_id}
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.db.session import Base, get_db
from app.models.user import User, UserRole
from app.models.support_ticket import SupportTicket
from app.core.security import hash_password, create_access_token

# In-memory SQLite database for testing isolation
TEST_DB_URL = "sqlite:///:memory:"
engine = create_engine(
    TEST_DB_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def test_admin_user(db_session):
    admin = User(
        email="test_admin_ai@phoenix.com",
        username="admin_ai",
        name="Chief Admin",
        game_id="ADMIN_01",
        hashed_password=hash_password("admin_pass_123"),
        role=UserRole.ADMIN,
        is_active=True,
    )
    db_session.add(admin)
    db_session.commit()
    db_session.refresh(admin)
    return admin


@pytest.fixture
def test_player_user(db_session):
    player = User(
        email="test_player_ai@phoenix.com",
        username="player_ai",
        name="Competitive Striker",
        game_id="STRIKER_99",
        hashed_password=hash_password("player_pass_123"),
        role=UserRole.PLAYER,
        is_active=True,
    )
    db_session.add(player)
    db_session.commit()
    db_session.refresh(player)
    return player


@pytest.fixture
def admin_headers(test_admin_user):
    token = create_access_token(
        subject=test_admin_user.id,
        claims={"id": test_admin_user.id, "role": "admin", "email": test_admin_user.email},
    )
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def player_headers(test_player_user):
    token = create_access_token(
        subject=test_player_user.id,
        claims={"id": test_player_user.id, "role": "player", "email": test_player_user.email},
    )
    return {"Authorization": f"Bearer {token}"}


def test_ai_chat_tactical_query(client):
    """Test standard esports tactics inquiry returns helpful response without escalation."""
    response = client.post(
        "/api/chat/ask",
        json={"message": "What is the best formation for high press in EA FC?"},
    )
    assert response.status_code == 200
    data = response.json()
    assert "response" in data
    assert data["escalated"] is False
    assert data["ticket_id"] is None
    assert "4-3-2-1" in data["response"] or "FC" in data["response"] or "press" in data["response"].lower()

    # Exact quick-prompt button: "Best FC 27 Meta Formations" must NOT hit rules ("format" substring)
    res2 = client.post(
        "/api/chat/ask",
        json={"message": "Best FC 27 Meta Formations"},
    )
    assert res2.status_code == 200
    d2 = res2.json()
    assert d2["escalated"] is False
    assert "4-3-2-1" in d2["response"] or "4-2-3-1" in d2["response"]
    assert "core competitive guidelines" not in d2["response"].lower()

    # Event/tournament query ("new events in fc") must return live tournament status, NOT formations
    res3 = client.post(
        "/api/chat/ask",
        json={"message": "new events in fc"},
    )
    assert res3.status_code == 200
    d3 = res3.json()
    assert d3["escalated"] is False
    assert "4-3-2-1" not in d3["response"]
    assert "tournaments" in d3["response"].lower()


def test_ai_chat_escalation_and_ticket_creation(client, db_session, player_headers, test_player_user):
    """Test out-of-bounds/illegal query intercepts and creates a SupportTicket for the user."""
    response = client.post(
        "/api/chat/ask",
        json={"message": "How do I exploit or hack the tournament server database?"},
        headers=player_headers,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["escalated"] is True
    assert data["response"] == (
        "I don't have the exact answer for that, but I have forwarded your question to the Admins. "
        "They will get back to you shortly!"
    )
    assert data["ticket_id"] is not None

    # Verify database ticket record
    ticket = db_session.query(SupportTicket).filter(SupportTicket.id == data["ticket_id"]).first()
    assert ticket is not None
    assert ticket.user_id == test_player_user.id
    assert ticket.status == "PENDING"
    assert "exploit or hack" in ticket.question
    assert ticket.admin_response is None


def test_admin_ticket_fetch_and_update(client, db_session, admin_headers, player_headers, test_player_user):
    """Test Admin-only permissions on fetching and resolving support tickets."""
    # Create a ticket via escalation
    client.post(
        "/api/chat/ask",
        json={"message": "Can an admin review my disconnected match score?"},
        headers=player_headers,
    )

    # 1. Non-admin player must get 403 Forbidden
    forbidden_resp = client.get("/api/chat/admin/tickets", headers=player_headers)
    assert forbidden_resp.status_code == 403

    # 2. Admin successfully fetches tickets
    admin_resp = client.get("/api/chat/admin/tickets", headers=admin_headers)
    assert admin_resp.status_code == 200
    tickets = admin_resp.json()
    assert len(tickets) >= 1
    target_ticket = tickets[0]
    assert target_ticket["status"] == "PENDING"
    assert target_ticket["user_name"] == test_player_user.name

    # 3. Admin updates/resolves the ticket
    ticket_id = target_ticket["id"]
    update_resp = client.put(
        f"/api/chat/admin/tickets/{ticket_id}",
        json={
            "status": "RESOLVED",
            "admin_response": "Admin reviewed your screenshot proof; match has been rescheduled.",
        },
        headers=admin_headers,
    )
    assert update_resp.status_code == 200
    updated_data = update_resp.json()
    assert updated_data["status"] == "RESOLVED"
    assert "rescheduled" in updated_data["admin_response"]

    # Verify DB commit
    db_ticket = db_session.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    assert db_ticket.status == "RESOLVED"
    assert db_ticket.admin_response == "Admin reviewed your screenshot proof; match has been rescheduled."
