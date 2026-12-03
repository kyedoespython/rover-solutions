from flask import flash, redirect, render_template, request, url_for
from flask_limiter.util import get_remote_address

from main.extensions import limiter
from main.src.routes import signup_bp
from main.src.services.user_services import (
    ValidationError,
    create_user,
    validate_signup_form,
)

SIGNUP_PAGE = {"signup_title": "Create an account"}


def _signup_page(status: int = 200):
    return render_template("signup.html", **SIGNUP_PAGE), status


@signup_bp.route("/signup", methods=["GET"])
def signup():
    return _signup_page()


@signup_bp.route("/signup", methods=["POST"])
@limiter.limit("5 per hour", methods=["POST"])
def handle_signup():
    data, errors = validate_signup_form(request.form)
    if errors:
        for message in errors:
            flash(message, "error")
        return _signup_page(400)

    try:
        create_user(**data, ip_address=get_remote_address())
    except ValidationError:
        # Vague on purpose: do not reveal whether an account already exists.
        flash("Unable to create an account. Please try again.", "error")
        return _signup_page(400)

    flash("Your account has been created. You can now log in.", "success")
    return redirect(url_for("login.login"))
