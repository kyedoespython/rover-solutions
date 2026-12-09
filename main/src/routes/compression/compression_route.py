# File compression actions.
#
# This module owns the FFmpeg helpers used to shrink uploads. The Voice route
# imports compress_audio() and probe_audio_duration() and calls them directly;
# it does not make an HTTP request to the endpoint below.
#
# POST /api/compression/audio is the reusable HTTP form of the same action: it
# accepts one .wav/.mp3 upload and returns the compressed file. It is available
# for other callers that only need compression (for example, a future dataset
# or media tool) without storing the result.
#
# FFmpeg is optional. When it is missing or fails, the helpers return the
# original bytes so callers keep working; the endpoint reports that with the
# X-Compressed response header.

import io
import os
import shutil
import subprocess
import tempfile

from flask import current_app, jsonify, request, send_file

from main.extensions import limiter
from main.src.routes import compression_bp
from main.src.routes.common import file_extension, require_login

# Formats the compression helper understands. Voice uses the same tuple for
# upload validation, so the accepted formats stay in sync with what FFmpeg can
# actually read.
AUDIO_UPLOAD_FORMATS = (".wav", ".mp3")
AUDIO_MIME_TYPES = {".wav": "audio/wav", ".mp3": "audio/mp3"}

# Input cap for the standalone endpoint. Voice has its own storage checks but
# uses the same upload ceiling through MAX_AUDIO_UPLOAD_MB.
MAX_AUDIO_UPLOAD_MB = 16
MB = 1024 * 1024

# Compression target: mono 16 kHz speech at 48 kbps, roughly a 20x reduction
# for a CD-quality WAV while staying clear enough for transcription.
COMPRESSED_BITRATE = "48k"
COMPRESSED_SAMPLE_RATE = "16000"


# Resolve an FFmpeg tool once, returning None when it is not installed.
# shutil.which() also handles the Windows .exe suffix, so the same code works
# in development and in the Docker image.
def _tool(name: str):
    return shutil.which(name)


# Re-encode audio as mono MP3 to shrink what is stored or sent.
#
# Returns (bytes, extension, content_type, compressed). The final flag tells
# the caller whether FFmpeg actually produced a new file. If FFmpeg is missing,
# times out or fails, the original upload is returned unchanged so the feature
# degrades instead of rejecting a valid recording.
def compress_audio(data: bytes, extension: str):
    ffmpeg = _tool("ffmpeg")
    if not ffmpeg:
        current_app.logger.warning(
            "FFmpeg is not installed; storing the upload without compression."
        )
        return data, extension, AUDIO_MIME_TYPES[extension], False

    # FFmpeg reads and writes real files, so use a temporary directory that is
    # cleaned up automatically when the block exits.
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
            return data, extension, AUDIO_MIME_TYPES[extension], False

    # A zero-byte result is not useful, so keep the original upload.
    if not compressed:
        return data, extension, AUDIO_MIME_TYPES[extension], False

    return compressed, ".mp3", AUDIO_MIME_TYPES[".mp3"], True


# Read an audio file's length in seconds with ffprobe.
#
# The stored database column is int2, so clamp the result to its range. Missing
# ffprobe, bad audio or unreadable output all return None; duration is metadata
# and must never block an upload.
def probe_audio_duration(data: bytes, extension: str):
    ffprobe = _tool("ffprobe")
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


# Compress one uploaded audio file and return the result as a download.
#
# This route is a thin HTTP wrapper around compress_audio(): it validates the
# upload and applies the rate limit, while the FFmpeg command stays in the
# helper. The body is always a playable file. X-Compressed says whether FFmpeg
# actually shrank it, so a caller can tell when the original was returned.
@compression_bp.post("/compression/audio")
@limiter.limit("10 per minute", methods=["POST"])
def compress_audio_upload():
    denied = require_login()
    if denied:
        return denied

    upload = request.files.get("audio") or request.files.get("file")
    if upload is None or not upload.filename:
        return (
            jsonify(
                ok=False,
                errors=["Choose a .wav or .mp3 file to compress."],
            ),
            400,
        )

    extension = file_extension(upload.filename)
    if extension not in AUDIO_UPLOAD_FORMATS:
        return (
            jsonify(
                ok=False,
                errors=[
                    f"Upload a {' or '.join(AUDIO_UPLOAD_FORMATS)} file. "
                    f"'{extension or upload.filename}' is not supported."
                ],
            ),
            400,
        )

    raw = upload.read()
    if not raw:
        return jsonify(ok=False, errors=["The file is empty."]), 400

    if len(raw) > MAX_AUDIO_UPLOAD_MB * MB:
        return (
            jsonify(
                ok=False,
                errors=[
                    f"Files must be {MAX_AUDIO_UPLOAD_MB} MB or smaller."
                ],
            ),
            413,
        )

    stored, stored_extension, content_type, compressed = compress_audio(
        raw, extension
    )

    response = send_file(
        io.BytesIO(stored),
        mimetype=content_type,
        as_attachment=True,
        download_name=f"compressed{stored_extension}",
        max_age=0,
    )
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Compressed"] = "true" if compressed else "false"
    return response
