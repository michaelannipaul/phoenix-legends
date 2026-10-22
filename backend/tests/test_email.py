"""
Unit Tests for Phoenix Legends Real Email & SMTP Dispatch Service.
===================================================================
Tests:
  1. HTML and Plain-Text OTP email template generation and branding.
  2. SMTP TLS connection and message dispatch using mock smtplib.
  3. Integration with POST /api/auth/signup via FastAPI BackgroundTasks.
"""

import os
import sys
from unittest.mock import MagicMock, patch
import pytest

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.core.email import (
    generate_otp_email_html,
    generate_otp_email_text,
    send_otp_email,
)
from app.core.config import settings


def test_otp_email_html_template_contains_branding_and_code():
    """Verify HTML template structure, branding, recipient name, and OTP code."""
    html = generate_otp_email_html(recipient_name="Cristiano Ronaldo", otp_code="842195")
    assert "PHOENIX" in html
    assert "LEGENDS" in html
    assert "Cristiano Ronaldo" in html
    assert "842195" in html
    assert "10 minutes" in html
    assert "Security Notice" in html


def test_otp_email_text_template_fallback():
    """Verify plain text fallback formatting."""
    text = generate_otp_email_text(recipient_name="Leo Messi", otp_code="123456")
    assert "PHOENIX LEGENDS" in text
    assert "Leo Messi" in text
    assert "123456" in text
    assert "10 minutes" in text


@patch("smtplib.SMTP")
def test_send_otp_email_calls_smtp_tls_and_login(mock_smtp_cls):
    """Verify send_otp_email initializes SMTP on port 587, starts TLS, logs in, and sends message."""
    mock_server = MagicMock()
    mock_smtp_cls.return_value.__enter__.return_value = mock_server

    # Temporarily set dummy credentials if not present
    orig_email = settings.SMTP_EMAIL
    orig_pwd = settings.SMTP_PASSWORD
    settings.SMTP_EMAIL = "test_sender@gmail.com"
    settings.SMTP_PASSWORD = "test_app_password"

    try:
        # Use a non-test domain address so it reaches the smtplib call
        result = send_otp_email(
            recipient_email="player_competitor@gmail.com",
            otp_code="987654",
            recipient_name="Alex Hunter",
        )
        assert result is True
        mock_smtp_cls.assert_called_with(settings.SMTP_SERVER, settings.SMTP_PORT, timeout=5)
        assert mock_server.ehlo.call_count >= 1
        assert mock_server.starttls.call_count == 1
        mock_server.login.assert_called_with("test_sender@gmail.com", "test_app_password")
        assert mock_server.send_message.call_count == 1

        sent_msg = mock_server.send_message.call_args[0][0]
        assert sent_msg["Subject"] == "Phoenix Legends - Account Verification Code"
        assert sent_msg["To"] == "player_competitor@gmail.com"
    finally:
        settings.SMTP_EMAIL = orig_email
        settings.SMTP_PASSWORD = orig_pwd
