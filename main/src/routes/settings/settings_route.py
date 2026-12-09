# Settings routes: change the signed-in account's password and email address.
#
# Both actions require the current session (via require_login) and are rate
# limited. Changing the password requires the current password so a stolen
# session cannot silently take over the account. Changing the email is a
# two-step flow: a code is emailed to the new address, then confirmed; the
# pending change lives in the server-side session so no schema change is needed.
import secrets
from datetime import datetime, timedelta, timezone

from flask import current_app, jsonify, request, session
from flask_login import current_user

from main.extensions import get_supabase_client, limiter
from main.src.routes import settings_bp
from main.src.routes.common import require_login
from main.src.services import email_templates
from main.src.services.email_sender import send_email
from main.src.services.user_services import (
    ValidationError,
    get_user_by_email,
    hash_password,
    validate_email,
    validate_password,
    verify_password,
)

# An email-change code only lives for 10 minutes before it expires.
EMAIL_CHANGE_TTL = timedelta(minutes=10)


# Generate an 8-digit numeric code (same shape as the auth codes).
def _generate_code():
    return secrets.randbelow(90_000_000) + 10_000_000


# Parse a timestamp string into a timezone-aware datetime, or None.
def _parse_timestamp(value):
    if not value:
        return None
    if isinstance(value, datetime):
        parsed = value
    else:
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except ValueError:
            return None

    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


# --- Routes ----------------------------------------------------------------


# Change the password while signed in. Requires the current password so a stolen
# session cannot silently change it.
@settings_bp.post("/settings/change-password")
@limiter.limit("10 per minute", methods=["POST"])
def change_password():
    denied = require_login()
    if denied:
        return denied

    current_password = request.form.get("current_password") or ""
    new_password = request.form.get("new_password") or ""

    if not verify_password(current_user.password, current_password):
        return (
            jsonify(ok=False, errors=["Current password is incorrect."]),
            401,
        )

    try:
        validate_password(new_password)
    except ValidationError as exc:
        return jsonify(ok=False, errors=[exc.message]), 400

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to update your password."]), 500

    try:
        client.table("accounts").update(
            {"account_password": hash_password(new_password)}
        ).eq("user_id", current_user.id).execute()
    except Exception as exc:
        current_app.logger.error("Failed to change password: %s", exc)
        return jsonify(ok=False, errors=["Unable to update your password."]), 500

    # Notify the account's current address, so the real owner can react if this
    # change was not theirs. Best effort: log the failure but do not block.
    notify_subject, notify_text, notify_html = email_templates.password_changed_email()
    notify_sent, notify_error = send_email(
        current_user.email, notify_subject, notify_text, notify_html
    )
    if not notify_sent:
        current_app.logger.error(
            "Failed to send the password-changed notice to %s: %s",
            current_user.email,
            notify_error,
        )

    return jsonify(
        ok=True,
        message="Your password has been updated.",
        category="success",
    )


# Begin an email change: email a confirmation code to the new address.
@settings_bp.post("/settings/request-email-change")
@limiter.limit("3 per hour", methods=["POST"])
def request_email_change():
    denied = require_login()
    if denied:
        return denied

    raw_email = (request.form.get("new_email") or "").strip()
    try:
        new_email = validate_email(raw_email)
    except ValidationError as exc:
        return jsonify(ok=False, errors=[exc.message]), 400

    if new_email == current_user.email:
        return (
            jsonify(ok=False, errors=["That is already your email address."]),
            400,
        )

    if get_user_by_email(new_email) is not None:
        return (
            jsonify(ok=False, errors=["That email address is already in use."]),
            400,
        )

    code = _generate_code()
    now = datetime.now(timezone.utc)

    # Hold the pending change in the server-side session (short-lived) so the
    # code never reaches the browser and no schema change is required.
    session["pending_email_change"] = {
        "email": new_email,
        "code": code,
        "at": now.isoformat(),
    }

    minutes = max(1, int(EMAIL_CHANGE_TTL.total_seconds() // 60))
    subject, text, html = email_templates.email_change_email(code, minutes)
    sent, send_error = send_email(new_email, subject, text, html)

    if not sent:
        session.pop("pending_email_change", None)
        return (
            jsonify(ok=False, errors=[send_error or "Unable to send the code."]),
            502,
        )

    # Also notify the account's current address, so the real owner can react if
    # this change was not theirs. Best effort: log the failure but do not block.
    warn_subject, warn_text, warn_html = email_templates.email_change_warning_email(
        new_email
    )
    warn_sent, warn_error = send_email(
        current_user.email, warn_subject, warn_text, warn_html
    )
    if not warn_sent:
        current_app.logger.error(
            "Failed to send the email-change warning to %s: %s",
            current_user.email,
            warn_error,
        )

    return jsonify(
        ok=True,
        message="A confirmation code has been sent to your new address.",
        category="success",
        email_change_expires_in=int(EMAIL_CHANGE_TTL.total_seconds()),
    )


# Confirm the pending email change using the emailed code.
@settings_bp.post("/settings/confirm-email-change")
@limiter.limit("10 per minute", methods=["POST"])
def confirm_email_change():
    denied = require_login()
    if denied:
        return denied

    pending = session.get("pending_email_change")
    if not isinstance(pending, dict):
        return (
            jsonify(ok=False, errors=["No email change is in progress."]),
            400,
        )

    created_at = _parse_timestamp(pending.get("at"))
    if created_at is None or datetime.now(timezone.utc) >= created_at + EMAIL_CHANGE_TTL:
        session.pop("pending_email_change", None)
        return (
            jsonify(ok=False, errors=["That code has expired. Request a new one."]),
            400,
        )

    entered = (request.form.get("code") or "").strip()
    stored_code = str(pending.get("code") or "")
    # Compare in constant time so response timing does not leak the code.
    if not secrets.compare_digest(stored_code, entered):
        return jsonify(ok=False, errors=["Invalid code."]), 400

    new_email = pending.get("email")
    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to update your email."]), 500

    try:
        client.table("accounts").update(
            {"account_email": new_email}
        ).eq("user_id", current_user.id).execute()
    except Exception as exc:
        current_app.logger.error("Failed to change email: %s", exc)
        return jsonify(ok=False, errors=["Unable to update your email."]), 500

    session.pop("pending_email_change", None)
    return jsonify(
        ok=True,
        message="Your email address has been updated.",
        category="success",
    )
