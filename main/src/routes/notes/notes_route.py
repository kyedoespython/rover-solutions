# Notes API routes for a logged-in user's private notes.
#
# Notes are kept in the user's server-side session (no extra database table),
# keyed per account. Simplest possible persistence; swap _user_notes() storage
# for a `notes` table (e.g. Supabase client.table("notes")) when durable,
# cross-session persistence is wanted.
#
# Fixes vs. the original scaffolding:
# - `print(...)` returns None; Flask needs a real response (jsonify(...)).
# - Unused imports (json) don't help; return structured JSON instead.
# - Add require_login(); don't rely only on hiding the page in React.
# - Register `notes_bp` in main/__init__.py or every route 404s.
# - `session.modified = True` is required after mutating nested session data.
import secrets
from datetime import datetime, timezone

from flask import jsonify, request, session
from flask_login import current_user

from main.extensions import limiter
from main.src.routes import notes_bp
from main.src.routes.common import require_login

# Session key holding { user_id: [ {id, text, created_at}, ... ] }.
_NOTES_SESSION_KEY = "user_notes"

# Hard caps so one session can't grow unboundedly.
_MAX_NOTES_PER_USER = 200
_MAX_NOTE_LENGTH = 2000


# Session key holding all notes for every user in this session.
def _all_notes() -> dict:
    return session.setdefault(_NOTES_SESSION_KEY, {})


# The current user's note list inside the shared session dict.
def _user_notes() -> list[dict]:
    user_id = str(current_user.get_id())
    return _all_notes().setdefault(user_id, [])


# Mark the session dirty so nested mutations are re-saved.
def _touch_session() -> None:
    session.modified = True


# --- Routes ----------------------------------------------------------------


# List the current user's notes, newest first.
@notes_bp.get("/notes")
def list_notes():
    denied = require_login()
    if denied:
        return denied

    notes = sorted(
        _user_notes(),
        key=lambda note: note.get("created_at", ""),
        reverse=True,
    )
    return jsonify(ok=True, notes=notes)


# Add a new note from the "text" form field.
@notes_bp.post("/notes")
@limiter.limit("30 per minute", methods=["POST"])
def create_note():
    denied = require_login()
    if denied:
        return denied

    text = (request.form.get("text") or "").strip()
    if not text:
        return jsonify(ok=False, errors=["Please enter a note."]), 400
    if len(text) > _MAX_NOTE_LENGTH:
        return (
            jsonify(
                ok=False,
                errors=[f"Notes are limited to {_MAX_NOTE_LENGTH} characters."],
            ),
            400,
        )

    notes = _user_notes()
    if len(notes) >= _MAX_NOTES_PER_USER:
        return (
            jsonify(
                ok=False,
                errors=["You have too many notes; delete some first."],
            ),
            400,
        )

    note = {
        "id": secrets.token_hex(8),
        "text": text,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    notes.append(note)
    _touch_session()

    return jsonify(ok=True, message="Note added.", note=note)


# Delete one of the current user's notes by id (form field "note_id").
@notes_bp.post("/notes/delete")
@limiter.limit("30 per minute", methods=["POST"])
def delete_note():
    denied = require_login()
    if denied:
        return denied

    note_id = (request.form.get("note_id") or "").strip()
    if not note_id:
        return jsonify(ok=False, errors=["Missing note id."]), 400

    notes = _user_notes()
    kept = [note for note in notes if note.get("id") != note_id]
    if len(kept) == len(notes):
        return jsonify(ok=False, errors=["Note not found."]), 404

    # Replace contents in place so the per-user list object stays shared.
    notes[:] = kept
    _touch_session()

    return jsonify(ok=True, message="Note deleted.")
