# Kaggle dataset search and import.
#
# The Kaggle API token stays on the server: the browser only receives search
# results and, for an import, the single best tabular file from the dataset's
# archive. Pipelines and Festre Bot share this module so authentication, size
# checks and format conversion live in one place.
#
# Current Kaggle API tokens are KGAT_... bearer tokens; no username is needed.
# Set KAGGLE_API_KEY in the environment.

from __future__ import annotations

import csv
import io
import json
import os
import re
import zipfile
from dataclasses import dataclass

import requests

KAGGLE_API_ROOT = "https://www.kaggle.com/api/v1"
# Kaggle returns bare 404s without a User-Agent, so always identify ourselves.
USER_AGENT = "Festre/1.0 (rover-solutions.com)"
SEARCH_LIMIT = 20
SEARCH_QUERY_MAX = 120

# Caps that keep one import bounded in memory and in the browser. The file cap
# stays below the 16 MB request limit so a downloaded file can be posted back to
# the Pipelines schema endpoint.
MAX_ZIP_MB = 150
MAX_FILE_MB = 15
MAX_ZIP_BYTES = MAX_ZIP_MB * 1024 * 1024
MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024
REQUEST_TIMEOUT = (10, 60)

# Dataset references are "owner/dataset" (letters, digits, dot, dash,
# underscore). This also keeps the value safe to splice into a URL path.
REF_PATTERN = re.compile(
    r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}/[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$"
)

# Pasting a dataset link should look up that dataset directly instead of
# running a text search for the URL. Accept http(s), an optional www, and any
# trailing path/query/fragment (for example /versions/1).
DATASET_URL_PATTERN = re.compile(
    r"^(?:https?://)?(?:www\.)?kaggle\.com/datasets/"
    r"([A-Za-z0-9][A-Za-z0-9_.-]{0,99}/[A-Za-z0-9][A-Za-z0-9_.-]{0,99})"
    r"(?:[/?#].*)?$",
    re.IGNORECASE,
)

# Extensions each consumer can read after import. Parquet/JSONL are converted
# where the target cannot read them directly.
PIPELINES_EXTENSIONS = {".csv", ".xlsx", ".xls", ".json", ".jsonl", ".parquet"}
BOT_EXTENSIONS = {
    ".csv",
    ".xlsx",
    ".xls",
    ".json",
    ".jsonl",
    ".parquet",
    ".sqlite",
    ".sqlite3",
    ".db",
}

CONTENT_TYPES = {
    ".csv": "text/csv",
    ".json": "application/json",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".xls": "application/vnd.ms-excel",
    ".parquet": "application/vnd.apache.parquet",
    ".sqlite": "application/x-sqlite3",
    ".sqlite3": "application/x-sqlite3",
    ".db": "application/x-sqlite3",
}


# --- Auth and request handling ---------------------------------------------


# A Kaggle request failed with a message safe to show the user.
class KaggleError(Exception):
    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


# One extracted file, ready to hand to a route.
@dataclass(frozen=True)
class KaggleFile:
    ref: str
    filename: str
    data: bytes
    content_type: str


def _token() -> str:
    return os.environ.get("KAGGLE_API_KEY", "").strip()


def _headers(accept: str = "application/json") -> dict:
    token = _token()
    if not token:
        raise KaggleError(
            "Kaggle is not configured. Set KAGGLE_API_KEY on the server.",
            500,
        )
    return {
        "Authorization": f"Bearer {token}",
        "User-Agent": USER_AGENT,
        "Accept": accept,
    }


def _raise_for_status(status: int, action: str = "request") -> None:
    if status in (401, 403):
        # Kaggle reports unknown/private datasets as 403 rather than 404.
        if action in {"download", "view"}:
            raise KaggleError(
                "That Kaggle dataset was not found or is private.", 404
            )
        raise KaggleError(
            "Kaggle denied the request. Check KAGGLE_API_KEY.", 502
        )
    if status == 404:
        raise KaggleError("That Kaggle dataset was not found.", 404)
    if status == 429:
        raise KaggleError(
            "Kaggle is rate-limiting requests. Please try again shortly.",
            429,
        )
    if status >= 500:
        raise KaggleError(
            "Kaggle is having trouble right now. Please try again.",
            502,
        )
    if status != 200:
        raise KaggleError(f"Kaggle returned HTTP {status}.", 502)


def _get(
    path: str,
    accept: str = "application/json",
    action: str = "request",
    **kwargs,
) -> requests.Response:
    try:
        response = requests.get(
            f"{KAGGLE_API_ROOT}{path}",
            headers=_headers(accept=accept),
            timeout=REQUEST_TIMEOUT,
            **kwargs,
        )
    except requests.RequestException as exc:
        raise KaggleError(
            "Kaggle could not be reached. Please try again.", 502
        ) from exc

    if response.status_code != 200:
        response.close()
    _raise_for_status(response.status_code, action=action)
    return response


# --- Search ----------------------------------------------------------------


# Pull a dataset ref out of "owner/dataset" or a pasted Kaggle dataset URL.
def _ref_from_query(query: str) -> str | None:
    match = DATASET_URL_PATTERN.match(query)
    if match:
        return match.group(1)
    if REF_PATTERN.match(query):
        return query
    return None


# Convert one Kaggle dataset object into the compact shape the UI expects.
def _dataset_summary(item: dict) -> dict:
    ref = str(item.get("ref") or "").strip()
    owner = (
        str(item.get("ownerName") or "").strip()
        or (str(item.get("ownerRef") or "").split("/")[-1])
        or ref.split("/")[0]
    )
    return {
        "ref": ref,
        "title": str(item.get("title") or ref).strip(),
        "subtitle": str(item.get("subtitle") or "").strip(),
        "owner": owner,
        "size_bytes": int(item.get("totalBytes") or 0),
        "download_count": int(item.get("downloadCount") or 0),
        "last_updated": str(item.get("lastUpdated") or "").strip(),
        "url": str(item.get("url") or "").strip()
        or f"https://www.kaggle.com/datasets/{ref}",
        "license": str(item.get("licenseName") or "").strip(),
    }


# Look up one dataset by ref so pasted links resolve without a text search.
def _view_dataset(ref: str) -> dict:
    response = _get(f"/datasets/view/{ref}", action="view")
    try:
        payload = response.json()
    except ValueError as exc:
        raise KaggleError(
            "Kaggle returned an unexpected dataset response.", 502
        ) from exc
    finally:
        response.close()

    if not isinstance(payload, dict):
        raise KaggleError("That Kaggle dataset was not found.", 404)
    if not REF_PATTERN.match(str(payload.get("ref") or "")):
        raise KaggleError("That Kaggle dataset was not found.", 404)
    return _dataset_summary(payload)


# Search public Kaggle datasets and return compact result records.
def search_datasets(query: str) -> list[dict]:
    query = (query or "").strip()
    if not query:
        raise KaggleError("Enter a search term or paste a dataset link.", 400)

    # A link (or owner/dataset ref) opens that one dataset directly.
    ref = _ref_from_query(query)
    if ref:
        return [_view_dataset(ref)]

    if len(query) > SEARCH_QUERY_MAX:
        raise KaggleError(
            f"Search terms must be {SEARCH_QUERY_MAX} characters or fewer.",
            400,
        )

    response = _get(
        "/datasets/list", params={"search": query, "page": 1}
    )
    try:
        payload = response.json()
    except ValueError as exc:
        raise KaggleError(
            "Kaggle returned an unexpected search response.", 502
        ) from exc
    finally:
        response.close()

    if not isinstance(payload, list):
        raise KaggleError(
            "Kaggle returned an unexpected search response.", 502
        )

    datasets = []
    for item in payload[:SEARCH_LIMIT]:
        if not isinstance(item, dict):
            continue
        if not REF_PATTERN.match(str(item.get("ref") or "").strip()):
            continue
        datasets.append(_dataset_summary(item))
    return datasets


def _extension(filename: str) -> str:
    name = (filename or "").strip().lower()
    if "." not in name:
        return ""
    return "." + name.rsplit(".", 1)[-1]


def _safe_filename(name: str) -> str:
    base = (name or "").replace("\\", "/").rsplit("/", 1)[-1]
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    if not base:
        base = "dataset"
    if not _extension(base):
        base += ".csv"
    return base[:120]


# --- Archive reading and conversion ----------------------------------------


# Read one archive member without allowing a zip bomb past the cap.
def _read_member(archive: zipfile.ZipFile, info: zipfile.ZipInfo) -> bytes:
    with archive.open(info) as handle:
        data = handle.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise KaggleError(
            f"The supported file in that dataset is larger than "
            f"{MAX_FILE_MB} MB. Imports are limited to {MAX_FILE_MB} MB.",
            413,
        )
    return data


def _json_rows(raw: bytes) -> list[dict]:
    try:
        payload = json.loads(raw.decode("utf-8-sig", errors="replace"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise KaggleError(
            "That Kaggle JSON file could not be parsed.", 400
        ) from exc

    if isinstance(payload, list):
        rows = payload
    elif isinstance(payload, dict):
        rows = next(
            (value for value in payload.values() if isinstance(value, list)),
            None,
        )
        if rows is None:
            raise KaggleError(
                "That Kaggle JSON file does not contain a list of records.",
                400,
            )
    else:
        raise KaggleError(
            "That Kaggle JSON file must contain a list of records.", 400
        )

    if not all(isinstance(row, dict) for row in rows):
        raise KaggleError(
            "Every record in that Kaggle JSON file must be an object.", 400
        )
    return rows


def _jsonl_rows(raw: bytes) -> list[dict]:
    rows = []
    text = raw.decode("utf-8-sig", errors="replace")
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            entry = json.loads(line)
        except json.JSONDecodeError as exc:
            raise KaggleError(
                "That Kaggle JSON Lines file could not be parsed.", 400
            ) from exc
        if not isinstance(entry, dict):
            raise KaggleError(
                "Every line in that Kaggle JSON Lines file must be an object.",
                400,
            )
        rows.append(entry)
    if not rows:
        raise KaggleError("That Kaggle JSON Lines file is empty.", 400)
    return rows


def _csv_cell(value) -> str:
    if value is None:
        return ""
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False, default=str)
    return str(value)


def _rows_to_csv(rows: list[dict]) -> bytes:
    fieldnames: list[str] = []
    seen = set()
    for row in rows:
        for key in row:
            name = str(key)
            if name not in seen:
                seen.add(name)
                fieldnames.append(name)
    if not fieldnames:
        raise KaggleError("That Kaggle file has no columns.", 400)

    buffer = io.StringIO()
    writer = csv.DictWriter(
        buffer, fieldnames=fieldnames, extrasaction="ignore"
    )
    writer.writeheader()
    for row in rows:
        writer.writerow(
            {name: _csv_cell(row.get(name)) for name in fieldnames}
        )
    return buffer.getvalue().encode("utf-8")


def _parquet_to_csv(raw: bytes) -> bytes:
    try:
        import pyarrow.csv as csv_writer
        import pyarrow.parquet as parquet_reader
    except ImportError as exc:
        raise KaggleError(
            "Parquet support is not installed on the server.", 500
        ) from exc

    try:
        table = parquet_reader.read_table(io.BytesIO(raw))
        sink = io.BytesIO()
        csv_writer.write_csv(table, sink)
    except Exception as exc:
        raise KaggleError(
            "That Kaggle Parquet file could not be converted to CSV.", 400
        ) from exc
    return sink.getvalue()


def _choose_member(archive: zipfile.ZipFile, allowed: set[str]):
    candidates = []
    for info in archive.infolist():
        if info.is_dir():
            continue
        name = info.filename
        if name.startswith("__MACOSX/"):
            continue
        base = name.replace("\\", "/").rsplit("/", 1)[-1]
        if not base or base.startswith("."):
            continue
        extension = _extension(base)
        if extension not in allowed:
            continue
        candidates.append((info, extension, base))

    if not candidates:
        label = ", ".join(sorted(allowed))
        raise KaggleError(
            f"That Kaggle dataset has no supported file ({label}).", 400
        )

    largest = max(candidates, key=lambda item: item[0].file_size)
    # Kaggle archives often ship the same table in several formats. Prefer a
    # human-readable file (CSV/Excel/JSON) when it is not just a tiny sample
    # next to the real data; otherwise take the largest file and convert it.
    preferred = [
        item
        for item in candidates
        if item[1] in {".csv", ".xlsx", ".xls", ".json", ".jsonl"}
    ]
    if preferred:
        best = max(preferred, key=lambda item: item[0].file_size)
        if best[0].file_size >= largest[0].file_size * 0.25:
            return best

    return largest


# --- Import ----------------------------------------------------------------


# Download a Kaggle archive and extract one usable tabular file.
def fetch_dataset(ref: str, target: str = "pipelines") -> KaggleFile:
    ref = (ref or "").strip()
    if not REF_PATTERN.match(ref):
        raise KaggleError(
            "Enter a Kaggle dataset reference like 'owner/dataset'.", 400
        )

    allowed = BOT_EXTENSIONS if target == "bot" else PIPELINES_EXTENSIONS
    response = _get(
        f"/datasets/download/{ref}",
        action="download",
        stream=True,
        accept="application/zip",
    )

    chunks = []
    total = 0
    try:
        for chunk in response.iter_content(chunk_size=1024 * 1024):
            if not chunk:
                continue
            total += len(chunk)
            if total > MAX_ZIP_BYTES:
                raise KaggleError(
                    f"That dataset is larger than {MAX_ZIP_MB} MB. "
                    f"Imports are limited to {MAX_ZIP_MB} MB.",
                    413,
                )
            chunks.append(chunk)
    finally:
        response.close()

    archive_bytes = b"".join(chunks)
    if not zipfile.is_zipfile(io.BytesIO(archive_bytes)):
        raise KaggleError(
            "Kaggle did not return a dataset archive for that reference.", 502
        )

    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
        info, extension, base = _choose_member(archive, allowed)
        data = _read_member(archive, info)

    filename = _safe_filename(base)

    if extension == ".parquet" and target != "bot":
        data = _parquet_to_csv(data)
        filename = filename[: -len(extension)] + ".csv"
        extension = ".csv"
    elif extension in {".json", ".jsonl"} and target == "bot":
        rows = _jsonl_rows(data) if extension == ".jsonl" else _json_rows(data)
        data = _rows_to_csv(rows)
        filename = filename[: -len(extension)] + ".csv"
        extension = ".csv"
    elif extension == ".jsonl":
        rows = _jsonl_rows(data)
        data = json.dumps(rows, ensure_ascii=False).encode("utf-8")
        filename = filename[: -len(extension)] + ".json"
        extension = ".json"

    if len(data) > MAX_FILE_BYTES:
        raise KaggleError(
            f"The supported file in that dataset is larger than "
            f"{MAX_FILE_MB} MB after conversion. Imports are limited to "
            f"{MAX_FILE_MB} MB.",
            413,
        )

    return KaggleFile(
        ref=ref,
        filename=filename,
        data=data,
        content_type=CONTENT_TYPES.get(
            _extension(filename), "application/octet-stream"
        ),
    )
