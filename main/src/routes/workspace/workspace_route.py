# Workspace API routes backed by the Supabase "workspace_projects" and
# "workspace_files" tables.
#
# A workspace is a VS Code-style set of coding projects owned by the signed-in
# account. Each project owns a tree of files and folders stored in
# workspace_files as an adjacency list (parent_id). Only file rows carry code
# in file_content: tree listings select metadata columns without content, so
# opening a project sends almost nothing and a file's code is fetched from
# GET /workspace/files/<file_id> only when it is opened. Folders store no
# content and no language, which keeps storage usage close to the code itself.

import re
import uuid
from datetime import datetime, timezone

from flask import current_app, jsonify, request
from flask_login import current_user

from main.extensions import get_supabase_client, limiter
from main.src.routes import workspace_bp
from main.src.routes.common import require_login
from main.src.services import voice_ai, workspace_ai

# Supabase tables owned by the Workspace feature.
PROJECTS_TABLE = "workspace_projects"
FILES_TABLE = "workspace_files"

# Input limits mirror the schema checks and UI input maxLength values.
NAME_MAX_LENGTH = 120
DESCRIPTION_MAX_LENGTH = 500
CONTENT_MAX_LENGTH = 200_000
LANGUAGE_MAX_LENGTH = 40

# Storage caps keep each account within the free Supabase tiers.
MAX_PROJECTS_PER_USER = 50
MAX_FILES_PER_PROJECT = 500

# Columns sent when listing projects. Listed explicitly so no future column
# leaks into list responses by accident.
PROJECT_COLUMNS = (
    "project_id,project_name,project_description,project_created_at,project_updated_at"
)
FILE_META_COLUMNS = (
    "file_id,parent_id,file_name,file_kind,file_language,file_created_at,file_updated_at"
)
FILE_WITH_CONTENT_COLUMNS = FILE_META_COLUMNS + ",project_id,file_content"

# File names may not contain path separators or control characters because the
# tree uses parent_id for hierarchy, not slashes in the name.
_INVALID_NAME_CHARS = re.compile(r"[\\/\x00-\x1f\x7f]")

# Extension -> language label used by the editor's status bar. Kept small on
# purpose; unknown extensions fall back to "plaintext".
LANGUAGE_BY_EXTENSION = {
    "py": "python",
    "js": "javascript",
    "mjs": "javascript",
    "cjs": "javascript",
    "jsx": "javascript",
    "ts": "typescript",
    "tsx": "typescript",
    "html": "html",
    "htm": "html",
    "css": "css",
    "scss": "scss",
    "json": "json",
    "md": "markdown",
    "mdx": "markdown",
    "sql": "sql",
    "sh": "shell",
    "bash": "shell",
    "yml": "yaml",
    "yaml": "yaml",
    "toml": "toml",
    "xml": "xml",
    "svg": "xml",
    "c": "c",
    "h": "c",
    "cpp": "cpp",
    "cc": "cpp",
    "hpp": "cpp",
    "cs": "csharp",
    "java": "java",
    "kt": "kotlin",
    "rb": "ruby",
    "php": "php",
    "go": "go",
    "rs": "rust",
    "swift": "swift",
    "csv": "csv",
    "txt": "plaintext",
}

# Starter projects are intentionally tiny: a couple of short rows each so
# new workspaces stay well within the free Supabase tiers.
STARTER_TEMPLATES = {
    "blank": [],
    "python": [
        {
            "name": "app",
            "kind": "folder",
            "children": [
                {
                    "name": "main.py",
                    "kind": "file",
                    "content": (
                        'def main():\n'
                        '    print("Hello from Festre Workspace!")\n'
                        "\n"
                        "\n"
                        'if __name__ == "__main__":\n'
                        "    main()\n"
                    ),
                }
            ],
        },
        {
            "name": "README.md",
            "kind": "file",
            "content": (
                "# New Python project\n"
                "\n"
                "Run `app/main.py` to get started.\n"
            ),
        },
    ],
    "web": [
        {
            "name": "index.html",
            "kind": "file",
            "content": (
                "<!doctype html>\n"
                '<html lang="en">\n'
                "  <head>\n"
                '    <meta charset="utf-8" />\n'
                '    <meta name="viewport" content="width=device-width, initial-scale=1" />\n'
                "    <title>New project</title>\n"
                '    <link rel="stylesheet" href="styles.css" />\n'
                "  </head>\n"
                "  <body>\n"
                "    <h1>Hello from Festre Workspace!</h1>\n"
                '    <script src="app.js"></script>\n'
                "  </body>\n"
                "</html>\n"
            ),
        },
        {
            "name": "styles.css",
            "kind": "file",
            "content": (
                "body {\n"
                "  margin: 0;\n"
                "  font-family: system-ui, sans-serif;\n"
                "  display: grid;\n"
                "  place-items: center;\n"
                "  min-height: 100vh;\n"
                "}\n"
            ),
        },
        {
            "name": "app.js",
            "kind": "file",
            "content": 'console.log("Hello from Festre Workspace!");\n',
        },
    ],
}


# --- Helpers ---------------------------------------------------------------


# Validate that an id from the URL is a well-formed UUID before querying.
def _is_uuid(value) -> bool:
    try:
        uuid.UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        return False
    return True


# Postgres reports a duplicate sibling/project name as SQLSTATE 23505.
def _is_unique_violation(exc) -> bool:
    return getattr(exc, "code", None) == "23505" or "23505" in str(exc)


# Current UTC timestamp in ISO 8601 form for PostgREST timestamptz columns.
def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# Pick the editor language label from the file name/extension.
def _language_for_name(name: str) -> str:
    lowered = (name or "").strip().lower()
    if lowered in {"dockerfile", "makefile"}:
        return lowered
    if "." not in lowered:
        return "plaintext"
    extension = lowered.rsplit(".", 1)[-1]
    return LANGUAGE_BY_EXTENSION.get(extension, "plaintext")


# Validate a project/file/folder name and return (name, error).
def _validate_name(raw, label: str):
    name = (raw or "").strip()
    if not name:
        return None, f"Please enter a {label} name."
    if len(name) > NAME_MAX_LENGTH:
        return (
            None,
            f"{label.capitalize()} names must be {NAME_MAX_LENGTH} characters or fewer.",
        )
    # Names are single path segments; hierarchy lives in parent_id.
    if name in {".", ".."} or _INVALID_NAME_CHARS.search(name):
        return (
            None,
            f"{label.capitalize()} names cannot contain slashes or control characters.",
        )
    return name, None


# Validate an optional project description and return (description, error).
def _validate_description(raw):
    description = (raw or "").strip()
    if len(description) > DESCRIPTION_MAX_LENGTH:
        return (
            None,
            f"Descriptions must be {DESCRIPTION_MAX_LENGTH} characters or fewer.",
        )
    return description or None, None


# Shape a project row for API responses with an explicit allowlist.
def _serialize_project(row: dict) -> dict:
    return {
        "project_id": row.get("project_id"),
        "project_name": row.get("project_name"),
        "project_description": row.get("project_description"),
        "project_created_at": row.get("project_created_at"),
        "project_updated_at": row.get("project_updated_at"),
    }


# Shape a file/folder row; content is included only for single-file opens.
def _serialize_file(row: dict, *, include_content: bool = False) -> dict:
    payload = {
        "file_id": row.get("file_id"),
        "parent_id": row.get("parent_id"),
        "file_name": row.get("file_name"),
        "file_kind": row.get("file_kind"),
        "file_language": row.get("file_language"),
        "file_created_at": row.get("file_created_at"),
        "file_updated_at": row.get("file_updated_at"),
    }
    if include_content:
        payload["project_id"] = row.get("project_id")
        payload["file_content"] = row.get("file_content") or ""
    return payload


# Fetch a project owned by the signed-in user. Returns the row or None.
def _find_owned_project(client, project_id, columns=PROJECT_COLUMNS):
    rows = (
        client.table(PROJECTS_TABLE)
        .select(columns)
        .eq("project_id", project_id)
        .eq("user_id", current_user.get_id())
        .execute()
        .data
        or []
    )
    return rows[0] if rows else None


# Fetch one node owned by the signed-in user. Returns the row or None.
def _find_owned_file(client, file_id, columns=FILE_META_COLUMNS):
    rows = (
        client.table(FILES_TABLE)
        .select(columns)
        .eq("file_id", file_id)
        .eq("user_id", current_user.get_id())
        .execute()
        .data
        or []
    )
    return rows[0] if rows else None


# List a project's tree metadata (never content) in creation order.
def _list_project_files(client, project_id):
    return (
        client.table(FILES_TABLE)
        .select(FILE_META_COLUMNS)
        .eq("project_id", project_id)
        .eq("user_id", current_user.get_id())
        .order("file_created_at", desc=False)
        .execute()
        .data
        or []
    )


# Check that a proposed parent exists in the project and is a folder.
def _find_parent_folder(client, project_id, parent_id):
    rows = (
        client.table(FILES_TABLE)
        .select("file_id,file_kind,project_id")
        .eq("file_id", parent_id)
        .eq("project_id", project_id)
        .eq("user_id", current_user.get_id())
        .execute()
        .data
        or []
    )
    if not rows or rows[0].get("file_kind") != "folder":
        return None
    return rows[0]


# Walk up from the proposed parent; hitting the node itself would make a loop.
def _would_create_cycle(client, node_id, new_parent_id):
    current = new_parent_id
    seen = set()
    while current and current not in seen:
        if current == node_id:
            return True
        seen.add(current)
        rows = (
            client.table(FILES_TABLE)
            .select("parent_id")
            .eq("file_id", current)
            .eq("user_id", current_user.get_id())
            .execute()
            .data
            or []
        )
        current = rows[0].get("parent_id") if rows else None
    return False


# Bump the parent project's updated_at after a node change so the Projects
# list sorts by real activity.
def _touch_project(client, project_id):
    try:
        client.table(PROJECTS_TABLE).update(
            {"project_updated_at": _now_iso()}
        ).eq("project_id", project_id).eq(
            "user_id", current_user.get_id()
        ).execute()
    except Exception as exc:
        # Ordering metadata only; the node change itself already succeeded.
        current_app.logger.error("Failed to touch workspace project: %s", exc)


# Pick a project name that does not collide with the account's existing ones.
def _unique_project_name(client, desired_name):
    base = (desired_name or "").strip()[:NAME_MAX_LENGTH].strip()
    base = base or "Voice project"
    rows = (
        client.table(PROJECTS_TABLE)
        .select("project_name")
        .eq("user_id", current_user.get_id())
        .execute()
        .data
        or []
    )
    existing = {
        str(row.get("project_name") or "").strip().lower() for row in rows
    }
    if base.lower() not in existing:
        return base

    index = 2
    while True:
        suffix = f" {index}"
        candidate = (
            f"{base[: NAME_MAX_LENGTH - len(suffix)].rstrip()}{suffix}"
        )
        if candidate.lower() not in existing:
            return candidate
        index += 1


# Turn a flat AI layout ({path, content}) into workspace_files rows: folders
# are created for intermediate path segments and files live on leaf rows.
def _build_voice_project_rows(layout, project_id, now):
    user_id = current_user.get_id()
    rows = []
    nodes_by_path = {}

    for entry in layout.get("files", []):
        if len(rows) >= MAX_FILES_PER_PROJECT:
            break
        if not isinstance(entry, dict):
            continue
        path = entry.get("path")
        content = entry.get("content")
        if not isinstance(path, str) or not isinstance(content, str):
            continue
        segments = path.split("/")
        if not segments or len(segments) > workspace_ai.MAX_PATH_SEGMENTS:
            continue

        parent_id = None
        parent_path = ""
        conflict = False
        for index, raw_segment in enumerate(segments):
            segment, error = _validate_name(raw_segment, "file")
            if error:
                conflict = True
                break
            is_leaf = index == len(segments) - 1
            node_path = (
                f"{parent_path}/{segment}" if parent_path else segment
            )
            key = node_path.lower()
            existing = nodes_by_path.get(key)

            if is_leaf:
                if existing is not None:
                    conflict = True
                    break
                if len(rows) >= MAX_FILES_PER_PROJECT:
                    conflict = True
                    break
                file_id = str(uuid.uuid4())
                rows.append(
                    {
                        "file_id": file_id,
                        "project_id": project_id,
                        "user_id": user_id,
                        "parent_id": parent_id,
                        "file_name": segment,
                        "file_kind": "file",
                        "file_language": _language_for_name(segment),
                        "file_content": content,
                        "file_created_at": now,
                        "file_updated_at": now,
                    }
                )
                nodes_by_path[key] = (file_id, "file")
                continue

            if existing is not None:
                existing_id, existing_kind = existing
                if existing_kind != "folder":
                    conflict = True
                    break
                parent_id = existing_id
            else:
                if len(rows) >= MAX_FILES_PER_PROJECT:
                    conflict = True
                    break
                folder_id = str(uuid.uuid4())
                rows.append(
                    {
                        "file_id": folder_id,
                        "project_id": project_id,
                        "user_id": user_id,
                        "parent_id": parent_id,
                        "file_name": segment,
                        "file_kind": "folder",
                        "file_language": None,
                        "file_content": "",
                        "file_created_at": now,
                        "file_updated_at": now,
                    }
                )
                nodes_by_path[key] = (folder_id, "folder")
                parent_id = folder_id
            parent_path = node_path

        if conflict:
            continue

    return rows


# Save an AI-generated layout as a new project and its tree, cleaning up the
# project row if the tree insert fails.
def _create_voice_project(client, layout):
    raw_name, name_error = _validate_name(
        layout.get("name"), "project"
    )
    if name_error:
        raw_name = "Voice project"
    description, _ = _validate_description(layout.get("description"))

    project_id = str(uuid.uuid4())
    now = _now_iso()
    rows = _build_voice_project_rows(layout, project_id, now)
    if not rows:
        raise ValueError("The generated layout contained no valid files.")

    project_row = None
    last_error = None
    for attempt in range(4):
        desired_name = (
            raw_name if attempt == 0 else f"{raw_name} {attempt + 1}"
        )
        try:
            project_name = _unique_project_name(client, desired_name)
            row = {
                "project_id": project_id,
                "user_id": current_user.get_id(),
                "project_name": project_name,
                "project_description": description,
                "project_created_at": now,
                "project_updated_at": now,
            }
            inserted = (
                client.table(PROJECTS_TABLE).insert(row).execute().data
                or [row]
            )
            project_row = inserted[0]
            break
        except Exception as exc:
            last_error = exc
            if _is_unique_violation(exc) and attempt < 3:
                continue
            current_app.logger.error(
                "Failed to create voice workspace project: %s", exc
            )
            raise

    if project_row is None:
        raise last_error or RuntimeError("Unable to create the project.")

    try:
        inserted_files = (
            client.table(FILES_TABLE).insert(rows).execute().data or rows
        )
    except Exception as exc:
        try:
            client.table(PROJECTS_TABLE).delete().eq(
                "project_id", project_id
            ).eq("user_id", current_user.get_id()).execute()
        except Exception as cleanup_exc:
            current_app.logger.error(
                "Failed to clean up the voice project: %s", cleanup_exc
            )
        current_app.logger.error(
            "Failed to save voice workspace files: %s", exc
        )
        raise

    return _serialize_project(project_row), [
        _serialize_file(row) for row in inserted_files
    ]


# Insert starter template nodes under `parent_id` and return their metadata.
def _seed_template(client, project_id, template_nodes, parent_id=None):
    created = []
    user_id = current_user.get_id()
    for node in template_nodes:
        node_id = str(uuid.uuid4())
        now = _now_iso()
        kind = node["kind"]
        name = node["name"]
        row = {
            "file_id": node_id,
            "project_id": project_id,
            "user_id": user_id,
            "parent_id": parent_id,
            "file_name": name,
            "file_kind": kind,
            "file_language": None if kind == "folder" else _language_for_name(name),
            "file_content": "" if kind == "folder" else node["content"],
            "file_created_at": now,
            "file_updated_at": now,
        }
        inserted = (
            client.table(FILES_TABLE).insert(row).execute().data or [row]
        )[0]
        created.append(_serialize_file(inserted))
        if kind == "folder":
            created.extend(
                _seed_template(
                    client, project_id, node.get("children", []), node_id
                )
            )
    return created


# --- Project CRUD -----------------------------------------------------------


# List the signed-in user's workspace projects, most recently active first.
@workspace_bp.get("/workspace/projects")
def list_projects():
    denied = require_login()
    if denied:
        return denied

    client = get_supabase_client()
    if client is None:
        return (
            jsonify(ok=False, errors=["Unable to load your projects."]),
            500,
        )

    try:
        rows = (
            client.table(PROJECTS_TABLE)
            .select(PROJECT_COLUMNS)
            .eq("user_id", current_user.get_id())
            .order("project_updated_at", desc=True)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        current_app.logger.error("Failed to load workspace projects: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to load your projects."]),
            500,
        )

    return jsonify(ok=True, projects=[_serialize_project(row) for row in rows])


# Create a project, optionally seeded from a tiny starter template.
@workspace_bp.post("/workspace/projects")
@limiter.limit("30 per minute", methods=["POST"])
def create_project():
    denied = require_login()
    if denied:
        return denied

    name, error = _validate_name(request.form.get("name"), "project")
    if error:
        return jsonify(ok=False, errors=[error]), 400

    description, error = _validate_description(request.form.get("description"))
    if error:
        return jsonify(ok=False, errors=[error]), 400

    template = (request.form.get("template") or "blank").strip().lower()
    if template not in STARTER_TEMPLATES:
        return jsonify(ok=False, errors=["Choose a valid starter template."]), 400

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to create your project."]), 500

    try:
        count = (
            client.table(PROJECTS_TABLE)
            .select("project_id", count="exact")
            .eq("user_id", current_user.get_id())
            .limit(0)
            .execute()
        )
        if (count.count or 0) >= MAX_PROJECTS_PER_USER:
            return (
                jsonify(
                    ok=False,
                    errors=["You have too many projects; delete some first."],
                ),
                400,
            )
    except Exception:
        # The count is a safety cap; continue if PostgREST cannot report it.
        pass

    project_id = str(uuid.uuid4())
    now = _now_iso()
    row = {
        "project_id": project_id,
        "user_id": current_user.get_id(),
        "project_name": name,
        "project_description": description,
        "project_created_at": now,
        "project_updated_at": now,
    }

    try:
        inserted = (
            client.table(PROJECTS_TABLE).insert(row).execute().data or [row]
        )[0]
    except Exception as exc:
        if _is_unique_violation(exc):
            return (
                jsonify(
                    ok=False,
                    errors=["A project with that name already exists."],
                ),
                400,
            )
        current_app.logger.error("Failed to create workspace project: %s", exc)
        return jsonify(ok=False, errors=["Unable to create your project."]), 500

    files = []
    try:
        files = _seed_template(
            client, project_id, STARTER_TEMPLATES[template]
        )
    except Exception as exc:
        # A half-seeded project is worse than none: remove it (the FK cascade
        # also clears any nodes that were inserted before the failure).
        try:
            client.table(PROJECTS_TABLE).delete().eq(
                "project_id", project_id
            ).eq("user_id", current_user.get_id()).execute()
        except Exception:
            pass
        current_app.logger.error("Failed to seed workspace template: %s", exc)
        return (
            jsonify(ok=False, errors=["Unable to create your project."]),
            500,
        )

    return jsonify(
        ok=True,
        message="Project created.",
        project=_serialize_project(inserted),
        files=files,
    )


# Create a project from a spoken idea: Whisper transcribes the recording, the
# Groq chat model lays out the stack and files, and the layout is saved as a
# normal Workspace project with its folder/file tree.
@workspace_bp.post("/workspace/projects/from-voice")
@limiter.limit("10 per minute", methods=["POST"])
def create_project_from_voice():
    denied = require_login()
    if denied:
        return denied

    client = get_supabase_client()
    if client is None:
        return (
            jsonify(ok=False, errors=["Unable to create your project."]),
            500,
        )

    # Check the project cap before calling the AI providers.
    try:
        count = (
            client.table(PROJECTS_TABLE)
            .select("project_id", count="exact")
            .eq("user_id", current_user.get_id())
            .limit(0)
            .execute()
        )
        if (count.count or 0) >= MAX_PROJECTS_PER_USER:
            return (
                jsonify(
                    ok=False,
                    errors=["You have too many projects; delete some first."],
                ),
                400,
            )
    except Exception:
        # The count is a safety cap; continue if PostgREST cannot report it.
        pass

    upload = request.files.get("audio")
    if upload is None or not upload.filename:
        return (
            jsonify(ok=False, errors=["No audio file was provided."]),
            400,
        )

    file_tuple, upload_error = voice_ai.prepare_audio_upload(upload)
    if upload_error:
        return jsonify(ok=False, errors=[upload_error]), 400

    try:
        transcript = voice_ai.transcribe(file_tuple)
    except RuntimeError:
        current_app.logger.error(
            "No Groq key is set; cannot transcribe the voice project recording."
        )
        return (
            jsonify(
                ok=False,
                errors=["Transcription is not configured."],
            ),
            500,
        )
    except Exception as exc:
        current_app.logger.error(
            "Whisper transcription failed for voice project: %s", exc
        )
        return (
            jsonify(
                ok=False,
                errors=["Transcription failed. Please try again."],
            ),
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

    try:
        layout = workspace_ai.generate_project_layout(
            transcript, current_app.logger
        )
    except workspace_ai.StackGenerationConfigError:
        current_app.logger.error(
            "No Groq chat key is set; cannot generate a project layout."
        )
        return (
            jsonify(
                ok=False,
                errors=["Project generation is not configured. Set a Groq API key."],
            ),
            500,
        )
    except workspace_ai.StackGenerationError as exc:
        current_app.logger.error(
            "Workspace project layout generation failed: %s", exc
        )
        return (
            jsonify(
                ok=False,
                errors=[
                    "Unable to create a project layout from that recording. Please try again."
                ],
            ),
            502,
        )

    try:
        project, files = _create_voice_project(client, layout)
    except ValueError as exc:
        current_app.logger.error("Voice project layout was empty: %s", exc)
        return (
            jsonify(
                ok=False,
                errors=[
                    "Unable to create a project layout from that recording. Please try again."
                ],
            ),
            502,
        )
    except Exception:
        return (
            jsonify(ok=False, errors=["Unable to create your project."]),
            500,
        )

    return jsonify(
        ok=True,
        message="Project created from your recording.",
        project=project,
        files=files,
        transcript=transcript,
        stack=layout.get("stack", []),
    )


# Load one project and its tree metadata (no file content is sent here).
@workspace_bp.get("/workspace/projects/<project_id>")
def get_project(project_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(project_id):
        return jsonify(ok=False, errors=["Project not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to load the project."]), 500

    try:
        project = _find_owned_project(client, project_id)
        if project is None:
            return jsonify(ok=False, errors=["Project not found."]), 404
        files = _list_project_files(client, project_id)
    except Exception as exc:
        current_app.logger.error("Failed to load workspace project: %s", exc)
        return jsonify(ok=False, errors=["Unable to load the project."]), 500

    return jsonify(
        ok=True,
        project=_serialize_project(project),
        files=[_serialize_file(row) for row in files],
    )


# Update a project's name and/or description (partial update).
@workspace_bp.patch("/workspace/projects/<project_id>")
@limiter.limit("30 per minute", methods=["PATCH"])
def update_project(project_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(project_id):
        return jsonify(ok=False, errors=["Project not found."]), 404

    updates = {}
    form = request.form

    if "name" in form:
        name, error = _validate_name(form.get("name"), "project")
        if error:
            return jsonify(ok=False, errors=[error]), 400
        updates["project_name"] = name

    if "description" in form:
        description, error = _validate_description(form.get("description"))
        if error:
            return jsonify(ok=False, errors=[error]), 400
        updates["project_description"] = description

    if not updates:
        return jsonify(ok=False, errors=["Nothing to update."]), 400

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to update the project."]), 500

    try:
        if _find_owned_project(client, project_id) is None:
            return jsonify(ok=False, errors=["Project not found."]), 404
    except Exception as exc:
        current_app.logger.error("Failed to load workspace project: %s", exc)
        return jsonify(ok=False, errors=["Unable to update the project."]), 500

    updates["project_updated_at"] = _now_iso()
    try:
        updated = (
            client.table(PROJECTS_TABLE)
            .update(updates)
            .eq("project_id", project_id)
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
                    errors=["A project with that name already exists."],
                ),
                400,
            )
        current_app.logger.error("Failed to update workspace project: %s", exc)
        return jsonify(ok=False, errors=["Unable to update the project."]), 500

    if not updated:
        return jsonify(ok=False, errors=["Project not found."]), 404

    return jsonify(
        ok=True,
        message="Project updated.",
        project=_serialize_project(updated[0]),
    )


# Delete a project; workspace_files rows cascade with the project row.
@workspace_bp.delete("/workspace/projects/<project_id>")
@limiter.limit("30 per minute", methods=["DELETE"])
def delete_project(project_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(project_id):
        return jsonify(ok=False, errors=["Project not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to delete the project."]), 500

    try:
        if _find_owned_project(client, project_id) is None:
            return jsonify(ok=False, errors=["Project not found."]), 404
        client.table(PROJECTS_TABLE).delete().eq("project_id", project_id).eq(
            "user_id", current_user.get_id()
        ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to delete workspace project: %s", exc)
        return jsonify(ok=False, errors=["Unable to delete the project."]), 500

    return jsonify(ok=True, message="Project deleted.")


# --- File/folder CRUD -------------------------------------------------------


# Create a file or folder inside a project (parent_id optional = project root).
@workspace_bp.post("/workspace/projects/<project_id>/files")
@limiter.limit("120 per minute", methods=["POST"])
def create_file(project_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(project_id):
        return jsonify(ok=False, errors=["Project not found."]), 404

    form = request.form
    kind = (form.get("kind") or "file").strip().lower()
    if kind not in {"file", "folder"}:
        return jsonify(ok=False, errors=["Choose a valid item type."]), 400

    name, error = _validate_name(form.get("name"), kind)
    if error:
        return jsonify(ok=False, errors=[error]), 400

    parent_id = (form.get("parent_id") or "").strip() or None
    if parent_id is not None and not _is_uuid(parent_id):
        return jsonify(ok=False, errors=["Choose a folder inside this project."]), 400

    content = ""
    if kind == "file":
        content = (form.get("content") or "").replace("\r\n", "\n")
        if len(content) > CONTENT_MAX_LENGTH:
            return (
                jsonify(
                    ok=False,
                    errors=[
                        f"Files must be {CONTENT_MAX_LENGTH:,} characters or fewer."
                    ],
                ),
                400,
            )

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to save the file."]), 500

    try:
        if _find_owned_project(client, project_id) is None:
            return jsonify(ok=False, errors=["Project not found."]), 404
        if parent_id is not None and _find_parent_folder(
            client, project_id, parent_id
        ) is None:
            return (
                jsonify(
                    ok=False,
                    errors=["Files can only be created inside folders in this project."],
                ),
                400,
            )
    except Exception as exc:
        current_app.logger.error("Failed to check workspace project: %s", exc)
        return jsonify(ok=False, errors=["Unable to save the file."]), 500

    try:
        count = (
            client.table(FILES_TABLE)
            .select("file_id", count="exact")
            .eq("project_id", project_id)
            .eq("user_id", current_user.get_id())
            .limit(0)
            .execute()
        )
        if (count.count or 0) >= MAX_FILES_PER_PROJECT:
            return (
                jsonify(
                    ok=False,
                    errors=["This project has too many files; delete some first."],
                ),
                400,
            )
    except Exception:
        # The count is a safety cap; continue if PostgREST cannot report it.
        pass

    file_id = str(uuid.uuid4())
    now = _now_iso()
    row = {
        "file_id": file_id,
        "project_id": project_id,
        "user_id": current_user.get_id(),
        "parent_id": parent_id,
        "file_name": name,
        "file_kind": kind,
        "file_language": None if kind == "folder" else _language_for_name(name),
        "file_content": content,
        "file_created_at": now,
        "file_updated_at": now,
    }

    try:
        inserted = (
            client.table(FILES_TABLE).insert(row).execute().data or [row]
        )[0]
    except Exception as exc:
        if _is_unique_violation(exc):
            return (
                jsonify(
                    ok=False,
                    errors=[f"A {kind} with that name already exists here."],
                ),
                400,
            )
        current_app.logger.error("Failed to create workspace file: %s", exc)
        return jsonify(ok=False, errors=["Unable to save the file."]), 500

    _touch_project(client, project_id)
    return jsonify(
        ok=True,
        message="Folder created." if kind == "folder" else "File created.",
        file=_serialize_file(inserted),
    )


# Open a single file: the only endpoint that returns file_content.
@workspace_bp.get("/workspace/files/<file_id>")
def get_file(file_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(file_id):
        return jsonify(ok=False, errors=["File not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to open the file."]), 500

    try:
        row = _find_owned_file(client, file_id, FILE_WITH_CONTENT_COLUMNS)
    except Exception as exc:
        current_app.logger.error("Failed to load workspace file: %s", exc)
        return jsonify(ok=False, errors=["Unable to open the file."]), 500

    if row is None:
        return jsonify(ok=False, errors=["File not found."]), 404

    return jsonify(ok=True, file=_serialize_file(row, include_content=True))


# Update a file/folder: rename, save code, and/or move under another folder.
@workspace_bp.patch("/workspace/files/<file_id>")
@limiter.limit("120 per minute", methods=["PATCH"])
def update_file(file_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(file_id):
        return jsonify(ok=False, errors=["File not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to update the file."]), 500

    # Load the row first so ownership is checked before any update is sent.
    try:
        existing = _find_owned_file(
            client, file_id, "file_id,project_id,parent_id,file_name,file_kind"
        )
    except Exception as exc:
        current_app.logger.error("Failed to load workspace file: %s", exc)
        return jsonify(ok=False, errors=["Unable to update the file."]), 500

    if existing is None:
        return jsonify(ok=False, errors=["File not found."]), 404

    kind = existing.get("file_kind") or "file"
    project_id = existing.get("project_id")
    form = request.form
    updates = {}

    if "name" in form:
        name, error = _validate_name(form.get("name"), kind)
        if error:
            return jsonify(ok=False, errors=[error]), 400
        updates["file_name"] = name
        if kind == "file":
            updates["file_language"] = _language_for_name(name)

    if "content" in form:
        if kind == "folder":
            if (form.get("content") or "") != "":
                return (
                    jsonify(ok=False, errors=["Folders do not store code."]),
                    400,
                )
        else:
            content = (form.get("content") or "").replace("\r\n", "\n")
            if len(content) > CONTENT_MAX_LENGTH:
                return (
                    jsonify(
                        ok=False,
                        errors=[
                            f"Files must be {CONTENT_MAX_LENGTH:,} characters or fewer."
                        ],
                    ),
                    400,
                )
            updates["file_content"] = content

    if "parent_id" in form:
        raw_parent = (form.get("parent_id") or "").strip()
        new_parent = raw_parent or None
        if new_parent is not None:
            if not _is_uuid(new_parent):
                return (
                    jsonify(ok=False, errors=["Choose a folder inside this project."]),
                    400,
                )
            if new_parent == file_id:
                return (
                    jsonify(ok=False, errors=["A folder cannot be moved into itself."]),
                    400,
                )
            try:
                if _find_parent_folder(client, project_id, new_parent) is None:
                    return (
                        jsonify(
                            ok=False,
                            errors=["Files can only be moved inside folders in this project."],
                        ),
                        400,
                    )
                if kind == "folder" and _would_create_cycle(
                    client, file_id, new_parent
                ):
                    return (
                        jsonify(
                            ok=False,
                            errors=["A folder cannot be moved into its own contents."],
                        ),
                        400,
                    )
            except Exception as exc:
                current_app.logger.error("Failed to check workspace move: %s", exc)
                return jsonify(ok=False, errors=["Unable to move the file."]), 500
        updates["parent_id"] = new_parent

    if not updates:
        return jsonify(ok=False, errors=["Nothing to update."]), 400

    updates["file_updated_at"] = _now_iso()
    try:
        updated = (
            client.table(FILES_TABLE)
            .update(updates)
            .eq("file_id", file_id)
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
                    errors=[f"A {kind} with that name already exists here."],
                ),
                400,
            )
        current_app.logger.error("Failed to update workspace file: %s", exc)
        return jsonify(ok=False, errors=["Unable to update the file."]), 500

    if not updated:
        return jsonify(ok=False, errors=["File not found."]), 404

    _touch_project(client, project_id)
    if kind == "folder":
        updated_message = "Folder updated."
    elif "file_content" in updates:
        updated_message = "File saved."
    else:
        updated_message = "File updated."
    return jsonify(
        ok=True,
        message=updated_message,
        file=_serialize_file(updated[0]),
    )


# Delete a file or folder; deleting a folder cascades to its children.
@workspace_bp.delete("/workspace/files/<file_id>")
@limiter.limit("120 per minute", methods=["DELETE"])
def delete_file(file_id):
    denied = require_login()
    if denied:
        return denied

    if not _is_uuid(file_id):
        return jsonify(ok=False, errors=["File not found."]), 404

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to delete the file."]), 500

    try:
        existing = _find_owned_file(
            client, file_id, "file_id,project_id,file_kind"
        )
    except Exception as exc:
        current_app.logger.error("Failed to load workspace file: %s", exc)
        return jsonify(ok=False, errors=["Unable to delete the file."]), 500

    if existing is None:
        return jsonify(ok=False, errors=["File not found."]), 404

    try:
        client.table(FILES_TABLE).delete().eq("file_id", file_id).eq(
            "user_id", current_user.get_id()
        ).execute()
    except Exception as exc:
        current_app.logger.error("Failed to delete workspace file: %s", exc)
        return jsonify(ok=False, errors=["Unable to delete the file."]), 500

    _touch_project(client, existing.get("project_id"))
    is_folder = existing.get("file_kind") == "folder"
    return jsonify(
        ok=True,
        message="Folder deleted." if is_folder else "File deleted.",
    )
