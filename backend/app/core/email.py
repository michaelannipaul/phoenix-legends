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
import requests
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
    Dispatches verification email using Brevo HTTP API to bypass Render SMTP blocks.
    """
    api_key = os.getenv("BREVO_API_KEY") 
    
    if not api_key:
        print(f"=== TEST OTP FOR {recipient_email}: {otp_code} ===")
        logger.warning("BREVO_API_KEY not found. Printed OTP to console instead.")
        return True

    url = "https://api.brevo.com/v3/smtp/email"
    headers = {
        "accept": "application/json",
        "api-key": api_key,
        "content-type": "application/json"
    }
    
    # Render both HTML and plain-text versions to improve deliverability
    html_content = generate_otp_email_html(recipient_name, otp_code)
    text_content = generate_otp_email_text(recipient_name, otp_code)

    payload = {
        # IMPORTANT: Change this to the exact email you verified on Brevo!
        "sender": {"name": "Phoenix Legends", "email": "aniruddhap626@gmail.com"}, 
        "to": [{"email": recipient_email, "name": recipient_name or "Competitor"}],
        "subject": "Phoenix Legends - Account Verification Code",
        "htmlContent": html_content,
        "textContent": text_content,
    }

    try:
        response = requests.post(url, json=payload, headers=headers, timeout=10)
        response.raise_for_status()
        logger.info(f"[EMAIL SERVICE] Brevo HTTP email successfully delivered to {recipient_email}")
        return True
    except Exception as exc:
        logger.error(f"[EMAIL SERVICE] Failed to deliver Brevo HTTP email: {exc}")
        return False


def send_inquiry_notification_email(name: str, email: str, message: str) -> bool:
    """
    Sends an administrative email notification directly to aniruddhap626@gmail.com
    when a user submits an inquiry on the Contact Us form.
    
    Email Subject: 'New Phoenix Legends Inquiry from [User Name]'
    Body: User's email address and message.
    """
    admin_email = "aniruddhap626@gmail.com"
    subject = f"New Phoenix Legends Inquiry from {name}"

    plain_text_body = (
        f"New Phoenix Legends Inquiry\n"
        f"===========================\n\n"
        f"Submitter Name: {name}\n"
        f"Submitter Email: {email}\n\n"
        f"Message:\n{message}\n\n"
        f"--\nPhoenix Legends Platform Notification"
    )

    html_body = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>{subject}</title>
</head>
<body style="margin: 0; padding: 20px; background-color: #0b0b0e; font-family: sans-serif; color: #e5e5e7;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #121217; border: 1px solid #ff5500; border-radius: 14px; overflow: hidden; padding: 28px;">
    <h2 style="color: #ff5500; margin-top: 0; font-size: 22px; text-transform: uppercase; letter-spacing: 1px;">
      🔥 New Phoenix Legends Inquiry
    </h2>
    <div style="margin: 16px 0; padding: 12px 16px; background: #181820; border-radius: 8px; font-size: 14px;">
      <p style="margin: 4px 0;"><strong>Name:</strong> {name}</p>
      <p style="margin: 4px 0;"><strong>Email:</strong> <a href="mailto:{email}" style="color: #ff5500; text-decoration: none;">{email}</a></p>
    </div>
    <div style="margin-top: 20px;">
      <p style="font-size: 13px; font-weight: bold; color: #a1a1aa; text-transform: uppercase;">User Message:</p>
      <div style="background-color: #0a0a0d; border-left: 4px solid #ff5500; padding: 16px; border-radius: 6px; font-size: 14px; line-height: 1.6; color: #ffffff; white-space: pre-wrap;">{message}</div>
    </div>
    <p style="margin-top: 24px; font-size: 11px; color: #71717a; border-top: 1px solid #23232a; padding-top: 14px;">
      This notification was generated automatically from the Phoenix Legends Contact Us desk.
    </p>
  </div>
</body>
</html>"""

    # 1. Primary: Dispatch via configured SMTP server
    smtp_user = settings.SMTP_EMAIL or os.getenv("SMTP_EMAIL") or "aniruddhap626@gmail.com"
    smtp_pass = settings.SMTP_PASSWORD or os.getenv("SMTP_PASSWORD")

    if smtp_user and smtp_pass:
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = formataddr(("Phoenix Legends Support Desk", smtp_user))
            msg["To"] = admin_email
            msg["Reply-To"] = email

            msg.attach(MIMEText(plain_text_body, "plain"))
            msg.attach(MIMEText(html_body, "html"))

            with smtplib.SMTP(settings.SMTP_SERVER, settings.SMTP_PORT, timeout=10) as server:
                if settings.SMTP_TLS:
                    server.starttls()
                server.login(smtp_user, smtp_pass)
                server.send_message(msg)

            logger.info(f"[EMAIL SERVICE] Inquiry notification sent via SMTP to {admin_email}")
            return True
        except Exception as exc:
            logger.error(f"[EMAIL SERVICE] SMTP dispatch error: {exc}")

    # 2. Secondary fallback: Brevo API if available
    api_key = os.getenv("BREVO_API_KEY")
    if api_key:
        try:
            url = "https://api.brevo.com/v3/smtp/email"
            headers = {
                "accept": "application/json",
                "api-key": api_key,
                "content-type": "application/json",
            }
            payload = {
                "sender": {"name": "Phoenix Legends Support", "email": "aniruddhap626@gmail.com"},
                "to": [{"email": admin_email, "name": "Super Admin"}],
                "replyTo": {"email": email, "name": name},
                "subject": subject,
                "htmlContent": html_body,
                "textContent": plain_text_body,
            }
            response = requests.post(url, json=payload, headers=headers, timeout=10)
            response.raise_for_status()
            logger.info(f"[EMAIL SERVICE] Inquiry notification sent via Brevo to {admin_email}")
            return True
        except Exception as exc:
            logger.error(f"[EMAIL SERVICE] Brevo HTTP dispatch failed: {exc}")

    logger.warning(
        f"[EMAIL SERVICE] Neither SMTP credentials nor Brevo key available. Inquiry logged: {subject} | {email}"
    )
    return True
