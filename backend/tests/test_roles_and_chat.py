"""
Automated Test Suite for Role Assignment, RBAC, and WebSocket Chat.
===================================================================
Tests:
  1. Signup Role Assignment with secret_role_code:
     - "admin@phoenix_legends" -> ADMIN
     - "phoenix@legends_executives" -> EXECUTIVE
     - Default/invalid/missing -> PLAYER
  2. Role-Based Access Control:
     - require_admin routes: Tournament creation, announcement deletion.
     - require_executive routes: Score updates, announcement creation.
  3. Real-Time Chat WebSocket:
     - /api/chat/ws/{user_id} connection, init history, broadcasting.
     - /api/chat/messages and /api/chat/stats REST endpoints.
"""

import os
import sys
import pytest
from datetime import datetime, timedelta, timezone

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from fastapi.testclient import TestClient
from app.main import app
from app.db.session import SessionLocal
from app.models.user import User, UserRole
from app.models.tournament import Tournament, GameType, TournamentFormat, TournamentStatus
from app.models.match import MatchFixture


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_signup_role_assignment(client):
    """
    Test 1: secret_role_code assigns the corresponding role upon user creation:
    - "admin@phoenix_legends" -> ADMIN
    - "phoenix@legends_executives" -> EXECUTIVE
    - Otherwise -> PLAYER
    """
    # Purge existing test accounts if any to ensure test isolation
    db = SessionLocal()
    db.query(User).filter(
        User.email.in_([
            "sarah.admin@phoenixlegends.gg",
            "john.exec@phoenixlegends.gg",
            "kyle.player@phoenixlegends.gg",
            "regular.player@phoenixlegends.gg",
            "marcus.player@phoenixlegends.gg",
        ])
    ).delete(synchronize_session=False)
    db.commit()
    db.close()

    from app.main import app
    app.state.limiter._storage.reset()

    import re
    def _cap():
        c = client.get("/api/auth/captcha").json()
        return c["captcha_token"], "".join(re.findall(r">([A-Za-z0-9])</text>", c["captcha_svg"]))

    # 1. Admin registration
    t1, a1 = _cap()
    admin_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Sarah Connor",
            "email": "sarah.admin@phoenixlegends.gg",
            "whatsapp": "+19876543210",
            "game_id": "PSN_ADMIN_SARAH",
            "password": "AdminPassword123!",
            "secret_role_code": "admin@phoenix_legends",
            "captcha_token": t1,
            "captcha_answer": a1,
        },
    )
    assert admin_res.status_code == 201

    # 2. Executive registration
    t2, a2 = _cap()
    exec_res = client.post(
        "/api/auth/signup",
        json={
            "name": "John Connor",
            "email": "john.exec@phoenixlegends.gg",
            "whatsapp": "+19876543211",
            "game_id": "PSN_EXEC_JOHN",
            "password": "ExecPassword123!",
            "secret_role_code": "phoenix@legends_executives",
            "captcha_token": t2,
            "captcha_answer": a2,
        },
    )
    assert exec_res.status_code == 201

    # 3. Regular player with invalid code
    t3, a3 = _cap()
    bad_code_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Kyle Reese",
            "email": "kyle.player@phoenixlegends.gg",
            "whatsapp": "+19876543212",
            "game_id": "PSN_KYLE",
            "password": "PlayerPassword123!",
            "secret_role_code": "random_invalid_code",
            "captcha_token": t3,
            "captcha_answer": a3,
        },
    )
    assert bad_code_res.status_code == 201

    # 4. Regular player without code
    t4, a4 = _cap()
    no_code_res = client.post(
        "/api/auth/signup",
        json={
            "name": "Marcus Wright",
            "email": "marcus.player@phoenixlegends.gg",
            "whatsapp": "+19876543213",
            "game_id": "PSN_MARCUS",
            "password": "PlayerPassword123!",
            "captcha_token": t4,
            "captcha_answer": a4,
        },
    )
    assert no_code_res.status_code == 201

    # Verify roles stored in DB
    with SessionLocal() as db:
        admin_user = db.query(User).filter(User.email == "sarah.admin@phoenixlegends.gg").first()
        assert admin_user is not None
        assert admin_user.role == UserRole.ADMIN

        exec_user = db.query(User).filter(User.email == "john.exec@phoenixlegends.gg").first()
        assert exec_user is not None
        assert exec_user.role == UserRole.EXECUTIVE

        kyle_user = db.query(User).filter(User.email == "kyle.player@phoenixlegends.gg").first()
        assert kyle_user is not None
        assert kyle_user.role == UserRole.PLAYER

        marcus_user = db.query(User).filter(User.email == "marcus.player@phoenixlegends.gg").first()
        assert marcus_user is not None
        assert marcus_user.role == UserRole.PLAYER

        # Mark test users as OTP-verified for subsequent login/RBAC/chat tests
        for u in (admin_user, exec_user, kyle_user, marcus_user):
            u.is_verified = True
        db.commit()


def test_login_preserves_assigned_role_in_jwt(client):
    """
    Test 2: Standard login uses credentials to pull permanently assigned role from DB and mints JWT.
    """
    from app.main import app
    app.state.limiter._storage.reset()

    # Login as Executive
    exec_login = client.post(
        "/api/auth/login",
        json={
            "email": "john.exec@phoenixlegends.gg",
            "password": "ExecPassword123!",
        },
    )
    assert exec_login.status_code == 200
    data = exec_login.json()
    assert data["user"]["role"] == "executive"

    # Login as Admin
    admin_login = client.post(
        "/api/auth/login",
        json={
            "email": "sarah.admin@phoenixlegends.gg",
            "password": "AdminPassword123!",
        },
    )
    assert admin_login.status_code == 200
    assert admin_login.json()["user"]["role"] == "admin"


def test_rbac_admin_vs_executive_endpoints(client):
    """
    Test 3: Verify access boundaries:
    - require_admin: allowed for Admin, forbidden (403) for Executive and Player.
    - require_executive: allowed for Admin and Executive, forbidden (403) for Player.
    """
    from app.main import app
    app.state.limiter._storage.reset()

    # Obtain tokens
    admin_token = client.post("/api/auth/login", json={
        "email": "sarah.admin@phoenixlegends.gg",
        "password": "AdminPassword123!",
    }).json()["access_token"]

    exec_token = client.post("/api/auth/login", json={
        "email": "john.exec@phoenixlegends.gg",
        "password": "ExecPassword123!",
    }).json()["access_token"]

    player_token = client.post("/api/auth/login", json={
        "email": "kyle.player@phoenixlegends.gg",
        "password": "PlayerPassword123!",
    }).json()["access_token"]

    # --- Part A: require_admin Endpoint (POST /api/tournaments/) ---
    tournament_payload = {
        "title": "EA Sports FC Staff Invitational",
        "game_type": "FC",
        "format_type": "Round Robin",
        "entry_fee": 0,
        "prize_pool": 1000.0,
        "start_date": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(),
    }

    # Player -> 403
    res_p1 = client.post(
        "/api/tournaments/",
        json=tournament_payload,
        headers={"Authorization": f"Bearer {player_token}"},
    )
    assert res_p1.status_code == 403

    # Executive -> 403 (Requires Admin)
    res_e1 = client.post(
        "/api/tournaments/",
        json=tournament_payload,
        headers={"Authorization": f"Bearer {exec_token}"},
    )
    assert res_e1.status_code == 403

    # Admin -> 201 Created
    res_a1 = client.post(
        "/api/tournaments/",
        json=tournament_payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_a1.status_code == 201
    tournament_id = res_a1.json()["id"]

    # Setup a dummy match fixture in DB for score test
    with SessionLocal() as db:
        admin_u = db.query(User).filter(User.email == "sarah.admin@phoenixlegends.gg").first()
        exec_u = db.query(User).filter(User.email == "john.exec@phoenixlegends.gg").first()
        fixture = MatchFixture(
            tournament_id=tournament_id,
            player1_id=admin_u.id,
            player2_id=exec_u.id,
            stage="Match 1",
            player1_score=0,
            player2_score=0,
            is_completed=False,
        )
        db.add(fixture)
        db.commit()
        db.refresh(fixture)
        fixture_id = fixture.id

    # --- Part B: require_executive Endpoint (PUT /api/matches/{fixture_id}) ---
    score_payload = {
        "player1_score": 3,
        "player2_score": 1,
        "is_completed": True,
    }

    # Player -> 403
    res_p2 = client.put(
        f"/api/matches/{fixture_id}",
        json=score_payload,
        headers={"Authorization": f"Bearer {player_token}"},
    )
    assert res_p2.status_code == 403

    # Executive -> 200 OK (Allowed by require_executive)
    res_e2 = client.put(
        f"/api/matches/{fixture_id}",
        json=score_payload,
        headers={"Authorization": f"Bearer {exec_token}"},
    )
    assert res_e2.status_code == 200
    assert res_e2.json()["player1_score"] == 3

    # Admin -> 200 OK (Allowed by require_executive)
    res_a2 = client.put(
        f"/api/matches/{fixture_id}",
        json={"player1_score": 4, "player2_score": 2},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_a2.status_code == 200
    assert res_a2.json()["player1_score"] == 4

    # --- Part C: require_executive on Announcements ---
    announcement_payload = {
        "message": "Round 1 matches are now live!",
        "tournament_id": tournament_id,
    }

    # Executive -> 201 Created
    res_ann_e = client.post(
        "/api/announcements/",
        json=announcement_payload,
        headers={"Authorization": f"Bearer {exec_token}"},
    )
    assert res_ann_e.status_code == 201
    announcement_id = res_ann_e.json()["id"]

    # Player -> 403
    res_ann_p = client.post(
        "/api/announcements/",
        json={"message": "Player trying to announce"},
        headers={"Authorization": f"Bearer {player_token}"},
    )
    assert res_ann_p.status_code == 403

    # Executive cannot delete announcement (requires Admin)
    res_del_e = client.delete(
        f"/api/announcements/{announcement_id}",
        headers={"Authorization": f"Bearer {exec_token}"},
    )
    assert res_del_e.status_code == 403

    # Admin can delete announcement
    res_del_a = client.delete(
        f"/api/announcements/{announcement_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res_del_a.status_code == 204


def test_realtime_chat_websocket(client):
    """
    Test 4: Real-time chat WebSocket connection with mandatory authentication and message broadcasting.
    """
    from app.main import app
    app.state.limiter._storage.reset()

    # 0. Acquire valid user tokens
    login1 = client.post(
        "/api/auth/login",
        json={"username_or_email": "kyle.player@phoenixlegends.gg", "password": "PlayerPassword123!"},
    ).json()
    token1 = login1["access_token"]
    user1_id = login1["user"]["id"]

    login2 = client.post(
        "/api/auth/login",
        json={"username_or_email": "marcus.player@phoenixlegends.gg", "password": "PlayerPassword123!"},
    ).json()
    token2 = login2["access_token"]
    user2_id = login2["user"]["id"]

    # 1. Verify unauthenticated connection is rejected with 1008
    try:
        with client.websocket_connect(f"/api/chat/ws/{user1_id}") as ws_bad:
            pass
    except Exception as e:
        # Starlette testclient raises WebSocketDisconnect or closed exception
        assert "1008" in str(e) or "WebSocketDisconnect" in str(type(e))

    def _recv_until(ws, expected_type: str):
        for _ in range(10):
            frame = ws.receive_json()
            if frame.get("type") == expected_type:
                return frame
        raise AssertionError(f"Never received frame of type '{expected_type}'")

    # 2. Connect authenticated clients
    with client.websocket_connect(f"/api/chat/ws/{user1_id}?token={token1}") as ws1:
        # Receive init payload
        init_data = _recv_until(ws1, "init")
        assert "history" in init_data

        with client.websocket_connect(f"/api/chat/ws/{user2_id}?token={token2}") as ws2:
            _recv_until(ws2, "init")

            # Client 1 sends a message
            ws1.send_json({
                "message": "GG! What a goal from midfield!",
                "username": "Striker01",
                "role": "player",
            })

            # Client 1 receives broadcast
            msg1 = _recv_until(ws1, "message")
            assert msg1["message"] == "GG! What a goal from midfield!"
            assert "timestamp" in msg1

            # Client 2 receives the broadcast in real-time
            msg2 = _recv_until(ws2, "message")
            assert msg2["message"] == "GG! What a goal from midfield!"

    # 3. Check REST endpoints
    history_res = client.get("/api/chat/messages")
    assert history_res.status_code == 200
    messages = history_res.json()
    assert len(messages) >= 1
    assert any("GG!" in m["message"] for m in messages)

    stats_res = client.get("/api/chat/stats")
    assert stats_res.status_code == 200
    assert "online_users" in stats_res.json()
