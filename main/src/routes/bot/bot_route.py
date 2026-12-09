# Festre Bot: file-aware chat assistant backed by Groq chat completions.
#
# Uploaded datasets live in the private "Festre Bot Files" bucket. The chat
# route downloads the selected file, builds a compact text preview (CSV, Excel,
# SQL, SQLite or Parquet) and passes it to the model as context.

import csv
import io
import json
import os
import sqlite3
import tempfile
import uuid

from flask import current_app, jsonify, request
from flask_login import current_user

from main.extensions import get_supabase_client, limiter
from main.src.routes import bot_bp
from main.src.routes.common import file_extension, require_login
from main.src.services import kaggle_service

BOT_BUCKET = "Festre Bot Files"
BOT_MAX_UPLOAD_MB = 5
# Festre Bot's chat model. openai/gpt-oss-120b is available on the current
# Groq plan and is strong at coding; override with BOT_MODEL.
BOT_MODEL = os.environ.get("BOT_MODEL", "openai/gpt-oss-120b")
BOT_FALLBACK_MODEL = os.environ.get(
    "BOT_FALLBACK_MODEL", "openai/gpt-oss-120b"
)
# Resolved at runtime after the first model-not-found response.
_active_model = BOT_MODEL
BOT_HISTORY_LIMIT = 10
BOT_MESSAGE_MAX_LENGTH = 4000
BOT_PREVIEW_MAX_CHARS = 6000
BOT_MAX_TOKENS = 2048

MB = 1024 * 1024

# The bucket's allowed MIME types; the extension also drives the preview parser.
BOT_FORMATS = {
    ".csv": "text/csv",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".xls": "application/vnd.ms-excel",
    ".sqlite": "application/x-sqlite3",
    ".sqlite3": "application/x-sqlite3",
    ".db": "application/x-sqlite3",
    ".sql": "application/x-sql",
    ".parquet": "application/vnd.apache.parquet",
}

BOT_SYSTEM_PROMPT = """You are Festre Bot, the assistant inside the Festre app.
You help with coding, data analysis and questions about the user's attached
files. Be concise, practical and friendly.

- When a file preview is included, base your answer on it. If it says the data
  is truncated, say so rather than guessing at missing rows.
- Never invent numbers or columns that are not in the preview.
- Use short markdown code blocks for code.
- If the question is unrelated to Festre or the attached data, answer helpfully
  and briefly."""


# --- Helpers ---------------------------------------------------------------


# Human-readable list of the file types the Bot assistant can preview, used in
# the validation error returned by the upload route.
def _supported_formats_label() -> str:
    # Returns a friendly "CSV, Excel, SQL, ..." string (no paths or counts).
    return "CSV, Excel (.xlsx/.xls), SQL, SQLite (.sqlite/.sqlite3/.db) or Parquet"


# Build the Groq chat-completion client from the server-side key.
def _bot_client():
    try:
        import groq
    except ImportError:
        return None

    api_key = (
        os.environ.get("GROQ_API_KEY_OSS")
        or os.environ.get("GROQ_API_KEY_LLAMA")
        or os.environ.get("GROQ_API_KEY")
    )
    if not api_key:
        return None
    return groq.Groq(api_key=api_key)


# Shorten preview text with an explicit truncation marker when needed.
def _truncate(text: str) -> str:
    # Prepends a "\n[preview truncated]" note after the limit.
    if len(text) > BOT_PREVIEW_MAX_CHARS:
        return text[:BOT_PREVIEW_MAX_CHARS] + "\n[preview truncated]"
    return text


# Render a CSV payload as pipe-separated rows, capped at 16 data rows.
def _preview_csv(data: bytes) -> str:
    # Decodes with errors="replace" so binary-ish CSV never crashes the preview.
    text = data.decode("utf-8", errors="replace")
    reader = csv.reader(io.StringIO(text))
    # rows list collects the joined lines for the LLM context.
    lines = []
    for index, row in enumerate(reader):
        # First 16 rows are enough context; flag truncation after that.
        if index >= 16:
            lines.append("...")
            break
        lines.append(" | ".join(cell.strip() for cell in row))
    return "\n".join(lines)


# Render a SQL file: no structural parsing needed, so just surface the text.
def _preview_sql(data: bytes) -> str:
    # Raw text only; the model reads the query directly.
    return data.decode("utf-8", errors="replace")


# Render an Excel workbook as pipe-separated rows, capped at 16 rows per sheet.
def _preview_excel(data: bytes, extension: str) -> str:
    if extension == ".xlsx":
        import openpyxl

        workbook = openpyxl.load_workbook(
            io.BytesIO(data), read_only=True, data_only=True
        )
        sheet = workbook.active
        lines = [f"Sheet: {sheet.title}"]
        for index, row in enumerate(sheet.iter_rows(values_only=True)):
            if index >= 16:
                lines.append("...")
                break
            lines.append(
                " | ".join("" if cell is None else str(cell) for cell in row)
            )
        workbook.close()
        return "\n".join(lines)

    import xlrd

    workbook = xlrd.open_workbook(file_contents=data)
    sheet = workbook.sheet_by_index(0)
    lines = [f"Sheet: {sheet.name}"]
    for index in range(min(16, sheet.nrows)):
        lines.append(
            " | ".join(str(value) for value in sheet.row_values(index))
        )
    if sheet.nrows > 16:
        lines.append("...")
    return "\n".join(lines)


def _preview_sqlite(data: bytes) -> str:
    handle = tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False)
    path = handle.name
    try:
        handle.write(data)
        handle.close()
        connection = sqlite3.connect(path)
        connection.execute("pragma query_only = on")
        try:
            tables = [
                row[0]
                for row in connection.execute(
                    "select name from sqlite_master "
                    "where type='table' and name not like 'sqlite_%' "
                    "order by name"
                ).fetchall()
            ]
            lines = [f"Tables: {', '.join(tables) if tables else '(none)'}"]
            for table in tables[:3]:
                safe = table.replace('"', '""')
                columns = [
                    row[1]
                    for row in connection.execute(
                        f'pragma table_info("{safe}")'
                    ).fetchall()
                ]
                lines.append(
                    f"\nTable {table} ({', '.join(columns)}):"
                )
                rows = connection.execute(
                    f'select * from "{safe}" limit 6'
                ).fetchall()
                for row in rows:
                    lines.append(" | ".join("" if v is None else str(v) for v in row))
                if len(rows) == 6:
                    lines.append("...")
            return "\n".join(lines)
        finally:
            connection.close()
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass


# Render a Parquet dataset as a column list plus pipe-separated sample rows.
def _preview_parquet(data: bytes) -> str:
    import pyarrow.parquet as parquet

    table = parquet.read_table(io.BytesIO(data))
    columns = table.column_names
    rows = table.slice(0, 16).to_pylist()
    lines = [f"Columns: {', '.join(columns)}"]
    for row in rows:
        lines.append(" | ".join("" if row.get(c) is None else str(row.get(c)) for c in columns))
    if table.num_rows > 16:
        lines.append("...")
    return "\n".join(lines)


def _file_context(filename: str, data: bytes) -> str:
    extension = file_extension(filename)
    header = (
        f"Attached file: {filename} ({len(data) / MB:.2f} MB). "
        f"Only a preview is available; the full dataset is not sent."
    )

    try:
        if extension == ".csv":
            preview = _preview_csv(data)
        elif extension == ".sql":
            preview = _preview_sql(data)
        elif extension in {".xlsx", ".xls"}:
            preview = _preview_excel(data, extension)
        elif extension in {".sqlite", ".sqlite3", ".db"}:
            preview = _preview_sqlite(data)
        elif extension == ".parquet":
            preview = _preview_parquet(data)
        else:
            preview = ""
    except Exception as exc:
        current_app.logger.error(
            "Failed to build a preview for %s: %s", filename, exc
        )
        return header + "\nA preview could not be generated for this file."

    if not preview:
        return header + "\nA preview could not be generated for this file."
    return _truncate(header + "\n\n" + preview)


# Run a completion with the preferred model, falling back once if needed.
def _create_completion(client, messages):
    global _active_model

    try:
        completion = client.chat.completions.create(
            model=_active_model,
            messages=messages,
            temperature=0.3,
            max_tokens=BOT_MAX_TOKENS,
        )
        return completion, _active_model
    except Exception as exc:
        unavailable = "does not exist" in str(exc) or "model_not_found" in str(exc)
        if not unavailable or _active_model == BOT_FALLBACK_MODEL:
            raise

        current_app.logger.warning(
            "Bot model %s is unavailable; using %s instead.",
            _active_model,
            BOT_FALLBACK_MODEL,
        )
        _active_model = BOT_FALLBACK_MODEL
        completion = client.chat.completions.create(
            model=_active_model,
            messages=messages,
            temperature=0.3,
            max_tokens=BOT_MAX_TOKENS,
        )
        return completion, _active_model


# --- Routes ----------------------------------------------------------------


# Store a dataset for the chat assistant.
@bot_bp.post("/bot/upload")
@limiter.limit("20 per minute", methods=["POST"])
def upload_bot_file():
    denied = require_login()
    if denied:
        return denied

    upload = request.files.get("file") or request.files.get("upload")
    if upload is None or not upload.filename:
        return jsonify(ok=False, errors=["Choose a file to upload."]), 400

    extension = file_extension(upload.filename)
    if extension not in BOT_FORMATS:
        return (
            jsonify(
                ok=False,
                errors=[
                    f"Unsupported file type '{extension or upload.filename}'. "
                    f"Upload {_supported_formats_label()}."
                ],
            ),
            400,
        )

    data = upload.read()
    if not data:
        return jsonify(ok=False, errors=["That file is empty."]), 400

    if len(data) > BOT_MAX_UPLOAD_MB * MB:
        return (
            jsonify(
                ok=False,
                errors=[f"Files must be {BOT_MAX_UPLOAD_MB} MB or smaller."],
            ),
            413,
        )

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to upload the file."]), 500

    path = f"{current_user.get_id()}/{uuid.uuid4().hex}{extension}"
    try:
        client.storage.from_(BOT_BUCKET).upload(
            path,
            data,
            {
                "content-type": BOT_FORMATS[extension],
                "upsert": "false",
            },
        )
    except Exception as exc:
        current_app.logger.error("Failed to upload a bot file: %s", exc)
        return jsonify(ok=False, errors=["Unable to upload the file."]), 500

    return jsonify(
        ok=True,
        file_path=path,
        file_name=upload.filename,
        file_type=extension,
        size_mb=round(len(data) / MB, 2),
    )


# Download a Kaggle dataset file and attach it to the bot chat.
@bot_bp.post("/bot/kaggle/import")
@limiter.limit("6 per minute", methods=["POST"])
def import_kaggle_file():
    denied = require_login()
    if denied:
        return denied

    payload = request.get_json(silent=True) or {}
    ref = (request.form.get("ref") or payload.get("ref") or "").strip()

    try:
        dataset = kaggle_service.fetch_dataset(ref, target="bot")
    except kaggle_service.KaggleError as exc:
        return jsonify(ok=False, errors=[str(exc)]), exc.status

    extension = file_extension(dataset.filename)
    if extension not in BOT_FORMATS:
        return (
            jsonify(
                ok=False,
                errors=[
                    f"Kaggle returned a file type Festre Bot cannot read "
                    f"('{extension or dataset.filename}')."
                ],
            ),
            400,
        )

    client = get_supabase_client()
    if client is None:
        return jsonify(ok=False, errors=["Unable to upload the file."]), 500

    path = f"{current_user.get_id()}/{uuid.uuid4().hex}{extension}"
    try:
        client.storage.from_(BOT_BUCKET).upload(
            path,
            dataset.data,
            {
                "content-type": BOT_FORMATS[extension],
                "upsert": "false",
            },
        )
    except Exception as exc:
        current_app.logger.error("Failed to upload a Kaggle bot file: %s", exc)
        return jsonify(ok=False, errors=["Unable to upload the file."]), 500

    return jsonify(
        ok=True,
        file_path=path,
        file_name=dataset.filename,
        file_type=extension,
        size_mb=round(len(dataset.data) / MB, 2),
        source="kaggle",
        source_ref=dataset.ref,
    )


# Answer a message, optionally grounded in an uploaded file.
@bot_bp.post("/bot/chat")
@limiter.limit("20 per minute", methods=["POST"])
def bot_chat():
    denied = require_login()
    if denied:
        return denied

    message = (request.form.get("message") or "").strip()
    if not message:
        return jsonify(ok=False, errors=["Type a message first."]), 400
    if len(message) > BOT_MESSAGE_MAX_LENGTH:
        return (
            jsonify(
                ok=False,
                errors=[
                    f"Messages must be {BOT_MESSAGE_MAX_LENGTH} characters or fewer."
                ],
            ),
            400,
        )

    try:
        history = json.loads(request.form.get("history") or "[]")
    except (TypeError, ValueError):
        history = []
    if not isinstance(history, list):
        history = []

    client = _bot_client()
    if client is None:
        current_app.logger.error(
            "GROQ_API_KEY_OSS is not set; cannot answer bot messages."
        )
        return (
            jsonify(ok=False, errors=["Festre Bot is not configured."]),
            500,
        )

    messages = [{"role": "system", "content": BOT_SYSTEM_PROMPT}]
    for item in history[-BOT_HISTORY_LIMIT:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        content = str(item.get("content") or "").strip()
        if role in {"user", "assistant"} and content:
            messages.append(
                {"role": role, "content": content[:BOT_MESSAGE_MAX_LENGTH]}
            )

    file_path = (request.form.get("file_path") or "").strip()
    file_name = (request.form.get("file_name") or "").strip()
    if file_path:
        if not file_path.startswith(f"{current_user.get_id()}/"):
            return jsonify(ok=False, errors=["File not found."]), 404

        supabase = get_supabase_client()
        if supabase is None:
            return jsonify(ok=False, errors=["Unable to load the file."]), 500

        try:
            file_bytes = supabase.storage.from_(BOT_BUCKET).download(file_path)
        except Exception as exc:
            current_app.logger.error("Failed to download a bot file: %s", exc)
            return jsonify(ok=False, errors=["Unable to load the file."]), 500

        context = _file_context(
            file_name or file_path.rsplit("/", 1)[-1], file_bytes
        )
        messages.append(
            {
                "role": "system",
                "content": (
                    "The user attached a file. Use this preview as context.\n\n"
                    + context
                ),
            }
        )

    messages.append({"role": "user", "content": message})

    try:
        completion, used_model = _create_completion(client, messages)
    except Exception as exc:
        current_app.logger.error("Groq chat completion failed: %s", exc)
        return (
            jsonify(
                ok=False,
                errors=["Festre Bot could not answer. Please try again."],
            ),
            502,
        )

    reply = completion.choices[0].message.content or ""
    return jsonify(ok=True, reply=reply, model=used_model)
