from flask import jsonify
from flask_login import current_user
from flask_wtf.csrf import generate_csrf

from main.src.routes import api_bp
from main.src.services.user_services import is_email_authenticated


# --- Routes ----------------------------------------------------------------


# Report the current session, including whether the email is verified.
@api_bp.get("/session")
def session():
    if current_user.is_authenticated:
        return jsonify(
            authenticated=True,
            # Whether the account has confirmed its email with a one-time code.
            verified=is_email_authenticated(current_user.get_id()),
            user={
                "username": current_user.username,
                "email": current_user.email,
            },
        )

    return jsonify(authenticated=False, verified=False, user=None)


# Issue a CSRF token for the browser.
@api_bp.get("/csrf")
def csrf_token():
    return jsonify(csrf_token=generate_csrf())
