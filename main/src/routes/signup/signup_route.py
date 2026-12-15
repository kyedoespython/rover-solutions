from datetime import datetime, timezone

from flask import jsonify, request, session
from flask_limiter.util import get_remote_address

from main.extensions import limiter
from main.src.routes import signup_bp
from main.src.services.user_services import (
    ValidationError,
    create_user,
    record_signup,
    update_user_ip,
    validate_signup_form,
)


# --- Routes ----------------------------------------------------------------


# Create an account and let this browser request its first auth code.
@signup_bp.post("/signup")
@limiter.limit("5 per hour", methods=["POST"])
def handle_signup():
    data, errors = validate_signup_form(request.form)
    if errors:
        return jsonify(ok=False, errors=errors), 400

    try:
        user = create_user(**data)
    except ValidationError:
        # Vague on purpose: do not reveal whether an account already exists.
        return (
            jsonify(
                ok=False,
                errors=["Unable to create an account. Please try again."],
            ),
            400,
        )

    # Link the new account to the request's (hashed) IP address.
    update_user_ip(user, get_remote_address())
    record_signup(user)

    # Let this browser request its first auth code before logging in. The
    # marker is short-lived and read by the auth-code endpoints.
    session["pending_auth"] = {
        "user_id": str(user.user_id),
        "email": user.email,
        "at": datetime.now(timezone.utc).isoformat(),
    }

    return jsonify(
        ok=True,
        message="Your account has been created. Check your inbox for your auth code.",
        category="success",
        redirect="/auth",
    )
