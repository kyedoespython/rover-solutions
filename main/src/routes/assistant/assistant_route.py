# Voice Assistant route: transcribe a short voice command with Whisper,
# determine its topic/summary, and choose the Festre page that best matches it.

import json
import re

from flask import current_app, jsonify, request

from main.extensions import limiter
from main.src.routes import assistant_bp
from main.src.routes.common import require_login
from main.src.services import voice_ai

# Every destination the assistant is allowed to open, with a short description
# used by the routing prompt. Paths are validated against this map.
DESTINATIONS = {
    "/tools?tool=pipelines": "Pipelines workspace for voice recordings, Whisper summaries, and markdown pipeline files",
    "/tools?tool=workspace": "Workspace tool for VS Code-style coding projects with folders, files, and a code editor",
    "/tools?tool=build": "Build workspace for reusable markdown instructions and AI build actions",
    "/tools?tool=notes": "Notes workspace for private long-form notes",
    "/world": "World dashboard showing AI action activity and statistics",
    "/settings": "Settings page for account preferences, appearance, password, email, and voice assistant",
    "/auth": "Account page for email verification and account details",
    "/contact": "Contact page for sending a message to the Festre team",
    "/help": "Help page with the Festre guide",
    "/": "Home landing page",
}

ROUTE_SYSTEM_PROMPT = (
    "You are the Festre voice assistant. Given a voice transcript, respond "
    "with three things: (1) \"topic\" — a short 2-6 word label for the "
    "request, (2) \"response\" — a concise, friendly one-sentence reply that "
    "confirms what you will do, and (3) \"path\" — the single most "
    "appropriate page to open for the user, chosen ONLY from the allowed "
    "list below. Return ONLY valid JSON with no code fences in the form "
    '{"topic": "...", "response": "...", "path": "..."}.\n'
    "Allowed pages:\n"
    + "\n".join(f"- {path}: {desc}" for path, desc in DESTINATIONS.items())
)

_FALLBACK_RULES = (
    ("/tools?tool=workspace", ("workspace", "project", "code", "folder", "file", "editor")),
    ("/tools?tool=notes", ("note", "journal", "writing", "write down")),
    ("/tools?tool=build", ("build", "instruction", "template", "prompt")),
    (
        "/tools?tool=pipelines",
        ("pipeline", "record", "transcri", "summar", "voice note"),
    ),
    ("/world", ("world", "dashboard", "statistic", "stat", "activity", "analytics")),
    ("/settings", ("setting", "preference", "theme", "dark mode", "password")),
    ("/auth", ("verify", "verification", "account")),
    ("/contact", ("contact", "support", "reach out", "message the team")),
    ("/help", ("help", "guide", "documentation", "how do i")),
)


def _normalize_path(path: str) -> str:
    candidate = (path or "").strip()
    if not candidate:
        return ""
    if candidate in DESTINATIONS:
        return candidate
    if candidate.rstrip("/") == "/tools":
        return "/tools?tool=pipelines"
    if candidate == "/festre":
        return "/tools?tool=pipelines"
    return ""


def _fallback_path(text: str) -> str:
    lowered = (text or "").lower()
    for path, keywords in _FALLBACK_RULES:
        if any(keyword in lowered for keyword in keywords):
            return path
    return "/tools?tool=pipelines"


def _parse_route_response(raw: str, transcript: str) -> dict:
    text = (raw or "").strip()
    if text.startswith("```"):
        text = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        ).strip()

    try:
        data = json.loads(text)
    except (ValueError, TypeError):
        data = None

    if isinstance(data, dict):
        topic = (
            str(data.get("topic") or "").strip()
            or voice_ai.fallback_topic(transcript)
        )[: voice_ai.TOPIC_MAX_LENGTH]
        summary = str(data.get("summary") or "").strip()
        response = str(data.get("response") or "").strip()
        path = _normalize_path(str(data.get("path") or ""))
        if not path:
            path = _fallback_path(f"{topic} {summary} {transcript}")
        if not summary:
            summary = f"Open the page related to: {topic}."
        if not response:
            response = f"I'll open {topic} for you."
        return {
            "topic": topic,
            "summary": summary,
            "response": response,
            "path": path,
        }

    topic = voice_ai.fallback_topic(transcript)
    return {
        "topic": topic,
        "summary": f"Open the page related to: {topic}.",
        "response": f"I'll open {topic} for you.",
        "path": _fallback_path(transcript),
    }


def _route_transcript(transcript: str) -> dict:
    client = voice_ai.ai_client()
    if client is not None:
        models = [voice_ai.PIPELINES_MODEL]
        if voice_ai.PIPELINES_FALLBACK_MODEL not in models:
            models.append(voice_ai.PIPELINES_FALLBACK_MODEL)
        for model in models:
            try:
                completion = client.chat.completions.create(
                    model=model,
                    messages=[
                        {"role": "system", "content": ROUTE_SYSTEM_PROMPT},
                        {"role": "user", "content": transcript},
                    ],
                    temperature=0.1,
                    max_tokens=256,
                )
                raw = (completion.choices[0].message.content or "").strip()
                if raw:
                    parsed = _parse_route_response(raw, transcript)
                    if parsed["path"]:
                        return parsed
            except Exception as exc:
                current_app.logger.warning(
                    "Voice assistant routing model %s failed: %s", model, exc
                )

    return _parse_route_response("", transcript)


@assistant_bp.post("/assistant/route")
@limiter.limit("10 per minute", methods=["POST"])
def route_voice_command():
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
            "No Groq key is set; cannot transcribe the voice assistant command."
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

    decision = _route_transcript(transcript)
    return jsonify(
        ok=True,
        message="Voice assistant routed your request.",
        transcript=transcript,
        topic=decision["topic"],
        summary=decision["summary"],
        response=decision["response"],
        path=decision["path"],
    )
