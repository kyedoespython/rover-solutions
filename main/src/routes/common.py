# Small helpers shared by the JSON API routes.

import secrets
from datetime import datetime, timezone

from flask import jsonify
from flask_login import current_user


# Return a 401 JSON response for anonymous callers, or None when signed in.
# JSON APIs must not redirect to the login page, so this replaces
# @login_required.
def require_login():
    if not current_user.is_authenticated:
        return jsonify(ok=False, errors=["You must be logged in."]), 401
    return None


# Lowercase file extension including the dot (".csv"); "" when there is none.
def file_extension(filename: str) -> str:
    name = (filename or "").strip().lower()
    if "." not in name:
        return ""
    return "." + name.rsplit(".", 1)[-1]


# Parse a stored timestamp into a timezone-aware datetime, or None.
def parse_timestamp(value):
    # PostgREST returns timestamptz columns as ISO 8601 strings.
    if not value:
        return None
    if isinstance(value, datetime):
        parsed = value
    else:
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except ValueError:
            return None

    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


# Generate an 8-digit numeric code (auth codes and email changes).
def generate_code():
    return secrets.randbelow(90_000_000) + 10_000_000
