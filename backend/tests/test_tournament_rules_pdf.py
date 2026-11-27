import os
import sys
from datetime import datetime, timezone, timedelta
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app, run_safe_startup_migrations
from app.db.session import engine, Base, SessionLocal
from app.models.user import User, UserRole
from app.core.security import hash_password, create_access_token


def test_tournament_description_rules_and_pdf():
    """
    Tests tournament description, rules, and rulebook PDF upload/serve/delete endpoints.
    """
    Base.metadata.create_all(bind=engine)
    run_safe_startup_migrations(engine)

    client = TestClient(app)
    db = SessionLocal()
    ts = int(datetime.now().timestamp() * 1000)

    admin = User(
        name="Admin Rules",
        username=f"admin_r_{ts}",
        email=f"admin_r_{ts}@phoenix.com",
        game_id=f"AdminR#{ts}",
        hashed_password=hash_password("Pass1234!"),
        role=UserRole.ADMIN,
        is_verified=True,
    )
    player = User(
        name="Player Rules",
        username=f"player_r_{ts}",
        email=f"player_r_{ts}@phoenix.com",
        game_id=f"PlayerR#{ts}",
        hashed_password=hash_password("Pass1234!"),
        role=UserRole.PLAYER,
        is_verified=True,
    )
    db.add_all([admin, player])
    db.commit()
    db.refresh(admin)
    db.refresh(player)

    admin_token = create_access_token(subject=str(admin.id), claims={"role": "admin"})
    player_token = create_access_token(subject=str(player.id), claims={"role": "player"})
    db.close()

    # 1. Create tournament with description and rules
    start_dt = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    create_resp = client.post(
        "/api/tournaments/",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "title": f"Rules Test Cup {ts}",
            "game_type": "PES",
            "format_type": "Knockout",
            "entry_fee": 0,
            "prize_pool": 5000,
            "start_date": start_dt,
            "description": "Premier 1v1 PES championship with knockout rounds.",
            "rules": "1. 6 min match.\n2. Superstar difficulty.\n3. Screenshot required.",
        },
    )
    assert create_resp.status_code == 201, create_resp.text
    t_data = create_resp.json()
    tid = t_data["id"]
    assert t_data["description"] == "Premier 1v1 PES championship with knockout rounds."
    assert "Superstar difficulty" in t_data["rules"]
    assert t_data["rulebook_pdf_url"] is None

    # 2. Verify GET returns description & rules
    get_resp = client.get(f"/api/tournaments/{tid}")
    assert get_resp.status_code == 200
    assert get_resp.json()["description"] == "Premier 1v1 PES championship with knockout rounds."

    # 3. Update description & rules via PATCH
    patch_resp = client.patch(
        f"/api/tournaments/{tid}",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "description": "Updated tournament overview.",
            "rules": "Updated rule 1: 8 min match.",
        },
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["description"] == "Updated tournament overview."
    assert patch_resp.json()["rules"] == "Updated rule 1: 8 min match."

    # 4. Non-admin cannot upload PDF
    fake_pdf = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
    forbid_resp = client.post(
        f"/api/tournaments/{tid}/rulebook-pdf",
        headers={"Authorization": f"Bearer {player_token}"},
        files={"file": ("rules.pdf", fake_pdf, "application/pdf")},
    )
    assert forbid_resp.status_code == 403

    # 5. Invalid non-PDF file rejected with 400
    bad_resp = client.post(
        f"/api/tournaments/{tid}/rulebook-pdf",
        headers={"Authorization": f"Bearer {admin_token}"},
        files={"file": ("not_a_pdf.txt", b"hello world", "text/plain")},
    )
    assert bad_resp.status_code == 400

    # 6. Admin uploads valid PDF
    up_resp = client.post(
        f"/api/tournaments/{tid}/rulebook-pdf",
        headers={"Authorization": f"Bearer {admin_token}"},
        files={"file": ("Phoenix Rulebook.pdf", fake_pdf, "application/pdf")},
    )
    assert up_resp.status_code == 200, up_resp.text
    up_data = up_resp.json()
    assert up_data["rulebook_pdf_url"] == f"/api/tournaments/{tid}/rulebook-pdf"
    assert up_data["rulebook_pdf_filename"] == "Phoenix_Rulebook.pdf"

    # 7. Public GET streams PDF inline & download=true as attachment
    view_resp = client.get(f"/api/tournaments/{tid}/rulebook-pdf")
    assert view_resp.status_code == 200
    assert view_resp.headers["content-type"] == "application/pdf"
    assert "inline;" in view_resp.headers["content-disposition"]
    assert view_resp.content == fake_pdf

    dl_resp = client.get(f"/api/tournaments/{tid}/rulebook-pdf?download=true")
    assert dl_resp.status_code == 200
    assert "attachment;" in dl_resp.headers["content-disposition"]

    # 8. Admin deletes PDF
    del_resp = client.delete(
        f"/api/tournaments/{tid}/rulebook-pdf",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert del_resp.status_code == 200
    assert del_resp.json()["rulebook_pdf_url"] is None

    # 9. GET PDF after delete returns 404
    missing_resp = client.get(f"/api/tournaments/{tid}/rulebook-pdf")
    assert missing_resp.status_code == 404
