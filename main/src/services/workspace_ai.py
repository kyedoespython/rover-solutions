# Groq chat helper for the Workspace voice-to-project pipeline.
#
# A spoken project idea is transcribed with Whisper (voice_ai.transcribe) and
# then turned into a compact project stack layout: a project name and
# description, a short stack list, and flat file paths with starter code. The
# Workspace route validates the layout, converts paths into the workspace_files
# adjacency tree, and saves the project for the signed-in account.

import json
import os
import re

from main.src.services import voice_ai

WORKSPACE_MODEL = os.environ.get("WORKSPACE_MODEL") or voice_ai.PIPELINES_MODEL
WORKSPACE_FALLBACK_MODEL = (
    os.environ.get("WORKSPACE_FALLBACK_MODEL") or WORKSPACE_MODEL
)

NAME_MAX_LENGTH = 80
DESCRIPTION_MAX_LENGTH = 500
STACK_ITEM_MAX_LENGTH = 40
MAX_STACK_ITEMS = 8
MAX_FILES = 40
FILE_CONTENT_MAX_LENGTH = 200_000
MAX_PATH_SEGMENTS = 8
PATH_MAX_LENGTH = 300
PATH_SEGMENT_MAX_LENGTH = 120

_INVALID_NAME_CHARS = re.compile(r"[\\/\x00-\x1f\x7f]")
_WHITESPACE = re.compile(r"\s+")

STACK_SYSTEM_PROMPT = (
    "You are the Festre Workspace project architect. Turn the user's spoken "
    "project idea into a compact, complete starter project that is ready to "
    "develop immediately.\n"
    "Return ONLY valid JSON with this exact shape (no code fences or prose):\n"
    '{"name": "Short project name", "description": "One sentence describing '
    'the app and stack", "stack": ["Technology", "..."], "files": [{"path": '
    '"relative/path.ext", "content": "full file text"}]}\n'
    "Rules:\n"
    "- name: 2 to 6 words, at most 80 characters, no slashes or control "
    "characters.\n"
    "- description: one sentence, at most 300 characters, naming the main "
    "stack.\n"
    "- stack: 1 to 8 short technology labels used by the layout.\n"
    "- files: 4 to 12 files, including README.md, dependency/config manifests, "
    "an entry point, and the core source files for the requested stack.\n"
    "- Each path is relative, uses forward slashes, and contains no leading "
    "slash, empty segment, '.' or '..', or control characters.\n"
    "- Write real, concise starter code with no placeholders, ellipses, or "
    "todo-only bodies. Keep imports, names, and config consistent across "
    "files.\n"
    "- Choose a sensible simple stack when none is stated. Do not include "
    "binaries, node_modules, virtual environments, lockfiles, secrets, or "
    "build output.\n"
    "- Escape newlines as \\n inside JSON strings."
)


class StackGenerationConfigError(RuntimeError):
    """No Groq chat credential is configured."""


class StackGenerationError(RuntimeError):
    """The chat model could not produce a usable project layout."""


def _strip_code_fence(raw: str) -> str:
    text = (raw or "").strip()
    if text.startswith("```"):
        text = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            text,
            flags=re.IGNORECASE | re.DOTALL,
        ).strip()
    return text


def _parse_json_object(raw: str):
    text = _strip_code_fence(raw)
    if not text:
        return None
    try:
        data = json.loads(text)
    except (ValueError, TypeError):
        data = None
    if isinstance(data, dict):
        return data

    # Models occasionally wrap the JSON object in a short explanation; decode
    # the first object instead of discarding the whole answer.
    start = text.find("{")
    if start < 0:
        return None
    try:
        data, _ = json.JSONDecoder().raw_decode(text[start:])
    except (ValueError, TypeError):
        return None
    return data if isinstance(data, dict) else None


def _clean_line(value, max_length: int) -> str:
    text = _WHITESPACE.sub(" ", str(value or "")).strip()
    return text[:max_length].strip()


def _clean_name(value, transcript: str) -> str:
    name = _clean_line(value, NAME_MAX_LENGTH + 40)
    name = _INVALID_NAME_CHARS.sub(" ", name)
    name = _WHITESPACE.sub(" ", name).strip()[:NAME_MAX_LENGTH].strip()
    if name:
        return name
    fallback = _clean_line(voice_ai.fallback_topic(transcript), NAME_MAX_LENGTH)
    return fallback or "Voice project"


def _clean_stack(value) -> list[str]:
    if not isinstance(value, list):
        return []
    stack: list[str] = []
    seen: set[str] = set()
    for item in value:
        if isinstance(item, bool) or not isinstance(item, (str, int, float)):
            continue
        label = _clean_line(item, STACK_ITEM_MAX_LENGTH)
        key = label.lower()
        if not label or key in seen:
            continue
        seen.add(key)
        stack.append(label)
        if len(stack) >= MAX_STACK_ITEMS:
            break
    return stack


def _clean_path(value) -> str | None:
    if not isinstance(value, str):
        return None
    path = value.strip().replace("\\", "/")
    while path.startswith("./"):
        path = path[2:]
    path = path.strip("/")
    if not path or len(path) > PATH_MAX_LENGTH:
        return None

    segments = path.split("/")
    if len(segments) > MAX_PATH_SEGMENTS:
        return None

    cleaned: list[str] = []
    for segment in segments:
        segment = segment.strip()
        if (
            not segment
            or segment in {".", ".."}
            or len(segment) > PATH_SEGMENT_MAX_LENGTH
            or _INVALID_NAME_CHARS.search(segment)
        ):
            return None
        cleaned.append(segment)
    return "/".join(cleaned)


def _clean_files(value) -> list[dict]:
    if not isinstance(value, list):
        return []
    files: list[dict] = []
    seen: set[str] = set()

    for entry in value:
        if len(files) >= MAX_FILES:
            break
        if not isinstance(entry, dict):
            continue
        path = _clean_path(entry.get("path"))
        content = entry.get("content")
        if path is None or not isinstance(content, str):
            continue
        key = path.lower()
        if key in seen:
            continue
        seen.add(key)
        content = content.replace("\r\n", "\n").replace("\r", "\n")
        if len(content) > FILE_CONTENT_MAX_LENGTH:
            content = content[:FILE_CONTENT_MAX_LENGTH]
        files.append({"path": path, "content": content})
    return files


def sanitize_layout(data: dict, transcript: str) -> dict:
    description = _clean_line(
        data.get("description"), DESCRIPTION_MAX_LENGTH
    )
    files = _clean_files(data.get("files"))
    if not files:
        raise StackGenerationError(
            "The AI response did not include any valid project files."
        )
    stack = _clean_stack(data.get("stack"))
    if not description:
        description = (
            f"{', '.join(stack[:4])} starter project generated from your "
            "voice recording."
            if stack
            else "Starter project generated from your voice recording."
        )
        description = _clean_line(description, DESCRIPTION_MAX_LENGTH)
    return {
        "name": _clean_name(data.get("name"), transcript),
        "description": description,
        "stack": stack,
        "files": files,
    }


def generate_project_layout(transcript: str, logger=None) -> dict:
    client = voice_ai.ai_client()
    if client is None:
        raise StackGenerationConfigError(
            "Project generation is not configured."
        )

    models = [WORKSPACE_MODEL]
    if WORKSPACE_FALLBACK_MODEL not in models:
        models.append(WORKSPACE_FALLBACK_MODEL)

    last_error: Exception | None = None
    for model in models:
        try:
            completion = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": STACK_SYSTEM_PROMPT},
                    {"role": "user", "content": transcript},
                ],
                temperature=0.2,
                max_tokens=8192,
            )
            raw = (completion.choices[0].message.content or "").strip()
            data = _parse_json_object(raw)
            if data is None:
                raise StackGenerationError(
                    "The AI response was not valid JSON."
                )
            return sanitize_layout(data, transcript)
        except StackGenerationError as exc:
            last_error = exc
            if logger is not None:
                logger.warning(
                    "Workspace layout model %s failed: %s", model, exc
                )
        except Exception as exc:
            last_error = exc
            if logger is not None:
                logger.warning(
                    "Workspace layout model %s failed: %s", model, exc
                )

    raise StackGenerationError(
        "Unable to generate a project layout."
    ) from last_error
