from flask import current_app, jsonify, request

from main.extensions import get_supabase_client, limiter
from main.src.routes import contact_bp

SUBJECT_MAX_LENGTH = 200
MESSAGE_MAX_LENGTH = 5000


@contact_bp.route("/contact", methods=["POST"])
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

    try:
        client.table("contact").insert(
            {"subject": subject, "message": message}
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
