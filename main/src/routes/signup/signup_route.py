from flask import jsonify, request
from flask_limiter.util import get_remote_address

from main.extensions import limiter
from main.src.routes import signup_bp
from main.src.services.user_services import (
    ValidationError,
    create_user,
    validate_signup_form,
)


@signup_bp.route("/signup", methods=["POST"])
@limiter.limit("5 per hour", methods=["POST"])
def handle_signup():
    data, errors = validate_signup_form(request.form)
    if errors:
        return jsonify(ok=False, errors=errors), 400

    try:
        create_user(**data, ip_address=get_remote_address())
    except ValidationError:
        # Vague on purpose: do not reveal whether an account already exists.
        return (
            jsonify(
                ok=False,
                errors=["Unable to create an account. Please try again."],
            ),
            400,
        )

    return jsonify(
        ok=True,
        message="Your account has been created. You can now log in.",
        category="success",
        redirect="/login",
    )
