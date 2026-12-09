# Shared email transport: sends a rendered message via Resend or any SMTP relay.
#
# Both the authentication flow (auth codes) and the settings flow (email-change
# confirmation) send transactional emails, so the actual delivery lives here in
# one place. SMTP wins when configured; otherwise Resend is used.
import os

from flask import current_app

# From address for transactional emails. Defaults to this deployment's verified
# Resend sender so a deploy works without extra config; override with
# AUTH_EMAIL_FROM (or SMTP_USER when using a relay).
FROM_EMAIL = (
    os.environ.get("AUTH_EMAIL_FROM")
    or os.environ.get("SMTP_USER")
    or "Festre <no-reply@rover-solutions.com>"
)


# Send a pre-rendered message. Returns (sent, error_message) where error_message
# is None on success and a public, generic message otherwise.
def send_email(email: str, subject: str, text: str, html: str):
    # SMTP wins when configured; otherwise fall back to Resend.
    if os.environ.get("SMTP_HOST"):
        return _send_via_smtp(email, subject, text, html)
    return _send_via_resend(email, subject, text, html)


def _send_via_resend(email: str, subject: str, text: str, html: str):
    import resend  # email client

    api_key = os.environ.get("RESEND_API_KEY")
    if not api_key:
        current_app.logger.error("RESEND_API_KEY is not set; email was not sent.")
        return False, "Email delivery is not configured."

    resend.api_key = api_key
    try:
        resend.Emails.send(
            {
                "from": FROM_EMAIL,
                "to": [email],
                "subject": subject,
                "text": text,
                "html": html,
            }
        )
    except Exception as exc:
        # The usual cause is an unverified Resend domain: until one is verified,
        # Resend rejects every recipient except the account owner. Log the real
        # error for the operator but keep the public message generic.
        current_app.logger.error(
            "Failed to send email to %s from %s: %s",
            email,
            FROM_EMAIL,
            exc,
        )
        return False, "We couldn't send the email. Please try again later."
    return True, None


# Send through any SMTP relay (Brevo, Gmail, SendGrid, ...). Providers that
# allow single-sender verification (rather than a whole domain) let the app
# email arbitrary addresses without owning a domain.
def _send_via_smtp(email: str, subject: str, text: str, html: str):
    import smtplib
    from email.message import EmailMessage

    host = os.environ.get("SMTP_HOST")
    try:
        port = int(os.environ.get("SMTP_PORT", "587"))
    except ValueError:
        port = 587
    user = os.environ.get("SMTP_USER")
    password = os.environ.get("SMTP_PASSWORD")
    use_tls = os.environ.get("SMTP_USE_TLS", "true").strip().lower() not in {
        "0",
        "false",
        "no",
        "off",
    }

    message = EmailMessage()
    message["From"] = FROM_EMAIL
    message["To"] = email
    message["Subject"] = subject
    message.set_content(text)
    message.add_alternative(html, subtype="html")

    try:
        with smtplib.SMTP(host, port, timeout=20) as server:
            if use_tls:
                server.starttls()
            if user and password:
                server.login(user, password)
            server.send_message(message)
    except Exception as exc:
        current_app.logger.error(
            "Failed to send email to %s via SMTP %s:%s: %s",
            email,
            host,
            port,
            exc,
        )
        return False, "We couldn't send the email. Please try again later."
    return True, None
