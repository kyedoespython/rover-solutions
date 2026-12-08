import os
import secrets
from datetime import datetime, timedelta, timezone
from flask import current_app, jsonify, request, session
from flask_login import current_user, logout_user
from main.extensions import get_supabase_client, limiter
from main.src.routes import auth_bp
from main.src.services.user_services import clear_user_ip, get_user_by_id

# Auth code only lives for 10 minutes before expiry
AUTH_CODE_TTL = timedelta(minutes=10)

# A brand-new signup may request its first code without logging in, but only
# from the browser that signed up and only for a short window. This stops
# outside parties from making the server email codes to other people's accounts.
PENDING_SIGNUP_TTL = timedelta(minutes=10)

# generate an auth code via secrets
def _generate_auth_code():
    return secrets.randbelow(90_000_000) + 10_000_000

# parse a timestamp string into a datetime object with timezone awareness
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

# send the auth code to the users email address via resend api
def _send_auth_code(email, code):
    import resend # email client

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

# Return the account a freshly signed-up browser may act for, or None.
#
# The signup route records a short-lived marker in the server-side session, so
# this only succeeds for the browser that just created the account and only
# while the window is open. The optional email must match the one signed up with.
def _pending_signup_user(email=None):
    pending = session.get("pending_auth")
    if not isinstance(pending, dict):
        return None

    created_at = _parse_timestamp(pending.get("at"))
    if (
        created_at is None
        or datetime.now(timezone.utc) >= created_at + PENDING_SIGNUP_TTL
    ):
        # Expired: forget it so the next request takes the sign-in path.
        session.pop("pending_auth", None)
        return None

    expected_email = (pending.get("email") or "").strip().lower()
    submitted_email = (email or "").strip().lower()
    if submitted_email and submitted_email != expected_email:
        return None

    return get_user_by_id(pending.get("user_id"))


# Resolve the account a request is acting on.
#
# Signed-in users act on their own account; a browser that has just signed up
# may act on the new account until it logs in.
def _request_user():
    if current_user.is_authenticated:
        return current_user
    return _pending_signup_user(request.form.get("email"))


# Store a fresh code for the account.
#
# The table's primary key is auth_id, so a plain upsert on user_id would insert
# a duplicate row on every send. Keep one row per account instead: update the
# existing row when there is one, otherwise insert.
def _issue_auth_code(client, user_id, code, now):
    payload = {
        "user_id": user_id,
        "authenticated": False,
        "authenticated_at": None,
        "authentication_code": code,
        "auth_code_created_at": now.isoformat(),
        "auth_code_expires_at": (now + AUTH_CODE_TTL).isoformat(),
        "auth_code_expired": False,
    }

    existing = (
        client.table("authentication")
        .select("auth_id")
        .eq("user_id", user_id)
        .execute()
        .data
        or []
    )

    if existing:
        client.table("authentication").update(payload).eq(
            "user_id", user_id
        ).execute()
    else:
        client.table("authentication").insert(payload).execute()


# route for sending auth code securely,
# implements rate limiting to 3 requests per hour
@auth_bp.route("/auth/send-code", methods=["POST"])
@limiter.limit("3 per hour", methods=["POST"])
def send_auth_code():
    # No session is required straight after signup, but every other request
    # must come from a signed-in user.
    user = _request_user()
    if user is None:
        return (
            jsonify(
                ok=False,
                errors=["Sign in to request an auth code."],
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
        _issue_auth_code(client, user.id, code, now)
    except Exception as exc:
        current_app.logger.error("Failed to store auth code: %s", exc)
        return (
            jsonify(
                ok=False,
                errors=["Unable to send an auth code. Please try again."],
            ),
            500,
        )

    _send_auth_code(user.email, code)

    return jsonify(
        ok=True,
        message="auth code sent to your inbox",
        category="success",
    )


@auth_bp.route("/auth/verify", methods=["POST"])
@limiter.limit("10 per minute", methods=["POST"])
def verify_auth_code():
    # Same rule as sending: a session, or a fresh signup that has not logged in.
    user = _request_user()
    if user is None:
        return jsonify(ok=False, errors=["Invalid or expired auth code."]), 400

    entered = (request.form.get("auth_code") or "").strip()

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Invalid auth code."]), 400

    res = (
        client.table("authentication")
        .select("*")
        .eq("user_id", user.id)
        .execute()
    )
    rows = res.data or []

    # One row per account is expected, but keep the newest code if older
    # duplicates are still around.
    def _issued_at(row):
        return _parse_timestamp(
            row.get("auth_code_created_at")
        ) or datetime.min.replace(tzinfo=timezone.utc)

    row = max(rows, key=_issued_at) if rows else {}

    # Prefer the stored expiry; fall back to creation + TTL for older rows.
    expires_at = _parse_timestamp(row.get("auth_code_expires_at"))
    if expires_at is None:
        created_at = _parse_timestamp(row.get("auth_code_created_at"))
        if created_at is not None:
            expires_at = created_at + AUTH_CODE_TTL

    stored_code = row.get("authentication_code")
    now = datetime.now(timezone.utc)

    # Fail closed on a missing code or a missing/expired window.
    if stored_code is None or expires_at is None or now >= expires_at:
        # Record that the stored code can no longer be used.
        if row.get("auth_id"):
            try:
                client.table("authentication").update(
                    {"auth_code_expired": True}
                ).eq("auth_id", row["auth_id"]).execute()
            except Exception as exc:
                current_app.logger.error(
                    "Failed to mark the auth code expired: %s", exc
                )
        return jsonify(ok=False, errors=["Invalid or expired auth code."]), 400

    # Compare in constant time so response timing does not leak the code.
    if not secrets.compare_digest(str(stored_code).encode(), entered.encode()):
        return jsonify(ok=False, errors=["Invalid or expired auth code."]), 400

    # Consume the code so it cannot be replayed.
    consumed = {
        "authenticated": True,
        "authenticated_at": now.isoformat(),
        "authentication_code": None,
        "auth_code_expires_at": None,
        "auth_code_expired": True,
    }
    if row.get("auth_id"):
        client.table("authentication").update(consumed).eq(
            "auth_id", row["auth_id"]
        ).execute()
    else:
        client.table("authentication").update(consumed).eq(
            "user_id", user.id
        ).execute()

    # The signup window is no longer needed once the code is verified.
    session.pop("pending_auth", None)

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
