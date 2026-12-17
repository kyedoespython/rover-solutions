# Shared Groq Whisper + chat helpers for the Pipeline and Voice Assistant
# features. Whisper turns audio into a transcript; the chat model turns that
# transcript into a topic label and markdown summary.

import io
import json
import os
import re

WHISPER_MODEL = "whisper-large-v3-turbo"
WHISPER_LANGUAGE = os.environ.get("WHISPER_LANGUAGE", "en")

# Browser recordings are WAV (encoded locally) or the browser's native
# container when decoding is unavailable. Reject other upload types before
# they reach the transcription provider.
ALLOWED_AUDIO_EXTENSIONS = {
    ".wav",
    ".mp3",
    ".webm",
    ".ogg",
    ".m4a",
    ".mp4",
    ".aac",
    ".flac",
    ".opus",
}
AUDIO_MAX_BYTES = 16 * 1024 * 1024

PIPELINES_MODEL = os.environ.get("PIPELINES_MODEL", "openai/gpt-oss-120b")
PIPELINES_FALLBACK_MODEL = (
    os.environ.get("PIPELINES_FALLBACK_MODEL") or PIPELINES_MODEL
)

TOPIC_MAX_LENGTH = 80

SUMMARY_SYSTEM_PROMPT = (
    "You are the Festre pipeline summarizer. Turn the voice transcription into "
    "a concise, well-structured markdown summary. Use a short level-1 heading "
    "for the title, bullet points for the key points, and a short action list "
    "only when next steps are mentioned. Also determine the main topic of the "
    "recording as a short label of 2 to 6 words. Return only JSON in the form "
    '{"topic": "...", "markdown": "..."} with no code fences.'
)


def _groq_module():
    try:
        import groq
    except ImportError:
        return None
    return groq


def whisper_client():
    groq = _groq_module()
    if groq is None:
        return None
    api_key = (
        os.environ.get("GROQ_API_KEY_WHISPER")
        or os.environ.get("GROQ_API_KEY_AI")
        or os.environ.get("GROQ_API_KEY_OSS")
        or os.environ.get("GROQ_API_KEY")
    )
    if not api_key:
        return None
    return groq.Groq(api_key=api_key)


def ai_client():
    groq = _groq_module()
    if groq is None:
        return None
    api_key = (
        os.environ.get("GROQ_API_KEY_AI")
        or os.environ.get("GROQ_API_KEY_OSS")
        or os.environ.get("GROQ_API_KEY")
        or os.environ.get("GROQ_API_KEY_WHISPER")
    )
    if not api_key:
        return None
    return groq.Groq(api_key=api_key)


# Validate an uploaded audio file and wrap it in a safe (filename, stream)
# tuple for the transcription API. The original client filename never reaches
# the provider; only its whitelisted extension is kept.
def prepare_audio_upload(upload):
    filename = os.path.basename((upload.filename or "").strip())
    extension = os.path.splitext(filename)[1].lower()
    if extension not in ALLOWED_AUDIO_EXTENSIONS:
        return (
            None,
            "Choose a WAV, MP3, WebM, OGG, M4A, AAC, FLAC, or Opus audio file.",
        )

    data = upload.read()
    if not data:
        return None, "The audio file is empty."
    if len(data) > AUDIO_MAX_BYTES:
        return None, "Audio files must be 16 MB or smaller."

    return (f"recording{extension}", io.BytesIO(data)), None


def transcribe(file_tuple):
    client = whisper_client()
    if client is None:
        raise RuntimeError("Transcription is not configured.")
    transcript = client.audio.transcriptions.create(
        file=file_tuple,
        model=WHISPER_MODEL,
        language=WHISPER_LANGUAGE,
        response_format="text",
        temperature=0.0,
    )
    return (transcript or "").strip()


def fallback_topic(transcript: str) -> str:
    # Whisper only returns the transcript, so derive a short topic from its
    # opening words when the chat model cannot supply a cleaner label.
    words = re.findall(r"[A-Za-z0-9']+", transcript)
    if not words:
        return "Voice recording"
    topic = " ".join(words[:6]).strip()
    if len(topic) > TOPIC_MAX_LENGTH:
        topic = topic[:TOPIC_MAX_LENGTH].rsplit(" ", 1)[0].strip()
    return topic[:TOPIC_MAX_LENGTH] or "Voice recording"


def parse_summary(raw: str, transcript: str) -> tuple[str, str]:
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
        topic = str(data.get("topic") or "").strip()
        markdown = str(data.get("markdown") or "").strip()
        if markdown:
            return (
                topic[:TOPIC_MAX_LENGTH] or fallback_topic(transcript),
                markdown,
            )

    # The model answered with plain markdown; keep it and derive the topic.
    return fallback_topic(transcript), text


def summarize(transcript: str, logger=None) -> tuple[str, str]:
    client = ai_client()
    if client is not None:
        models = [PIPELINES_MODEL]
        if PIPELINES_FALLBACK_MODEL not in models:
            models.append(PIPELINES_FALLBACK_MODEL)
        for model in models:
            try:
                completion = client.chat.completions.create(
                    model=model,
                    messages=[
                        {"role": "system", "content": SUMMARY_SYSTEM_PROMPT},
                        {"role": "user", "content": transcript},
                    ],
                    temperature=0.2,
                    max_tokens=1024,
                )
                raw = (completion.choices[0].message.content or "").strip()
                if raw:
                    topic, markdown = parse_summary(raw, transcript)
                    if markdown:
                        return topic, markdown
            except Exception as exc:
                if logger is not None:
                    logger.warning(
                        "Pipeline summary model %s failed: %s", model, exc
                    )

    # Fall back to the Whisper transcript as markdown so the pipeline still
    # produces a document and topic when the chat model is unavailable.
    topic = fallback_topic(transcript)
    return topic, f"# {topic}\n\n{transcript}"
