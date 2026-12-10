# Pipelines: turn a recording's transcription into SQL over a dataset.
#
# The user picks a saved recording, loads its transcription as JSON, uploads a
# dataset (CSV/Excel/JSON) and chooses how the transcription should be
# transformed. The model translates the transcription into SQLite SQL for that
# dataset's columns; Python then loads the file into an in-memory SQLite
# database and runs the statement, so every number the UI shows comes from a
# real query. The model only ever writes the SQL, never the arithmetic.

import csv
import io
import json
import math
import os
import re
import sqlite3
import time
from datetime import date, datetime

from flask import current_app, jsonify, request, send_file

from main.extensions import limiter
from main.src.routes import pipelines_bp
from main.src.routes.common import file_extension, require_login
from main.src.services import kaggle_service

# The single table the generated SQL is allowed to read from.
TABLE_NAME = "dataset"

# Dataset formats accepted from the browser; matches the allowed file types
# listed in AGENTS.md (CSV, Excel, JSON).
DATASET_FORMATS = (".csv", ".xlsx", ".xls", ".json")

# Rows handed to the browser after a query: enough for a chart, small enough
# to ship in one response.
QUERY_ROW_LIMIT = 500
# Bound CPU time for user-submitted read-only SQL against uploaded datasets.
QUERY_TIMEOUT_SECONDS = 2

# Rows shown in the schema preview, and sample values per column in the prompt.
PREVIEW_ROWS = 5
SAMPLE_VALUES = 3

# Column names become SQLite identifiers, so keep them short and unique.
COLUMN_NAME_MAX = 60

# Modes offered by the option menu at the bottom of the Pipelines UI.
TRANSFORM_MODES = ("sql_summary", "sql", "summary")
MODE_INSTRUCTIONS = {
    "sql_summary": "Return the SQL statement plus both explanations.",
    "sql": (
        "Return only the SQL statement; set summary and result to empty "
        "strings."
    ),
    "summary": (
        'Set "sql" to an empty string; instead describe the query you would '
        "run and what its result would look like."
    ),
}

# Transcriptions longer than this are trimmed before they reach the model,
# and explanations are capped so a runaway response cannot flood the UI.
TRANSCRIPT_MAX_LENGTH = 12000
EXPLANATION_MAX_LENGTH = 800
MAX_TOKENS = 1200

# Pipelines uses the same available coding model as Festre Bot; override with
# PIPELINES_MODEL.
PIPELINES_MODEL = os.environ.get("PIPELINES_MODEL", "openai/gpt-oss-120b")
PIPELINES_FALLBACK_MODEL = os.environ.get(
    "PIPELINES_FALLBACK_MODEL",
    "openai/gpt-oss-120b",
)
# Resolved at runtime after the first model-not-found response.
_active_model = PIPELINES_MODEL

SYSTEM_PROMPT = """You translate a user's data question (the transcription \
of their recording) into SQL that runs on SQLite against exactly one table \
named "dataset".

Rules:
- Respond with a single JSON object and nothing else, with the string keys \
"sql", "summary" and "result" (use "" for a key that does not apply).
- "sql" must be one read-only statement (SELECT or WITH). Never write data, \
attach files or run pragmas.
- Only reference the columns the user lists, with their exact names \
(double-quote a name that contains spaces or mixed case). Never invent \
columns or values.
- "summary": one or two plain-English sentences saying what the statement \
does.
- "result": one or two plain-English sentences describing the rows that come \
back (which columns, one row per what, and any ordering).
- If the transcription cannot be answered from these columns, return "sql" \
as "" and explain why in "summary"."""


# Raised when a file cannot be read as a table of rows.
class DatasetError(Exception):
    pass


def _pipelines_client():
    # Lazy-import so the application still boots when the package is missing.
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


# Run a completion with the preferred model, falling back once if needed.
def _create_completion(client, messages):
    global _active_model

    try:
        completion = client.chat.completions.create(
            model=_active_model,
            messages=messages,
            temperature=0.1,
            max_tokens=MAX_TOKENS,
        )
        return completion, _active_model
    except Exception as exc:
        unavailable = "does not exist" in str(exc) or "model_not_found" in str(exc)
        if not unavailable or _active_model == PIPELINES_FALLBACK_MODEL:
            raise

        current_app.logger.warning(
            "Pipelines model %s is unavailable; using %s instead.",
            _active_model,
            PIPELINES_FALLBACK_MODEL,
        )
        _active_model = PIPELINES_FALLBACK_MODEL
        completion = client.chat.completions.create(
            model=_active_model,
            messages=messages,
            temperature=0.1,
            max_tokens=MAX_TOKENS,
        )
        return completion, _active_model


# --- Dataset reading -------------------------------------------------------


def _read_csv(raw: bytes) -> list[dict]:
    text = raw.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise DatasetError("The CSV file has no header row.")
    rows = []
    for row in reader:
        # DictReader stuffs overflow columns under a None key; drop those.
        rows.append({key: value for key, value in row.items() if key is not None})
    return rows


def _read_json(raw: bytes) -> list[dict]:
    try:
        payload = json.loads(raw.decode("utf-8-sig", errors="replace"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise DatasetError("That JSON file could not be parsed.")

    if isinstance(payload, list):
        rows = payload
    elif isinstance(payload, dict):
        # Accept {"data": [...]} / {"recordings": [...]} style wrappers.
        rows = next((value for value in payload.values() if isinstance(value, list)), None)
        if rows is None:
            raise DatasetError("The JSON file does not contain a list of records.")
    else:
        raise DatasetError("The JSON file must contain a list of records.")

    if not all(isinstance(row, dict) for row in rows):
        raise DatasetError("Every JSON record must be an object.")
    return rows


# Turn a header row plus data rows into records keyed by header name.
def _grid_to_rows(header, body) -> list[dict]:
    names = [
        str(name).strip() if name is not None else ""
        for name in header
    ]
    rows = []
    for row in body:
        if row is None:
            continue
        if all(
            cell is None or (isinstance(cell, str) and not cell.strip())
            for cell in row
        ):
            # Skip fully blank spacer rows.
            continue
        record = {}
        for index, name in enumerate(names):
            record[name or f"column_{index + 1}"] = (
                row[index] if index < len(row) else None
            )
        rows.append(record)
    return rows


def _read_excel(raw: bytes, extension: str) -> list[dict]:
    if extension == ".xlsx":
        import openpyxl

        workbook = openpyxl.load_workbook(
            io.BytesIO(raw), read_only=True, data_only=True
        )
        try:
            sheet = workbook.worksheets[0]
            iterator = sheet.iter_rows(values_only=True)
            header = next(iterator, None)
            if header is None:
                raise DatasetError("That worksheet is empty.")
            return _grid_to_rows(header, list(iterator))
        finally:
            workbook.close()

    import xlrd

    workbook = xlrd.open_workbook(file_contents=raw)
    if workbook.nsheets == 0:
        raise DatasetError("That workbook is empty.")
    sheet = workbook.sheet_by_index(0)
    if sheet.nrows == 0:
        raise DatasetError("That worksheet is empty.")
    header = sheet.row_values(0)
    body = [sheet.row_values(index) for index in range(1, sheet.nrows)]
    return _grid_to_rows(header, body)


def _read_rows(extension: str, raw: bytes) -> list[dict]:
    if extension == ".csv":
        return _read_csv(raw)
    if extension == ".json":
        return _read_json(raw)
    if extension in {".xlsx", ".xls"}:
        return _read_excel(raw, extension)
    raise DatasetError(
        f"Upload a {' / '.join(DATASET_FORMATS)} dataset."
    )


# Map raw record keys onto short, unique SQLite column names.
def _clean_columns(raw_keys) -> tuple[list[str], dict]:
    columns = []
    mapping = {}
    used = set()

    for index, key in enumerate(raw_keys):
        name = str(key).strip()[:COLUMN_NAME_MAX] or f"column_{index + 1}"
        candidate = name
        suffix = 2
        while candidate.lower() in used:
            candidate = f"{name}_{suffix}"
            suffix += 1
        used.add(candidate.lower())
        columns.append(candidate)
        mapping[key] = candidate

    return columns, mapping


# Normalise one cell into a type SQLite and JSON both understand.
def _coerce_cell(value):
    if value is None:
        return None
    if isinstance(value, bool):
        return 1 if value else 0
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        # Only promote clean numbers, so identifier-like strings ("007",
        # "1-800") stay text instead of being silently rewritten.
        try:
            number = int(text)
            if str(number) == text:
                return number
        except ValueError:
            pass
        if any(marker in text for marker in (".", "e", "E")):
            try:
                number = float(text)
                if math.isfinite(number):
                    return number
            except ValueError:
                pass
        return text
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False, default=str)
    return str(value)


def _infer_type(values) -> str:
    present = [value for value in values if value is not None]
    if not present:
        return "TEXT"
    if all(isinstance(value, int) for value in present):
        return "INTEGER"
    if all(isinstance(value, (int, float)) for value in present):
        return "REAL"
    return "TEXT"


# Parse an uploaded file into (columns, sqlite types, coerced rows).
def _load_dataset(upload) -> tuple[list[str], list[str], list[dict]]:
    extension = file_extension(upload.filename)
    if extension not in DATASET_FORMATS:
        raise DatasetError(
            f"Upload a {' / '.join(DATASET_FORMATS)} dataset "
            f"('{extension or upload.filename}' is not supported)."
        )

    raw = upload.read()
    if not raw:
        raise DatasetError("That file is empty.")

    try:
        rows = _read_rows(extension, raw)
    except DatasetError:
        raise
    except Exception as exc:
        current_app.logger.error("Failed to read the dataset: %s", exc)
        raise DatasetError("That file could not be read as a dataset.")

    if not rows:
        raise DatasetError("The dataset has no data rows.")

    # Keep the first-seen key order so columns match the file's layout.
    raw_keys = []
    seen = set()
    for row in rows:
        for key in row:
            if key not in seen:
                seen.add(key)
                raw_keys.append(key)

    columns, mapping = _clean_columns(raw_keys)
    prepared = [
        {
            name: _coerce_cell(row.get(raw_key))
            for raw_key, name in mapping.items()
        }
        for row in rows
    ]
    types = [
        _infer_type([row[column] for row in prepared]) for column in columns
    ]
    return columns, types, prepared


# Make one SQLite result value safe to serialise.
def _json_cell(value):
    if isinstance(value, (bytes, bytearray)):
        return bytes(value).decode("utf-8", errors="replace")
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if isinstance(value, (int, float, str)) or value is None:
        return value
    return str(value)


# --- SQL generation and execution -----------------------------------------


# Describe the dataset for the model: shape, types and sample values.
def _dataset_prompt(columns, types, rows) -> str:
    lines = [f'Table "{TABLE_NAME}" with {len(rows)} rows.', "Columns:"]

    for name, sql_type in zip(columns, types):
        samples = []
        for row in rows[:50]:
            value = row[name]
            if value is None:
                continue
            text = str(value)
            if text not in samples:
                samples.append(text[:40])
            if len(samples) >= SAMPLE_VALUES:
                break
        entry = f'- "{name}" ({sql_type})'
        if samples:
            entry += " — e.g. " + ", ".join(samples)
        lines.append(entry)

    return "\n".join(lines)


def _user_prompt(mode, columns, types, rows, transcript) -> str:
    return "\n".join(
        [
            f"Mode: {mode}",
            MODE_INSTRUCTIONS[mode],
            "",
            _dataset_prompt(columns, types, rows),
            "",
            "Transcription:",
            '"""',
            transcript,
            '"""',
        ]
    )


# True when the statement is a read-only SELECT (or a CTE).
def _is_select(sql: str) -> bool:
    stripped = re.sub(r"/\*.*?\*/", " ", sql, flags=re.S)
    stripped = re.sub(r"--[^\n]*", " ", stripped).strip()
    return bool(re.match(r"^(SELECT|WITH)\b", stripped, flags=re.I))


# Pull the JSON object out of a model response, fences or not.
def _parse_json_object(text: str) -> dict:
    cleaned = (text or "").strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.I)
    cleaned = re.sub(r"\s*```$", "", cleaned)

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("response contains no JSON object")

    payload = json.loads(cleaned[start : end + 1])
    if not isinstance(payload, dict):
        raise ValueError("response JSON is not an object")
    return payload


def _create_table(connection, columns, types, rows) -> None:
    quoted = ", ".join(
        f'"{name.replace(chr(34), chr(34) * 2)}" {sql_type}'
        for name, sql_type in zip(columns, types)
    )
    table = TABLE_NAME.replace('"', '""')
    connection.execute(f'CREATE TABLE "{table}" ({quoted})')

    placeholders = ", ".join("?" * len(columns))
    connection.executemany(
        f'INSERT INTO "{table}" VALUES ({placeholders})',
        [tuple(row[column] for column in columns) for row in rows],
    )


# --- Routes ----------------------------------------------------------------


# Describe an uploaded dataset so the UI can show what it contains.
@pipelines_bp.post("/pipelines/schema")
@limiter.limit("30 per minute", methods=["POST"])
def dataset_schema():
    denied = require_login()
    if denied:
        return denied

    upload = request.files.get("dataset") or request.files.get("file")
    if upload is None or not upload.filename:
        return jsonify(ok=False, errors=["Choose a dataset file to upload."]), 400

    try:
        columns, types, rows = _load_dataset(upload)
    except DatasetError as exc:
        return jsonify(ok=False, errors=[str(exc)]), 400

    preview = [
        {column: _json_cell(row[column]) for column in columns}
        for row in rows[:PREVIEW_ROWS]
    ]
    return jsonify(
        ok=True,
        columns=[
            {"name": name, "type": sql_type}
            for name, sql_type in zip(columns, types)
        ],
        row_count=len(rows),
        preview=preview,
    )


# Search Kaggle datasets for the dataset picker.
@pipelines_bp.post("/pipelines/kaggle/search")
@limiter.limit("20 per minute", methods=["POST"])
def kaggle_search():
    denied = require_login()
    if denied:
        return denied

    payload = request.get_json(silent=True) or {}
    query = (request.form.get("query") or payload.get("query") or "").strip()

    try:
        datasets = kaggle_service.search_datasets(query)
    except kaggle_service.KaggleError as exc:
        return jsonify(ok=False, errors=[str(exc)]), exc.status

    return jsonify(ok=True, datasets=datasets)


# Download one usable file from a Kaggle dataset and return it.
@pipelines_bp.post("/pipelines/kaggle/import")
@limiter.limit("6 per minute", methods=["POST"])
def kaggle_import():
    denied = require_login()
    if denied:
        return denied

    payload = request.get_json(silent=True) or {}
    ref = (request.form.get("ref") or payload.get("ref") or "").strip()

    try:
        dataset = kaggle_service.fetch_dataset(ref, target="pipelines")
    except kaggle_service.KaggleError as exc:
        return jsonify(ok=False, errors=[str(exc)]), exc.status

    response = send_file(
        io.BytesIO(dataset.data),
        mimetype=dataset.content_type,
        as_attachment=True,
        download_name=dataset.filename,
        max_age=0,
    )
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Kaggle-Ref"] = dataset.ref
    return response


# Turn a transcription into SQL and/or an explanation for the dataset.
@pipelines_bp.post("/pipelines/transform")
@limiter.limit("10 per minute", methods=["POST"])
def transform_transcription():
    denied = require_login()
    if denied:
        return denied

    transcript = (request.form.get("transcript") or "").strip()[
        :TRANSCRIPT_MAX_LENGTH
    ]
    if not transcript:
        return jsonify(ok=False, errors=["Load a transcription first."]), 400

    mode = (request.form.get("mode") or "sql_summary").strip()
    if mode not in TRANSFORM_MODES:
        return jsonify(ok=False, errors=["Unknown transform mode."]), 400

    upload = request.files.get("dataset") or request.files.get("file")
    if upload is None or not upload.filename:
        return jsonify(ok=False, errors=["Choose a dataset file first."]), 400

    try:
        columns, types, rows = _load_dataset(upload)
    except DatasetError as exc:
        return jsonify(ok=False, errors=[str(exc)]), 400

    client = _pipelines_client()
    if client is None:
        current_app.logger.error("GROQ_API_KEY is not set; cannot transform.")
        return (
            jsonify(ok=False, errors=["Pipelines is not configured."]),
            500,
        )

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {
            "role": "user",
            "content": _user_prompt(mode, columns, types, rows, transcript),
        },
    ]

    try:
        completion, used_model = _create_completion(client, messages)
    except Exception as exc:
        current_app.logger.error("Groq completion failed: %s", exc)
        return (
            jsonify(
                ok=False,
                errors=["The SQL generator failed. Please try again."],
            ),
            502,
        )

    content = completion.choices[0].message.content or ""
    try:
        payload = _parse_json_object(content)
    except (ValueError, json.JSONDecodeError) as exc:
        current_app.logger.error(
            "Pipelines could not parse the model response: %s (%s)",
            exc,
            content[:300],
        )
        return (
            jsonify(
                ok=False,
                errors=[
                    "The SQL generator returned an unexpected response. "
                    "Please try again."
                ],
            ),
            502,
        )

    sql = str(payload.get("sql") or "").strip()
    summary = str(payload.get("summary") or "").strip()[
        :EXPLANATION_MAX_LENGTH
    ]
    result = str(payload.get("result") or "").strip()[
        :EXPLANATION_MAX_LENGTH
    ]

    # Refuse anything that is not a read-only statement before the UI ever
    # offers to run it.
    if sql and not _is_select(sql):
        current_app.logger.error(
            "Pipelines generated a non-SELECT statement: %s", sql[:200]
        )
        return (
            jsonify(
                ok=False,
                errors=[
                    "The generator returned a statement that is not a "
                    "SELECT. Please try again."
                ],
            ),
            502,
        )

    return jsonify(
        ok=True,
        sql=sql,
        summary=summary,
        result=result,
        model=used_model,
    )


# Run a SELECT against an in-memory copy of the uploaded dataset.
@pipelines_bp.post("/pipelines/query")
@limiter.limit("30 per minute", methods=["POST"])
def run_query():
    denied = require_login()
    if denied:
        return denied

    sql = (request.form.get("sql") or "").strip()
    if not sql:
        return jsonify(ok=False, errors=["Generate SQL first."]), 400
    if not _is_select(sql):
        return jsonify(
            ok=False,
            errors=["Only SELECT queries can be run against a dataset."],
        ), 400

    upload = request.files.get("dataset") or request.files.get("file")
    if upload is None or not upload.filename:
        return jsonify(ok=False, errors=["Choose a dataset file first."]), 400

    try:
        columns, types, rows = _load_dataset(upload)
    except DatasetError as exc:
        return jsonify(ok=False, errors=[str(exc)]), 400

    connection = sqlite3.connect(":memory:")
    try:
        _create_table(connection, columns, types, rows)
        # Loading is finished: from here the database is read-only, so even a
        # statement that slips past the SELECT check cannot change anything.
        connection.execute("PRAGMA query_only = ON")
        # SELECT-only is not sufficient to prevent expensive recursive queries.
        deadline = time.monotonic() + QUERY_TIMEOUT_SECONDS

        def abort_expensive_query():
            return int(time.monotonic() >= deadline)

        connection.set_progress_handler(abort_expensive_query, 10_000)
        try:
            cursor = connection.execute(sql)
        except sqlite3.OperationalError as exc:
            current_app.logger.info("Dataset query failed: %s", exc)
            if "interrupted" in str(exc).lower():
                return (
                    jsonify(
                        ok=False,
                        errors=["That query took too long. Try a simpler query."],
                    ),
                    400,
                )
            return (
                jsonify(
                    ok=False,
                    errors=["That query could not run against this dataset."],
                ),
                400,
            )
        except sqlite3.Error as exc:
            current_app.logger.info("Dataset query failed: %s", exc)
            return (
                jsonify(
                    ok=False,
                    errors=["That query could not run against this dataset."],
                ),
                400,
            )

        fetched = cursor.fetchmany(QUERY_ROW_LIMIT + 1)
        truncated = len(fetched) > QUERY_ROW_LIMIT
        fetched = fetched[:QUERY_ROW_LIMIT]
        result_columns = [
            description[0] for description in (cursor.description or [])
        ]
        result_rows = [
            [_json_cell(cell) for cell in row] for row in fetched
        ]
    finally:
        connection.close()

    return jsonify(
        ok=True,
        columns=result_columns,
        rows=result_rows,
        row_count=len(result_rows),
        truncated=truncated,
    )
