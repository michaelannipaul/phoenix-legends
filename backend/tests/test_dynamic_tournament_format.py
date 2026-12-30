import os
import sys
import pytest
from datetime import datetime, timezone, timedelta
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app, run_safe_startup_migrations
from app.db.session import engine, Base, SessionLocal
from app.models.tournament import Tournament, GameType, TournamentFormat
from app.models.user import User, UserRole
from app.models.registration import Registration, PaymentStatus
from app.core.security import hash_password, create_access_token

def test_dynamic_tournament_format_and_registration():
    """
    Tests dynamic tournament format and custom registration builder:
    1. Co-op 2v2 tournament creation & team registration
    2. Missing required team name / custom response validation (422)
    3. Valid registration with team_name, teammates and custom_responses
    4. PATCH tournament configuration
    5. Admin Dossier listing
    """
    Base.metadata.create_all(bind=engine)
    run_safe_startup_migrations(engine)

    client = TestClient(app)
    db = SessionLocal()
    ts = int(datetime.now().timestamp() * 1000)

    # Create Admin & Users
    admin = User(
        name="Admin Form Builder",
        username=f"admin_b_{ts}",
        email=f"admin_b_{ts}@phoenix.com",
        game_id=f"AdminB#{ts}",
        hashed_password=hash_password("Pass1234!"),
        role=UserRole.ADMIN,
        is_verified=True,
    )
    captain = User(
        name="Team Captain",
        username=f"captain_{ts}",
        email=f"captain_{ts}@phoenix.com",
        game_id=f"Captain#{ts}",
        hashed_password=hash_password("Pass1234!"),
        role=UserRole.PLAYER,
        is_verified=True,
    )
    db.add_all([admin, captain])
    db.commit()
    db.refresh(admin)
    db.refresh(captain)

    admin_token = create_access_token(subject=str(admin.id), claims={"role": "admin"})
    captain_token = create_access_token(subject=str(captain.id), claims={"role": "player"})
    db.close()

    # 1. Create Co-op 2v2 Tournament via Admin API
    coop_payload = {
        "title": f"Phoenix Co-op Cup {ts}",
        "game_type": "PES",
        "format_type": "Knockout",
        "match_format": "coop",
        "team_size": 2,
        "entry_fee": 0,
        "prize_pool": 5000,
        "start_date": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(),
        "registration_config": {
            "allow_team_registration": True,
            "team_size": 2,
            "require_team_name": True,
            "custom_fields": [
                {
                    "id": "playstyle",
                    "label": "Team Playstyle",
                    "field_type": "select",
                    "options": ["Possession", "Quick Counter"],
                    "required": True,
                }
            ],
        },
    }

    res = client.post(
        "/api/tournaments/",
        json=coop_payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 201, res.text
    coop_tourney = res.json()
    assert coop_tourney["match_format"] == "coop"
    assert coop_tourney["team_size"] == 2
    assert coop_tourney["registration_config"]["require_team_name"] is True
    tourney_id = coop_tourney["id"]

    # 2. Register for Co-op tournament without team name should fail (422)
    bad_reg_payload = {
        "name": "Captain Solo",
        "game_id": f"Captain#{ts}",
        "game_name": "SoloCapt",
        "ovr_rating": 85,
        "is_available_to_play": True,
    }
    bad_res = client.post(
        f"/api/tournaments/{tourney_id}/register",
        json=bad_reg_payload,
        headers={"Authorization": f"Bearer {captain_token}"},
    )
    assert bad_res.status_code in (400, 422)

    # 3. Register for Co-op tournament with valid team name, teammates and required custom responses
    good_reg_payload = {
        "name": "Captain Solo",
        "game_id": f"Captain#{ts}",
        "game_name": "SoloCapt",
        "ovr_rating": 85,
        "is_available_to_play": True,
        "team_name": "Phoenix Titans",
        "teammates": [
            {
                "name": "Partner Alex",
                "game_id": f"Partner#{ts}",
                "game_name": "AlexStriker",
                "contact_number": "+919876543210",
            }
        ],
        "custom_responses": {
            "playstyle": "Quick Counter",
        },
    }

    good_res = client.post(
        f"/api/tournaments/{tourney_id}/register",
        json=good_reg_payload,
        headers={"Authorization": f"Bearer {captain_token}"},
    )
    assert good_res.status_code in (200, 201), good_res.text
    reg_data = good_res.json()
    assert reg_data["team_name"] == "Phoenix Titans"
    assert len(reg_data["teammates"]) == 1
    assert reg_data["teammates"][0]["name"] == "Partner Alex"
    assert reg_data["custom_responses"]["playstyle"] == "Quick Counter"

    # 4. PATCH Tournament endpoint
    patch_res = client.patch(
        f"/api/tournaments/{tourney_id}",
        json={"title": f"Updated Co-op Cup {ts}", "team_size": 3},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert patch_res.status_code == 200, patch_res.text
    updated = patch_res.json()
    assert updated["title"] == f"Updated Co-op Cup {ts}"
    assert updated["team_size"] == 3

    # 5. Admin Dossier / Registrations Listing contains team & custom responses
    boss_token = create_access_token(
        subject=str(admin.id),
        claims={"role": "admin", "email": "aniruddhap626@gmail.com"},
    )
    admin_roster_res = client.get(
        "/api/admin/registrations",
        params={"tournament_id": tourney_id},
        headers={
            "Authorization": f"Bearer {boss_token}",
        },
    )
    assert admin_roster_res.status_code == 200, admin_roster_res.text
    roster = admin_roster_res.json()
    assert len(roster) >= 1
    matched = [r for r in roster if r.get("team_name") == "Phoenix Titans"]
    assert len(matched) == 1
    assert matched[0]["custom_responses"]["playstyle"] == "Quick Counter"
