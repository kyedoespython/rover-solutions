# Festre Pipeline routes backed by the Supabase "pipeline_files" table.
#
# A pipeline is a markdown document generated from a voice recording: the
# recording is transcribed with Groq's hosted Whisper model, summarised into
# markdown, and then saved (markdown only, no audio) as a pipeline file owned
# by the signed-in account. The CRUD routes mirror the Build markdown routes.

import uuid
from datetime import datetime, timezone

from flask import current_app, jsonify, request
from flask_login import current_user

from main.extensions import get_supabase_client, limiter
from main.src.routes import pipeline_bp
from main.src.routes.common import require_login
from main.src.services import voice_ai

PIPELINE_TABLE = "pipeline_files"

TITLE_MAX_LENGTH = 120
DESCRIPTION_MAX_LENGTH = 500
MARKDOWN_MAX_LENGTH = 20000
MAX_PIPELINES_PER_USER = 100


# --- Helpers ---------------------------------------------------------------


def _is_uuid(value) -> bool:
    try:
        uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return False
    return True


def _validate_fields(form):
    title = (form.get("title") or "").strip()
    description = (form.get("description") or "").strip()
    markdown = (form.get("markdown") or "").replace("\r\n", "\n").strip()

    if not title:
        return None, "Please enter a pipeline title."
    if len(title) > TITLE_MAX_LENGTH:
        return None, f"Titles must be {TITLE_MAX_LENGTH} characters or fewer."
    if len(description) > DESCRIPTION_MAX_LENGTH:
        return (
            None,
            f"Descriptions must be {DESCRIPTION_MAX_LENGTH} characters or fewer.",
        )
    if not markdown:
        return None, "Please enter the pipeline markdown."
    if len(markdown) > MARKDOWN_MAX_LENGTH:
        return (
            None,
            f"Pipeline markdown must be {MARKDOWN_MAX_LENGTH} characters or fewer.",
        )

    return {
        "pipeline_title": title,
        "pipeline_description": description or None,
        "pipeline_markdown": markdown,
    }, None


def _serialize_pipeline(row):
    return {
        "pipeline_id": row.get("pipeline_id"),
        "pipeline_title": row.get("pipeline_title"),
        "pipeline_description": row.get("pipeline_description"),
        "pipeline_markdown": row.get("pipeline_markdown"),
        "pipeline_created_at": row.get("pipeline_created_at"),
        "pipeline_updated_at": row.get("pipeline_updated_at"),
    }


# --- Pipeline markdown CRUD -------------------------------------------------


@pipeline_bp.post("/pipeline/summarize")
@limiter.limit("10 per minute", methods=["POST"])
def summarize_recording():
    denied = require_login()
    if denied:
        return denied

    upload = request.files.get("audio")
    if upload is None or not upload.filename:
        return jsonify(ok=False, errors=["No audio file was provided."]), 400

    file_tuple, upload_error = voice_ai.prepare_audio_upload(upload)
    if upload_error:
        return jsonify(ok=False, errors=[upload_error]), 400

    try:
        transcript = voice_ai.transcribe(file_tuple)
    except RuntimeError:
        current_app.logger.error(
            "No Groq key is set; cannot transcribe the recording."
        )
        return (
            jsonify(ok=False, errors=["Transcription is not configured."]),
            500,
        )
    except Exception as exc:
        current_app.logger.error("Whisper transcription failed: %s", exc)
        return (
            jsonify(ok=False, errors=["Transcription failed. Please try again."]),
            500,
        )

    if not transcript:
        return (
            jsonify(
                ok=False,
                errors=["Whisper could not find any speech in that recording."],
            ),
            422,
        )

    topic, summary = voice_ai.summarize(transcript, current_app.logger)
    return jsonify(
        ok=True,
        message="Summary generated.",
        topic=topic,
        transcript=transcript,
        summary=summary,
        markdown=summary,
    )


@pipeline_bp.get("/pipeline")
def list_pipelines():
    denied = require_login()
    if denied:
        return denied

    client = get_supabase_client()
    if client is None:
        return (
            jsonify(ok=False, errors=["Unable to load your pipeline files."]),
            500,
        )

    try:
        rows = (
            client.table(PIPELINE_TABLE)
            .select("*")
            .eq("user_id", current_user.get_id())
            .order("pipeline_updated_at", desc=True)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to load pipeline files: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to load your pipeline files."]),
            500,
        )

    return jsonify(
        ok=True,
        pipelines=[_serialize_pipeline(row) for row in rows],
    )


@pipeline_bp.post("/pipeline")
@limiter.limit("30 per minute", methods=["POST"])
def create_pipeline():
    denied = require_login()
    if denied:
        return denied

    fields, error = _validate_fields(request.form)
    if error:
        return jsonify(ok=False, errors=[error]), 400

    client = get_supabase_client()
    if client is None:
        return (
            jsonify(ok=False, errors=["Unable to save your pipeline file."]),
            500,
        )

    try:
        count = (
            client.table(PIPELINE_TABLE)
            .select("pipeline_id", count="exact")
            .eq("user_id", current_user.get_id())
            .limit(0)
            .execute()
        )
        if (count.count or 0) >= MAX_PIPELINES_PER_USER:
            return (
                jsonify(
                    ok=False,
                    errors=["You have too many pipelines; delete some first."],
                ),
                400,
            )
    except Exception:
        # The count is a safety cap; continue if PostgREST cannot report it.
        pass

    now = datetime.now(timezone.utc).isoformat()
    row = {
        "pipeline_id": str(uuid.uuid4()),
        "user_id": current_user.get_id(),
        "pipeline_title": fields["pipeline_title"],
        "pipeline_description": fields["pipeline_description"],
        "pipeline_markdown": fields["pipeline_markdown"],
        "pipeline_created_at": now,
        "pipeline_updated_at": now,
    }

    try:
        inserted = (
            client.table(PIPELINE_TABLE).insert(row).execute().data or [row]
        )[0]
    except Exception as exc:
        current_app.logger.error("Failed to save the pipeline file: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to save your pipeline file."]),
            500,
        )

    return jsonify(
        ok=True,
        message="Pipeline saved.",
        pipeline=_serialize_pipeline(inserted),
    )


@pipeline_bp.patch("/pipeline/<pipeline_id>")
@limiter.limit("30 per minute", methods=["PATCH"])
def update_pipeline(pipeline_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(pipeline_id):
        return jsonify(ok=False, errors=["Pipeline not found."]), 404

    fields, error = _validate_fields(request.form)
    if error:
        return jsonify(ok=False, errors=[error]), 400

    client = get_supabase_client()
    if client is None:
        return (
            jsonify(ok=False, errors=["Unable to update your pipeline file."]),
            500,
        )

    fields["pipeline_updated_at"] = datetime.now(timezone.utc).isoformat()
    try:
        updated = (
            client.table(PIPELINE_TABLE)
            .update(fields)
            .eq("pipeline_id", pipeline_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to update the pipeline file: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to update your pipeline file."]),
            500,
        )

    if not updated:
        return jsonify(ok=False, errors=["Pipeline not found."]), 404

    return jsonify(
        ok=True,
        message="Pipeline updated.",
        pipeline=_serialize_pipeline(updated[0]),
    )


@pipeline_bp.delete("/pipeline/<pipeline_id>")
@limiter.limit("30 per minute", methods=["DELETE"])
def delete_pipeline(pipeline_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(pipeline_id):
        return jsonify(ok=False, errors=["Pipeline not found."]), 404

    client = get_supabase_client()
    if client is None:
        return (
            jsonify(ok=False, errors=["Unable to delete your pipeline file."]),
            500,
        )

    try:
        deleted = (
            client.table(PIPELINE_TABLE)
            .delete()
            .eq("pipeline_id", pipeline_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to delete the pipeline file: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to delete your pipeline file."]),
            500,
        )

    if not deleted:
        return jsonify(ok=False, errors=["Pipeline not found."]), 404

    return jsonify(ok=True, message="Pipeline deleted.")
