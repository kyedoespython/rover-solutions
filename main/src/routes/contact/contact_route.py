from flask import current_app, flash, redirect, render_template, request, url_for

from main.extensions import get_supabase_client, limiter
from main.src.routes import contact_bp

SUBJECT_MAX_LENGTH = 200
MESSAGE_MAX_LENGTH = 5000


@contact_bp.route("/contact", methods=["GET"])
def contact():
    return render_template("contact.html")


@contact_bp.route("/contact", methods=["POST"])
@limiter.limit("5 per hour", methods=["POST"])
def handle_contact():
    subject = (request.form.get("subject") or "").strip()
    message = (request.form.get("message") or "").strip()

    if not subject:
        flash("Please enter a subject.", "error")
        return render_template("contact.html"), 400
    if len(subject) > SUBJECT_MAX_LENGTH:
        flash(f"Subject must be {SUBJECT_MAX_LENGTH} characters or fewer.", "error")
        return render_template("contact.html"), 400
    if not message:
        flash("Please enter a message.", "error")
        return render_template("contact.html"), 400
    if len(message) > MESSAGE_MAX_LENGTH:
        flash(f"Message must be {MESSAGE_MAX_LENGTH} characters or fewer.", "error")
        return render_template("contact.html"), 400

    client = get_supabase_client()
    if client is None:
        flash("Unable to send your message. Please try again.", "error")
        return render_template("contact.html"), 500

    try:
        client.table("contact").insert(
            {"subject": subject, "message": message}
        ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to store contact message: %s", exc)
        flash("Unable to send your message. Please try again.", "error")
        return render_template("contact.html"), 500

    flash("Thank you! Your message has been received.", "success")
    return redirect(url_for("contact.contact"))
