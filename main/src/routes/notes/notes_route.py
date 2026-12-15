# Notes API routes backed by the Supabase "notes" and "note_data" tables.
#
# Each note belongs to the signed-in account. The notes row holds the title,
# description and content; its matching note_data row holds the created and
# edited timestamps keyed by the same note_id.

import uuid
from datetime import datetime, timezone

from flask import current_app, jsonify, request
from flask_login import current_user

from main.extensions import get_supabase_client, limiter
from main.src.routes import notes_bp
from main.src.routes.common import parse_timestamp, require_login

NOTES_TABLE = "notes"
NOTE_DATA_TABLE = "note_data"

TITLE_MAX_LENGTH = 200
DESCRIPTION_MAX_LENGTH = 500
CONTENT_MAX_LENGTH = 50000
MAX_NOTES_PER_USER = 200


# --- Helpers ---------------------------------------------------------------


def _is_uuid(value) -> bool:
    try:
        uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return False
    return True


def _is_unique_violation(exc) -> bool:
    return getattr(exc, "code", None) == "23505" or "23505" in str(exc)


def _validate_fields(form):
    title = (form.get("title") or "").strip()
    description = (form.get("description") or "").strip()
    content = (form.get("content") or "").strip()

    if not title:
        return None, "Please enter a note title."
    if len(title) > TITLE_MAX_LENGTH:
        return None, f"Titles must be {TITLE_MAX_LENGTH} characters or fewer."
    if len(description) > DESCRIPTION_MAX_LENGTH:
        return (
            None,
            f"Descriptions must be {DESCRIPTION_MAX_LENGTH} characters or fewer.",
        )
    if len(content) > CONTENT_MAX_LENGTH:
        return None, f"Notes must be {CONTENT_MAX_LENGTH} characters or fewer."

    return {
        "note_title": title,
        "note_description": description or None,
        "note_content": content or None,
    }, None


def _serialize_note(note, timing=None):
    timing = timing or {}
    return {
        "note_id": note.get("note_id"),
        "note_title": note.get("note_title"),
        "note_description": note.get("note_description"),
        "note_content": note.get("note_content"),
        "note_author": note.get("note_author"),
        "note_created_at": timing.get("note_created_at"),
        "note_edited_at": timing.get("note_edited_at"),
    }


# --- Routes ----------------------------------------------------------------


# List the signed-in user's notes, newest first.
@notes_bp.get("/notes")
def list_notes():
    denied = require_login()
    if denied:
        return denied

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to load your notes."]), 500

    try:
        rows = (
            client.table(NOTES_TABLE)
            .select("*")
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to load notes: %s", exc)
        return jsonify(ok=False, errors=["Unable to load your notes."]), 500

    timing = {}
    note_ids = [row.get("note_id") for row in rows if row.get("note_id")]
    if note_ids:
        try:
            timing_rows = (
                client.table(NOTE_DATA_TABLE)
                .select("note_id,note_created_at,note_edited_at")
                .in_("note_id", note_ids)
                .execute()
                .data
                or []
            )
            timing = {row.get("note_id"): row for row in timing_rows}
        except Exception as exc:
            # Timestamps are metadata; notes should still load without them.
            current_app.logger.error("Failed to load note timestamps: %s", exc)

    notes = [_serialize_note(row, timing.get(row.get("note_id"))) for row in rows]
    notes.sort(
        key=lambda note: parse_timestamp(note.get("note_created_at"))
        or datetime.min.replace(tzinfo=timezone.utc),
        reverse=True,
    )
    return jsonify(ok=True, notes=notes)


# Create a note and its matching note_data timestamp row.
@notes_bp.post("/notes")
@limiter.limit("30 per minute", methods=["POST"])
def create_note():
    denied = require_login()
    if denied:
        return denied

    fields, error = _validate_fields(request.form)
    if error:
        return jsonify(ok=False, errors=[error]), 400

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to save your note."]), 500

    try:
        count = (
            client.table(NOTES_TABLE)
            .select("note_id", count="exact")
            .eq("user_id", current_user.get_id())
            .limit(0)
            .execute()
        )
        if (count.count or 0) >= MAX_NOTES_PER_USER:
            return (
                jsonify(
                    ok=False,
                    errors=["You have too many notes; delete some first."],
                ),
                400,
            )
    except Exception:
        # The count is a safety cap; continue if PostgREST cannot report it.
        pass

    note_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    row = {
        "note_id": note_id,
        "user_id": current_user.get_id(),
        "note_author": getattr(current_user, "username", None),
        "note_title": fields["note_title"],
        "note_description": fields["note_description"],
        "note_content": fields["note_content"],
        "note_data": None,
    }

    try:
        # note_data is the parent row (notes.note_id references it), so it must
        # exist before the notes row can be inserted.
        client.table(NOTE_DATA_TABLE).insert(
            {
                "note_id": note_id,
                "note_created_at": now,
                "note_edited_at": None,
            }
        ).execute()
        try:
            inserted = (
                client.table(NOTES_TABLE).insert(row).execute().data or [row]
            )[0]
        except Exception:
            # Do not leave an orphaned note_data row behind.
            try:
                client.table(NOTE_DATA_TABLE).delete().eq(
                    "note_id", note_id
                ).execute()
            except Exception:
                pass
            raise
    except Exception as exc:
        if _is_unique_violation(exc):
            return (
                jsonify(
                    ok=False,
                    errors=["A note with that title already exists."],
                ),
                400,
            )
        current_app.logger.error("Failed to save the note: %s", exc)
        return jsonify(ok=False, errors=["Unable to save your note."]), 500

    timing = {"note_created_at": now, "note_edited_at": None}
    return jsonify(
        ok=True,
        message="Note added.",
        note=_serialize_note(inserted, timing),
    )


# Update one of the signed-in user's notes.
@notes_bp.patch("/notes/<note_id>")
@limiter.limit("30 per minute", methods=["PATCH"])
def update_note(note_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(note_id):
        return jsonify(ok=False, errors=["Note not found."]), 404

    fields, error = _validate_fields(request.form)
    if error:
        return jsonify(ok=False, errors=[error]), 400

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to update your note."]), 500

    try:
        updated = (
            client.table(NOTES_TABLE)
            .update(fields)
            .eq("note_id", note_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        if _is_unique_violation(exc):
            return (
                jsonify(
                    ok=False,
                    errors=["A note with that title already exists."],
                ),
                400,
            )
        current_app.logger.error("Failed to update the note: %s", exc)
        return jsonify(ok=False, errors=["Unable to update your note."]), 500

    if not updated:
        return jsonify(ok=False, errors=["Note not found."]), 404

    edited_at = datetime.now(timezone.utc).isoformat()
    try:
        changed = (
            client.table(NOTE_DATA_TABLE)
            .update({"note_edited_at": edited_at})
            .eq("note_id", note_id)
            .execute()
            .data
            or []
        )
        if not changed:
            client.table(NOTE_DATA_TABLE).insert(
                {
                    "note_id": note_id,
                    "note_created_at": edited_at,
                    "note_edited_at": edited_at,
                }
            ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to update the note timestamp: %s", exc)

    return jsonify(
        ok=True,
        message="Note updated.",
        note=_serialize_note(updated[0]),
    )


# Delete one of the signed-in user's notes and its note_data row.
@notes_bp.delete("/notes/<note_id>")
@limiter.limit("30 per minute", methods=["DELETE"])
def delete_note(note_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(note_id):
        return jsonify(ok=False, errors=["Note not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to delete your note."]), 500

    try:
        owned = (
            client.table(NOTES_TABLE)
            .select("note_id")
            .eq("note_id", note_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to look up the note: %s", exc)
        return jsonify(ok=False, errors=["Unable to delete your note."]), 500

    if not owned:
        return jsonify(ok=False, errors=["Note not found."]), 404

    try:
        # Delete the child notes row before its parent note_data row.
        client.table(NOTES_TABLE).delete().eq("note_id", note_id).eq(
            "user_id", current_user.get_id()
        ).execute()
        client.table(NOTE_DATA_TABLE).delete().eq("note_id", note_id).execute()
    except Exception as exc:
        current_app.logger.error("Failed to delete the note: %s", exc)
        return jsonify(ok=False, errors=["Unable to delete your note."]), 500

    return jsonify(ok=True, message="Note deleted.")
