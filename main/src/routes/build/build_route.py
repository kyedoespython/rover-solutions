# Build API routes backed by the Supabase "build_files" table.
#
# Each build file is a named, described markdown instruction owned by the
# signed-in account. A transcription can be plugged into a build file and the
# combined instruction + transcription is sent to the Groq chat API to perform
# the task. Every AI run is recorded as a World action with its timing.

import os
import time
import uuid
from datetime import datetime, timezone

from flask import current_app, jsonify, request
from flask_login import current_user

from main.extensions import get_supabase_client, limiter
from main.src.routes import build_bp
from main.src.routes.common import require_login
from main.src.services import world_service

BUILD_TABLE = "build_files"

NAME_MAX_LENGTH = 120
DESCRIPTION_MAX_LENGTH = 500
MARKDOWN_MAX_LENGTH = 12000
TRANSCRIPT_MAX_LENGTH = 20000
MAX_BUILDS_PER_USER = 100

BUILD_MODEL = os.environ.get("BUILD_MODEL", "openai/gpt-oss-120b")
BUILD_FALLBACK_MODEL = os.environ.get(
    "BUILD_FALLBACK_MODEL", BUILD_MODEL
)

BUILD_SYSTEM_PROMPT = (
    "You are the Festre AI action runner. Follow the markdown instruction "
    "exactly, using the provided transcription as the source material. "
    "Return only the finished result of the task."
)


# --- Helpers ---------------------------------------------------------------


def _is_uuid(value) -> bool:
    try:
        uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return False
    return True


def _validate_fields(form):
    name = (form.get("name") or "").strip()
    description = (form.get("description") or "").strip()
    markdown = (form.get("markdown") or "").replace("\r\n", "\n").strip()

    if not name:
        return None, "Please enter a build name."
    if len(name) > NAME_MAX_LENGTH:
        return None, f"Names must be {NAME_MAX_LENGTH} characters or fewer."
    if len(description) > DESCRIPTION_MAX_LENGTH:
        return (
            None,
            f"Descriptions must be {DESCRIPTION_MAX_LENGTH} characters or fewer.",
        )
    if not markdown:
        return None, "Please enter the markdown instruction."
    if len(markdown) > MARKDOWN_MAX_LENGTH:
        return (
            None,
            f"Markdown instructions must be {MARKDOWN_MAX_LENGTH} characters or fewer.",
        )

    return {
        "build_name": name,
        "build_description": description or None,
        "build_markdown": markdown,
    }, None


def _serialize_build(row: dict) -> dict:
    return {
        "build_id": row.get("build_id"),
        "build_name": row.get("build_name"),
        "build_description": row.get("build_description"),
        "build_markdown": row.get("build_markdown"),
        "build_created_at": row.get("build_created_at"),
        "build_updated_at": row.get("build_updated_at"),
    }


def _ai_client():
    try:
        import groq
    except ImportError:
        return None

    api_key = (
        os.environ.get("GROQ_API_KEY_AI")
        or os.environ.get("GROQ_API_KEY_OSS")
        or os.environ.get("GROQ_API_KEY")
    )
    if not api_key:
        return None
    return groq.Groq(api_key=api_key)


def _build_prompt(markdown: str, transcript: str) -> str:
    if "{{transcription}}" in markdown:
        return markdown.replace("{{transcription}}", transcript)
    return f"{markdown}\n\nTranscription:\n{transcript}"


# --- Build file routes ------------------------------------------------------


@build_bp.get("/build")
def list_builds():
    denied = require_login()
    if denied:
        return denied

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to load your build files."]), 500

    try:
        rows = (
            client.table(BUILD_TABLE)
            .select("*")
            .eq("user_id", current_user.get_id())
            .order("build_updated_at", desc=True)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to load build files: %s", exc)
        return jsonify(ok=False, errors=["Unable to load your build files."]), 500

    return jsonify(ok=True, builds=[_serialize_build(row) for row in rows])


@build_bp.post("/build")
@limiter.limit("30 per minute", methods=["POST"])
def create_build():
    denied = require_login()
    if denied:
        return denied

    fields, error = _validate_fields(request.form)
    if error:
        return jsonify(ok=False, errors=[error]), 400

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to save your build file."]), 500

    try:
        count = (
            client.table(BUILD_TABLE)
            .select("build_id", count="exact")
            .eq("user_id", current_user.get_id())
            .limit(0)
            .execute()
        )
        if (count.count or 0) >= MAX_BUILDS_PER_USER:
            return (
                jsonify(
                    ok=False,
                    errors=["You have too many build files; delete some first."],
                ),
                400,
            )
    except Exception:
        # The count is a safety cap; continue if PostgREST cannot report it.
        pass

    now = datetime.now(timezone.utc).isoformat()
    row = {
        "build_id": str(uuid.uuid4()),
        "user_id": current_user.get_id(),
        "build_name": fields["build_name"],
        "build_description": fields["build_description"],
        "build_markdown": fields["build_markdown"],
        "build_created_at": now,
        "build_updated_at": now,
    }

    try:
        inserted = (
            client.table(BUILD_TABLE).insert(row).execute().data or [row]
        )[0]
    except Exception as exc:
        current_app.logger.error("Failed to save the build file: %s", exc)
        return jsonify(ok=False, errors=["Unable to save your build file."]), 500

    return jsonify(
        ok=True,
        message="Build file created.",
        build=_serialize_build(inserted),
    )


@build_bp.patch("/build/<build_id>")
@limiter.limit("30 per minute", methods=["PATCH"])
def update_build(build_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(build_id):
        return jsonify(ok=False, errors=["Build file not found."]), 404

    fields, error = _validate_fields(request.form)
    if error:
        return jsonify(ok=False, errors=[error]), 400

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to update your build file."]), 500

    fields["build_updated_at"] = datetime.now(timezone.utc).isoformat()
    try:
        updated = (
            client.table(BUILD_TABLE)
            .update(fields)
            .eq("build_id", build_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to update the build file: %s", exc)
        return jsonify(ok=False, errors=["Unable to update your build file."]), 500

    if not updated:
        return jsonify(ok=False, errors=["Build file not found."]), 404

    return jsonify(
        ok=True,
        message="Build file updated.",
        build=_serialize_build(updated[0]),
    )


@build_bp.delete("/build/<build_id>")
@limiter.limit("30 per minute", methods=["DELETE"])
def delete_build(build_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(build_id):
        return jsonify(ok=False, errors=["Build file not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to delete your build file."]), 500

    try:
        deleted = (
            client.table(BUILD_TABLE)
            .delete()
            .eq("build_id", build_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to delete the build file: %s", exc)
        return jsonify(ok=False, errors=["Unable to delete your build file."]), 500

    if not deleted:
        return jsonify(ok=False, errors=["Build file not found."]), 404

    return jsonify(ok=True, message="Build file deleted.")


# --- AI action route --------------------------------------------------------


@build_bp.post("/build/run")
@limiter.limit("10 per minute", methods=["POST"])
def run_build():
    denied = require_login()
    if denied:
        return denied

    build_id = (request.form.get("build_id") or "").strip()
    transcript = (request.form.get("transcript") or "").strip()

    if not _is_uuid(build_id):
        return jsonify(ok=False, errors=["Choose a build file first."]), 400
    if not transcript:
        return jsonify(ok=False, errors=["The transcription is empty."]), 400
    if len(transcript) > TRANSCRIPT_MAX_LENGTH:
        transcript = transcript[:TRANSCRIPT_MAX_LENGTH]

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to load the build file."]), 500

    try:
        rows = (
            client.table(BUILD_TABLE)
            .select("*")
            .eq("build_id", build_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to load the build file: %s", exc)
        return jsonify(ok=False, errors=["Unable to load the build file."]), 500

    if not rows:
        return jsonify(ok=False, errors=["Build file not found."]), 404

    build = rows[0]
    action = world_service.start_action(
        current_user.get_id(),
        build.get("build_name") or "Build action",
        build_id,
    )
    started = time.perf_counter()

    ai = _ai_client()
    if ai is None:
        duration_ms = int((time.perf_counter() - started) * 1000)
        world_service.finish_action(
            current_user.get_id(),
            action["action_id"],
            status="failed",
            duration_ms=duration_ms,
            error="AI is not configured.",
        )
        return (
            jsonify(
                ok=False,
                errors=["The AI service is not configured. Set GROQ_API_KEY_AI."],
            ),
            500,
        )

    prompt = _build_prompt(build.get("build_markdown") or "", transcript)
    model = BUILD_MODEL
    try:
        completion = ai.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": BUILD_SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ],
            temperature=0.2,
            max_tokens=2048,
        )
        output = (completion.choices[0].message.content or "").strip()
        if not output:
            raise ValueError("The AI returned an empty result.")
    except Exception as exc:
        if "unavailable" in str(exc).lower() and model != BUILD_FALLBACK_MODEL:
            try:
                completion = ai.chat.completions.create(
                    model=BUILD_FALLBACK_MODEL,
                    messages=[
                        {"role": "system", "content": BUILD_SYSTEM_PROMPT},
                        {"role": "user", "content": prompt},
                    ],
                    temperature=0.2,
                    max_tokens=2048,
                )
                output = (completion.choices[0].message.content or "").strip()
                if not output:
                    raise ValueError("The AI returned an empty result.")
            except Exception as fallback_exc:
                duration_ms = int((time.perf_counter() - started) * 1000)
                current_app.logger.error(
                    "Build AI action failed: %s", fallback_exc
                )
                world_service.finish_action(
                    current_user.get_id(),
                    action["action_id"],
                    status="failed",
                    duration_ms=duration_ms,
                    error="AI request failed.",
                )
                return (
                    jsonify(
                        ok=False,
                        errors=["The AI action failed. Please try again."],
                    ),
                    502,
                )
        else:
            duration_ms = int((time.perf_counter() - started) * 1000)
            current_app.logger.error("Build AI action failed: %s", exc)
            world_service.finish_action(
                current_user.get_id(),
                action["action_id"],
                status="failed",
                duration_ms=duration_ms,
                error="AI request failed.",
            )
            return (
                jsonify(
                    ok=False,
                    errors=["The AI action failed. Please try again."],
                ),
                502,
            )

    duration_ms = int((time.perf_counter() - started) * 1000)
    finished = world_service.finish_action(
        current_user.get_id(),
        action["action_id"],
        status="completed",
        duration_ms=duration_ms,
    )

    return jsonify(
        ok=True,
        message="Build action completed.",
        output=output,
        action=finished,
        duration_ms=duration_ms,
    )
