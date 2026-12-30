import os
import sys
from datetime import datetime, timezone, timedelta
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app, run_safe_startup_migrations
from app.db.session import engine, Base, SessionLocal
from app.models.user import User, UserRole
from app.core.security import hash_password, create_access_token


def test_qr_payment_and_screenshot_verification_flow():
    """
    Tests end-to-end QR payment & screenshot verification:
    1. Admin uploads official payment QR image + UPI ID
    2. Public endpoint serves QR info & image
    3. Player registers for paid tournament -> status is 'pending' and excluded from public roster
    4. Player uploads payment screenshot + UTR
    5. Admin views screenshot & approves payment -> status becomes 'completed' & player appears in public roster
    """
    Base.metadata.create_all(bind=engine)
    run_safe_startup_migrations(engine)

    client = TestClient(app)
    db = SessionLocal()
    ts = int(datetime.now().timestamp() * 1000)

    admin = User(
        name="Admin QR",
        username=f"admin_qr_{ts}",
        email=f"admin_qr_{ts}@phoenix.com",
        game_id=f"AdminQR#{ts}",
        hashed_password=hash_password("Pass1234!"),
        role=UserRole.ADMIN,
        is_verified=True,
    )
    player = User(
        name="Player QR",
        username=f"player_qr_{ts}",
        email=f"player_qr_{ts}@phoenix.com",
        game_id=f"PlayerQR#{ts}",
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

    # 1. Admin uploads QR image & UPI ID
    fake_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDRfake_png_bytes"
    qr_up = client.post(
        "/api/admin/settings/payment-qr",
        headers={"Authorization": f"Bearer {admin_token}"},
        files={"file": ("qr.png", fake_png, "image/png")},
        data={"upi_id": "phoenix@okicici", "instructions": "Pay & upload screenshot"},
    )
    assert qr_up.status_code == 200, qr_up.text
    assert qr_up.json()["has_qr"] is True
    assert qr_up.json()["upi_id"] == "phoenix@okicici"

    # 2. Public QR info & image
    qr_info = client.get("/api/settings/payment-qr")
    assert qr_info.status_code == 200
    assert qr_info.json()["has_qr"] is True

    qr_img = client.get("/api/settings/payment-qr/image")
    assert qr_img.status_code == 200
    assert qr_img.headers["content-type"] == "image/png"
    assert qr_img.content == fake_png

    # 3. Create paid tournament & register player
    t_resp = client.post(
        "/api/tournaments/",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "title": f"Paid QR Cup {ts}",
            "game_type": "FC",
            "format_type": "Knockout",
            "entry_fee": 100,
            "prize_pool": 2000,
            "start_date": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat(),
        },
    )
    assert t_resp.status_code == 201
    tid = t_resp.json()["id"]

    reg_resp = client.post(
        f"/api/tournaments/{tid}/register",
        headers={"Authorization": f"Bearer {player_token}"},
        json={
            "name": "Player QR",
            "game_id": f"PlayerQR#{ts}",
            "game_name": "QRStriker",
            "ovr_rating": 88,
            "is_available_to_play": True,
            "payment_reference": "UTR123456",
        },
    )
    assert reg_resp.status_code == 201, reg_resp.text
    reg_id = reg_resp.json()["id"]
    assert reg_resp.json()["payment_status"] == "pending"

    # Player is NOT in public confirmed roster yet
    pub_roster_before = client.get(f"/api/tournaments/{tid}/registrations").json()
    assert all(r["id"] != reg_id for r in pub_roster_before)

    # 4. Player uploads payment screenshot
    up_shot = client.post(
        f"/api/tournaments/registrations/{reg_id}/payment-screenshot",
        headers={"Authorization": f"Bearer {player_token}"},
        files={"file": ("proof.png", fake_png, "image/png")},
        data={"payment_reference": "UTR999888"},
    )
    assert up_shot.status_code == 200, up_shot.text
    assert up_shot.json()["payment_reference"] == "UTR999888"

    # 5. Admin views screenshot & approves payment
    view_shot = client.get(
        f"/api/tournaments/registrations/{reg_id}/payment-screenshot",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert view_shot.status_code == 200
    assert view_shot.content == fake_png

    approve_resp = client.patch(
        f"/api/tournaments/registrations/{reg_id}/verify-payment",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"action": "approve", "note": "Verified UTR"},
    )
    assert approve_resp.status_code == 200, approve_resp.text
    assert approve_resp.json()["payment_status"] == "completed"

    # Player NOW appears in public confirmed tournament roster
    pub_roster_after = client.get(f"/api/tournaments/{tid}/registrations").json()
    assert any(r["id"] == reg_id for r in pub_roster_after)
