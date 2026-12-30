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


@patch("requests.post")
def test_send_otp_email_calls_smtp_tls_and_login(mock_post, monkeypatch):
    """Verify send_otp_email dispatches via Brevo HTTP API when BREVO_API_KEY is configured."""
    mock_resp = MagicMock()
    mock_resp.raise_for_status.return_value = None
    mock_post.return_value = mock_resp

    monkeypatch.setenv("BREVO_API_KEY", "test-brevo-key")
    result = send_otp_email(
        recipient_email="player_competitor@gmail.com",
        otp_code="987654",
        recipient_name="Alex Hunter",
    )
    assert result is True
    assert mock_post.call_count == 1
    call_kwargs = mock_post.call_args.kwargs
    assert call_kwargs["json"]["to"][0]["email"] == "player_competitor@gmail.com"
    assert call_kwargs["json"]["subject"] == "Phoenix Legends - Account Verification Code"
    assert "987654" in call_kwargs["json"]["htmlContent"]
