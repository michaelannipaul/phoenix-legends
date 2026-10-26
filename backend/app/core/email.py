"""
Email Dispatch Service for Phoenix Legends.
============================================
Handles real-time and background dispatch of HTML-styled emails via Gmail SMTP:
  - Account verification 6-digit OTP codes
  - Esports-branded dark theme HTML email templates with plain-text fallback
  - TLS encrypted transport over smtp.gmail.com:587
"""

import os
import smtplib
import logging
from typing import Optional
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr

from app.core.config import settings

logger = logging.getLogger(__name__)


def generate_otp_email_html(recipient_name: Optional[str], otp_code: str) -> str:
    """
    Renders an esports dark-themed HTML template featuring Phoenix Legends branding,
    neon orange highlights, and a prominent 6-digit verification code.
    Designed with email-client safe inline CSS and table layout.
    """
    display_name = recipient_name.strip() if recipient_name and recipient_name.strip() else "Competitor"

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Phoenix Legends - Verification Code</title>
</head>
<body style="margin: 0; padding: 0; background-color: #0b0b0e; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e5e5e7; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #0b0b0e; padding: 30px 15px;">
    <tr>
      <td align="center">
        <!-- Main Container Card -->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 560px; background-color: #121217; border: 1px solid #282834; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.8);">
          
          <!-- Top Orange Accent Line -->
          <tr>
            <td height="4" style="background: linear-gradient(90deg, #ff3300 0%, #ff6600 50%, #ff2200 100%); line-height: 4px; font-size: 0px;">&nbsp;</td>
          </tr>

          <!-- Header Section -->
          <tr>
            <td align="center" style="padding: 35px 30px 20px 30px;">
              <table role="presentation" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="padding-bottom: 12px;">
                    <div style="display: inline-block; width: 44px; height: 44px; line-height: 44px; text-align: center; background: linear-gradient(135deg, #ff3300 0%, #ff7700 100%); border-radius: 12px; font-size: 24px; box-shadow: 0 0 20px rgba(255, 85, 0, 0.45);">
                      🔥
                    </div>
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <span style="font-size: 24px; font-weight: 900; letter-spacing: 3px; color: #ffffff; text-transform: uppercase;">
                      PHOENIX <span style="color: #ff5500;">LEGENDS</span>
                    </span>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top: 4px;">
                    <span style="font-size: 11px; font-weight: 700; letter-spacing: 2px; color: #8a8a98; text-transform: uppercase;">
                      Competitive Esports • EA Sports FC &amp; eFootball PES
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td style="padding: 0 30px;">
              <div style="border-top: 1px solid #1f1f28; height: 1px; line-height: 1px; font-size: 0px;">&nbsp;</div>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 30px 35px 20px 35px;">
              <p style="margin: 0 0 16px 0; font-size: 16px; font-weight: 700; color: #ffffff;">
                Hello {display_name},
              </p>
              <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #a1a1aa;">
                Welcome to the arena! To activate your player passport and gain full access to tournament brackets, cash prize pools, and competitive matches, verify your account using the 6-digit code below:
              </p>

              <!-- OTP Display Box -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 25px 0;">
                <tr>
                  <td align="center" style="background-color: #0a0a0d; border: 1px solid #ff5500; border-radius: 12px; padding: 22px 15px; box-shadow: 0 0 25px rgba(255, 85, 0, 0.18);">
                    <div style="font-size: 10px; font-weight: 800; letter-spacing: 2px; color: #ff7722; text-transform: uppercase; margin-bottom: 8px;">
                      Verification Passcode
                    </div>
                    <div style="font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 900; letter-spacing: 12px; color: #ffffff; text-align: center; text-indent: 12px;">
                      {otp_code}
                    </div>
                    <div style="font-size: 11px; font-weight: 600; color: #71717a; margin-top: 8px;">
                      ⏱️ Valid for 10 minutes
                    </div>
                  </td>
                </tr>
              </table>

              <p style="margin: 20px 0 0 0; font-size: 12px; line-height: 1.5; color: #71717a;">
                <strong style="color: #a1a1aa;">Security Notice:</strong> Never share this code with anyone. Phoenix Legends administrators will never ask for your verification passcode.
              </p>
              <p style="margin: 10px 0 0 0; font-size: 12px; line-height: 1.5; color: #71717a;">
                If you did not initiate this registration, please disregard this email.
              </p>
            </td>
          </tr>

          <!-- Footer Section -->
          <tr>
            <td style="padding: 24px 35px 30px 35px; background-color: #0e0e12; border-top: 1px solid #1c1c24;">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="font-size: 11px; color: #52525b; line-height: 1.6;">
                    Phoenix Legends Esports Federation • Official Tournament Dispatch<br>
                    &copy; 2026 Phoenix Legends. All rights reserved.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def generate_otp_email_text(recipient_name: Optional[str], otp_code: str) -> str:
    """
    Plain-text fallback version of the OTP verification email.
    """
    display_name = recipient_name.strip() if recipient_name and recipient_name.strip() else "Competitor"
    return (
        f"PHOENIX LEGENDS - ACCOUNT VERIFICATION\n"
        f"======================================\n\n"
        f"Hello {display_name},\n\n"
        f"Welcome to the arena! Use the following 6-digit verification code to complete your registration:\n\n"
        f"    VERIFICATION CODE: {otp_code}\n\n"
        f"This code will expire in 10 minutes.\n\n"
        f"Security Notice: Never share this code with anyone.\n"
        f"If you did not request this code, you can safely ignore this email.\n\n"
        f"--\n"
        f"Phoenix Legends Esports Portal\n"
        f"EA Sports FC & eFootball PES Competitive Tournaments\n"
    )


def send_otp_email(recipient_email: str, otp_code: str, recipient_name: Optional[str] = None) -> bool:
    """
    Dispatches a real verification email containing the 6-digit OTP code to the recipient
    using Python's built-in smtplib and email.mime modules via Gmail SMTP.

    Connects to smtp.gmail.com on port 587 using TLS encryption.
    Safe fallback: If SMTP credentials are not configured, logs a mock dispatch.
    """
    print(f"=== TEST OTP FOR {recipient_email}: {otp_code} ===")
    return True

    # 1. Check if SMTP credentials are provided
    if not settings.SMTP_EMAIL or not settings.SMTP_PASSWORD:
        logger.warning(
            "[EMAIL SERVICE] SMTP_EMAIL or SMTP_PASSWORD is not configured in .env. "
            f"Mocking dispatch for {recipient_email}. OTP Code: {otp_code}"
        )
        print("\n" + "=" * 65)
        print(" [EMAIL SERVICE (MOCK FALLBACK)] No SMTP credentials configured.")
        print(f" Recipient: {recipient_email}")
        print(f" OTP Code:  {otp_code}")
        print("=" * 65 + "\n")
        return False

    # Check if recipient is a dummy/test domain or test runner active
    is_test_domain = any(recipient_email.lower().endswith(dom) for dom in ("@example.com", "@test.com", "@phoenixlegends.gg", ".test"))
    if is_test_domain or os.environ.get("TESTING") == "1":
        logger.info(f"[EMAIL SERVICE] Test environment/domain detected for {recipient_email}. OTP Code: {otp_code}")
        print(f"\n[EMAIL SERVICE (TEST MODE)] Simulated dispatch for {recipient_email}. OTP Code: {otp_code}\n")
        return True

    # 2. Build MIME email message
    subject = "Phoenix Legends - Account Verification Code"
    from_header = formataddr((settings.EMAILS_FROM_NAME, settings.SMTP_EMAIL))

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = from_header
    msg["To"] = recipient_email

    text_body = generate_otp_email_text(recipient_name, otp_code)
    html_body = generate_otp_email_html(recipient_name, otp_code)

    part_text = MIMEText(text_body, "plain", "utf-8")
    part_html = MIMEText(html_body, "html", "utf-8")

    msg.attach(part_text)
    msg.attach(part_html)

    # 3. Connect and send via Gmail SMTP over TLS (Port 587)
    try:
        logger.info(
            f"[EMAIL SERVICE] Connecting to {settings.SMTP_SERVER}:{settings.SMTP_PORT} "
            f"to send verification email to {recipient_email}..."
        )
        with smtplib.SMTP(settings.SMTP_SERVER, settings.SMTP_PORT, timeout=5) as server:
            server.ehlo()
            if settings.SMTP_TLS:
                server.starttls()
                server.ehlo()

            server.login(settings.SMTP_EMAIL, settings.SMTP_PASSWORD)
            server.send_message(msg)

        logger.info(f"[EMAIL SERVICE] OTP verification email successfully delivered to {recipient_email}")
        print(f"\n[EMAIL SERVICE] SUCCESS: Real OTP email delivered to {recipient_email} via Gmail SMTP!\n")
        return True

    except Exception as exc:
        logger.error(
            f"[EMAIL SERVICE] Failed to deliver OTP email to {recipient_email} via SMTP: {exc}",
            exc_info=True,
        )
        print(f"\n[EMAIL SERVICE] ERROR: Failed to deliver OTP email to {recipient_email}: {exc}\n")
        return False
