# Voice recording and transcription routes.
#
# Audio is captured in the browser with the MediaRecorder API; this blueprint
# is the server side of the "Festre Voice" pipeline. It transcribes uploaded
# audio through Groq's hosted Whisper API and persists recording metadata.
#
# The `recordings` and `transcriptions` tables are placeholders (see Future.md)
# until the database schema for the voice feature is finalised.

import os

from flask import current_app, jsonify, request
from flask_login import current_user

from main.extensions import get_supabase_client, limiter
from main.src.routes import voice_bp

# Groq's hosted Whisper model used for transcription.
WHISPER_MODEL = "whisper-large-v3-turbo"


def _groq_client():
    # Lazy-import so the application still boots when the package is missing;
    # the endpoint then returns a clear "not configured" error instead of a
    # raw import failure.
    try:
        import groq
    except ImportError:
        return None

    api_key = os.environ.get("GROQ_API_KEY")
    if not api_key:
        return None
    return groq.Groq(api_key=api_key)


@voice_bp.route("/voice/transcribe", methods=["POST"])
@limiter.limit("10 per minute", methods=["POST"])
def transcribe_audio():
    """Transcribe an uploaded audio file and return its text.

    The file is streamed straight to Groq, so it never has to be written to
    disk on the server.
    """
    client = _groq_client()
    if client is None:
        current_app.logger.error("GROQ_API_KEY is not set; cannot transcribe.")
        return (
            jsonify(ok=False, errors=["Transcription is not configured."]),
            500,
        )

    upload = request.files.get("audio")
    if upload is None or not upload.filename:
        return jsonify(ok=False, errors=["No audio file was provided."]), 400

    try:
        transcript = client.audio.transcriptions.create(
            file=(upload.filename, upload.stream),
            model=WHISPER_MODEL,
            language="en",
            response_format="text",
            temperature=0.0,
        )
    except Exception as exc:
        current_app.logger.error("Whisper transcription failed: %s", exc)
        return (
            jsonify(ok=False, errors=["Transcription failed. Please try again."]),
            500,
        )

    return jsonify(ok=True, transcript=transcript)


@voice_bp.route("/voice/recordings", methods=["POST"])
@limiter.limit("20 per minute", methods=["POST"])
def save_recording():
    """Persist recording metadata for the signed-in user.

    Placeholder: the `recordings` table is not created yet (see Future.md).
    """
    if not current_user.is_authenticated:
        return jsonify(ok=False, errors=["You must be logged in."]), 401

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to save the recording."]), 500

    payload = {
        "user_id": current_user.id,
        "file_name": (request.form.get("file_name") or "").strip(),
        "duration": (request.form.get("duration") or "").strip(),
    }

    try:
        res = client.table("recordings").insert(payload).execute()
    except Exception as exc:
        current_app.logger.error("Failed to save recording: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to save the recording."]),
            500,
        )

    row = (res.data or [None])[0]
    return jsonify(ok=True, recording_id=row["recording_id"] if row else None)


@voice_bp.route("/voice/recordings", methods=["GET"])
def list_recordings():
    """Return the signed-in user's recordings, newest first.

    Placeholder: the `recordings` table is not created yet (see Future.md).
    """
    if not current_user.is_authenticated:
        return jsonify(ok=False, errors=["You must be logged in."]), 401

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to load recordings."]), 500

    try:
        res = (
            client.table("recordings")
            .select("*")
            .eq("user_id", current_user.id)
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as exc:
        current_app.logger.error("Failed to load recordings: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to load recordings."]),
            500,
        )

    return jsonify(ok=True, recordings=res.data or [])


@voice_bp.route("/voice/recordings/<recording_id>", methods=["DELETE"])
def delete_recording(recording_id):
    """Delete one of the signed-in user's recordings.

    Placeholder: the `recordings` table is not created yet (see Future.md).
    """
    if not current_user.is_authenticated:
        return jsonify(ok=False, errors=["You must be logged in."]), 401

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to delete the recording."]), 500

    try:
        client.table("recordings").delete().eq(
            "recording_id", recording_id
        ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to delete recording: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to delete the recording."]),
            500,
        )

    return jsonify(ok=True, message="Recording deleted.")
