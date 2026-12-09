# Voice recording, upload and transcription routes.
#
# Audio is captured in the browser with the MediaRecorder API or uploaded as a
# file; this blueprint is the server side of the "Festre Voice" pipeline. It
# compresses uploads with FFmpeg, stores them in the private "Festre Audio
# Files" bucket, records the object path in the "Festre Voice" table, and
# transcribes through Groq's hosted Whisper API. Playback links are signed and
# short-lived because the bucket is private.

import os
import shutil
import subprocess
import tempfile
import uuid
from datetime import datetime, timezone

from flask import current_app, jsonify, request
from flask_login import current_user
from flask_limiter.util import get_remote_address

from main.extensions import get_supabase_client, limiter
from main.src.routes import voice_bp

# Groq's hosted Whisper model used for transcription.
WHISPER_MODEL = "whisper-large-v3-turbo"
# Speech is English by default; override with WHISPER_LANGUAGE if needed.
WHISPER_LANGUAGE = os.environ.get("WHISPER_LANGUAGE", "en")

# Supabase Storage bucket and database table used by the voice feature.
VOICE_BUCKET = "Festre Audio Files"
VOICE_TABLE = "Festre Voice"

# Upload formats the voice section accepts. The order is the order shown in the
# file picker, and the same list drives server-side validation.
UPLOAD_FORMATS = (".wav", ".mp3")

# The bucket only accepts these content types, so the extension decides the
# content type we send (audio/mpeg would be rejected).
UPLOAD_MIME_TYPES = {".wav": "audio/wav", ".mp3": "audio/mp3"}

# Free storage allowance per account, in MB.
VOICE_STORAGE_QUOTA_MB = float(os.environ.get("VOICE_STORAGE_QUOTA_MB", "50"))
# Largest file we will accept from the browser (matches MAX_CONTENT_LENGTH).
VOICE_MAX_UPLOAD_MB = 16
# Hard limit configured on the bucket itself.
BUCKET_FILE_LIMIT_MB = 5

# The bucket is private, so playback/download links are signed and short-lived.
VOICE_SIGNED_URL_TTL_SECONDS = int(
    os.environ.get("VOICE_SIGNED_URL_TTL_SECONDS", "3600")
)

# Compression target: mono 16 kHz speech at 48 kbps, which is roughly a 20x
# reduction for a CD-quality WAV and still clear for transcription.
COMPRESSED_BITRATE = "48k"
COMPRESSED_SAMPLE_RATE = "16000"

MB = 1024 * 1024

DESCRIPTION_MAX_LENGTH = 500
NAME_MAX_LENGTH = 120


def _groq_client():
    # Lazy-import so the application still boots when the package is missing;
    # the endpoint then returns a clear "not configured" error instead of a
    # raw import failure.
    try:
        import groq
    except ImportError:
        return None

    api_key = os.environ.get("GROQ_API_KEY_WHISPER") or os.environ.get(
        "GROQ_API_KEY"
    )
    if not api_key:
        return None
    return groq.Groq(api_key=api_key)


def _require_login():
    # JSON APIs must not redirect to the login page, so answer with 401 here
    # rather than using @login_required.
    if not current_user.is_authenticated:
        return jsonify(ok=False, errors=["You must be logged in."]), 401
    return None


def _upload_rate_key():
    # Uploads are per account; fall back to the address for anonymous callers.
    if current_user.is_authenticated:
        return f"user:{current_user.get_id()}"
    return f"ip:{get_remote_address()}"


def _file_extension(filename: str) -> str:
    name = (filename or "").strip().lower()
    if "." not in name:
        return ""
    return "." + name.rsplit(".", 1)[-1]


def _is_uuid(value) -> bool:
    # Recording ids come from the URL, so reject malformed values before they
    # reach Postgres (which would otherwise raise a 22P02 syntax error).
    try:
        uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return False
    return True


def _mb(value_bytes: int) -> float:
    return round(value_bytes / MB, 2)


def _compress_audio(data: bytes, extension: str):
    """Re-encode audio as mono MP3 to shrink what we store.

    Returns (bytes, extension, content_type, compressed). If FFmpeg is not
    installed (or fails) the original upload is returned unchanged so the
    feature keeps working instead of rejecting the file.
    """
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        current_app.logger.warning(
            "FFmpeg is not installed; storing the upload without compression."
        )
        return data, extension, UPLOAD_MIME_TYPES[extension], False

    with tempfile.TemporaryDirectory() as tmp_dir:
        source = os.path.join(tmp_dir, f"input{extension}")
        target = os.path.join(tmp_dir, "output.mp3")

        with open(source, "wb") as handle:
            handle.write(data)

        command = [
            ffmpeg,
            "-nostdin",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            source,
            "-vn",
            "-ac",
            "1",
            "-ar",
            COMPRESSED_SAMPLE_RATE,
            "-c:a",
            "libmp3lame",
            "-b:a",
            COMPRESSED_BITRATE,
            target,
        ]

        try:
            subprocess.run(
                command,
                check=True,
                capture_output=True,
                timeout=60,
            )
            with open(target, "rb") as handle:
                compressed = handle.read()
        except (subprocess.SubprocessError, OSError) as exc:
            current_app.logger.error("FFmpeg compression failed: %s", exc)
            return data, extension, UPLOAD_MIME_TYPES[extension], False

    if not compressed:
        return data, extension, UPLOAD_MIME_TYPES[extension], False

    return compressed, ".mp3", UPLOAD_MIME_TYPES[".mp3"], True


def _probe_duration_seconds(data: bytes, extension: str):
    # Read the length from the audio itself so the stored value is accurate.
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        return None

    with tempfile.TemporaryDirectory() as tmp_dir:
        path = os.path.join(tmp_dir, f"probe{extension}")
        with open(path, "wb") as handle:
            handle.write(data)

        try:
            result = subprocess.run(
                [
                    ffprobe,
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration",
                    "-of",
                    "default=noprint_wrappers=1:nokey=1",
                    path,
                ],
                check=True,
                capture_output=True,
                text=True,
                timeout=30,
            )
        except (subprocess.SubprocessError, OSError) as exc:
            current_app.logger.warning("Could not read the audio length: %s", exc)
            return None

    try:
        seconds = int(round(float(result.stdout.strip())))
    except (TypeError, ValueError):
        return None

    # voice_recording_length_seconds is int2 (max 32767).
    return max(0, min(seconds, 32767))


def _storage_used_bytes(client, user_id: str):
    """Sum the sizes of the account's stored audio.

    Returns None when the bucket cannot be read, so callers can tell "nothing
    stored" apart from "could not check".
    """
    try:
        bucket = client.storage.from_(VOICE_BUCKET)
        total = 0
        offset = 0
        page_size = 100

        # Files live under "<user_id>/", one page of 100 at a time.
        for _ in range(50):
            items = bucket.list(str(user_id), {"limit": page_size, "offset": offset})
            items = items or []
            for item in items:
                if not item.get("id"):
                    # A nested folder entry, not a file.
                    continue
                metadata = item.get("metadata") or {}
                total += int(metadata.get("size") or 0)

            if len(items) < page_size:
                break
            offset += page_size
    except Exception as exc:
        current_app.logger.error("Failed to read voice storage usage: %s", exc)
        return None

    return total


def _storage_summary(client, user_id: str):
    used_bytes = _storage_used_bytes(client, user_id)
    quota_bytes = int(VOICE_STORAGE_QUOTA_MB * MB)

    if used_bytes is None:
        return None

    return {
        "used_bytes": used_bytes,
        "quota_bytes": quota_bytes,
        "used_mb": _mb(used_bytes),
        "quota_mb": VOICE_STORAGE_QUOTA_MB,
        "remaining_mb": _mb(max(0, quota_bytes - used_bytes)),
        "percent": round(min(100.0, used_bytes / quota_bytes * 100), 1)
        if quota_bytes
        else 0.0,
    }


def _signed_url(client, path: str):
    """Return a short-lived link for a private-bucket object, or None.

    The bucket is private, so stored audio can only be played back through a
    signed URL. Links expire after VOICE_SIGNED_URL_TTL_SECONDS.
    """
    if not path:
        return None

    try:
        result = client.storage.from_(VOICE_BUCKET).create_signed_url(
            path, VOICE_SIGNED_URL_TTL_SECONDS
        )
    except Exception as exc:
        current_app.logger.error("Failed to sign the audio URL: %s", exc)
        return None

    # storage3 returns {"signedURL": ..., "signedUrl": ...} in current versions
    # and a bare string in older ones.
    if isinstance(result, dict):
        return result.get("signedURL") or result.get("signedUrl")
    return result


def _signed_urls(client, paths):
    """Sign several object paths in one request.

    Returns a {path: url} mapping. If the batch call fails, each path is
    retried individually so one bad object does not blank the whole list.
    """
    wanted = [path for path in paths if path]
    if not wanted:
        return {}

    try:
        results = client.storage.from_(VOICE_BUCKET).create_signed_urls(
            wanted, VOICE_SIGNED_URL_TTL_SECONDS
        )
    except Exception as exc:
        current_app.logger.error("Failed to sign audio URLs: %s", exc)
        return {path: _signed_url(client, path) for path in wanted}

    urls = {}
    for item in results or []:
        path = item.get("path")
        if path:
            urls[path] = item.get("signedURL") or item.get("signedUrl")
    return urls


@voice_bp.route("/voice/transcribe", methods=["POST"])
@limiter.limit("10 per minute", methods=["POST"])
def transcribe_audio():
    """Transcribe an uploaded audio file and return its text.

    The file is streamed straight to Groq, so it never has to be written to
    disk on the server.
    """
    denied = _require_login()
    if denied:
        return denied

    client = _groq_client()
    if client is None:
        current_app.logger.error(
            "GROQ_API_KEY_WHISPER is not set; cannot transcribe."
        )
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
            language=WHISPER_LANGUAGE,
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


@voice_bp.route("/voice/storage", methods=["GET"])
def voice_storage():
    """Report how much of the account's free voice storage is used."""
    denied = _require_login()
    if denied:
        return denied

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to check your storage."]), 500

    summary = _storage_summary(client, current_user.get_id())
    if summary is None:
        return jsonify(ok=False, errors=["Unable to check your storage."]), 500

    return jsonify(ok=True, **summary)


@voice_bp.route("/voice/upload", methods=["POST"])
@limiter.limit("10 per day", key_func=_upload_rate_key, methods=["POST"])
def upload_audio():
    """Compress and store an uploaded .wav/.mp3 file for the signed-in user."""
    denied = _require_login()
    if denied:
        return denied

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to save the recording."]), 500

    upload = request.files.get("audio") or request.files.get("file")
    if upload is None or not upload.filename:
        return (
            jsonify(
                ok=False,
                errors=["Choose a .wav or .mp3 file to upload."],
            ),
            400,
        )

    extension = _file_extension(upload.filename)
    if extension not in UPLOAD_FORMATS:
        return (
            jsonify(
                ok=False,
                errors=[
                    f"Upload a {' or '.join(UPLOAD_FORMATS)} file. "
                    f"'{extension or upload.filename}' is not supported."
                ],
            ),
            400,
        )

    raw = upload.read()
    if not raw:
        return jsonify(ok=False, errors=["The file is empty."]), 400

    if len(raw) > VOICE_MAX_UPLOAD_MB * MB:
        return (
            jsonify(
                ok=False,
                errors=[f"Files must be {VOICE_MAX_UPLOAD_MB} MB or smaller."],
            ),
            413,
        )

    user_id = current_user.get_id()
    summary = _storage_summary(client, user_id)
    if summary is not None and summary["used_bytes"] >= summary["quota_bytes"]:
        return (
            jsonify(
                ok=False,
                errors=[
                    f"Your {VOICE_STORAGE_QUOTA_MB:g} MB of free voice storage is full. "
                    "Delete a recording to free space."
                ],
            ),
            400,
        )

    stored, stored_extension, content_type, compressed = _compress_audio(
        raw, extension
    )

    if len(stored) > BUCKET_FILE_LIMIT_MB * MB:
        return (
            jsonify(
                ok=False,
                errors=[
                    "That recording is too large to store. "
                    f"The limit is {BUCKET_FILE_LIMIT_MB} MB after compression."
                ],
            ),
            413,
        )

    if summary is not None and (
        summary["used_bytes"] + len(stored) > summary["quota_bytes"]
    ):
        return (
            jsonify(
                ok=False,
                errors=[
                    f"This upload needs {_mb(len(stored)):g} MB but only "
                    f"{summary['remaining_mb']:g} MB of your "
                    f"{VOICE_STORAGE_QUOTA_MB:g} MB is free."
                ],
            ),
            400,
        )

    path = f"{user_id}/{uuid.uuid4().hex}{stored_extension}"
    name = (request.form.get("name") or "").strip()[:NAME_MAX_LENGTH]
    description = (request.form.get("description") or "").strip()[
        :DESCRIPTION_MAX_LENGTH
    ]

    try:
        client.storage.from_(VOICE_BUCKET).upload(
            path,
            stored,
            {"content-type": content_type, "upsert": "false"},
        )
    except Exception as exc:
        current_app.logger.error("Failed to upload the recording: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to save the recording."]),
            500,
        )

    row = {
        "voice_id": str(uuid.uuid4()),
        "user_id": user_id,
        "voice_file_path": path,
        # The author is always the signed-in account, never client-supplied.
        "voice_author": getattr(current_user, "username", None),
        "voice_title": name or None,
        "voice_description": description or None,
        "voice_recording_length_seconds": _probe_duration_seconds(
            stored, stored_extension
        ),
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
    }

    try:
        try:
            inserted = client.table(VOICE_TABLE).insert(row).execute().data or []
        except Exception as exc:
            # Older projects without the voice_title column still accept
            # uploads; naming resumes once the column is visible to PostgREST.
            if "voice_title" not in str(exc):
                raise
            current_app.logger.warning(
                "voice_title column is not available yet; storing the "
                "recording without a title."
            )
            row.pop("voice_title", None)
            inserted = client.table(VOICE_TABLE).insert(row).execute().data or []
    except Exception as exc:
        current_app.logger.error("Failed to record the upload: %s", exc)
        # Do not leave an orphaned object behind when the row cannot be stored.
        try:
            client.storage.from_(VOICE_BUCKET).remove([path])
        except Exception as cleanup_exc:
            current_app.logger.error(
                "Failed to clean up the orphaned upload: %s", cleanup_exc
            )
        return (
            jsonify(ok=False, errors=["Unable to save the recording."]),
            500,
        )

    recording = (inserted or [row])[0]
    refreshed = _storage_summary(client, user_id)

    return jsonify(
        ok=True,
        message="Recording uploaded.",
        recording_id=recording.get("voice_id", row["voice_id"]),
        voice_file_path=path,
        audio_url=_signed_url(client, path),
        signed_url_expires_in=VOICE_SIGNED_URL_TTL_SECONDS,
        size_bytes=len(stored),
        size_mb=_mb(len(stored)),
        compressed=compressed,
        storage=refreshed,
    )


@voice_bp.route("/voice/recordings", methods=["GET"])
def list_recordings():
    """Return the signed-in user's recordings."""
    denied = _require_login()
    if denied:
        return denied

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to load recordings."]), 500

    try:
        res = (
            client.table(VOICE_TABLE)
            .select("*")
            .eq("user_id", current_user.get_id())
            # Newest first; older rows without uploaded_at go last.
            .order("uploaded_at", desc=True, nullsfirst=False)
            .execute()
        )
    except Exception as exc:
        current_app.logger.error("Failed to load recordings: %s", exc)
        return jsonify(ok=False, errors=["Unable to load recordings."]), 500

    rows = res.data or []
    urls = _signed_urls(client, [row.get("voice_file_path") for row in rows])
    recordings = [
        {**row, "audio_url": urls.get(row.get("voice_file_path"))} for row in rows
    ]
    return jsonify(
        ok=True,
        recordings=recordings,
        signed_url_expires_in=VOICE_SIGNED_URL_TTL_SECONDS,
    )


@voice_bp.route("/voice/recordings/<recording_id>/url", methods=["GET"])
def recording_url(recording_id):
    """Return a fresh signed URL for one of the account's recordings.

    Signed links expire, so the UI can call this to keep playback working
    without exposing the private bucket.
    """
    denied = _require_login()
    if denied:
        return denied

    if not _is_uuid(recording_id):
        return jsonify(ok=False, errors=["Recording not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to load the recording."]), 500

    try:
        rows = (
            client.table(VOICE_TABLE)
            .select("voice_id,voice_file_path")
            .eq("voice_id", recording_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to look up the recording: %s", exc)
        return jsonify(ok=False, errors=["Unable to load the recording."]), 500

    if not rows:
        return jsonify(ok=False, errors=["Recording not found."]), 404

    url = _signed_url(client, rows[0].get("voice_file_path"))
    if not url:
        return jsonify(ok=False, errors=["Unable to load the recording."]), 500

    return jsonify(
        ok=True,
        audio_url=url,
        signed_url_expires_in=VOICE_SIGNED_URL_TTL_SECONDS,
    )


@voice_bp.route("/voice/recordings/<recording_id>", methods=["PATCH"])
def update_recording(recording_id):
    """Rename one of the signed-in user's recordings or change its description."""
    denied = _require_login()
    if denied:
        return denied

    if not _is_uuid(recording_id):
        return jsonify(ok=False, errors=["Recording not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to update the recording."]), 500

    name = (request.form.get("name") or "").strip()[:NAME_MAX_LENGTH]
    description = (request.form.get("description") or "").strip()[
        :DESCRIPTION_MAX_LENGTH
    ]

    try:
        updated = (
            client.table(VOICE_TABLE)
            .update(
                {
                    "voice_title": name or None,
                    "voice_description": description or None,
                }
            )
            .eq("voice_id", recording_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to update the recording: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to update the recording."]),
            500,
        )

    if not updated:
        return jsonify(ok=False, errors=["Recording not found."]), 404

    row = updated[0]
    return jsonify(
        ok=True,
        message="Recording details saved.",
        voice_title=row.get("voice_title"),
        voice_description=row.get("voice_description"),
    )


@voice_bp.route("/voice/recordings/<recording_id>", methods=["DELETE"])
def delete_recording(recording_id):
    """Delete one of the signed-in user's recordings and its stored audio."""
    denied = _require_login()
    if denied:
        return denied

    if not _is_uuid(recording_id):
        return jsonify(ok=False, errors=["Recording not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to delete the recording."]), 500

    try:
        rows = (
            client.table(VOICE_TABLE)
            .select("voice_id,voice_file_path")
            .eq("voice_id", recording_id)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to look up the recording: %s", exc)
        return jsonify(ok=False, errors=["Unable to delete the recording."]), 500

    if not rows:
        return jsonify(ok=False, errors=["Recording not found."]), 404

    stored_path = rows[0].get("voice_file_path")
    if stored_path:
        try:
            client.storage.from_(VOICE_BUCKET).remove([stored_path])
        except Exception as exc:
            # The row still goes away; a stray object is logged for cleanup.
            current_app.logger.error("Failed to delete the stored audio: %s", exc)

    try:
        client.table(VOICE_TABLE).delete().eq("voice_id", recording_id).eq(
            "user_id", current_user.get_id()
        ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to delete the recording: %s", exc)
        return jsonify(ok=False, errors=["Unable to delete the recording."]), 500

    return jsonify(ok=True, message="Recording deleted.")
