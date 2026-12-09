from datetime import datetime, timezone

from flask import current_app, jsonify, request
from flask_login import current_user

from main.extensions import get_supabase_client, limiter
from main.src.routes import contact_bp
from main.src.services.user_services import (
    ValidationError,
    get_user_by_email,
    validate_email,
)

SUBJECT_MAX_LENGTH = 200
MESSAGE_MAX_LENGTH = 5000


# --- Routes ----------------------------------------------------------------


# Store a contact message, signed in or anonymous.
@contact_bp.post("/contact")
@limiter.limit("5 per hour", methods=["POST"])
def handle_contact():
    subject = (request.form.get("subject") or "").strip()
    message = (request.form.get("message") or "").strip()

    if not subject:
        return jsonify(ok=False, errors=["Please enter a subject."]), 400
    if len(subject) > SUBJECT_MAX_LENGTH:
        return (
            jsonify(
                ok=False,
                errors=[
                    f"Subject must be {SUBJECT_MAX_LENGTH} characters or fewer."
                ],
            ),
            400,
        )
    if not message:
        return jsonify(ok=False, errors=["Please enter a message."]), 400
    if len(message) > MESSAGE_MAX_LENGTH:
        return (
            jsonify(
                ok=False,
                errors=[
                    f"Message must be {MESSAGE_MAX_LENGTH} characters or fewer."
                ],
            ),
            400,
        )

    client = get_supabase_client()
    if client is None:
        return (
            jsonify(
                ok=False,
                errors=["Unable to send your message. Please try again."],
            ),
            500,
        )

    # contact_email is nullable, so a signed-out visitor may leave it blank to
    # send an anonymous message. It still references accounts.account_email, so
    # a supplied address must belong to an account.
    if current_user.is_authenticated:
        email = current_user.email
        user_id = current_user.id
    else:
        raw_email = (request.form.get("email") or "").strip()
        email = None
        user_id = None

        if raw_email:
            try:
                email = validate_email(raw_email)
            except ValidationError as exc:
                return jsonify(ok=False, errors=[exc.message]), 400

            account = get_user_by_email(email)
            if account is None:
                return (
                    jsonify(
                        ok=False,
                        errors=[
                            "Use the email address linked to your account, "
                            "or leave the email blank."
                        ],
                    ),
                    400,
                )
            user_id = account.id

    try:
        client.table("contact").insert(
            {
                "contact_subject": subject,
                "contact_message": message,
                "contact_email": email,
                "user_id": user_id,
                "contact_created_at": datetime.now(timezone.utc).isoformat(),
            }
        ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to store contact message: %s", exc)
        return (
            jsonify(
                ok=False,
                errors=["Unable to send your message. Please try again."],
            ),
            500,
        )

    return jsonify(
        ok=True,
        message="Thank you! Your message has been received.",
        category="success",
    )
