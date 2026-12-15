from urllib.parse import urljoin, urlsplit

from flask import current_app, jsonify, request, session
from flask_limiter.util import get_remote_address
from flask_login import current_user, login_user

from main.extensions import limiter
from main.src.routes import login_bp
from main.src.services.user_services import (
    authenticate_user,
    record_login,
    update_user_ip,
)


# Only allow redirects back to this application.
def _is_safe_next_url(target):
    if not target:
        return False
    host_url = urlsplit(request.host_url)
    redirect_url = urlsplit(urljoin(request.host_url, target))
    return (
        redirect_url.scheme in {"http", "https"}
        and host_url.netloc == redirect_url.netloc
    )


# --- Routes ----------------------------------------------------------------


# Sign in with email and password.
@login_bp.post("/login")
@limiter.limit("10 per minute", methods=["POST"])
def handle_login():
    if current_user.is_authenticated:
        # Treat a repeat login as a normal success so clients do not surface
        # an "already logged in" notice right after signing in.
        return jsonify(
            ok=True,
            message="You have been logged in successfully.",
            category="success",
            redirect="/",
        )

    user = authenticate_user(
        request.form.get("email"),
        request.form.get("password"),
    )
    if user is not None:
        remember = request.form.get("remember", "no") in {"yes", "true", "1", "on"}
        # Rotate the server-side session identifier after authentication to
        # prevent a pre-login session from being reused (session fixation).
        current_app.session_interface.regenerate(session)
        login_user(user, remember=remember)
        update_user_ip(user, get_remote_address())
        record_login(user)

        next_url = request.args.get("next") or request.form.get("next")
        redirect_to = next_url if _is_safe_next_url(next_url) else "/"

        return jsonify(
            ok=True,
            message="You have been logged in successfully.",
            category="success",
            redirect=redirect_to,
        )

    # Vague on purpose: do not reveal whether the email or password was wrong.
    return jsonify(ok=False, errors=["Invalid credentials."]), 401
