import re
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.db.session import Base, get_db

SQLALCHEMY_TEST_DATABASE_URL = "sqlite:///./test_player_profiles.db"
engine = create_engine(
    SQLALCHEMY_TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def setup_test_db():
    app.dependency_overrides[get_db] = override_get_db
    if hasattr(app.state, "limiter") and hasattr(app.state.limiter, "_storage"):
        app.state.limiter._storage.reset()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    app.dependency_overrides.clear()


def _solve_captcha(client: TestClient):
    cap = client.get("/api/auth/captcha").json()
    chars = re.findall(r">([A-Za-z0-9])</text>", cap["captcha_svg"])
    return cap["captcha_token"], "".join(chars)


def test_dual_game_signup_and_profile_updates():
    client = TestClient(app)
    token, ans = _solve_captcha(client)

    res = client.post(
        "/api/auth/signup",
        json={
            "name": "Dual Gamer",
            "email": "dualgamer@phoenixlegends.gg",
            "whatsapp": "+919988776655",
            "game_id": "FC_UID_101",
            "primary_game": "both",
            "game_profiles": {
                "fc": {"game_id": "FC_UID_101"},
                "pes": {"game_id": "PES_KONAMI_999"},
            },
            "password": "StrongPassword123!",
            "captcha_token": token,
            "captcha_answer": ans,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    jwt = data["access_token"]
    headers = {"Authorization": f"Bearer {jwt}"}

    user = data["user"]
    assert user["game_profiles"]["fc"]["game_id"] == "FC_UID_101"
    assert user["game_profiles"]["pes"]["game_id"] == "PES_KONAMI_999"
    assert user["identity_edits_remaining"] == 3

    # Update FC stats + Team SS (unlimited, does not consume identity quota)
    fc_upd = client.patch(
        "/api/auth/me/game-profiles",
        headers=headers,
        json={
            "game": "fc",
            "profile": {
                "game_id": "FC_UID_101",
                "team_name": "Phoenix FC",
                "ovr": 109,
                "division": "FC Champion",
                "platform": "Mobile",
                "team_screenshot": "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
            },
        },
    )
    assert fc_upd.status_code == 200, fc_upd.text
    assert fc_upd.json()["game_profiles"]["fc"]["ovr"] == 109
    assert fc_upd.json()["identity_edits_remaining"] == 3

    # Update PES stats
    pes_upd = client.patch(
        "/api/auth/me/game-profiles",
        headers=headers,
        json={
            "game": "pes",
            "profile": {
                "game_id": "PES_KONAMI_999",
                "team_name": "Dream Legends",
                "collective_strength": 3185,
                "division": "Division 1",
                "playstyle": "Quick Counter",
            },
        },
    )
    assert pes_upd.status_code == 200, pes_upd.text
    assert pes_upd.json()["game_profiles"]["pes"]["collective_strength"] == 3185
    assert pes_upd.json()["game_profiles"]["fc"]["ovr"] == 109

    # Attempt to change locked email/phone -> 400
    bad_email = client.patch(
        "/api/auth/me/identity",
        headers=headers,
        json={"email": "hack@evil.com"},
    )
    assert bad_email.status_code == 400

    bad_phone = client.patch(
        "/api/auth/me/identity",
        headers=headers,
        json={"whatsapp_number": "+910000000000"},
    )
    assert bad_phone.status_code == 400

    # Perform 3 identity edits (allowed)
    for idx in range(1, 4):
        r = client.patch(
            "/api/auth/me/identity",
            headers=headers,
            json={"name": f"Dual Gamer v{idx}"},
        )
        assert r.status_code == 200, r.text
        assert r.json()["identity_edits_remaining"] == 3 - idx

    # 4th identity edit within 90 days -> 429
    r4 = client.patch(
        "/api/auth/me/identity",
        headers=headers,
        json={"name": "Dual Gamer v4"},
    )
    assert r4.status_code == 429
    assert "90 days" in r4.json()["detail"]

    # Bio-only update still succeeds even when identity quota is 0
    bio_res = client.patch(
        "/api/auth/me/identity",
        headers=headers,
        json={"bio": "Div 1 FC & PES player"},
    )
    assert bio_res.status_code == 200
    assert bio_res.json()["bio"] == "Div 1 FC & PES player"
