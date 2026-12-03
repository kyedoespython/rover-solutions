import os
import secrets
from datetime import datetime, timezone

from flask import current_app, flash, redirect, render_template, request, url_for
from flask_login import current_user, login_required, logout_user

from main.extensions import get_supabase_client
from main.src.routes import auth_bp
from main.src.services.user_services import clear_user_ip


def _generate_auth_code():
    return secrets.randbelow(90_000_000) + 10_000_000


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


@auth_bp.route("/auth", methods=["GET"])
def auth_page():
    return render_template("auth.html")


@auth_bp.route("/auth/send-code", methods=["POST"])
def send_auth_code():
    if not current_user.is_authenticated:
        flash("You must be signed in to receive an auth code.", "error")
        return redirect(url_for("auth.auth_page"))

    code = _generate_auth_code()
    _send_auth_code(current_user.email, code)

    client = get_supabase_client()
    if client is not None:
        client.table("verification").upsert(
            {
                "auth_id": current_user.id,
                "authentication_code": str(code),
                "authenticated": False,
            }
        ).execute()

    flash("auth code sent to your inbox", "success")
    return redirect(url_for("auth.auth_page"))


@auth_bp.route("/auth/verify", methods=["POST"])
def verify_auth_code():
    if not current_user.is_authenticated:
        flash("Invalid auth code.", "error")
        return redirect(url_for("auth.auth_page"))

    entered = (request.form.get("auth_code") or "").strip()

    client = get_supabase_client()
    if client is None:
        flash("Invalid auth code.", "error")
        return redirect(url_for("auth.auth_page"))

    res = client.table("verification").select("*").eq("auth_id", current_user.id).execute()
    rows = res.data or []

    if rows and str(rows[0].get("authentication_code")) == entered:
        client.table("verification").update(
            {
                "authenticated": True,
                "authenticated_at": datetime.now(timezone.utc).isoformat(),
            }
        ).eq("auth_id", current_user.id).execute()
        flash("Authentication successful.", "success")
    else:
        flash("Invalid auth code.", "error")

    return redirect(url_for("auth.auth_page"))


@auth_bp.route("/auth/logout", methods=["POST"])
@login_required
def logout():
    clear_user_ip(current_user)
    logout_user()
    flash("You have been logged out.", "success")
    return redirect(url_for("home.home_route"))
