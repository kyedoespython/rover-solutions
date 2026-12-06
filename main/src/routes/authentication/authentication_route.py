import os
import secrets
from datetime import datetime, timedelta, timezone

from flask import current_app, jsonify, request
from flask_login import current_user, logout_user

from main.extensions import get_supabase_client, limiter
from main.src.routes import auth_bp
from main.src.services.user_services import clear_user_ip

# Emailed auth codes expire quickly and can only be used once.
AUTH_CODE_TTL = timedelta(minutes=10)


def _generate_auth_code():
    return secrets.randbelow(90_000_000) + 10_000_000


def _parse_timestamp(value):
    # PostgREST returns timestamptz columns as ISO 8601 strings.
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


def _send_auth_code(email, code):
    import resend

    api_key = os.environ.get("RESEND_API_KEY")
    if not api_key:
        current_app.logger.error("RESEND_API_KEY is not set; auth code was not sent.")
        return

    resend.api_key = api_key
    try:
        resend.Emails.send(
            {
                "from": "onboarding@resend.dev",
                "to": [email],
                "subject": "Your auth code",
                "html": f"<p>Your auth code is <strong>{code}</strong>.</p>",
            }
        )
    except Exception as exc:
        current_app.logger.error("Failed to send auth code: %s", exc)


@auth_bp.route("/auth/send-code", methods=["POST"])
@limiter.limit("3 per hour", methods=["POST"])
def send_auth_code():
    if not current_user.is_authenticated:
        return (
            jsonify(
                ok=False,
                errors=["You must be signed in to receive an auth code."],
            ),
            401,
        )

    code = _generate_auth_code()
    now = datetime.now(timezone.utc)

    client = get_supabase_client()
    if client is None:
        return (
            jsonify(
                ok=False,
                errors=["Unable to send an auth code. Please try again."],
            ),
            500,
        )

    # Store the code with its validity window before emailing it, so a code is
    # never delivered unless the database accepted it.
    try:
        client.table("authentiation").upsert(
            {
                "auth_id": current_user.id,
                "authentication_code": code,
                "auth_code_created_at": now.isoformat(),
                "auth_code_expires_at": (now + AUTH_CODE_TTL).isoformat(),
            }
        ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to store auth code: %s", exc)
        return (
            jsonify(
                ok=False,
                errors=["Unable to send an auth code. Please try again."],
            ),
            500,
        )

    _send_auth_code(current_user.email, code)

    return jsonify(
        ok=True,
        message="auth code sent to your inbox",
        category="success",
    )


@auth_bp.route("/auth/verify", methods=["POST"])
@limiter.limit("10 per minute", methods=["POST"])
def verify_auth_code():
    if not current_user.is_authenticated:
        return jsonify(ok=False, errors=["Invalid auth code."]), 401

    entered = (request.form.get("auth_code") or "").strip()

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Invalid auth code."]), 400

    res = (
        client.table("authentiation")
        .select("*")
        .eq("auth_id", current_user.id)
        .execute()
    )
    rows = res.data or []
    row = rows[0] if rows else {}

    # Prefer the stored expiry; fall back to created_at + TTL for older rows.
    expires_at = _parse_timestamp(row.get("auth_code_expires_at"))
    if expires_at is None:
        created_at = _parse_timestamp(row.get("auth_code_created_at"))
        if created_at is not None:
            expires_at = created_at + AUTH_CODE_TTL

    stored_code = row.get("authentication_code")
    now = datetime.now(timezone.utc)

    # Fail closed on a missing code, a missing/expired window, or a mismatch.
    # Compare in constant time so response timing does not leak the code.
    if (
        stored_code is None
        or expires_at is None
        or now >= expires_at
        or not secrets.compare_digest(
            str(stored_code).encode(), entered.encode()
        )
    ):
        return jsonify(ok=False, errors=["Invalid or expired auth code."]), 400

    # Consume the code so it cannot be replayed.
    client.table("authentiation").update(
        {
            "authenticated": True,
            "authenticated_at": now.isoformat(),
            "authentication_code": None,
            "auth_code_expires_at": None,
        }
    ).eq("auth_id", current_user.id).execute()

    return jsonify(
        ok=True,
        message="Authentication successful.",
        category="success",
    )


@auth_bp.route("/auth/logout", methods=["POST"])
def logout():
    if not current_user.is_authenticated:
        return jsonify(ok=False, errors=["You are not logged in."]), 401

    clear_user_ip(current_user)
    logout_user()

    return jsonify(
        ok=True,
        message="You have been logged out.",
        category="success",
        redirect="/",
    )
