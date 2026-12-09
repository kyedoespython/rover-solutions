# Small helpers shared by the JSON API routes.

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
